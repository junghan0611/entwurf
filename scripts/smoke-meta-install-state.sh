#!/usr/bin/env bash
# smoke-meta-install-state — deterministic Phase-2 gate for stateful install /
# uninstall / doctor hardening. Offline: no real claude CLI, no user config.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
export REPO
export PYTHONDONTWRITEBYTECODE=1
STATE="$REPO/scripts/meta-bridge-state.py"
STORE_DOCTOR="$REPO/scripts/meta-bridge-store-doctor.ts"
# shellcheck source=scripts/meta-bridge-hook-log.sh
source "$REPO/scripts/meta-bridge-hook-log.sh"

command -v python3 >/dev/null || { echo "FAIL: python3 not on PATH"; exit 1; }
command -v node >/dev/null || { echo "FAIL: node not on PATH"; exit 1; }

fail=0
ok()  { echo "  ok    $*"; }
bad() { echo "  FAIL  $*"; fail=1; }

TMP="$(mktemp -d -t psa-meta-install-state.XXXXXX)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

# ⓪ 설치 경계 봉쇄 (2026-07-03 `?` 사건의 구조적 소멸): source origin(repo/npm)과
# live artifact(XDG)를 분리한다. dev clone과 installed 소비자는 같은 user-scope
# install이고, 둘 다 marketplace source를 XDG data dir에 조립한다 — 절대 checkout
# 내부가 아니다. 이 smoke의 어떤 단계도 repo 안에 live source를 만들지 않음을
# top/bottom fingerprint로 감싸 증명하고, 아래 fake-install로 "install → XDG"를 직접 건다.
# present/absent만 보면 present→present 덮어쓰기를 놓치므로 내용 해시까지 비교한다.
asm_fingerprint() {
  if [ -e "$REPO/pi/meta-bridge/.assembled" ]; then (cd "$REPO/pi/meta-bridge/.assembled" && find . -type f -exec sha256sum {} + 2>/dev/null | sort); else echo ABSENT; fi
}
REPO_ASM_FP_START="$(asm_fingerprint)"

# 실제 meta-bridge-install.sh를 격리된 HOME + XDG_DATA_HOME + fake claude로 돌려
# live marketplace source가 XDG 아래에 조립되고 `plugin marketplace add`가 그 XDG
# 경로를 받는지 직접 증명한다(오프라인: 실제 claude 없음).
INS_HOME="$TMP/ins-home"; INS_XDG="$TMP/ins-xdg"; INS_BIN="$TMP/ins-bin"
mkdir -p "$INS_HOME/.claude" "$INS_BIN"
echo '{}' > "$INS_HOME/.claude/settings.json"
echo '{}' > "$INS_HOME/.claude.json"
INS_LOG="$TMP/ins-claude.log"
cat > "$INS_BIN/claude" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FAKE_CLAUDE_LOG"
case "$1${2:+ $2}" in
  "--version")   echo "2.1.306 (Claude Code)" ;;
  "plugin list") printf '%s\n' "entwurf-meta-receive@meta-bridge-local" "  Status: enabled" ;;
  "mcp get")     printf '%s\n' "Scope: User config" "Status: Connected" ;;
  *) : ;;
esac
exit 0
SH
chmod +x "$INS_BIN/claude"
if env HOME="$INS_HOME" CLAUDE_CONFIG_DIR="$INS_HOME/.claude" XDG_DATA_HOME="$INS_XDG" \
       FAKE_CLAUDE_LOG="$INS_LOG" PATH="$INS_BIN:$PATH" \
       bash "$REPO/scripts/meta-bridge-install.sh" >/dev/null 2>&1; then
  if [ -e "$INS_XDG/entwurf/meta-bridge/.assembled/entwurf-meta-receive" ]; then ok "dev install assembles the live marketplace source under XDG (not the checkout)"; else bad "dev install did not assemble under XDG_DATA_HOME"; fi
  MKT_ADD="$(grep '^plugin marketplace add ' "$INS_LOG" | head -1 || true)"
  if printf '%s' "$MKT_ADD" | grep -Fq "$INS_XDG/entwurf/meta-bridge/.assembled"; then ok "claude plugin marketplace add received the XDG artifact path"; else bad "marketplace add did not point at XDG: $MKT_ADD"; fi
else
  bad "real install-meta-bridge failed under isolated HOME/XDG/fake-claude:"$'\n'"$(cat "$INS_LOG" 2>/dev/null)"
fi

# ── Claude CLI probe honesty: rc AND content, with no pipe ──────────────────
# The post-install USER-scope MCP check used `claude mcp get … | grep -q …` under
# `set -o pipefail`. That is a race, not a test: grep exits at the first match and
# closes the pipe, the still-writing CLI dies of SIGPIPE, and pipefail reports the
# healthy host as broken. It surfaced as an INTERMITTENT install failure.
# The fixture makes it DETERMINISTIC: the fake CLI prints the matching line and then a
# tail larger than the 64 KiB pipe buffer, so the writer is guaranteed to still be
# writing when grep leaves. Both directions are pinned — the old shape must die on this
# fixture (else the fixture proves nothing), and the shipped installer must survive it.
PROBE_HOME="$TMP/probe-home"; PROBE_XDG="$TMP/probe-xdg"; PROBE_BIN="$TMP/probe-bin"
mkdir -p "$PROBE_HOME/.claude" "$PROBE_BIN"
echo '{}' > "$PROBE_HOME/.claude/settings.json"
echo '{}' > "$PROBE_HOME/.claude.json"
python3 - "$TMP/probe-tail" <<'PY'
from pathlib import Path
import sys
Path(sys.argv[1]).write_bytes(b"x" * (128 * 1024))  # > the usual 64 KiB pipe buffer
PY
cat > "$PROBE_BIN/claude" <<'SH'
#!/usr/bin/env bash
case "$1${2:+ $2}" in
  "mcp get")
    printf '%s\n' "Scope: User config" "Status: ✔ Connected"
    [ "${FAKE_MCP_RC:-0}" != 0 ] && exit "$FAKE_MCP_RC"
    # Give grep -q a scheduling window to consume the match and close the pipe
    # before the long tail starts. Without this, a fast host can buffer the whole
    # tail before grep exits, making the old broken probe spuriously green.
    sleep 0.05
    # Keep writing well past the pipe buffer: a reader that leaves early SIGPIPEs us.
    cat "$FAKE_MCP_TAIL"
    exit $? ;;
  "--version")   echo "2.1.306 (Claude Code)" ;;
  "plugin list") printf '%s\n' "entwurf-meta-receive@meta-bridge-local" "  Status: enabled" ;;
  *) : ;;
esac
exit 0
SH
chmod +x "$PROBE_BIN/claude"

set +e
( set -o pipefail; cd /tmp && env FAKE_MCP_TAIL="$TMP/probe-tail" PATH="$PROBE_BIN:$PATH" \
    claude mcp get entwurf-bridge 2>/dev/null | grep -q "Scope: User config" )
OLD_SHAPE_RC=$?
set -e
if [ "$OLD_SHAPE_RC" -ne 0 ]; then
  ok "fixture reproduces the defect deterministically: the old \`cli | grep -q\` shape exits $OLD_SHAPE_RC on a long-writing CLI"
else
  bad "fixture did NOT reproduce the SIGPIPE/pipefail defect — the regression below would prove nothing"
fi

if env HOME="$PROBE_HOME" CLAUDE_CONFIG_DIR="$PROBE_HOME/.claude" XDG_DATA_HOME="$PROBE_XDG" \
       FAKE_MCP_TAIL="$TMP/probe-tail" PATH="$PROBE_BIN:$PATH" \
       bash "$REPO/scripts/meta-bridge-install.sh" >"$TMP/probe-install.log" 2>&1; then
  ok "shipped installer survives a long-writing \`claude mcp get\` (no SIGPIPE false negative)"
else
  bad "installer still fails on a long-writing CLI probe:"$'\n'"$(tail -3 "$TMP/probe-install.log" | sed 's/^/        /')"
fi

# The opposite error: swallowing rc. A FAILING probe that still printed a plausible
# line must NOT be read as a verified install.
set +e
env HOME="$PROBE_HOME" CLAUDE_CONFIG_DIR="$PROBE_HOME/.claude" XDG_DATA_HOME="$PROBE_XDG" \
    FAKE_MCP_TAIL="$TMP/probe-tail" FAKE_MCP_RC=3 PATH="$PROBE_BIN:$PATH" \
    bash "$REPO/scripts/meta-bridge-install.sh" >"$TMP/probe-rc.log" 2>&1
PROBE_RC_CODE=$?
set -e
if [ "$PROBE_RC_CODE" -ne 0 ] && grep -q "failed (exit 3)" "$TMP/probe-rc.log"; then
  ok "installer refuses a FAILING mcp-get probe even when its output matches (rc is not discarded)"
else
  bad "installer accepted a nonzero mcp-get probe with matching output (exit $PROBE_RC_CODE):"$'\n'"$(tail -3 "$TMP/probe-rc.log" | sed 's/^/        /')"
fi

export HOME="$TMP/home"
# The wrapper-uninstall below removes ${XDG_DATA_HOME:-$HOME/.local/share}/entwurf/
# meta-bridge. Pin XDG_DATA_HOME into the sandbox too, so a developer who runs this
# smoke with XDG_DATA_HOME set in their shell can never have their real live
# artifact removed — the boundary that keeps check/smoke off global user wiring.
export XDG_DATA_HOME="$TMP/xdg"
export CLAUDE_CONFIG_DIR="$HOME/.claude"
mkdir -p "$CLAUDE_CONFIG_DIR"
# Canonical-suffix asm: production install ALWAYS records a path ending in
# …/entwurf/meta-bridge/.assembled, and state.py check now shape-validates that
# suffix — so the survival harness must use a realistic path, not a bare stub.
ASM="$TMP/asm-xdg/entwurf/meta-bridge/.assembled"
export ASM
mkdir -p "$ASM"

cat > "$CLAUDE_CONFIG_DIR/settings.json" <<'JSON'
{
  "cleanupPeriodDays": 30,
  "enabledPlugins": {
    "entwurf-meta-receive@meta-bridge-local": false,
    "keep@user": true
  },
  "permissions": {
    "allow": ["Read", "CustomUserTool", "mcp__pi-tools-bridge__*"],
    "deny": ["Agent"]
  },
  "env": {
    "DISABLE_AUTOCOMPACT": "0",
    "KEEP_ME": "yes"
  },
  "statusLine": {
    "type": "command",
    "command": "/old/user/statusline.sh"
  },
  "promptSuggestionEnabled": true,
  "skipDangerousModePermissionPrompt": false,
  "showTurnDuration": true
}
JSON
cat > "$HOME/.claude.json" <<'JSON'
{
  "mcpServers": {
    "entwurf-bridge": {
      "type": "stdio",
      "command": "old",
      "args": ["old-start.sh"]
    },
    "keep-server": {
      "type": "stdio",
      "command": "keep"
    }
  }
}
JSON

