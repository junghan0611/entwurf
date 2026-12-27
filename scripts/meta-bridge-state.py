#!/usr/bin/env python3
"""Stateful install/uninstall config manager for entwurf meta-bridge.

This is the Phase-2 honesty core: install records exactly what it touched before
writing, and uninstall restores/removes only those keys/items. No blind jq merge.
"""

from __future__ import annotations

import argparse
import copy
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PLUGIN = "entwurf-meta-receive"
MARKETPLACE = "meta-bridge-local"
PLUGIN_REF = f"{PLUGIN}@{MARKETPLACE}"
STATE_VERSION = 1
OWNER = "entwurf meta-bridge"
# The only suffix an assembled marketplace path may end in — the inverse acts on that address, and
# the doctor already refuses anything else, so the preflight uses the SAME shape (not a looser one).
ASSEMBLED_SUFFIX = "/entwurf/meta-bridge/.assembled"

PERMISSION_ALLOW = [
    "Bash",
    "Read",
    "Write",
    "Edit",
    "Grep",
    "Glob",
    "WebFetch",
    "WebSearch",
    "Skill",
    "mcp__entwurf-bridge__*",
]

PERMISSION_DENY = [
    "Agent",
    "AskUserQuestion",
    "CronCreate",
    "CronDelete",
    "CronList",
    "EnterPlanMode",
    "ExitPlanMode",
    "EnterWorktree",
    "ExitWorktree",
    "NotebookEdit",
    "PushNotification",
    "TaskCreate",
    "TaskGet",
    "TaskList",
    "TaskUpdate",
]

# Deny items entwurf used to add and now returns to the operator: waiting on, reading
# and stopping a background command opens no hidden sibling. append_unique only adds,
# so apply() takes them back out, but only the ones our ledger says we added. An item
# that was there before our install is the operator's and stays. The ACP rail has its
# own four-tool surface (`tool-surface.ts`) and does not read this list.
RETIRED_PERMISSION_DENY = ["Monitor", "TaskOutput", "TaskStop"]

# Legacy permission-allow items from the pre-rename bridge name (pi-tools-bridge
# → entwurf-bridge). apply() prunes these so an old install's stale allow does
# not linger forever (append_unique only adds; it never removes). Parallel to
# install.sh's one-shot `claude mcp remove pi-tools-bridge`. Uninstall does not
# restore them — the tool no longer exists under the old name, and they were
# never user-authored items.
LEGACY_PERMISSION_ALLOW = ["mcp__pi-tools-bridge__*"]

# Claude Code single-driver policy scalars owned by entwurf for the native
# meta-bridge install. These are not theming/personal hooks; they close background
# autonomy/suggestion surfaces so Claude Code behaves like the same single forged
# screwdriver that entwurf already enforces for ACP backends.
#
# COMPACTION IS NOT ONE OF THEM (#94). entwurf neither enables nor disables it on
# any rail, and the ACP side reached that state first: 0.5.0 really did carry a
# pi-side compaction surface in CODE (`session_before_compact` cancelling by
# default, `assertLegacyCompactionKnobUnset`, `smoke-compaction-policy`), the v2
# subtraction removed it (`378c682`, 2026-06-16), and `623a4ea` (06-23) then
# removed the documentation that had outlived the code by a week. As of #94 the
# native rail stops owning `autoCompactEnabled` / `env.DISABLE_AUTOCOMPACT` too.
# Backend-native context management is allowed; we add no guard and only measure.
# Both keys live in RETIRED_SETTINGS_SCALARS below.
#
# NEITHER IS `showTurnDuration`. It reports how long a turn took, which is
# OPERATOR INFORMATION — it opens no background autonomy surface and drives no
# single-driver behaviour, so the policy reason the rest of this list stands on
# never applied to it. GLG's ruling: the operator owns that scalar and entwurf
# must not force it to false. It joins RETIRED_SETTINGS_SCALARS below.
MANAGED_SETTINGS_SCALARS: list[tuple[str, list[str], Any]] = [
    ("cleanupPeriodDays", ["cleanupPeriodDays"], 365),
    ("promptSuggestionEnabled", ["promptSuggestionEnabled"], False),
    ("awaySummaryEnabled", ["awaySummaryEnabled"], False),
    ("autoMemoryEnabled", ["autoMemoryEnabled"], False),
    ("verbose", ["verbose"], False),
    ("terminalProgressBarEnabled", ["terminalProgressBarEnabled"], False),
    ("useAutoModeDuringPlan", ["useAutoModeDuringPlan"], False),
    ("enableWorkflows", ["enableWorkflows"], False),
    ("workflowKeywordTriggerEnabled", ["workflowKeywordTriggerEnabled"], False),
]

