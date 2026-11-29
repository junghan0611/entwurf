#!/usr/bin/env python3
"""Take back the one server key an earlier Entwurf release wrote into omp's MCP file.

stdlib only. OMP support was removed on 2026-11-29 and the install and doctor halves of
this file went with it; what remains is the inverse, kept so a host that installed OMP
with an earlier release can still have Entwurf's ``mcpServers.entwurf-bridge`` entry
removed from ``<omp agent dir>/mcp.json``.

The install-state is the sole authority: it names the file that was written and the
value the key held before (``preimage``). Every other server in the file is the
operator's and is written back unchanged.

Exit codes: 0 ok · 2 nothing to do (no state) · 3 refused (symlink) · 4 unreadable or
invalid config/state · 5 usage.
"""

import json
import os
import sys
import tempfile

STATE_SCHEMA_VERSION = 1

# The one key the retired installer owned.
SERVER_KEY = "entwurf-bridge"


def die(code: int, message: str) -> "None":
    sys.stderr.write(message.rstrip("\n") + "\n")
    raise SystemExit(code)


def load_object(path: str, label: str) -> dict:
    try:
        with open(path, "r", encoding="utf-8") as handle:
            raw = handle.read()
    except OSError as error:
        die(4, f"omp-mcp: cannot read {label} {path}: {error}")
    if not raw.strip():
        return {}
    try:
        value = json.loads(raw)
    except json.JSONDecodeError as error:
        die(4, f"omp-mcp: {label} {path} is not valid JSON: {error}")
    if not isinstance(value, dict):
        die(4, f"omp-mcp: {label} {path} top-level must be a JSON object")
    return value


def atomic_write(path: str, value: dict) -> None:
    directory = os.path.dirname(os.path.abspath(path))
    os.makedirs(directory, exist_ok=True)
    fd, temporary = tempfile.mkstemp(dir=directory, prefix=".omp-mcp-", suffix=".json")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(value, handle, indent=2)
            handle.write("\n")
        os.replace(temporary, path)
    except BaseException:
        try:
            os.unlink(temporary)
        except FileNotFoundError:
            pass
        raise


def checked_state(state_path: str) -> dict:
    state = load_object(state_path, "install-state")
    required = (
        "managedConfigPath",
        "serverKey",
        "command",
        "args",
        "detectMode",
        "configExistedBefore",
        "preimage",
    )
    if state.get("schemaVersion") != STATE_SCHEMA_VERSION or any(key not in state for key in required):
        die(4, f"omp-mcp: install-state {state_path} has an unsupported shape")
    if state.get("serverKey") != SERVER_KEY:
        die(4, f"omp-mcp: install-state {state_path} serverKey is not {SERVER_KEY}")
    return state


def uninstall(state_path: str) -> None:
    if not os.path.exists(state_path):
        die(2, f"omp-mcp: no install-state at {state_path} — nothing to undo")
    state = checked_state(state_path)
    config_path = state.get("managedConfigPath")
    if not isinstance(config_path, str) or not os.path.isabs(config_path):
        die(4, f"omp-mcp: install-state {state_path} has no absolute managedConfigPath")
    if os.path.islink(config_path):
        die(3, f"omp-mcp: refusing to uninstall — {config_path} became a symlink (someone else's SSOT)")

    if os.path.exists(config_path):
        data = load_object(config_path, "config")
        servers = data.get("mcpServers")
        if isinstance(servers, dict):
            preimage = state.get("preimage")
            if preimage is None:
                servers.pop(SERVER_KEY, None)
            else:
                servers[SERVER_KEY] = preimage
            created = state.get("detectMode") == "created-new" and state.get("configExistedBefore") is False
            # We created this file, and nothing but our own two keys is left in it. The
            # honest inverse of "created-new" is an absent file — a stub carrying only a
            # $schema line would be an artifact of ours surviving our own removal.
            only_ours = created and len(servers) == 0 and set(data.keys()) <= {"mcpServers", "$schema"}
            if only_ours:
                os.remove(config_path)
            else:
                atomic_write(config_path, data)

    os.remove(state_path)
    sys.stdout.write(f"uninstalled {config_path}\n")


def main(argv: list[str]) -> None:
    if len(argv) != 3 or argv[1] != "uninstall":
        die(5, "usage: omp-mcp-config.py uninstall <state-path>")
    uninstall(argv[2])


if __name__ == "__main__":
    main(sys.argv)