py() { python3 "$STATE" "$@" --repo "$REPO" --asm "$ASM"; }

# #71 retirement cells: drive the production leaf directly so JSON scalar type,
# malformed provenance and one-shot convergence cannot hide inside the larger
# install fixture below. Three cells carry [QK:] claims backed by exact-once
# mutants in scripts/mutants/meta-retire.json; each prints its token on the
# FAILURE line, because signatureOnFailureLine ignores any line starting with
# `ok`. Cells keep running after a failure so one planted defect reddens exactly
# its own claim instead of masking the ones behind it.
if python3 - "$STATE" <<'PY'
import copy, importlib.util, sys

spec = importlib.util.spec_from_file_location("meta_bridge_state", sys.argv[1])
assert spec and spec.loader
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
NAME = "skipDangerousModePermissionPrompt"
PATH = [NAME]
MISSING = object()

def entry(existed, value):
    return {"kind": "scalar", "path": PATH, "original": {"existed": existed, "value": value}}

def fixture(current=MISSING, old_entry=MISSING):
    settings = {} if current is MISSING else {NAME: current}
    keys = {} if old_entry is MISSING else {NAME: copy.deepcopy(old_entry)}
    state = {"files": {"settings": {"keys": keys}}}
    return state, settings

def run(current=MISSING, old_entry=MISSING):
    state, settings = fixture(current, old_entry)
    m.relinquish_retired_scalar(state, settings, NAME, PATH, True)
    return state, settings

failed = 0

def cell(sig, label, fn):
    global failed
    text = f"{sig} {label}".strip()
    try:
        fn()
    except Exception as exc:
        print(f"  FAIL  {text}: {exc!r}")
        failed = 1
        return
    print(f"  ok    {text}")

def compare_type_cells():
    assert NAME not in run(True, entry(False, None))[1]
    assert run(True, entry(True, False))[1][NAME] is False
    assert run(True, entry(True, True))[1][NAME] is True
    assert run(False, entry(True, False))[1][NAME] is False
    assert NAME not in run(MISSING, entry(True, False))[1]
    value = run(1, entry(True, False))[1][NAME]
    assert type(value) is int and value == 1

cell(
    "[QK:META-RETIRE-COMPARE-TYPE]",
    "only an exact bool true with proven provenance is restored; 1 is not true",
    compare_type_cells,
)

def malformed_cells():
    for bad_entry in [
        {"kind": "map-entry", "path": PATH, "original": {"existed": False, "value": None}},
        {"kind": "scalar", "path": PATH, "original": {"existed": "no", "value": None}},
    ]:
        state, settings = fixture(True, bad_entry)
        before = copy.deepcopy((state, settings))
        try:
            m.relinquish_retired_scalar(state, settings, NAME, PATH, True)
        except m.StateError:
            pass
        else:
            raise AssertionError("malformed retired provenance was accepted")
        assert (state, settings) == before

cell(
    "[QK:META-RETIRE-MALFORMED-SILENT]",
    "malformed provenance fails loud and mutates neither settings nor state",
    malformed_cells,
)

def fresh_cells():
    for current in [True, False, 1, MISSING]:
        state, settings = run(current)
        expected = {} if current is MISSING else {NAME: current}
        assert settings == expected and NAME not in state["files"]["settings"]["keys"]

cell(
    "[QK:META-RETIRE-FRESH-TOUCH]",
    "a provenance-less value is the operator's and is never touched",
    fresh_cells,
)

def one_shot_cells():
    state, settings = fixture(True, entry(True, False))
    m.relinquish_retired_scalar(state, settings, NAME, PATH, True)
    assert settings[NAME] is False and NAME not in state["files"]["settings"]["keys"]
    before = copy.deepcopy((state, settings))
    m.relinquish_retired_scalar(state, settings, NAME, PATH, True)
    assert (state, settings) == before

# Recommended, not claimed: one-shot convergence and the disjoint-set guard ride
# along as ordinary cells so the proof budget stays at the three claims above.
cell("", "relinquishment consumes the entry once, so a re-run cannot restore again", one_shot_cells)

def structural_cells():
    assert not m._managed_scalar_names & m._retired_scalar_names
    # settings_state_keys is the sole reader of the ownership ledger, and
    # load_state validates only the envelope. A corrupt files/settings/keys shape
    # must stop with an operator diagnostic BEFORE any write — never a bare
    # KeyError raised from inside apply(), and never a silent pass that would let
    # relinquishment reason about ownership it cannot actually read.
    for broken in [{}, {"files": {}}, {"files": {"settings": {}}}, {"files": {"settings": {"keys": []}}}]:
        settings = {NAME: True}
        before = copy.deepcopy((broken, settings))
        try:
            m.relinquish_retired_scalar(broken, settings, NAME, PATH, True)
        except m.StateError:
            pass
        else:
            raise AssertionError(f"corrupt state ledger accepted: {broken!r}")
        assert (broken, settings) == before

cell("", "retired/managed sets stay disjoint and a corrupt key ledger fails closed", structural_cells)

def compaction_cells():
    # #94 — the two compaction keys join the retired set. They exercise two axes
    # the skipDangerous cells above never touch: a NESTED path and a STRING
    # scalar. Both matter, because relinquish compares `type(value) is
    # type(last_managed_value)` and walks the path through get_nested.
    for name, path, last in [
        ("autoCompactEnabled", ["autoCompactEnabled"], False),
        ("env.DISABLE_AUTOCOMPACT", ["env", "DISABLE_AUTOCOMPACT"], "1"),
    ]:
        def build(current=MISSING, old=MISSING):
            settings = {}
            if current is not MISSING:
                node = settings
                for key in path[:-1]:
                    node = node.setdefault(key, {})
                node[path[-1]] = current
            keys = {} if old is MISSING else {name: copy.deepcopy(old)}
            return {"files": {"settings": {"keys": keys}}}, settings

        def led(existed, value):
            return {"kind": "scalar", "path": path, "original": {"existed": existed, "value": value}}

        def call(current=MISSING, old=MISSING):
            state, settings = build(current, old)
            m.relinquish_retired_scalar(state, settings, name, path, last)
            return state, settings

        # (a) still carrying what entwurf last managed, with provenance -> the
        #     pre-entwurf snapshot is restored, and the entry is consumed.
        state, settings = call(last, led(True, last))
        assert m.get_nested(settings, path) == (True, last), (name, settings)
        assert name not in state["files"]["settings"]["keys"], name
        # (a') the same, where the operator had NOTHING before entwurf: restoring
        #      the snapshot must DELETE the key rather than leave our value.
        state, settings = call(last, led(False, None))
        assert m.get_nested(settings, path)[0] is False, (name, settings)
        # (b) the operator has since changed it -> already theirs, untouched.
        other = True if last is False else "0"
        state, settings = call(other, led(True, last))
        assert m.get_nested(settings, path) == (True, other), (name, settings)
        assert name not in state["files"]["settings"]["keys"], name
        # (c) no ledger entry at all (fresh install) -> untouched, and a fresh
        #     install never creates one because the key is not managed any more.
        for current in [last, other, MISSING]:
            state, settings = call(current)
            expected = (False, None) if current is MISSING else (True, current)
            assert m.get_nested(settings, path) == expected, (name, current, settings)
        # Type strictness, where a lookalike EXISTS. For the bool axis that is `0`
        # (`0 == False` is True while `type(0) is not bool`) — NOT `1`, which is
        # simply unequal to False and would pass the cell without the type guard
        # ever being consulted. The string axis has no lookalike at all: no
        # non-str value equals `"1"`, so equality alone already refuses and there
        # is nothing for a type check to add. Asserted only where it can fail.
        if last is False:
            state, settings = call(0, led(True, last))
            assert m.get_nested(settings, path) == (True, 0), (name, settings)

cell(
    "",
    "#94 compaction keys relinquish across nested/string axes: restore, delete, operator-changed, fresh, type-strict",
    compaction_cells,
)

TURN_DURATION = "showTurnDuration"

def turn_duration_cells():
    # GLG's ruling: showTurnDuration reports how long a turn took. That is
    # operator INFORMATION, not a single-driver policy surface, so entwurf must
    # neither own it nor force it to false.
    #
    # The claim is measured against the two constants and the real leaf, never
    # quoted from a comment: a drift that puts the key back under management has
    # to redden HERE and not only at the drive level, because the drive level
    # runs one install shape while the constant governs every host.
    managed = m.managed_keys()["settings"]["scalar"]
    assert TURN_DURATION not in managed, managed
    assert TURN_DURATION not in m._managed_scalar_names
    assert TURN_DURATION in m._retired_scalar_names
    retired = {name: last for name, _path, last in m.RETIRED_SETTINGS_SCALARS}
    # The last managed value is the comparison relinquishment turns on. A wrong
    # one here would either skip a value we really wrote or overwrite one we
    # never did, so it is pinned by type as well as equality.
    assert retired[TURN_DURATION] is False, retired[TURN_DURATION]

    path = [TURN_DURATION]

    def call(current=MISSING, old=MISSING):
        settings = {} if current is MISSING else {TURN_DURATION: current}
        keys = {} if old is MISSING else {TURN_DURATION: copy.deepcopy(old)}
        state = {"files": {"settings": {"keys": keys}}}
        m.relinquish_retired_scalar(state, settings, TURN_DURATION, path, False)
        return state, settings

    def led(existed, value):
        return {"kind": "scalar", "path": path, "original": {"existed": existed, "value": value}}

    # THE MEASURED HOST SHAPE (2026-09-23): ledger says we wrote false over a
    # pre-install false, and the operator has since set true. Their true must
    # survive, and the entry must be consumed so uninstall cannot reach back.
    state, settings = call(True, led(True, False))
    assert settings[TURN_DURATION] is True, settings
    assert TURN_DURATION not in state["files"]["settings"]["keys"]
    # Consumption is the inverse: restore_entry is the only writer uninstall has,
    # and with the row gone there is no entry left to hand it.
    before = copy.deepcopy((state, settings))
    m.relinquish_retired_scalar(state, settings, TURN_DURATION, path, False)
    assert (state, settings) == before

    # Still carrying OUR false, with provenance -> undo our own write honestly.
    state, settings = call(False, led(True, False))
    assert settings[TURN_DURATION] is False, settings
    state, settings = call(False, led(False, None))
    assert TURN_DURATION not in settings, settings

    # No provenance at all -> the value is the operator's whatever it says.
    for current in [True, False, MISSING]:
        state, settings = call(current)
        assert settings == ({} if current is MISSING else {TURN_DURATION: current})

    # Type strictness on the bool axis: `0 == False` while `type(0) is not bool`,
    # so an untyped comparison would rewrite a value that was never ours.
    state, settings = call(0, led(True, False))
    assert settings[TURN_DURATION] == 0 and type(settings[TURN_DURATION]) is int

cell(
    "[QK:META-RETIRE-TURN-DURATION-OPERATOR-OWNED]",
    "showTurnDuration is operator-owned: unmanaged in the SSOT, retired at false, "
    "and relinquishment preserves the measured live true while consuming the ledger entry",
    turn_duration_cells,
)

