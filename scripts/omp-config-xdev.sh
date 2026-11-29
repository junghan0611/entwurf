#!/usr/bin/env bash
# uninstall-omp-config — takes back the `tools.xdev: false` line an earlier Entwurf release
# wrote into omp's config.yml. OMP support was removed on 2026-11-29; this inverse is kept
# for hosts that installed it before then (docs/setup-clean-host.md, "Removing an earlier
# OMP install"). The install-state names the lines to take back, the file is removed only
# when Entwurf created it, and a config that changed since install is refused.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG_PY="$HERE/omp-config-xdev.py"
STATE_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/entwurf/omp-config"
STATE_FILE="$STATE_DIR/install-state.json"

log() { printf '%s\n' "$*"; }
fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }

# shellcheck source=scripts/omp-bridge-oracle.sh
. "$HERE/omp-bridge-oracle.sh"

omp_agent_dir >/dev/null || fail "the omp agent directory this host reads is ambiguous (see above) — refusing to edit a config file under it."

log "[omp-config uninstall]"
set +e
out="$(python3 "$CONFIG_PY" uninstall "$STATE_FILE" 2>&1)"
rc=$?
set -e
case "$rc" in
	0) log "  ok: $out" ;;
	2) log "  note: $out" ;;
	3) fail "refused (symlink) — $out" ;;
	4) fail "invalid state — $out" ;;
	6) fail "refused (the config changed since install) — $out" ;;
	*) fail "uninstall error (rc=$rc) — $out" ;;
esac
# The state directory held only the state; an operator file there keeps it.
rmdir "$STATE_DIR" 2>/dev/null || true