# Keys entwurf used to own but now returns to the operator. An old install-state
# entry is the only authority to undo our prior write; a bare matching value is
# not provenance and is never changed. apply() consumes each proven old entry
# exactly once, then uninstall can no longer restore over the operator's choice.
RETIRED_SETTINGS_SCALARS: list[tuple[str, list[str], Any]] = [
    ("skipDangerousModePermissionPrompt", ["skipDangerousModePermissionPrompt"], True),
    # #94 — compaction returns to the operator. RETIRED, never deleted outright:
    # a deleted entry would be ORPHANED in an existing install-state, and
    # uninstall() walks every ledger entry through restore_entry(), so it would
    # put the suppression back over an operator who had since enabled compaction.
    # Only this list's relinquish path pops the entry so uninstall can no longer
    # reach it.
    ("env.DISABLE_AUTOCOMPACT", ["env", "DISABLE_AUTOCOMPACT"], "1"),
    ("autoCompactEnabled", ["autoCompactEnabled"], False),
    # `showTurnDuration` returns to the operator for the same structural reason
    # and by the same one-shot path. It is retired rather than deleted because an
    # existing install-state ALREADY carries its entry — measured on the source
    # host 2026-09-23: `~/.claude/entwurf.install-state.json` records
    # `original {existed: true, value: false}` while live settings say `true`,
    # i.e. the operator turned it on after our install. Deleting the constant
    # would orphan that entry, and uninstall() walks every ledger entry through
    # restore_entry(), so it would write `false` back over the operator's own
    # choice. relinquish_retired_scalar() is what makes the inverse honest: the
    # live `true` is not what we last managed, so it is left untouched and the
    # entry is consumed, after which no code path can reach that key again.
    ("showTurnDuration", ["showTurnDuration"], False),
]

_managed_scalar_names = {name for name, _path, _desired in MANAGED_SETTINGS_SCALARS}
_retired_scalar_names = {name for name, _path, _last in RETIRED_SETTINGS_SCALARS}
if overlap := _managed_scalar_names & _retired_scalar_names:
    raise RuntimeError(f"settings scalar cannot be both managed and retired: {sorted(overlap)}")
if overlap := set(PERMISSION_DENY) & set(RETIRED_PERMISSION_DENY):
    raise RuntimeError(f"permissions.deny item cannot be both managed and retired: {sorted(overlap)}")


class StateError(RuntimeError):
    pass


def die(msg: str) -> None:
    raise StateError(msg)


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def claude_config_dir() -> Path:
    raw = os.environ.get("CLAUDE_CONFIG_DIR")
    return Path(raw).expanduser().resolve() if raw else (Path.home() / ".claude")


def settings_path() -> Path:
    return claude_config_dir() / "settings.json"


def state_path() -> Path:
    return claude_config_dir() / "entwurf.install-state.json"


def claude_root_config_path() -> Path:
    # Claude Code user-scope MCP is stored in ~/.claude.json (not in
    # ~/.claude/settings.json). In tests HOME is isolated, so this remains safe.
    return Path.home() / ".claude.json"