DENY = "permissions.deny"
DENY_PATH = ["permissions", "deny"]
RETIRED_DENY = ["Monitor", "TaskOutput", "TaskStop"]

def deny_call(live, added):
    settings = {"permissions": {"deny": list(live)}}
    entry = {"kind": "array-items", "path": DENY_PATH, "originalExisted": True, "added": list(added)}
    state = {"files": {"settings": {"keys": {DENY: entry}}}}
    m.relinquish_retired_items(state, settings, DENY, DENY_PATH, m.RETIRED_PERMISSION_DENY)
    return state, settings

def deny_unmanaged_cells():
    assert m.RETIRED_PERMISSION_DENY == RETIRED_DENY, m.RETIRED_PERMISSION_DENY
    assert not set(RETIRED_DENY) & set(m.PERMISSION_DENY), m.PERMISSION_DENY
    assert "Agent" in m.PERMISSION_DENY

def deny_provenance_cells():
    # We added all three: they go, everything else keeps its order, and the ledger forgets them.
    state, settings = deny_call(["Mine", "Agent", *RETIRED_DENY, "TaskList"], ["Agent", *RETIRED_DENY, "TaskList"])
    assert settings["permissions"]["deny"] == ["Mine", "Agent", "TaskList"], settings
    assert state["files"]["settings"]["keys"][DENY]["added"] == ["Agent", "TaskList"], state
    before = copy.deepcopy((state, settings))
    m.relinquish_retired_items(state, settings, DENY, DENY_PATH, m.RETIRED_PERMISSION_DENY)
    assert (state, settings) == before
    # The operator had Monitor before our install: only the two we added go.
    _, settings = deny_call(["Monitor", "TaskOutput", "TaskStop"], ["TaskOutput", "TaskStop"])
    assert settings["permissions"]["deny"] == ["Monitor"], settings
    # The operator denied all three themselves: nothing changes.
    _, settings = deny_call(RETIRED_DENY, ["Agent"])
    assert settings["permissions"]["deny"] == RETIRED_DENY, settings
    # No ledger row at all is no provenance.
    settings = {"permissions": {"deny": list(RETIRED_DENY)}}
    m.relinquish_retired_items({"files": {"settings": {"keys": {}}}}, settings, DENY, DENY_PATH, RETIRED_DENY)
    assert settings["permissions"]["deny"] == RETIRED_DENY, settings

def deny_malformed_cells():
    good = {"kind": "array-items", "path": DENY_PATH, "originalExisted": True, "added": ["Monitor"]}
    for change in [
        {"path": ["permissions", "allow"]}, {"added": {"Monitor": True}}, {"added": "Monitor"},
        {"added": ["Monitor", 1]}, {"kind": "scalar"}, {"originalExisted": 1},
    ]:
        for step in ("prepare", "apply"):
            settings = {"permissions": {"deny": ["Monitor"]}}
            state = {"files": {"settings": {"keys": {DENY: {**copy.deepcopy(good), **change}}}}}
            before = copy.deepcopy((state, settings))
            try:
                if step == "prepare":
                    m.snapshot_array_items(state, "settings", DENY, settings, DENY_PATH, m.PERMISSION_DENY)
                else:
                    m.relinquish_retired_items(state, settings, DENY, DENY_PATH, m.RETIRED_PERMISSION_DENY)
            except m.StateError:
                pass
            else:
                raise AssertionError(f"{step} accepted a malformed ledger row: {change}")
            assert (state, settings) == before, (step, change)

cell("[QK:META-RETIRE-DENY-MALFORMED]", "a damaged deny ledger row is refused before it can prove ownership", deny_malformed_cells)
cell("[QK:META-RETIRE-DENY-UNMANAGED]", "Monitor, TaskOutput and TaskStop are retired from the managed deny list", deny_unmanaged_cells)
cell("[QK:META-RETIRE-DENY-PROVENANCE]", "only the retired deny items our ledger added are removed; an operator's own stay", deny_provenance_cells)
sys.exit(failed)
PY
then ok "#71 retirement leaf: provenance, bool strictness, malformed refusal, one-shot convergence"
else bad "#71 retirement leaf cells failed (traceback above)"
fi

DEV_STATUSLINE="$(python3 "$STATE" desired-statusline --repo "$REPO" | python3 -c 'import json,sys; print(json.load(sys.stdin)["command"])')"
if [ "$DEV_STATUSLINE" = "$REPO/scripts/meta-bridge-statusline.sh" ]; then ok "dev statusLine pins the checkout script"; else bad "dev statusLine command drifted: $DEV_STATUSLINE"; fi
FAKE_INSTALLED_REPO="$TMP/npmroot/node_modules/@junghanacs/entwurf"
INSTALLED_STATUSLINE="$(python3 "$STATE" desired-statusline --repo "$FAKE_INSTALLED_REPO" | python3 -c 'import json,sys; print(json.load(sys.stdin)["command"])')"
if [ "$INSTALLED_STATUSLINE" = "entwurf-statusline" ]; then ok "installed statusLine uses the stable bin shim"; else bad "installed statusLine command drifted: $INSTALLED_STATUSLINE"; fi

py prepare >/dev/null
STATE_FILE="$CLAUDE_CONFIG_DIR/entwurf.install-state.json"
[ -f "$STATE_FILE" ] && ok "prepare writes install-state before any merge" || bad "state file missing after prepare"
if python3 - <<'PY'
import json, os, stat
path=os.environ['CLAUDE_CONFIG_DIR'] + '/entwurf.install-state.json'
assert stat.S_IMODE(os.stat(path).st_mode) == 0o600
s=json.load(open(path))
assert s['files']['settings']['keys']['enabledPlugins.entwurf-meta-receive@meta-bridge-local']['original']['value'] is False
assert s['files']['settings']['keys']['cleanupPeriodDays']['original']['value'] == 30
assert s['files']['settings']['keys']['statusLine']['original']['value']['command'] == '/old/user/statusline.sh'
assert s['files']['settings']['keys']['promptSuggestionEnabled']['original']['value'] is True
# #94 case (c) — a FRESH install never captures a retired key, so entwurf holds no
# ownership evidence for compaction and uninstall can never restore a suppression.
assert 'autoCompactEnabled' not in s['files']['settings']['keys']
assert 'env.DISABLE_AUTOCOMPACT' not in s['files']['settings']['keys']
assert 'skipDangerousModePermissionPrompt' not in s['files']['settings']['keys']
# Same for showTurnDuration: a fresh install takes no ownership evidence for it,
# so on a host entwurf meets for the first time there is nothing to relinquish
# and nothing uninstall could ever restore.
assert 'showTurnDuration' not in s['files']['settings']['keys']
assert s['files']['claudeRoot']['keys']['mcpServers.entwurf-bridge']['original']['value']['command'] == 'old'
PY
then ok "state captures original scalar/map values, excludes the retired scalar, and is mode 0600"; else bad "state did not capture original values / retirement / mode 0600"; fi

# Simulate an upgrade from 0.14.0: the old state proves entwurf changed false→true.
# New apply must restore false and consume that ownership exactly once.
python3 - <<'PY'
import json, os
cfg=os.environ['CLAUDE_CONFIG_DIR']
sp=cfg + '/settings.json'; stp=cfg + '/entwurf.install-state.json'
settings=json.load(open(sp)); state=json.load(open(stp))
settings['skipDangerousModePermissionPrompt']=True
state['files']['settings']['keys']['skipDangerousModePermissionPrompt']={
  'kind':'scalar', 'path':['skipDangerousModePermissionPrompt'],
  'original':{'existed':True, 'value':False}
}
# #94 — the same upgrade shape for the two compaction keys, planted at DRIVE level
# so apply() itself is the subject, not the leaf. Two branches that the unit cells
# cannot reach through the real ledger: a NESTED path whose original must come
# back, and a key whose original never existed and must therefore be DELETED
# rather than left carrying entwurf's value.
settings['autoCompactEnabled']=False
state['files']['settings']['keys']['autoCompactEnabled']={
  'kind':'scalar', 'path':['autoCompactEnabled'],
  'original':{'existed':False, 'value':None}
}
settings.setdefault('env',{})['DISABLE_AUTOCOMPACT']='1'
state['files']['settings']['keys']['env.DISABLE_AUTOCOMPACT']={
  'kind':'scalar', 'path':['env','DISABLE_AUTOCOMPACT'],
  'original':{'existed':True, 'value':'0'}
}
# showTurnDuration: the upgrade shape MEASURED on the source host 2026-09-23,
# planted verbatim so apply() is judged against the state a real prior version
# left behind. The ledger proves entwurf wrote `false` over a pre-install
# `false`; the live value is the `true` the operator set afterwards. This is the
# only branch where relinquishment could plausibly damage an operator choice —
# restoring the snapshot here would hand `false` back to somebody who had since
# turned the display on — so it is the branch the drive level must carry.
settings['showTurnDuration']=True
state['files']['settings']['keys']['showTurnDuration']={
  'kind':'scalar', 'path':['showTurnDuration'],
  'original':{'existed':True, 'value':False}
}
json.dump(settings, open(sp,'w'), indent=2); open(sp,'a').write('\n')
json.dump(state, open(stp,'w'), indent=2); open(stp,'a').write('\n')
PY
py apply >/dev/null
if python3 - <<'PY'
import json, os
cfg=os.environ['CLAUDE_CONFIG_DIR']
settings=json.load(open(cfg + '/settings.json'))
root=json.load(open(os.environ['HOME'] + '/.claude.json'))
assert settings['enabledPlugins']['entwurf-meta-receive@meta-bridge-local'] is True
assert settings['enabledPlugins']['keep@user'] is True
assert settings['extraKnownMarketplaces']['meta-bridge-local']['source']['path'] == os.environ['ASM']
assert settings['cleanupPeriodDays'] == 365
# #94 - retired: apply neither writes nor rewrites it. The fixture's operator
# value ('0') survives untouched, and the scalar is never introduced at all.
assert settings['env']['DISABLE_AUTOCOMPACT'] == '0'
assert 'autoCompactEnabled' not in settings
assert settings['env']['KEEP_ME'] == 'yes'
assert settings['statusLine']['command'] == os.environ['REPO'] + '/scripts/meta-bridge-statusline.sh'
for key in ['promptSuggestionEnabled','awaySummaryEnabled','autoMemoryEnabled','verbose','terminalProgressBarEnabled','useAutoModeDuringPlan','enableWorkflows','workflowKeywordTriggerEnabled']:
    assert settings[key] is False, key
