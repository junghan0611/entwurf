#!/usr/bin/env python3
"""Take back the one operator setting an earlier Entwurf release wrote: ``tools.xdev: false``.

stdlib only. OMP support was removed on 2026-11-29 and the writer half of this file went
with it; what remains is the inverse, kept so a host that installed OMP with an earlier
release can still have Entwurf's line removed from the vendor's ``config.yml``.

Ownership, as the writer recorded it:

* The config file is the VENDOR's. The install-state names exactly the lines Entwurf
  added, so the inverse takes back those bytes and nothing else.
* A config that no longer matches the recorded postimage is refused. The operator edited
  it after install, and a blind edit there would take back somebody else's bytes.

Exit codes: 0 ok · 2 nothing to do (no state) · 3 refused (symlink) · 4 unreadable or
invalid state · 5 usage · 6 refused (the file changed since install).
"""

from __future__ import annotations

import hashlib
import json
import os
import sys

STATE_SCHEMA = 1


def die(code: int, message: str) -> None:
    sys.stderr.write(message.rstrip("\n") + "\n")
    raise SystemExit(code)


def sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def write_config(path: str, lines: list[str]) -> str:
    text = "\n".join(lines) + "\n"
    parent = os.path.dirname(path) or "."
    os.makedirs(parent, exist_ok=True)
    tmp = f"{path}.entwurf-tmp"
    with open(tmp, "w", encoding="utf-8") as handle:
        handle.write(text)
    os.replace(tmp, path)
    return text


def do_uninstall(state_file: str) -> None:
    if not os.path.exists(state_file):
        die(2, f"no install-state at {state_file} — entwurf never wrote this setting on this host")
    try:
        with open(state_file, "r", encoding="utf-8") as handle:
            state = json.load(handle)
    except (OSError, ValueError):
        die(4, f"install-state at {state_file} is unreadable — refusing to guess what to take back")
    if not isinstance(state, dict) or state.get("schemaVersion") != STATE_SCHEMA:
        die(4, f"install-state at {state_file} is not schemaVersion {STATE_SCHEMA} — refusing")

    config_path = state.get("configPath")
    action = state.get("action")
    inserted = state.get("insertedLines")
    if not isinstance(config_path, str) or not isinstance(inserted, list):
        die(4, f"install-state at {state_file} is malformed — refusing")

    if action == "already-false":
        os.remove(state_file)
        print(f"nothing to take back ({config_path} already had tools.xdev: false); state cleared")
        return

    if os.path.islink(config_path):
        die(3, f"refusing: {config_path} is now a symlink — entwurf never writes through a link")
    if not os.path.exists(config_path):
        os.remove(state_file)
        print(f"{config_path} is already gone; state cleared")
        return

    with open(config_path, "r", encoding="utf-8") as handle:
        current = handle.read()
    if sha256(current) != state.get("postimageSha256"):
        die(
            6,
            f"refusing: {config_path} changed since entwurf wrote it. Remove the tools.xdev line "
            "yourself if you want it gone — a blind edit here would take back somebody else's bytes.",
        )

    if action == "created-file":
        os.remove(config_path)
        os.remove(state_file)
        print(f"removed {config_path} (entwurf created it); state cleared")
        return

    lines = current.splitlines()
    for line in reversed(inserted):
        if line in lines:
            lines.remove(line)
        else:
            die(6, f"refusing: the line {line!r} entwurf added is no longer in {config_path}")
    write_config(config_path, lines)
    os.remove(state_file)
    print(f"took back {len(inserted)} line(s) from {config_path}; state cleared")


def main(argv: list[str]) -> None:
    if len(argv) != 3 or argv[1] != "uninstall":
        die(5, "usage: omp-config-xdev.py uninstall <state-file>")
    do_uninstall(argv[2])


if __name__ == "__main__":
    main(sys.argv)