def read_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return copy.deepcopy(default)
    try:
        with path.open("r", encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError as exc:
        die(f"{path} is not valid JSON: {exc}")


def write_json(path: Path, value: Any, mode: int | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.tmp-{os.getpid()}")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False, indent=2)
        f.write("\n")
    if mode is not None:
        os.chmod(tmp, mode)
    tmp.replace(path)


def load_state(required: bool) -> dict[str, Any] | None:
    path = state_path()
    if not path.exists():
        if required:
            die(f"install state missing: {path}. Honest uninstall/check requires the state file.")
        return None
    state = read_json(path, {})
    if not isinstance(state, dict) or state.get("schemaVersion") != STATE_VERSION or state.get("owner") != OWNER:
        die(f"invalid install state schema: {path}")
    return state


def init_state(repo: Path, asm: Path) -> dict[str, Any]:
    return {
        "schemaVersion": STATE_VERSION,
        "owner": OWNER,
        "createdAt": iso_now(),
        "updatedAt": iso_now(),
        "repo": str(repo.resolve()),
        "assembledMarketplacePath": str(asm.resolve()),
        "files": {
            "settings": {"path": str(settings_path()), "keys": {}},
            "claudeRoot": {"path": str(claude_root_config_path()), "keys": {}},
        },
    }


def ensure_object(parent: dict[str, Any], key: str, label: str) -> dict[str, Any]:
    value = parent.get(key)
    if value is None:
        value = {}
        parent[key] = value
    if not isinstance(value, dict):
        die(f"{label} must be an object before entwurf can manage a child key")
    return value


def get_nested(obj: dict[str, Any], path: list[str]) -> tuple[bool, Any]:
    cur: Any = obj
    for key in path[:-1]:
        if not isinstance(cur, dict) or key not in cur:
            return False, None
        cur = cur[key]
    if not isinstance(cur, dict) or path[-1] not in cur:
        return False, None
    return True, cur[path[-1]]


def set_nested(obj: dict[str, Any], path: list[str], value: Any) -> None:
    cur = obj
    for key in path[:-1]:
        cur = ensure_object(cur, key, ".".join(path[:-1]))
    cur[path[-1]] = value


def delete_nested(obj: dict[str, Any], path: list[str]) -> None:
    cur: Any = obj
    parents: list[tuple[dict[str, Any], str]] = []
    for key in path[:-1]:
        if not isinstance(cur, dict) or key not in cur:
            return
        parents.append((cur, key))
        cur = cur[key]
    if isinstance(cur, dict):
        cur.pop(path[-1], None)
    # Prune empty objects created only for our key path. Stop before deleting the
    # root document.
    for parent, key in reversed(parents):
        child = parent.get(key)
        if isinstance(child, dict) and not child:
            parent.pop(key, None)
        else:
            break


def snapshot_value(
    state: dict[str, Any],
    file_key: str,
    name: str,
    obj: dict[str, Any],
    path: list[str],
    kind: str,
    legacy_absent_if_equal: Any = None,
) -> None:
    keys = state["files"][file_key]["keys"]
    if name in keys:
        return
    existed, value = get_nested(obj, path)
    # Phase-2 migration path: GLG's machine already had the Phase-0/1 tribal
    # installer live before the state file existed. If an exact entwurf
    # managed value is present with no state, treating it as "original" would make
    # uninstall restore the legacy install instead of removing it. Exact-match
    # migration is limited to pi-owned identity keys (plugin/marketplace/MCP), not
    # user-like policy keys such as permissions/env.
    if existed and legacy_absent_if_equal is not None and value == legacy_absent_if_equal:
        existed = False
        value = None
    keys[name] = {"kind": kind, "path": path, "original": {"existed": existed, "value": copy.deepcopy(value)}}


def array_items_entry(entry: Any, name: str, path: list[str]) -> dict[str, Any]:
    """The ledger row for a managed array, or a refusal. Its `added` list is what lets us
    delete items, so a damaged row stops here before anything normalises it into proof."""
    if (
        not isinstance(entry, dict)
        or entry.get("kind") != "array-items"
        or entry.get("path") != path
        or type(entry.get("originalExisted")) is not bool
        or not isinstance(entry.get("added"), list)
        or not all(isinstance(item, str) for item in entry["added"])
    ):
        die(f"array state entry {name} is malformed; refusing to use it as ownership evidence")
    return entry


def snapshot_array_items(
    state: dict[str, Any], file_key: str, name: str, obj: dict[str, Any], path: list[str], desired: list[str]
) -> None:
    keys = state["files"][file_key]["keys"]
    existed, value = get_nested(obj, path)
    if existed and not isinstance(value, list):
        die(f"{'.'.join(path)} exists but is not an array; refusing to merge managed permission items")
    current = value if isinstance(value, list) else []
    if name in keys:
        # Preserve the first-install additions, but if the managed baseline grew
        # since then, add only the truly new managed entries.
        entry = array_items_entry(keys[name], name, path)
        added = list(entry["added"])
        original_values = set(current) - set(added)
        for item in desired:
            if item not in original_values and item not in added:
                added.append(item)
        entry["added"] = added
        return
    added = [item for item in desired if item not in current]
    keys[name] = {"kind": "array-items", "path": path, "originalExisted": existed, "added": added}


def desired_marketplace(asm: Path) -> dict[str, Any]:
    return {"source": {"source": "directory", "path": str(asm.resolve())}}


def is_installed_package(repo: Path) -> bool:
    # An installed (npm / pnpm) layout always ends in node_modules/@junghanacs/entwurf
    # (pnpm global nests it under .pnpm/<hash>/node_modules/@junghanacs/entwurf). A dev
    # clone never lives under node_modules/@junghanacs/entwurf, so the trailing three
    # path components cleanly distinguish the two WITHOUT a PATH lookup (`command -v
    # entwurf-bridge` could resolve a stale GLOBAL bin from a clone host and is wrong here).
    parts = repo.resolve().parts
    return parts[-3:] == ("node_modules", "@junghanacs", "entwurf")


# #116 M3-b2 — the explicit plugin mode. A Herdr plugin activates on a host where nothing entwurf is
# on PATH, so the bare bin shim cannot resolve. In that mode the commands are DERIVED from the
# certified stable active runtime root: the caller passes the root, these helpers append the fixed
# suffixes, and nothing accepts an arbitrary command. The default installed branch below is
# untouched — mode is an explicit input, never a path heuristic, because a stable-runtime install
# lives at `.../active/node_modules/@junghanacs/entwurf` and already satisfies every layout test.
PLUGIN_RUNTIME: Path | None = None


def stable_active_root() -> Path:
    """The ONE runtime address, derived from this process's XDG/HOME exactly as the runtime owner
    derives it (`scripts/herdr-runtime.mjs` resolveRuntimeLayout). A gate pins the two equal."""
    data_home = os.environ.get("XDG_DATA_HOME") or os.path.join(os.path.expanduser("~"), ".local", "share")
    return Path(data_home) / "entwurf" / "herdr-plugin" / "runtime" / "active"


def set_plugin_runtime(root: Path | None) -> None:
    global PLUGIN_RUNTIME
    if root is None:
        PLUGIN_RUNTIME = None
        return
    if not root.is_absolute():
        die(f"--plugin-runtime must be an ABSOLUTE stable runtime root, got {root}")
    normalised = Path(os.path.normpath(str(root)))
    # Named, not chosen: the caller may say which root, and it is accepted only when it IS this
    # host's stable one. Any absolute directory would let a mode flag point Claude's MCP command at
    # an executable of the caller's choosing.
    expected = stable_active_root()
    if normalised != expected:
        die(f"--plugin-runtime must be this host's stable runtime root {expected}, got {normalised}")
    PLUGIN_RUNTIME = normalised


def plugin_bin(name: str) -> str:
    assert PLUGIN_RUNTIME is not None
    return str(PLUGIN_RUNTIME / "node_modules" / ".bin" / name)


def desired_mcp(repo: Path) -> dict[str, Any]:
    env = {
        # #50 C4: anonymous sends are refused by the BRIDGE DEFAULT now — the
        # installer no longer sets ENTWURF_BRIDGE_REQUIRE_META_SENDER (retired,
        # unread; a stale copy in an old install env is inert). The SessionStart
        # hook writes the sender marker (parent-pid keyed), so a normally-opened
        # session always has an authoritative garden-id sender.
        "ENTWURF_BRIDGE_EXTERNAL_AGENT_ID": "external-mcp/claude-code",
    }
    if PLUGIN_RUNTIME is not None:
        return {"type": "stdio", "command": plugin_bin("entwurf-bridge"), "args": [], "env": env}
    if is_installed_package(repo):
        # Installed package: wire the STABLE `entwurf-bridge` bin shim that npm/pnpm
        # place on PATH. Baking repo/mcp/entwurf-bridge/start.sh would embed the pnpm
        # store path (.pnpm/@junghanacs+entwurf@<ver>_<peer-hash>/...), which moves
        # on any peer/version change and leaves a dead MCP command. The bare bin name
        # tracks whatever version is currently installed — the right behaviour for a
        # managed install host. start.sh's own position-based dual-mode then runs the
        # dist boot under node_modules. (0.12.2 fix; 0.12.1 shipped only the clone path.)
        return {"type": "stdio", "command": "entwurf-bridge", "args": [], "env": env}
    # Dev clone: pin to THIS clone's launcher (an absolute resolved path), never the
    # global bin, so a clone host stays bound to its own source tree.
    return {
        "type": "stdio",
        "command": "bash",
        "args": [str((repo / "mcp" / "entwurf-bridge" / "start.sh").resolve())],
        "env": env,
    }


def desired_statusline(repo: Path) -> dict[str, Any]:
    if PLUGIN_RUNTIME is not None:
        return {"type": "command", "command": plugin_bin("entwurf-statusline")}
    if is_installed_package(repo):
        # Installed package: mirror the MCP stable-bin pattern. The statusLine is
        # executed at render time, so a bare bin shim lets npm/pnpm update the
        # target on package upgrade without rewriting Claude settings. Dev clones
        # stay pinned to their checkout below.
        return {"type": "command", "command": "entwurf-statusline"}
    return {"type": "command", "command": str((repo / "scripts" / "meta-bridge-statusline.sh").resolve())}


def read_live_documents() -> tuple[dict[str, Any], dict[str, Any]]:
    settings = read_json(settings_path(), {})
    root = read_json(claude_root_config_path(), {})
    if not isinstance(settings, dict):
        die(f"{settings_path()} root must be a JSON object")
    if not isinstance(root, dict):
        die(f"{claude_root_config_path()} root must be a JSON object")
    return settings, root


def plan_snapshots(state: dict[str, Any], repo: Path, asm: Path, settings: dict[str, Any], root: dict[str, Any]) -> None:
    """Every snapshot decision `prepare` makes, in one place.

    #116 M3-b2 amendment. `preflight-install` runs this against DEEP COPIES so the forward promise
    is the real plan and not a JSON-object smoke test: a preflight that only checked the documents
    parse would go green and then let `prepare` die on an array-type mismatch it never looked at.
    """
    snapshot_value(
        state,
        "settings",
        f"enabledPlugins.{PLUGIN_REF}",
        settings,
        ["enabledPlugins", PLUGIN_REF],
        "map-entry",
        legacy_absent_if_equal=True,
    )
    snapshot_value(
        state,
        "settings",
        f"extraKnownMarketplaces.{MARKETPLACE}",
        settings,
        ["extraKnownMarketplaces", MARKETPLACE],
        "map-entry",
        legacy_absent_if_equal=desired_marketplace(asm),
    )
    snapshot_array_items(state, "settings", "permissions.allow", settings, ["permissions", "allow"], PERMISSION_ALLOW)
    snapshot_array_items(state, "settings", "permissions.deny", settings, ["permissions", "deny"], PERMISSION_DENY)
    for name, path_, _desired in MANAGED_SETTINGS_SCALARS:
        snapshot_value(state, "settings", name, settings, path_, "scalar")
    snapshot_value(
        state,
        "settings",
        "statusLine",
        settings,
        ["statusLine"],
        "map-entry",
        legacy_absent_if_equal=desired_statusline(repo),
    )
    snapshot_value(
        state,
        "claudeRoot",
        "mcpServers.entwurf-bridge",
        root,
        ["mcpServers", "entwurf-bridge"],
        "map-entry",
        legacy_absent_if_equal=desired_mcp(repo),
    )


def prepare(repo: Path, asm: Path) -> None:
    existing = load_state(required=False)
    state = existing if existing is not None else init_state(repo, asm)
    state["updatedAt"] = iso_now()
    state["repo"] = str(repo.resolve())
    state["assembledMarketplacePath"] = str(asm.resolve())
    settings, root = read_live_documents()
    plan_snapshots(state, repo, asm, settings, root)
    write_json(state_path(), state, mode=0o600)
    print(f"[meta-bridge-state] prepared {state_path()}")


def append_unique(current: list[Any], additions: list[str]) -> list[Any]:
    out = list(current)
    for item in additions:
        if item not in out:
            out.append(item)
    return out


def apply(repo: Path, asm: Path) -> None:
    state = load_state(required=True)
    assert state is not None
    settings = read_json(settings_path(), {})
    root = read_json(claude_root_config_path(), {})
    if not isinstance(settings, dict):
        die(f"{settings_path()} root must be a JSON object")
    if not isinstance(root, dict):
        die(f"{claude_root_config_path()} root must be a JSON object")

    for name, path_, last_managed_value in RETIRED_SETTINGS_SCALARS:
        relinquish_retired_scalar(state, settings, name, path_, last_managed_value)
    relinquish_retired_items(state, settings, "permissions.deny", ["permissions", "deny"], RETIRED_PERMISSION_DENY)

    set_nested(settings, ["enabledPlugins", PLUGIN_REF], True)
    set_nested(settings, ["extraKnownMarketplaces", MARKETPLACE], desired_marketplace(asm))
    for path_, desired in [(["permissions", "allow"], PERMISSION_ALLOW), (["permissions", "deny"], PERMISSION_DENY)]:
        existed, value = get_nested(settings, path_)
        if existed and not isinstance(value, list):
            die(f"{'.'.join(path_)} exists but is not an array; refusing to merge managed permission items")
        merged = append_unique(value if isinstance(value, list) else [], desired)
        if path_ == ["permissions", "allow"]:
            merged = [item for item in merged if item not in LEGACY_PERMISSION_ALLOW]
        set_nested(settings, path_, merged)
    for _name, path_, desired in MANAGED_SETTINGS_SCALARS:
        set_nested(settings, path_, desired)
    set_nested(settings, ["statusLine"], desired_statusline(repo))
    set_nested(root, ["mcpServers", "entwurf-bridge"], desired_mcp(repo))

    state["updatedAt"] = iso_now()
    state["repo"] = str(repo.resolve())
    state["assembledMarketplacePath"] = str(asm.resolve())
    write_json(settings_path(), settings)
    write_json(claude_root_config_path(), root)
    write_json(state_path(), state, mode=0o600)
    print("[meta-bridge-state] applied managed keyset (settings.json + user MCP)")


def certify_entry(obj: dict[str, Any], entry: dict[str, Any], where: str = "state entry") -> str:
    """Prove this entry COULD be restored, and write nothing.

    #116 M3-b2 amendment. This is the read-only twin of `restore_entry`, and it exists as one
    function rather than two because the first cut of the uninstall preflight re-implemented the
    checks and knew only ONE of the three entry shapes: it demanded `original` on every entry, while
    `snapshot_array_items` writes `{originalExisted, added}`. Every real Claude activation therefore
    failed its own preflight. A preflight that re-derives the restore rules will drift from them
    again the next time a kind is added — so `restore_entry` calls THIS, and so does the preflight.
    """
    path = entry.get("path")
    if not isinstance(path, list) or not all(isinstance(p, str) for p in path):
        die(f"{where}: bad state entry path")
    kind = entry.get("kind")
    if kind in ("map-entry", "scalar"):
        original = entry.get("original")
        if not isinstance(original, dict) or "existed" not in original:
            die(f"{where}: bad scalar/map original in state")
        return kind
    if kind == "array-items":
        if "originalExisted" not in entry:
            die(f"{where}: array-items entry records no originalExisted")
        if not isinstance(entry.get("added", []), list):
            die(f"{where}: bad array added list in state")
        existed, value = get_nested(obj, path)
        if existed and not isinstance(value, list):
            die(f"{where}: {'.'.join(path)} exists but is not an array; restoration is not applicable")
        return kind
    die(f"{where}: unknown state entry kind {kind!r}")
    raise AssertionError("unreachable")


def restore_entry(obj: dict[str, Any], entry: dict[str, Any]) -> None:
    certify_entry(obj, entry)
    path = entry.get("path")
    kind = entry.get("kind")
    if kind in ("map-entry", "scalar"):
        original = entry.get("original")
        if not isinstance(original, dict):
            die("bad scalar/map original in state")
        if original.get("existed"):
            set_nested(obj, path, copy.deepcopy(original.get("value")))
        else:
            delete_nested(obj, path)
        return
    if kind == "array-items":
        existed, value = get_nested(obj, path)
        if existed and not isinstance(value, list):
            die(f"{'.'.join(path)} exists but is not an array; refusing to uninstall managed permission items")
        added = entry.get("added", [])
        if not isinstance(added, list):
            die("bad array added list in state")
        current = value if isinstance(value, list) else []
        remaining = [item for item in current if item not in added]
        if remaining or entry.get("originalExisted"):
            set_nested(obj, path, remaining)
        else:
            delete_nested(obj, path)
        return
    die(f"unknown state entry kind: {kind}")


def settings_state_keys(state: dict[str, Any]) -> dict[str, Any]:
    """The settings key ledger, or a loud failure.

    `load_state` validates only the envelope (schemaVersion/owner), so a consumer
    that indexes straight into files.settings.keys turns a corrupt state file into
    a bare KeyError traceback instead of an operator diagnostic. Ownership
    decisions read this ledger, so an unreadable one must stop before any write.
    """
    files = state.get("files")
    entry = files.get("settings") if isinstance(files, dict) else None
    keys = entry.get("keys") if isinstance(entry, dict) else None
    if not isinstance(keys, dict):
        die(f"install state {state_path()} has no files.settings.keys ledger; re-run install-meta-bridge")
    return keys


def relinquish_retired_scalar(
    state: dict[str, Any], settings: dict[str, Any], name: str, path: list[str], last_managed_value: Any
) -> None:
    """Return one formerly managed scalar to operator ownership.

    Only a preserved install-state entry proves entwurf wrote this path. If the
    current value still has the exact JSON scalar type+value we last managed,
    restore the snapshot. A changed or absent current value is already the
    operator's and stays untouched. Malformed provenance fails before any file
    write; silently discarding it would make a still-dangerous value look clean.
    """
    keys = settings_state_keys(state)
    entry = keys.get(name)
    if entry is None:
        return
    if not isinstance(entry, dict) or entry.get("kind") != "scalar" or entry.get("path") != path:
        die(f"retired scalar state entry {name} is malformed; refusing to discard ownership evidence")
    original = entry.get("original")
    if (
        not isinstance(original, dict)
        or set(original) != {"existed", "value"}
        or type(original.get("existed")) is not bool
    ):
        die(f"retired scalar state entry {name} has malformed original; refusing to guess")

    existed, value = get_nested(settings, path)
    if existed and type(value) is type(last_managed_value) and value == last_managed_value:
        restore_entry(settings, entry)
    keys.pop(name)


def owned_retired_items(state: dict[str, Any], name: str, path: list[str], retired: list[str]) -> list[str]:
    """The retired array items our ledger still says entwurf added."""
    keys = settings_state_keys(state)
    if name not in keys:
        return []
    entry = array_items_entry(keys[name], name, path)
    return [item for item in retired if item in entry["added"]]


def relinquish_retired_items(
    state: dict[str, Any], settings: dict[str, Any], name: str, path: list[str], retired: list[str]
) -> None:
    """Take back the retired array items entwurf added, and forget them.

    The ledger's `added` list is the only proof that an item is ours; a bare match in
    the live array is the operator's and is left alone.
    """
    owned = owned_retired_items(state, name, path, retired)
    if not owned:
        return
    existed, value = get_nested(settings, path)
    if existed and not isinstance(value, list):
        die(f"{'.'.join(path)} exists but is not an array; refusing to remove managed permission items")
    if existed:
        set_nested(settings, path, [item for item in value if item not in owned])
    entry = settings_state_keys(state)[name]
    entry["added"] = [item for item in entry["added"] if item not in owned]


def preflight_uninstall() -> None:
    """Prove the ENTIRE restoration plan is applicable, writing nothing.

    #116 M3-b2. This used to be `load_state(required=True)` and a print — it proved the ledger
    existed and nothing else. An aggregate deactivate that calls it and then claims "every inverse
    was preflighted" would be asserting a check that had not run, and a teardown that starts
    mutating on that promise is how a Claude failure strands a Pi half. Every entry is certified
    through the SAME function `restore_entry` uses, so the two cannot drift.
    """
    state = load_state(required=True)
    assert state is not None
    owner = state.get("owner")
    if owner != OWNER:
        die(f"{state_path()} is not ours: owner={owner!r} (expected {OWNER!r})")
    settings, root = read_live_documents()
    certified = 0
    for path_key, doc in (("settings", settings), ("claudeRoot", root)):
        entries = state.get("files", {}).get(path_key, {}).get("keys", {})
        if not isinstance(entries, dict):
            die(f"{state_path()} has no {path_key} key map")
        for name, entry in entries.items():
            if not isinstance(entry, dict):
                die(f"{state_path()} {path_key} entry {name!r} is not a record")
            certify_entry(doc, entry, f"{path_key} entry {name!r}")
            certified += 1
    certify_assembled_path(state.get("assembledMarketplacePath"))
    print(
        f"[meta-bridge-state] uninstall preflight ok ({state_path()}): owner={owner}, "
        f"settings+claudeRoot parse, {certified} restore entries applicable, "
        f"assembled={state.get('assembledMarketplacePath')}"
    )


def certify_assembled_path(recorded: Any) -> None:
    """The recorded marketplace path is an address the inverse acts on, so its SHAPE is checked."""
    if not isinstance(recorded, str) or not recorded:
        die(f"{state_path()} records no assembledMarketplacePath")
    if not os.path.isabs(recorded):
        die(f"{state_path()} assembledMarketplacePath is not absolute: {recorded}")
    if not recorded.endswith(ASSEMBLED_SUFFIX):
        die(f"{state_path()} assembledMarketplacePath does not end in {ASSEMBLED_SUFFIX}: {recorded}")


def preflight_install(repo: Path, asm: Path) -> None:
    """The forward half of the same promise: run the REAL plan on copies, write nothing.

    An aggregate activation has to be able to say "nothing will fail once I start" before it starts.
    A preflight that only checked the documents parse would go green and then let `prepare` die on
    an array-type mismatch it never looked at, so this walks `plan_snapshots` — the very function
    `prepare` calls — against deep copies and certifies every entry it produces.
    """
    settings, root = read_live_documents()
    existing = load_state(required=False)
    state = copy.deepcopy(existing) if existing is not None else init_state(repo, asm)
    plan_snapshots(state, repo, asm, copy.deepcopy(settings), copy.deepcopy(root))
    planned = 0
    for path_key, doc in (("settings", settings), ("claudeRoot", root)):
        for name, entry in state["files"][path_key]["keys"].items():
            certify_entry(doc, entry, f"planned {path_key} entry {name!r}")
            planned += 1
    certify_assembled_path(str(asm.resolve()))
    mode = "plugin-runtime" if PLUGIN_RUNTIME is not None else ("installed" if is_installed_package(repo) else "clone")
    print(
        f"[meta-bridge-state] install preflight ok (mode={mode}, {planned} planned entries certified, "
        f"mcp={desired_mcp(repo)['command']}, statusline={desired_statusline(repo)['command']}, asm={asm})"
    )


def uninstall() -> None:
    state = load_state(required=True)
    assert state is not None
    settings = read_json(settings_path(), {})
    root = read_json(claude_root_config_path(), {})
    if not isinstance(settings, dict):
        die(f"{settings_path()} root must be a JSON object")
    if not isinstance(root, dict):
        die(f"{claude_root_config_path()} root must be a JSON object")

    for entry in state["files"]["settings"]["keys"].values():
        restore_entry(settings, entry)
    for entry in state["files"]["claudeRoot"]["keys"].values():
        restore_entry(root, entry)

    write_json(settings_path(), settings)
    write_json(claude_root_config_path(), root)
    state_path().unlink(missing_ok=True)
    print("[meta-bridge-state] restored managed keyset and removed install state")


def managed_keys() -> dict[str, Any]:
    """The SSOT of settings.json / ~/.claude.json keys entwurf OWNS.

    Derived from the same constants install/apply/check use, so there is one
    source of truth for "which keys are ours". Cross-repo consumers (the keyset
    overlap guard, agent-config's fragment) read THIS to know which keys they
    must NOT also set — the keyset-owner invariant ("each side sets only its own
    keys, never breaks the other's"). Paths are dotted; a parent path (e.g.
    `statusLine`) owns the whole subtree below it.
    """
    return {
        "owner": OWNER,
        "settings": {
            "scalar": [name for name, _path, _desired in MANAGED_SETTINGS_SCALARS],
            "array-items": ["permissions.allow", "permissions.deny"],
            "map-entry": [
                f"enabledPlugins.{PLUGIN_REF}",
                f"extraKnownMarketplaces.{MARKETPLACE}",
                "statusLine",
            ],
        },
        "claudeRoot": {
            "map-entry": ["mcpServers.entwurf-bridge"],
        },
    }


def check(repo: Path, asm: Path) -> None:
    state = load_state(required=True)
    assert state is not None
    settings = read_json(settings_path(), {})
    root = read_json(claude_root_config_path(), {})
    failures: list[str] = []
    if not isinstance(settings, dict):
        failures.append(f"{settings_path()} root is not an object")
        settings = {}
    if not isinstance(root, dict):
        failures.append(f"{claude_root_config_path()} root is not an object")
        root = {}

    # The marketplace source path in settings was written by apply() from the
    # RECORDED assembledMarketplacePath. Compare against that recorded value, not the
    # --asm passed here: a doctor/check run under a different XDG_DATA_HOME than
    # install must not false-FAIL a correctly-wired marketplace. Fall back to --asm
    # only if the recorded field is somehow absent.
    recorded_asm = state.get("assembledMarketplacePath")
    # Shape-validate the recorded path (basename included). Every state our code
    # writes carries this field (init_state/prepare/apply), so a missing/empty/
    # non-string value is itself corruption — NOT a reason to fall back to --asm and
    # PASS. And a malformed value that matches a same-malformed settings entry (both
    # hand-corrupted) would otherwise slip the comparison below and greenlight a
    # bogus marketplace source. This mirrors the uninstall.sh honest-inverse guard:
    # only the exact install suffix …/entwurf/meta-bridge/.assembled is valid.
    ASM_SUFFIX = "/entwurf/meta-bridge/.assembled"
    if not isinstance(recorded_asm, str) or not recorded_asm.endswith(ASM_SUFFIX):
        failures.append(
            f"install-state assembledMarketplacePath is missing/malformed ('{recorded_asm}'); "
            f"must end in {ASM_SUFFIX} — repair state or re-run install-meta-bridge"
        )
    marketplace_expected = (
        {"source": {"source": "directory", "path": recorded_asm}}
        if recorded_asm
        else desired_marketplace(asm)
    )
    state_settings_keys = settings_state_keys(state)
    if owned := owned_retired_items(state, "permissions.deny", ["permissions", "deny"], RETIRED_PERMISSION_DENY):
        failures.append(
            f"install-state still owns retired permissions.deny item(s) {', '.join(owned)}; "
            "re-run install-meta-bridge to relinquish them"
        )
    for name, path_, last_managed_value in RETIRED_SETTINGS_SCALARS:
        if name in state_settings_keys:
            failures.append(f"install-state still owns retired scalar {name}; re-run install-meta-bridge to relinquish it")
            continue
        existed, value = get_nested(settings, path_)
        if existed and type(value) is type(last_managed_value) and value == last_managed_value:
            print(
                f"NOTE: settings {name}={json.dumps(last_managed_value)} is operator-owned; "
                f"entwurf no longer sets or restores this value. It still carries the value "
                f"entwurf last managed, which is not drift and is not a defect — a retired "
                f"key has no desired value to drift from."
            )

    checks = [
        (["enabledPlugins", PLUGIN_REF], True, "enabled plugin"),
        (["extraKnownMarketplaces", MARKETPLACE], marketplace_expected, "known marketplace"),
        (["statusLine"], desired_statusline(repo), "statusLine"),
    ] + [(path_, desired, name) for name, path_, desired in MANAGED_SETTINGS_SCALARS]
    for path_, expected, label in checks:
        existed, value = get_nested(settings, path_)
        if not existed or value != expected:
            failures.append(f"settings {label} missing/drifted at {'.'.join(path_)}")
    for path_, desired, label in [(["permissions", "allow"], PERMISSION_ALLOW, "allow"), (["permissions", "deny"], PERMISSION_DENY, "deny")]:
        existed, value = get_nested(settings, path_)
        if not existed or not isinstance(value, list):
            failures.append(f"settings permissions.{label} missing/not array")
        else:
            missing = [item for item in desired if item not in value]
            if missing:
                failures.append(f"settings permissions.{label} missing managed item(s): {', '.join(missing)}")
            if path_ == ["permissions", "allow"]:
                legacy = [item for item in LEGACY_PERMISSION_ALLOW if item in value]
                if legacy:
                    failures.append(f"settings permissions.allow carries pruned legacy item(s): {', '.join(legacy)} (re-inject — re-run install-meta-bridge to prune)")
    existed, value = get_nested(root, ["mcpServers", "entwurf-bridge"])
    if not existed or value != desired_mcp(repo):
        failures.append("user MCP entwurf-bridge missing/drifted in ~/.claude.json")

    if failures:
        for f in failures:
            print(f"FAIL: {f}", file=sys.stderr)
        raise SystemExit(1)
    print(f"[meta-bridge-state] check ok ({state_path()})")


def main() -> int:
    parser = argparse.ArgumentParser(description="entwurf meta-bridge state manager")
    parser.add_argument(
        "command",
        choices=[
            "prepare",
            "apply",
            "preflight-install",
            "preflight-uninstall",
            "uninstall",
            "assembled-path",
            "check",
            "managed-keys",
            "desired-mcp",
            "desired-statusline",
        ],
    )
    parser.add_argument("--repo", default=Path(__file__).resolve().parents[1], type=Path)
    parser.add_argument("--asm", default=None, type=Path)
    parser.add_argument("--plugin-runtime", default=None, type=Path)
    args = parser.parse_args()
    repo = args.repo.resolve()
    # The live artifact always lives under the XDG data dir — dev clone and
    # installed package alike (mirror meta-bridge-install.sh's ASM resolution).
    # install/doctor pass --asm explicitly; this default is the same XDG path so a
    # bare invocation never falls back to a repo-internal marketplace source.
    xdg_data = Path(os.environ.get("XDG_DATA_HOME") or (Path.home() / ".local" / "share"))
    default_asm = xdg_data / "entwurf" / "meta-bridge" / ".assembled"
    asm = (args.asm or default_asm).resolve()
    try:
        set_plugin_runtime(args.plugin_runtime)
        if args.command == "prepare":
            prepare(repo, asm)
        elif args.command == "apply":
            apply(repo, asm)
        elif args.command == "preflight-install":
            preflight_install(repo, asm)
        elif args.command == "preflight-uninstall":
            preflight_uninstall()
        elif args.command == "uninstall":
            uninstall()
        elif args.command == "assembled-path":
            # Print the RECORDED assembled marketplace path so the honest inverse
            # (uninstall) removes exactly what install created — not a path
            # recomputed from a possibly-changed XDG_DATA_HOME. Requires state.
            state = load_state(required=True)
            assert state is not None  # load_state(required=True) dies otherwise
            print(state.get("assembledMarketplacePath", ""))
        elif args.command == "check":
            check(repo, asm)
        elif args.command == "managed-keys":
            print(json.dumps(managed_keys(), indent=2))
        elif args.command == "desired-mcp":
            # Debug/guard surface: print the user-scope MCP entry desired_mcp() would
            # write for --repo. Lets a deterministic guard assert the installed-vs-clone
            # dual-mode without spinning up a real `claude` CLI. --repo need not exist.
            print(json.dumps(desired_mcp(repo), indent=2))
        elif args.command == "desired-statusline":
            # Same guard surface for the statusLine dual-mode: dev clones pin the
            # checkout path; installed packages use the stable bin shim.
            print(json.dumps(desired_statusline(repo), indent=2))
    except StateError as exc:
        print(f"meta-bridge-state: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