assert settings['skipDangerousModePermissionPrompt'] is False
# showTurnDuration retirement, drive level. Two facts that must not be read off
# one assertion: the operator's PRE-install `true` (fixture) is still `true`
# AFTER apply, and it is still `true` because apply never wrote the key rather
# than because it happened to write the same value. The upgrade shape planted
# above supplies the second half — a ledger entry proving entwurf wrote `false`
# here, over a live `true` the operator set afterwards.
assert settings['showTurnDuration'] is True
# #94 drive-level relinquishment, both branches:
#   nested path  -> the operator's pre-entwurf '0' is back, and the env map that
#                   carries it survives with the neighbour key untouched.
#   absent original -> the key is REMOVED, not left holding entwurf's False.
assert settings['env']['DISABLE_AUTOCOMPACT'] == '0'
assert settings['env']['KEEP_ME'] == 'yes'
assert 'autoCompactEnabled' not in settings
state=json.load(open(cfg + '/entwurf.install-state.json'))
assert 'skipDangerousModePermissionPrompt' not in state['files']['settings']['keys']
assert 'autoCompactEnabled' not in state['files']['settings']['keys']
assert 'env.DISABLE_AUTOCOMPACT' not in state['files']['settings']['keys']
# The consumed entry is the whole inverse: with no ledger row left, uninstall()
# has no authority over this key and can never write our `false` back.
assert 'showTurnDuration' not in state['files']['settings']['keys']
for item in ['Bash','Read','Write','Edit','Grep','Glob','WebFetch','WebSearch','Skill','mcp__entwurf-bridge__*']:
    assert item in settings['permissions']['allow'], item
assert settings['permissions']['allow'].count('Read') == 1
# S2 rename cutover: the legacy pre-rename allow item is pruned, but an unrelated
# user-authored allow item survives (prune is targeted, not a blanket wipe).
assert 'mcp__pi-tools-bridge__*' not in settings['permissions']['allow']
assert 'CustomUserTool' in settings['permissions']['allow']
assert 'keep-server' in root['mcpServers']
assert root['mcpServers']['entwurf-bridge']['env']['ENTWURF_BRIDGE_EXTERNAL_AGENT_ID'] == 'external-mcp/claude-code'
PY
then ok "apply installs managed keyset without clobbering unrelated keys"; else bad "apply keyset check failed"; fi

# Keyset-survival guard (B1): once installed, `state.py check` is the
# effect-based survival assertion doctor consumes. If another consumer
# (agent-config merge, hand edit) overwrites a pi-owned key, check must fail loud
# AND name the drifted key so doctor can surface which one. Adversarial flips
# below; restore with apply afterward so the later cases see a clean keyset.
if py check >/dev/null 2>&1; then ok "survival check passes after relinquishing the retired scalar"; else bad "survival check failed right after retirement apply"; fi
MANAGED_JSON="$(py managed-keys)"
if printf '%s' "$MANAGED_JSON" | grep -q 'skipDangerousModePermissionPrompt'; then bad "managed-keys still claims the retired operator key"; else ok "managed-keys returns skipDangerousModePermissionPrompt to the operator"; fi
# managed-keys is the CROSS-REPO contract: check-keyset-overlap and the
# agent-config fragment read it to stay disjoint. Measured 2026-09-23 —
# `check-keyset-overlap agent-config/claude/settings.fragment.json` failed on
# exactly one key, showTurnDuration, because both sides claimed it. Dropping our
# claim is what resolves that collision, so the SSOT output is asserted here and
# not only in the Python constants.
if printf '%s' "$MANAGED_JSON" | grep -q 'showTurnDuration'; then bad "managed-keys still claims showTurnDuration — a consumer fragment setting the operator's own value would keep colliding"; else ok "managed-keys returns showTurnDuration to the operator (cross-repo collision resolved at the SSOT)"; fi
# A provenance-less true cannot be changed safely, but doctor/check must make it visible.
python3 - <<'PY'
import json, os
p=os.environ['CLAUDE_CONFIG_DIR'] + '/settings.json'
d=json.load(open(p)); d['skipDangerousModePermissionPrompt']=True
json.dump(d, open(p,'w'), indent=2); open(p,'a').write('\n')
PY
RETIRED_NOTE="$(py check)"
if printf '%s' "$RETIRED_NOTE" | grep -q 'operator-owned'; then ok "check advises on a provenance-less true without claiming ownership"; else bad "check hid the provenance-less retired true"; fi
python3 - <<'PY'
import json, os
p=os.environ['CLAUDE_CONFIG_DIR'] + '/settings.json'
d=json.load(open(p)); d['skipDangerousModePermissionPrompt']=False
json.dump(d, open(p,'w'), indent=2); open(p,'a').write('\n')
PY
SURVIVAL_SNAP="$TMP/settings-survival-snapshot.json"
cp "$CLAUDE_CONFIG_DIR/settings.json" "$SURVIVAL_SNAP"  # exact restore point (array-replace below would drop user items)
python3 - <<'PY'
import json, os
p=os.environ['CLAUDE_CONFIG_DIR'] + '/settings.json'
d=json.load(open(p)); d['verbose']=True  # a consumer/user clobbers a pi scalar
json.dump(d, open(p,'w'), indent=2)
PY
ERR_SCALAR="$(py check 2>&1 >/dev/null || true)"
if printf '%s' "$ERR_SCALAR" | grep -q 'verbose'; then ok "survival check fails and names an overwritten pi scalar (verbose)"; else bad "survival check did not name clobbered scalar: $ERR_SCALAR"; fi
python3 - <<'PY'
import json, os
p=os.environ['CLAUDE_CONFIG_DIR'] + '/settings.json'
d=json.load(open(p)); d['verbose']=False; d['permissions']['allow']=['OnlyUserTool']  # array REPLACE drops pi items
json.dump(d, open(p,'w'), indent=2)
PY
ERR_ARRAY="$(py check 2>&1 >/dev/null || true)"
if printf '%s' "$ERR_ARRAY" | grep -qi 'allow'; then ok "survival check fails when permissions.allow is array-replaced (pi items dropped)"; else bad "survival check did not catch dropped permissions.allow items: $ERR_ARRAY"; fi
cp "$SURVIVAL_SNAP" "$CLAUDE_CONFIG_DIR/settings.json"  # back to clean keyset before the legacy-reinject case
python3 - <<'PY'
import json, os
p=os.environ['CLAUDE_CONFIG_DIR'] + '/settings.json'
d=json.load(open(p)); d['permissions']['allow'].append('mcp__pi-tools-bridge__*')  # someone re-injects the pruned legacy item
json.dump(d, open(p,'w'), indent=2)
PY
ERR_LEGACY="$(py check 2>&1 >/dev/null || true)"
if printf '%s' "$ERR_LEGACY" | grep -qi 'legacy'; then ok "survival check fails when a pruned legacy allow item is re-injected"; else bad "survival check did not catch re-injected legacy allow item: $ERR_LEGACY"; fi
cp "$SURVIVAL_SNAP" "$CLAUDE_CONFIG_DIR/settings.json"  # exact restore so later cases see the clean installed keyset
if py check >/dev/null 2>&1; then ok "survival check passes again after restoring the keyset"; else bad "keyset not restored after adversarial survival cases"; fi

# Re-run prepare/apply after install: the original snapshot must remain the
# pre-install values, not the already-managed values.
py prepare >/dev/null
py apply >/dev/null
if python3 - <<'PY'
import json, os
s=json.load(open(os.environ['CLAUDE_CONFIG_DIR'] + '/entwurf.install-state.json'))
assert s['files']['settings']['keys']['enabledPlugins.entwurf-meta-receive@meta-bridge-local']['original']['value'] is False
assert s['files']['settings']['keys']['cleanupPeriodDays']['original']['value'] == 30
assert s['files']['settings']['keys']['statusLine']['original']['value']['command'] == '/old/user/statusline.sh'
assert s['files']['settings']['keys']['promptSuggestionEnabled']['original']['value'] is True
PY
then ok "rerun preserves first pre-install snapshot"; else bad "rerun overwrote original snapshot"; fi

# User changes after install: array additions should survive uninstall; scalar
# managed toggles restore the original value by design.
python3 - <<'PY'
import json, os
p=os.environ['CLAUDE_CONFIG_DIR'] + '/settings.json'
d=json.load(open(p))
d['permissions']['allow'].append('UserAfterInstall')
d['permissions']['deny'].append('UserDeniedAfterInstall')
json.dump(d, open(p,'w'), indent=2); open(p,'a').write('\n')
PY
py uninstall >/dev/null
if python3 - <<'PY'
import json, os
settings=json.load(open(os.environ['CLAUDE_CONFIG_DIR'] + '/settings.json'))
root=json.load(open(os.environ['HOME'] + '/.claude.json'))
assert settings['cleanupPeriodDays'] == 30
assert settings['enabledPlugins']['entwurf-meta-receive@meta-bridge-local'] is False
assert 'meta-bridge-local' not in settings.get('extraKnownMarketplaces', {})
# #94 - still the operator's '0'. NOT restored by uninstall (we never owned it):
# never written in the first place.
assert settings['env']['DISABLE_AUTOCOMPACT'] == '0'
assert settings['env']['KEEP_ME'] == 'yes'
assert settings['statusLine']['command'] == '/old/user/statusline.sh'
assert settings['promptSuggestionEnabled'] is True
assert settings['skipDangerousModePermissionPrompt'] is False
# showTurnDuration survives uninstall at the operator's value. The install above
# ran against a ledger row saying entwurf had written `false` here; relinquish
# consumed that row, so uninstall reaches this key with no authority at all and
# the `true` the operator set is still `true`. The key must also be ABSENT from
# the removal list below — a retired key is neither restored nor deleted.
assert settings['showTurnDuration'] is True
# One list, one meaning: these are the keys UNINSTALL removed. `autoCompactEnabled`
# is not among them post-#94 — that entwurf never introduced it is a different
# claim, pinned on the post-install assertion above.
for key in ['awaySummaryEnabled','autoMemoryEnabled','verbose','terminalProgressBarEnabled','useAutoModeDuringPlan','enableWorkflows','workflowKeywordTriggerEnabled']:
    assert key not in settings, key
allow=settings['permissions']['allow']
deny=settings['permissions']['deny']
assert 'CustomUserTool' in allow and 'UserAfterInstall' in allow
assert 'Bash' not in allow and 'mcp__entwurf-bridge__*' not in allow
assert 'Agent' in deny and 'UserDeniedAfterInstall' in deny and 'TaskCreate' not in deny
assert root['mcpServers']['entwurf-bridge']['command'] == 'old'
assert 'keep-server' in root['mcpServers']
assert not os.path.exists(os.environ['CLAUDE_CONFIG_DIR'] + '/entwurf.install-state.json')
PY
then ok "uninstall restores scalars/maps and removes only managed array additions"; else bad "uninstall restoration check failed"; fi

if py uninstall >/dev/null 2>&1; then bad "state manager uninstall without state should not guess"; else ok "state manager uninstall without state fails instead of guessing"; fi

# The retired deny items through the real CLI, on a host an older Entwurf installed: the operator
# had denied Monitor themselves, and the old install added the other two.
# `set -e` is ignored inside an `if` condition, so the subshell runs on its own.
set +e
(
  set -e
  export HOME="$TMP/deny-home" CLAUDE_CONFIG_DIR="$TMP/deny-home/.claude"
  mkdir -p "$CLAUDE_CONFIG_DIR"
  echo '{"permissions":{"deny":["Monitor"]}}' > "$CLAUDE_CONFIG_DIR/settings.json"
  echo '{}' > "$HOME/.claude.json"
  py prepare; py apply
  python3 - <<'PY'
import json, os
cfg = os.environ['CLAUDE_CONFIG_DIR']
for name in ('settings.json', 'entwurf.install-state.json'):
    d = json.load(open(f'{cfg}/{name}'))
    items = d['permissions']['deny'] if name == 'settings.json' else d['files']['settings']['keys']['permissions.deny']['added']
    items += ['TaskOutput', 'TaskStop']
    json.dump(d, open(f'{cfg}/{name}', 'w'))
PY
  if py check 2> "$TMP/deny-check.err"; then echo "check passed before relinquishment"; exit 1; fi
  grep -q 'still owns retired permissions.deny item(s) TaskOutput, TaskStop' "$TMP/deny-check.err"
  py prepare; py apply; py check
  deny() { python3 -c 'import json,os; print(*json.load(open(os.environ["CLAUDE_CONFIG_DIR"]+"/settings.json"))["permissions"]["deny"])'; }
  after="$(deny)"
  case " $after " in *" TaskOutput "*|*" TaskStop "*) echo "kept ours: $after"; exit 1 ;; esac
  case " $after " in *" Monitor Agent "*) ;; *) echo "lost: $after"; exit 1 ;; esac
  py uninstall
  [ "$(deny)" = "Monitor" ]
) > "$TMP/deny-cli.log" 2>&1
DENY_RC=$?
set -e
if [ "$DENY_RC" -eq 0 ]; then ok "an older install's deny items: check red, setup removes ours and keeps the operator's, check green, uninstall leaves the operator's"
else bad "retired deny items through the CLI: $(tail -3 "$TMP/deny-cli.log" "$TMP/deny-check.err")"; fi

# ⓪ 봉쇄: wrapper-uninstall을 실제 $REPO 스크립트로 직접 돌린다. 이제 uninstall이
# 지우는 live artifact는 ${XDG_DATA_HOME}/entwurf/meta-bridge 하나뿐이고, 위에서
# HOME + XDG_DATA_HOME를 샌드박스로 고정했으므로 실제 개발자 배선/체크아웃에는
# 닿을 수 없다(2026-07-03 `?` 사건의 구조적 소멸 — 사본 repo 우회가 더는 불필요).
FAKE_BIN="$TMP/fake-bin"; mkdir -p "$FAKE_BIN"
cat > "$FAKE_BIN/claude" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FAKE_CLAUDE_LOG"
[ "$1" = "--version" ] && echo "2.1.306 (Claude Code)"
exit 0
SH
chmod +x "$FAKE_BIN/claude"

# The wrapper must refuse before side effects. A fake claude records whether
# plugin/MCP removals were attempted; no state means the log must stay empty.
FAKE_CLAUDE_LOG="$TMP/fake-claude-nostate.log"
if PATH="$FAKE_BIN:$PATH" FAKE_CLAUDE_LOG="$FAKE_CLAUDE_LOG" bash "$REPO/scripts/meta-bridge-uninstall.sh" >/dev/null 2>&1; then
  bad "wrapper uninstall without state should fail"
else
  if [ ! -s "$FAKE_CLAUDE_LOG" ]; then ok "wrapper uninstall without state has zero Claude side effects"; else bad "wrapper uninstall without state touched Claude: $(cat "$FAKE_CLAUDE_LOG")"; fi
fi

# With valid state, the wrapper removes Claude registrations, restores JSON state,
# AND removes the XDG live artifact RECORDED in state — never the checkout, never a
# path recomputed from the env. Record an XDG-structured assembled path and seed the
# sentinel artifact so we can prove uninstall drops exactly the recorded tree.
WASM="$XDG_DATA_HOME/entwurf/meta-bridge/.assembled"
python3 "$STATE" prepare --repo "$REPO" --asm "$WASM" >/dev/null
python3 "$STATE" apply   --repo "$REPO" --asm "$WASM" >/dev/null
mkdir -p "$WASM"; : > "$WASM/.sentinel"
FAKE_CLAUDE_LOG="$TMP/fake-claude-state.log"
if PATH="$FAKE_BIN:$PATH" FAKE_CLAUDE_LOG="$FAKE_CLAUDE_LOG" bash "$REPO/scripts/meta-bridge-uninstall.sh" >/dev/null 2>&1; then
  if grep -q 'plugin uninstall entwurf-meta-receive@meta-bridge-local' "$FAKE_CLAUDE_LOG" && grep -q 'mcp remove entwurf-bridge -s user' "$FAKE_CLAUDE_LOG" && [ ! -f "$STATE_FILE" ]; then
    ok "wrapper uninstall with valid state removes Claude registrations and restores state"
  else
    bad "wrapper uninstall with state missed expected side effects/state removal"
  fi
  # 봉쇄가 회피가 아니라 구조임을 증명: uninstall이 지우는 건 recorded XDG artifact뿐.
  if [ ! -e "$XDG_DATA_HOME/entwurf/meta-bridge" ]; then ok "wrapper removes the recorded XDG live artifact tree, not the checkout"; else bad "wrapper did not remove the recorded XDG live artifact"; fi
else
  bad "wrapper uninstall with valid state failed"
fi

# Honest inverse under a CHANGED XDG_DATA_HOME (GPT hardening): uninstall must remove
# the RECORDED artifact path, never one recomputed from the current env. Record A,
# run uninstall with the env pointing at B, and prove A is gone while B is untouched.
XDGA="$TMP/xdgA"; XDGB="$TMP/xdgB"
ASM_A="$XDGA/entwurf/meta-bridge/.assembled"
python3 "$STATE" prepare --repo "$REPO" --asm "$ASM_A" >/dev/null
python3 "$STATE" apply   --repo "$REPO" --asm "$ASM_A" >/dev/null
mkdir -p "$ASM_A"; : > "$ASM_A/.sentinel"
mkdir -p "$XDGB/entwurf/meta-bridge/.assembled"; : > "$XDGB/entwurf/meta-bridge/.assembled/.sentinel"
if XDG_DATA_HOME="$XDGB" PATH="$FAKE_BIN:$PATH" FAKE_CLAUDE_LOG="$TMP/fake-claude-mismatch.log" bash "$REPO/scripts/meta-bridge-uninstall.sh" >/dev/null 2>&1; then
  if [ ! -e "$XDGA/entwurf/meta-bridge" ]; then ok "uninstall removes the RECORDED artifact (XDG A) even when env XDG_DATA_HOME differs"; else bad "uninstall did not remove the recorded artifact A — recomputed from env instead"; fi
  if [ -e "$XDGB/entwurf/meta-bridge/.assembled/.sentinel" ]; then ok "uninstall leaves the current-env XDG (B) untouched (no env recompute)"; else bad "uninstall wrongly removed the current-env XDG B"; fi
else
  bad "wrapper uninstall (recorded-path mismatch case) failed"
fi

# GPT hardening: a corrupt recorded assembledMarketplacePath must fail the wrapper
# uninstall LOUD and BEFORE any side effect — no Claude removal, state file intact
# (honest inverse never guesses / never partially uninstalls / never WARN-then-DONE).
# Two corrupt shapes: a trivially-bad "/" AND the basename-corrupt case that a
# PARENT-ONLY guard would silently pass (…/entwurf/meta-bridge/not-assembled) — the
# rm targets the parent meta-bridge dir, so that shape must be refused by the FULL
# suffix guard or it nukes the real artifact + Claude registrations (2026-07-03).
for CORRUPT in "/" "$XDG_DATA_HOME/entwurf/meta-bridge/not-assembled"; do
  python3 "$STATE" prepare --repo "$REPO" --asm "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled" >/dev/null
  python3 "$STATE" apply   --repo "$REPO" --asm "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled" >/dev/null
  # seed the real artifact so an over-broad rm would be observable as its removal
  mkdir -p "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled"; : > "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled/.sentinel"
  CORRUPT="$CORRUPT" python3 - <<'PY'
import json, os
p = os.environ['CLAUDE_CONFIG_DIR'] + '/entwurf.install-state.json'
s = json.load(open(p)); s['assembledMarketplacePath'] = os.environ['CORRUPT']
json.dump(s, open(p, 'w'), indent=2)
PY
  FAKE_CLAUDE_LOG="$TMP/fake-claude-corrupt.log"; : > "$FAKE_CLAUDE_LOG"
  if PATH="$FAKE_BIN:$PATH" FAKE_CLAUDE_LOG="$FAKE_CLAUDE_LOG" bash "$REPO/scripts/meta-bridge-uninstall.sh" >/dev/null 2>&1; then
    bad "wrapper uninstall with corrupt recorded path '$CORRUPT' should fail loud"
  elif [ -s "$FAKE_CLAUDE_LOG" ] || [ ! -f "$STATE_FILE" ] || [ ! -e "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled/.sentinel" ]; then
    bad "corrupt-path uninstall '$CORRUPT' leaked side effects/removed artifact: claude_log=[$(cat "$FAKE_CLAUDE_LOG")] state_exists=$([ -f "$STATE_FILE" ] && echo yes || echo no) artifact=$([ -e "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled/.sentinel" ] && echo intact || echo REMOVED)"
  else
    ok "corrupt recorded path '$CORRUPT' → uninstall fails BEFORE side effects (no Claude removal, state + artifact intact)"
  fi
  rm -f "$STATE_FILE"; rm -rf "$XDG_DATA_HOME/entwurf/meta-bridge"
done

# GPT hardening: state.py check must compare the RECORDED marketplace path, not the
# --asm handed in. Install/apply with A, then check with a DIFFERENT --asm B: it must
# still PASS (Claude settings + state both hold A; only the caller's XDG differs).
CKA="$TMP/ck-xdgA/entwurf/meta-bridge/.assembled"
CKB="$TMP/ck-xdgB/entwurf/meta-bridge/.assembled"
python3 "$STATE" prepare --repo "$REPO" --asm "$CKA" >/dev/null
python3 "$STATE" apply   --repo "$REPO" --asm "$CKA" >/dev/null
if python3 "$STATE" check --repo "$REPO" --asm "$CKB" >/dev/null 2>&1; then ok "state.py check passes when --asm differs from the recorded path (compares recorded, no XDG false-fail)"; else bad "state.py check false-FAILed on a recorded≠--asm mismatch"; fi
rm -f "$STATE_FILE"

# GPT hardening: check must shape-validate the recorded path, not just compare it to
# settings. Corrupt BOTH state + settings to the same basename-bad value: a pure
# consistency compare would PASS (both agree) and greenlight a bogus marketplace
# source. The suffix guard must FAIL it instead.
python3 "$STATE" prepare --repo "$REPO" --asm "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled" >/dev/null
python3 "$STATE" apply   --repo "$REPO" --asm "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled" >/dev/null
python3 - <<'PY'
import json, os
xdg = os.environ['XDG_DATA_HOME']; corrupt = xdg + '/entwurf/meta-bridge/not-assembled'
sp = os.environ['CLAUDE_CONFIG_DIR'] + '/entwurf.install-state.json'
s = json.load(open(sp)); s['assembledMarketplacePath'] = corrupt; json.dump(s, open(sp, 'w'), indent=2)
cp = os.environ['CLAUDE_CONFIG_DIR'] + '/settings.json'
c = json.load(open(cp)); c['extraKnownMarketplaces']['meta-bridge-local'] = {'source': {'source': 'directory', 'path': corrupt}}; json.dump(c, open(cp, 'w'), indent=2)
PY
if python3 "$STATE" check --repo "$REPO" --asm "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled" >/dev/null 2>&1; then bad "state.py check greenlit a both-corrupt (state+settings) malformed marketplace path"; else ok "state.py check fails a malformed recorded path even when settings agree (shape guard, not just consistency)"; fi
rm -f "$STATE_FILE"

# GPT hardening: a MISSING/empty recorded path is corruption too — every state our
# code writes carries the field, so check must NOT fall back to --asm and PASS.
# Delete the field with settings still valid; the shape guard must FAIL, not greenlight.
python3 "$STATE" prepare --repo "$REPO" --asm "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled" >/dev/null
python3 "$STATE" apply   --repo "$REPO" --asm "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled" >/dev/null
python3 - <<'PY'
import json, os
sp = os.environ['CLAUDE_CONFIG_DIR'] + '/entwurf.install-state.json'
s = json.load(open(sp)); s.pop('assembledMarketplacePath', None); json.dump(s, open(sp, 'w'), indent=2)
PY
if python3 "$STATE" check --repo "$REPO" --asm "$XDG_DATA_HOME/entwurf/meta-bridge/.assembled" >/dev/null 2>&1; then bad "state.py check PASSed with a MISSING recorded assembledMarketplacePath (fell back to --asm)"; else ok "state.py check fails a missing/empty recorded path (no --asm fallback greenlight)"; fi
rm -f "$STATE_FILE"

# Doctor hook-log recovery predicate: only a later `INFO armed watch` clears an
# ERROR. A UserPromptSubmit `INFO attach record` is degraded backfill, not wake
# recovery.
HOOK_SYN="$TMP/hook-log"
printf '2026-06-06T00:00:00.000Z ERROR arm failed\n' > "$HOOK_SYN"
if meta_bridge_hook_log_status "$HOOK_SYN" >/dev/null 2>&1; then bad "hook-log predicate: ERROR-only should fail"; else ok "hook-log predicate fails on ERROR-only"; fi
printf '2026-06-06T00:00:00.000Z ERROR arm failed\n2026-06-06T00:00:01.000Z INFO armed watch /tmp/inbox.signal\n' > "$HOOK_SYN"
if meta_bridge_hook_log_status "$HOOK_SYN" >/dev/null; then ok "hook-log predicate recovers on later INFO armed watch"; else bad "hook-log predicate did not recover on armed watch"; fi
printf '2026-06-06T00:00:00.000Z INFO armed watch /tmp/inbox.signal\n2026-06-06T00:00:01.000Z ERROR arm failed\n' > "$HOOK_SYN"
if meta_bridge_hook_log_status "$HOOK_SYN" >/dev/null 2>&1; then bad "hook-log predicate: ERROR after armed watch should fail"; else ok "hook-log predicate fails when ERROR is newer than armed watch"; fi
printf '2026-06-06T00:00:00.000Z ERROR arm failed\n2026-06-06T00:00:01.000Z INFO attach record x.meta.json (event=UserPromptSubmit, native=n)\n' > "$HOOK_SYN"
if meta_bridge_hook_log_status "$HOOK_SYN" >/dev/null 2>&1; then bad "hook-log predicate: UserPromptSubmit attach must not recover"; else ok "hook-log predicate does not treat UserPromptSubmit attach as recovery"; fi
printf '2026-06-06T00:00:00.000Z INFO attach record x.meta.json (event=UserPromptSubmit, native=n)\n' > "$HOOK_SYN"
if meta_bridge_hook_log_status "$HOOK_SYN" >/dev/null; then ok "hook-log predicate passes when no ERROR exists"; else bad "hook-log predicate failed no-ERROR log"; fi

# Migration: the Phase-0/1 installer may already have left exact pi-owned keys in
# place before a state file existed. Exact managed plugin/marketplace/MCP values
# are treated as legacy-owned-by-us (absent original), so uninstall removes them
# instead of restoring the tribal install forever.
python3 - <<'PY'
import json, os
cfg=os.environ['CLAUDE_CONFIG_DIR']; home=os.environ['HOME']; asm=os.environ['ASM']; repo=os.environ['REPO']
settings={
  'enabledPlugins': {'entwurf-meta-receive@meta-bridge-local': True},
  'extraKnownMarketplaces': {'meta-bridge-local': {'source': {'source': 'directory', 'path': asm}}},
  'permissions': {'allow': ['Read'], 'deny': ['Agent']},
  'env': {'DISABLE_AUTOCOMPACT': '1'}
}
root={'mcpServers': {'entwurf-bridge': {'type':'stdio','command':'bash','args':[repo + '/mcp/entwurf-bridge/start.sh'],'env': {'ENTWURF_BRIDGE_EXTERNAL_AGENT_ID':'external-mcp/claude-code'}}}}
json.dump(settings, open(cfg + '/settings.json','w'), indent=2); open(cfg + '/settings.json','a').write('\n')
json.dump(root, open(home + '/.claude.json','w'), indent=2); open(home + '/.claude.json','a').write('\n')
PY
py prepare >/dev/null
if python3 - <<'PY'
import json, os
s=json.load(open(os.environ['CLAUDE_CONFIG_DIR'] + '/entwurf.install-state.json'))
assert s['files']['settings']['keys']['enabledPlugins.entwurf-meta-receive@meta-bridge-local']['original']['existed'] is False
assert s['files']['settings']['keys']['extraKnownMarketplaces.meta-bridge-local']['original']['existed'] is False
assert s['files']['claudeRoot']['keys']['mcpServers.entwurf-bridge']['original']['existed'] is False
# #94 - retired: prepare captures no ownership evidence for it any more.
assert 'env.DISABLE_AUTOCOMPACT' not in s['files']['settings']['keys']
PY
then ok "legacy exact plugin/marketplace/MCP migrate as pi-owned absent, policy keys remain user-owned"; else bad "legacy migration state check failed"; fi
py uninstall >/dev/null
if python3 - <<'PY'
import json, os
settings=json.load(open(os.environ['CLAUDE_CONFIG_DIR'] + '/settings.json'))
root=json.load(open(os.environ['HOME'] + '/.claude.json'))
assert 'entwurf-meta-receive@meta-bridge-local' not in settings.get('enabledPlugins', {})
assert 'meta-bridge-local' not in settings.get('extraKnownMarketplaces', {})
assert 'entwurf-bridge' not in root.get('mcpServers', {})
assert settings['env']['DISABLE_AUTOCOMPACT'] == '1'
PY
then ok "legacy migration uninstall removes pi-owned wiring but preserves policy scalar"; else bad "legacy migration uninstall check failed"; fi

# Store-doctor hardening: valid store passes, corrupt/duplicate/drift fail loudly.
valid_record() {
  local gid="$1" native="$2"
  cat <<JSON
{
  "schemaVersion": 3,
  "gardenId": "$gid",
  "backend": "claude-code",
  "nativeSessionId": "$native",
  "cwd": "/tmp",
  "model": null,
  "transcriptPath": "/tmp/$native.jsonl",
  "createdAt": "2026-06-06T00:00:00.000Z",
  "recordUpdatedAt": "2026-06-06T00:00:00.000Z"
}
JSON
}
STORE="$TMP/store"; export STORE; mkdir -p "$STORE"
valid_record "20260606T000000-aaaaaa" "native-a" > "$STORE/20260606T000000-aaaaaa.meta.json"
valid_record "20260606T000001-bbbbbb" "native-b" > "$STORE/20260606T000001-bbbbbb.meta.json"

STATUS_INPUT_MATCH='{"session_id":"native-a","workspace":{"current_dir":"/tmp"},"model":{"id":"claude-sonnet-5"},"context_window":{"context_window_size":200000,"used_percentage":2,"current_usage":{"input_tokens":10}}}'
STATUS_INPUT_MISS='{"session_id":"native-missing","workspace":{"current_dir":"/tmp"},"model":{"id":"claude-opus-5"}}'
STATUS_INPUT_READY='{"workspace":{"current_dir":"/tmp"},"model":{"id":"claude-haiku-4-5"}}'
# Pin the mailbox root on EVERY statusline render below, not just the badge cells: the
# #98 B badge reads it, so an unpinned call would let the operator's real ~/.pi mailbox
# decide whether these rows carry an envelope.
MBX="$TMP/mbx"; mkdir -p "$MBX/20260606T000000-aaaaaa"
STATUS_OUT_MATCH="$(printf '%s' "$STATUS_INPUT_MATCH" | ENTWURF_META_SESSIONS_DIR="$STORE" ENTWURF_META_MAILBOX_DIR="$MBX" "$REPO/scripts/meta-bridge-statusline.sh")"
if [ "$(printf '%s\n' "$STATUS_OUT_MATCH" | wc -l | tr -d ' ')" = "2" ]; then ok "statusline renders exactly two rows"; else bad "statusline should render two rows: $STATUS_OUT_MATCH"; fi
if printf '%s\n' "$STATUS_OUT_MATCH" | sed -n '1p' | grep -q 'tmp' && printf '%s\n' "$STATUS_OUT_MATCH" | sed -n '2p' | grep -q '🪛 20260606T000000-aaaaaa cc | s'; then ok "statusline keeps row-1 work context and maps native session_id to row-2 garden-id"; else bad "statusline did not show expected two-row content for native-a: $STATUS_OUT_MATCH"; fi
STATUS_OUT_MISS="$(printf '%s' "$STATUS_INPUT_MISS" | ENTWURF_META_SESSIONS_DIR="$STORE" ENTWURF_META_MAILBOX_DIR="$MBX" "$REPO/scripts/meta-bridge-statusline.sh")"
if printf '%s' "$STATUS_OUT_MISS" | grep -q '🪛 ? cc'; then ok "statusline no-record fallback is ?"; else bad "statusline no-record fallback wrong: $STATUS_OUT_MISS"; fi
STATUS_OUT_READY="$(printf '%s' "$STATUS_INPUT_READY" | ENTWURF_META_SESSIONS_DIR="$STORE" ENTWURF_META_MAILBOX_DIR="$MBX" "$REPO/scripts/meta-bridge-statusline.sh")"
if printf '%s' "$STATUS_OUT_READY" | grep -q '🪛 ready cc'; then ok "statusline no-session_id fallback is ready"; else bad "statusline ready fallback wrong: $STATUS_OUT_READY"; fi
cp "$STORE/20260606T000000-aaaaaa.meta.json" "$STORE/20260606T000003-dddddd.meta.json"
STATUS_OUT_DUP="$(printf '%s' "$STATUS_INPUT_MATCH" | ENTWURF_META_SESSIONS_DIR="$STORE" ENTWURF_META_MAILBOX_DIR="$MBX" "$REPO/scripts/meta-bridge-statusline.sh")"
if printf '%s' "$STATUS_OUT_DUP" | grep -q '🪛 ! cc'; then ok "statusline duplicate nativeSessionId fallback is !"; else bad "statusline duplicate fallback wrong: $STATUS_OUT_DUP"; fi
rm "$STORE/20260606T000003-dddddd.meta.json"

# --- #98 B: the unread badge -------------------------------------------------
# Three states that must LOOK different: N letters, none, and "could not count".
# The last one is the whole reason the badge exists — an unread letter that the
# operator never saw is exactly the failure #98 opened on, and a statusline that
# renders a confident 0 when its read failed reproduces it one layer down.
badge_line() { printf '%s' "$1" | ENTWURF_META_SESSIONS_DIR="$STORE" ENTWURF_META_MAILBOX_DIR="$MBX" "$REPO/scripts/meta-bridge-statusline.sh" | sed -n '2p'; }

# empty mailbox -> NO badge. Silence is the quiet common case; the badge is for mail.
B_EMPTY="$(badge_line "$STATUS_INPUT_MATCH")"
if ! printf '%s' "$B_EMPTY" | grep -q '✉'; then ok "badge: empty mailbox draws no envelope"; else bad "badge: empty mailbox drew one: $B_EMPTY"; fi

# The counted set is EXACTLY readMetaInbox's unread union: *.msg + *.msg.delivered.
# The three decoys below must all be excluded: a .read (already drained — a badge that
# counted it would never clear), the signal file, and state.json.
: > "$MBX/20260606T000000-aaaaaa/one.msg"
: > "$MBX/20260606T000000-aaaaaa/two.msg.delivered"
: > "$MBX/20260606T000000-aaaaaa/three.msg.delivered.read"
: > "$MBX/20260606T000000-aaaaaa/inbox.signal"
: > "$MBX/20260606T000000-aaaaaa/state.json"
B_TWO="$(badge_line "$STATUS_INPUT_MATCH")"
if printf '%s' "$B_TWO" | grep -q '✉2'; then ok "badge: .msg + .msg.delivered counted, .read/signal/state excluded (✉2)"; else bad "badge: expected ✉2, got: $B_TWO"; fi

# The drain clears it on the NEXT render — the property acceptance criterion 4 names.
mv "$MBX/20260606T000000-aaaaaa/one.msg" "$MBX/20260606T000000-aaaaaa/one.msg.read"
mv "$MBX/20260606T000000-aaaaaa/two.msg.delivered" "$MBX/20260606T000000-aaaaaa/two.msg.delivered.read"
B_DRAINED="$(badge_line "$STATUS_INPUT_MATCH")"
if ! printf '%s' "$B_DRAINED" | grep -q '✉'; then ok "badge: clears after the read archives both bodies to .read"; else bad "badge: stayed after drain: $B_DRAINED"; fi

# Could-not-count #1: no garden id resolved, so there is no mailbox to look in. The
# statusline must NOT quietly claim zero for a session it could not place.
B_NOGARDEN="$(badge_line "$STATUS_INPUT_MISS")"
if printf '%s' "$B_NOGARDEN" | grep -q '✉?'; then ok "badge: unresolved garden id renders ✉? (never a false zero)"; else bad "badge: unresolved garden id should be ✉?, got: $B_NOGARDEN"; fi

# Could-not-count #2: the mailbox dir exists but cannot be read. Same rule.
chmod 000 "$MBX/20260606T000000-aaaaaa"
B_UNREADABLE="$(badge_line "$STATUS_INPUT_MATCH")"
chmod 755 "$MBX/20260606T000000-aaaaaa"
if printf '%s' "$B_UNREADABLE" | grep -q '✉?'; then ok "badge: unreadable mailbox renders ✉? (measurement failure, not zero)"; else bad "badge: unreadable mailbox should be ✉?, got: $B_UNREADABLE"; fi

# Could-not-count #3: no python3 at all. That degrade path predates the badge and used
# to print a bare `🪛 ? cc`; without the ✉? it would read as "counted, none".
# The stand-in PATH carries `cat` and nothing else: the script reads its stdin with `cat`
# BEFORE it tests for python3, so a truly empty PATH would kill it under `set -e` and the
# cell would pass for the wrong reason.
mkdir -p "$TMP/emptybin"
ln -sf "$(command -v cat)" "$TMP/emptybin/cat"
if [ -n "$(command -v python3 2>/dev/null)" ] && PATH="$TMP/emptybin" command -v python3 >/dev/null 2>&1; then bad "no-python3 fixture is not actually python3-less"; else ok "no-python3 fixture really hides python3"; fi
# `$BASH` (an absolute path) rather than the name `bash`, so the interpreter is reachable
# without putting a second binary on the stand-in PATH the fixture is trying to empty.
B_NOPY="$(printf '%s' "$STATUS_INPUT_MATCH" | PATH="$TMP/emptybin" ENTWURF_META_SESSIONS_DIR="$STORE" ENTWURF_META_MAILBOX_DIR="$MBX" "$BASH" "$REPO/scripts/meta-bridge-statusline.sh" | sed -n '2p')"
if printf '%s' "$B_NOPY" | grep -q '✉?'; then ok "badge: python3-less degrade line still says ✉? (not a silent zero)"; else bad "badge: python3-less degrade should carry ✉?, got: $B_NOPY"; fi

# A garden id that never renders a real mailbox: the pre-record "ready" state. Nothing
# has been addressed to this session yet, so an empty badge is TRUE, not a guess.
B_READY="$(badge_line "$STATUS_INPUT_READY")"
if ! printf '%s' "$B_READY" | grep -q '✉'; then ok "badge: pre-record 'ready' draws no envelope (nothing addressed yet)"; else bad "badge: ready state drew an envelope: $B_READY"; fi
rm -rf "$MBX"

if node --experimental-strip-types "$STORE_DOCTOR" "$STORE" >/dev/null; then ok "store doctor accepts valid records"; else bad "store doctor rejected valid records"; fi
cp "$STORE/20260606T000000-aaaaaa.meta.json" "$STORE/20260606T000002-cccccc.meta.json"
if node --experimental-strip-types "$STORE_DOCTOR" "$STORE" >/dev/null 2>&1; then bad "store doctor missed body/filename drift + duplicate"; else ok "store doctor fails on body/filename drift and duplicate nativeSessionId"; fi
rm "$STORE/20260606T000002-cccccc.meta.json"
python3 - <<'PY'
import json, os
p=os.environ['STORE'] + '/20260606T000001-bbbbbb.meta.json'
d=json.load(open(p)); d['isEntwurf']=True; json.dump(d, open(p,'w'), indent=2); open(p,'a').write('\n')
PY
if node --experimental-strip-types "$STORE_DOCTOR" "$STORE" >/dev/null 2>&1; then bad "store doctor missed a stray retired field (isEntwurf)"; else ok "store doctor fails on a stray retired field (isEntwurf resurrection)"; fi

# Doctor fail-loud regression (B1'): meta-bridge-doctor.sh must surface a managed-
# config drift, NOT die silently at the "[managed config state]" header. A bare
# CHECK_ERR="$(state.py check)" assignment under `set -e` exited the doctor the
# instant check returned nonzero — so the operator saw the header and nothing
# else; the very "which key drifted" detail the section exists to print was lost,
# and every later section ([plugin install], [meta-record store], the SILENT-MISS
# guard) never ran. The fix wraps the substitution as an `if` condition so its
# nonzero status is consumed instead of tripping set -e. This gate forces a real
# state drift behind a fully-faked claude toolchain (no real claude, no real
# install-meta-bridge) and proves the doctor (a) still exits 1, (b) prints
# "Drift detail:", (c) names the concrete drifted key, and (d) runs the WHOLE
# chain to its final summary line — i.e. no early set -e death anywhere.
DOC_HOME="$TMP/doctor-home"; DOC_CFG="$DOC_HOME/.claude"
DOC_AGENT="$TMP/doctor-agent"; DOC_STORE="$DOC_AGENT/meta-sessions"
DOC_BIN="$TMP/doctor-bin"; DOC_ASM="$XDG_DATA_HOME/entwurf/meta-bridge/.assembled"  # SAME asm the doctor computes (XDG), so only the MCP drifts
mkdir -p "$DOC_CFG" "$DOC_STORE" "$DOC_BIN"
echo '{}' > "$DOC_CFG/settings.json"
echo '{}' > "$DOC_HOME/.claude.json"
# A healthy claude-code meta-record so the SessionStart-evidence section is green
# and the ONLY failure of record is the deliberate MCP drift.
valid_record "20260606T120000-eeeeee" "doctor-native" > "$DOC_STORE/20260606T120000-eeeeee.meta.json"
# Fake claude: a healthy toolchain so the doctor sails past every other section.
cat > "$DOC_BIN/claude" <<'SH'
#!/usr/bin/env bash
if [ "${1:-} ${2:-} ${3:-}" = "plugin list --json" ]; then
  if [ "${FAKE_PLUGIN_CACHE_MISS:-0}" = 1 ]; then
    printf '%s\n' '[{"id":"entwurf-meta-receive@meta-bridge-local","enabled":true,"errors":["Marketplace meta-bridge-local failed to load: cache-miss"]}]'
  else
    printf '%s\n' '[{"id":"entwurf-meta-receive@meta-bridge-local","enabled":true}]'
  fi
  exit 0
fi
case "$1${2:+ $2}" in
  "--version") echo "2.1.306 (Claude Code)" ;;
  "plugin list") printf '%s\n' "entwurf-meta-receive@meta-bridge-local" "  Status: enabled" ;;
  "mcp get") printf '%s\n' "Scope: User config" "Status: ✔ Connected" ;;
  *) : ;;
esac
exit 0
SH
chmod +x "$DOC_BIN/claude"
# Build a valid install-state + managed keyset, then drift ONLY the user MCP.
env HOME="$DOC_HOME" CLAUDE_CONFIG_DIR="$DOC_CFG" python3 "$STATE" prepare --repo "$REPO" --asm "$DOC_ASM" >/dev/null
env HOME="$DOC_HOME" CLAUDE_CONFIG_DIR="$DOC_CFG" python3 "$STATE" apply   --repo "$REPO" --asm "$DOC_ASM" >/dev/null
env HOME="$DOC_HOME" python3 - <<'PY'
import json, os
p = os.path.join(os.environ['HOME'], '.claude.json')
d = json.load(open(p))
d.setdefault('mcpServers', {})['entwurf-bridge'] = {'type': 'stdio', 'command': 'CLOBBERED-BY-ANOTHER-CONSUMER'}
json.dump(d, open(p, 'w'), indent=2)
PY
# Capture without tripping THIS script's own set -e (the very trap under test).
set +e
DOC_OUT="$(env HOME="$DOC_HOME" CLAUDE_CONFIG_DIR="$DOC_CFG" PI_CODING_AGENT_DIR="$DOC_AGENT" ENTWURF_META_SESSIONS_DIR="$DOC_STORE" PATH="$DOC_BIN:$PATH" bash "$REPO/scripts/meta-bridge-doctor.sh" 2>&1)"
DOC_CODE=$?
set -e
if [ "$DOC_CODE" -eq 1 ]; then ok "doctor exits 1 on a managed-config drift"; else bad "doctor exit on drift was $DOC_CODE, want 1:"$'\n'"$DOC_OUT"; fi
if printf '%s\n' "$DOC_OUT" | grep -q 'Drift detail:'; then ok "doctor prints 'Drift detail:' instead of dying at the managed-config header"; else bad "doctor did not print Drift detail — silent early death?:"$'\n'"$DOC_OUT"; fi
if printf '%s\n' "$DOC_OUT" | grep -q 'user MCP entwurf-bridge'; then ok "doctor names the concrete drifted key (user MCP entwurf-bridge)"; else bad "doctor did not name the drifted MCP key:"$'\n'"$DOC_OUT"; fi
if printf '%s\n' "$DOC_OUT" | grep -q '\[plugin install'; then ok "doctor continues to a later section after the drift (no early set -e death)"; else bad "doctor did not reach a later section header after the drift:"$'\n'"$DOC_OUT"; fi
if printf '%s\n' "$DOC_OUT" | grep -q 'meta-bridge doctor: FAIL'; then ok "doctor runs the whole chain to its final summary line"; else bad "doctor did not reach its final summary line (mid-run death):"$'\n'"$DOC_OUT"; fi

# A plugin can be configured enabled while Claude refuses to load its missing marketplace
# source. Text-only `grep enabled` called that healthy and let `🪛 ? cc` look mysterious.
set +e
DOC_CACHE_OUT="$(env HOME="$DOC_HOME" CLAUDE_CONFIG_DIR="$DOC_CFG" PI_CODING_AGENT_DIR="$DOC_AGENT" ENTWURF_META_SESSIONS_DIR="$DOC_STORE" FAKE_PLUGIN_CACHE_MISS=1 PATH="$DOC_BIN:$PATH" bash "$REPO/scripts/meta-bridge-doctor.sh" 2>&1)"
DOC_CACHE_CODE=$?
set -e
if [ "$DOC_CACHE_CODE" -eq 1 ] && printf '%s\n' "$DOC_CACHE_OUT" | grep -q 'enabled=true but FAILED TO LOAD:.*cache-miss'; then
  ok "doctor distinguishes configured-enabled from loadable (cache-miss is a hard failure)"
else
  bad "doctor did not surface enabled-but-cache-miss as a hard load failure:"$'\n'"$DOC_CACHE_OUT"
fi

# 0.20.0 D4: the platform fence moved from a bare `uname -s` refusal to the
# installer's own REAL dependency (python3; see meta-bridge-install.sh's platform
# gate comment). This gate must therefore pin the NEW contract, not the retired one:
#   (a) Darwin install no longer refuses on platform name — it reaches PAST the
#       platform line to its own toolchain gate, and dies there ONLY when a real
#       dependency is actually missing;
#   (b) with the real dependency present, Darwin clears the platform gate entirely
#       and reaches the external claude-CLI toolchain step (never "unsupported
#       platform", never the retired "not yet verified/certified" wording);
#   (c) meta-bridge-doctor.sh's Darwin RAIL verdict is a SEPARATE, unmoved evidence
#       axis (Hard Rule 17) — it still refuses (nonzero), on a narrowed reason (Q2:
#       start-key no longer needs /proc; per-process environ discovery still does);
#   (d) uninstall was ALREADY open to Darwin (precedent) and is untouched here.
FAKE_UNAME_BIN="$TMP/fake-uname-bin"; mkdir -p "$FAKE_UNAME_BIN"
# Bake the ABSOLUTE bash path into the shebang: the two cells below deliberately
# narrow PATH (no bash on it), and `#!/usr/bin/env bash` would need `env` to find
# `bash` on THAT narrowed PATH — this fixture's own launcher must not depend on it.
cat > "$FAKE_UNAME_BIN/uname" <<SH
#!$(command -v bash)
printf '%s\n' Darwin
SH
chmod +x "$FAKE_UNAME_BIN/uname"

# (a) A minimal PATH carrying ONLY `dirname` (the sole external command
# meta-bridge-install.sh calls before its own python3 check) plus the fake Darwin
# `uname`. No real python3/node/claude can leak in from the host — the death point
# is fully controlled by this fixture, not by what happens to be installed here.
NOPY_BIN="$TMP/nopy-bin"; mkdir -p "$NOPY_BIN"
ln -sf "$(command -v dirname)" "$NOPY_BIN/dirname"
set +e
DARWIN_NOPY_OUT="$(env HOME="$TMP/darwin-nopy-home" XDG_DATA_HOME="$TMP/darwin-nopy-xdg" PATH="$FAKE_UNAME_BIN:$NOPY_BIN" "$BASH" "$REPO/scripts/meta-bridge-install.sh" 2>&1)"
DARWIN_NOPY_CODE=$?
set -e
if [ "$DARWIN_NOPY_CODE" -ne 0 ] \
   && printf '%s\n' "$DARWIN_NOPY_OUT" | grep -q "python3' not on PATH" \
   && ! printf '%s\n' "$DARWIN_NOPY_OUT" | grep -qi 'unsupported platform'; then
  ok "Darwin install clears the platform gate and refuses on the REAL missing dependency (python3), never on platform name"
else bad "Darwin install did not reach the python3 dependency gate as the new fence contract requires:"$'\n'"$DARWIN_NOPY_OUT"; fi

# (b) The mirror proof: Darwin WITH python3+node present must clear the platform
# gate AND the toolchain gate, refusing only because `claude` is absent from this
# fixture's deliberately narrow PATH (never on platform name, never on the retired
# "not yet verified/certified" wording).
OK_BIN="$TMP/darwin-ok-bin"; mkdir -p "$OK_BIN"
ln -sf "$(command -v dirname)" "$OK_BIN/dirname"
ln -sf "$(command -v node)" "$OK_BIN/node"
ln -sf "$(command -v python3)" "$OK_BIN/python3"
set +e
DARWIN_OK_OUT="$(env HOME="$TMP/darwin-ok-home" XDG_DATA_HOME="$TMP/darwin-ok-xdg" PI_CODING_AGENT_DIR="$TMP/darwin-ok-agent" PATH="$FAKE_UNAME_BIN:$OK_BIN" "$BASH" "$REPO/scripts/meta-bridge-install.sh" 2>&1)"
DARWIN_OK_CODE=$?
set -e
if [ "$DARWIN_OK_CODE" -ne 0 ] \
   && printf '%s\n' "$DARWIN_OK_OUT" | grep -q "'claude' CLI not on PATH" \
   && ! printf '%s\n' "$DARWIN_OK_OUT" | grep -qi 'unsupported platform' \
   && ! printf '%s\n' "$DARWIN_OK_OUT" | grep -qi 'not yet verified'; then
  ok "Darwin install with real python3+node clears BOTH the platform and toolchain-part-1 gates, reaching the external claude-CLI step"
else bad "Darwin install with real python3+node did not clear the platform gate as the new contract requires:"$'\n'"$DARWIN_OK_OUT"; fi

# (c) The doctor's RAIL verdict is untouched by the fence change: still nonzero,
# still reaches its final verdict line. Wording is narrowed under Q2/D1 (start-key
# no longer blamed; only per-process environ discovery is), so pin the substring
# that survives that rename, not the retired sentence.
set +e
DARWIN_DOCTOR_OUT="$(env HOME="$DOC_HOME" CLAUDE_CONFIG_DIR="$DOC_CFG" PI_CODING_AGENT_DIR="$DOC_AGENT" ENTWURF_META_SESSIONS_DIR="$DOC_STORE" PATH="$FAKE_UNAME_BIN:$DOC_BIN:$PATH" bash "$REPO/scripts/meta-bridge-doctor.sh" 2>&1)"
DARWIN_DOCTOR_CODE=$?
set -e
if [ "$DARWIN_DOCTOR_CODE" -ne 0 ] && printf '%s\n' "$DARWIN_DOCTOR_OUT" | grep -q 'NOT CERTIFIED' && printf '%s\n' "$DARWIN_DOCTOR_OUT" | grep -q 'meta-bridge doctor: FAIL'; then
  ok "Darwin doctor stays nonzero and reaches its final NOT-CERTIFIED verdict (rail certification is a separate, unmoved axis)"
else bad "Darwin doctor did not hold the rail-certification evidence boundary:"$'\n'"$DARWIN_DOCTOR_OUT"; fi

# (d) Uninstall precedent, unchanged by this lane: it was ALREADY open to Darwin
# before 0.20.0 (legacy-cleanup capability, never install certification).
set +e
DARWIN_UNINSTALL_OUT="$(env HOME="$TMP/darwin-clean-home" XDG_DATA_HOME="$TMP/darwin-clean-xdg" PATH="$FAKE_UNAME_BIN:$PATH" bash "$REPO/scripts/meta-bridge-uninstall.sh" 2>&1)"
DARWIN_UNINSTALL_CODE=$?
set -e
if [ "$DARWIN_UNINSTALL_CODE" -ne 0 ] && printf '%s\n' "$DARWIN_UNINSTALL_OUT" | grep -q 'install state missing' && ! printf '%s\n' "$DARWIN_UNINSTALL_OUT" | grep -q 'unsupported platform'; then
  ok "Darwin uninstall passes the platform gate and reaches honest state preflight (legacy inverse retained)"
else bad "Darwin uninstall was blocked by the support hard-cut instead of reaching honest inverse preflight:"$'\n'"$DARWIN_UNINSTALL_OUT"; fi

# ⓪ 경계 종료 단언: 이 smoke 전체(install 조립 + state + wrapper-uninstall + doctor)가
# 끝난 뒤에도 checkout 안에는 live marketplace source가 생기지 않았다 — source
# origin(repo)과 live artifact(XDG)가 구조적으로 분리됐다는 최종 증명. 미래 회귀가
# repo 내부 ASM을 되살리거나 덮어쓰면(내용 해시 변화 포함) 여기서 잡힌다.
if [ "$(asm_fingerprint)" = "$REPO_ASM_FP_START" ]; then ok "checkout-internal marketplace source is byte-identical before/after — no op created or mutated \$REPO/.assembled (source origin ≠ live artifact)"; else bad "a meta-bridge operation created/mutated \$REPO/pi/meta-bridge/.assembled — repo boundary breached"; fi

echo
if [ "$fail" -eq 0 ]; then echo "smoke-meta-install-state: PASS"; else echo "smoke-meta-install-state: FAIL (see above)"; exit 1; fi
