#!/usr/bin/env bash
# omp-bridge-uninstall.sh — uninstall-omp-bridge: removes the OMP birth extension an
# earlier Entwurf release installed. OMP support was removed on 2026-11-29; this inverse
# is kept for hosts that installed it before then (docs/setup-clean-host.md, "Removing an
# earlier OMP install").
#
# It removes exactly what the ownership state says this package installed, and
# nothing else. No `--force`, no "clean up anything that looks like ours", no removal of
# a unit directory we cannot prove we placed. A no-state host is NOT an empty host: it is
# a host whose ownership we cannot establish, so the answer is a named refusal.
#
# The state is deleted LAST, so an interrupted inverse leaves the authority to retry.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UNIT="entwurf-meta-omp"
DEFAULT_ASM="${XDG_DATA_HOME:-$HOME/.local/share}/entwurf/meta-bridge-omp/.assembled"
ASM="${ENTWURF_OMP_ASM:-$DEFAULT_ASM}"
STATE_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/entwurf/omp-bridge"
STATE_FILE="$STATE_DIR/install-state.json"

die() { echo "[omp-bridge-uninstall] $*" >&2; exit 1; }

# shellcheck source=scripts/omp-bridge-oracle.sh
. "$HERE/omp-bridge-oracle.sh"

AGENT_DIR="$(omp_agent_dir)" || die "refusing: the omp agent directory this host reads is ambiguous (see above)."
UNIT_DIR="$AGENT_DIR/extensions/$UNIT"

[ -L "$STATE_FILE" ] && die "ownership state $STATE_FILE is a symlink — refusing to trust it."
if [ ! -f "$STATE_FILE" ]; then
  die "no ownership state at $STATE_FILE, so nothing here is provably ours. Refusing with zero writes — if $UNIT_DIR is a stale hand-copied unit, remove it by hand."
fi
STATE_FACTS="$(omp_state_read "$STATE_FILE" "$UNIT_DIR" "$ASM")" \
  || die "ownership state $STATE_FILE is corrupt or names a different installation (see above) — refusing with zero writes."
read -r _STATE_VERSION STATE_ENTRY STATE_OWNED <<<"$STATE_FACTS"

# Both final paths are looked at (lstat, not stat) BEFORE the first deletion. The installer
# only ever made real directories there, so a symlink — dangling or not — or any entry that
# is not a directory is something else's: refuse, write nothing, keep the state. "Absent"
# below therefore always means no entry at all.
if [ -L "$UNIT_DIR" ]; then
  die "$UNIT_DIR is a SYMLINK — this installer never creates one, so it is not ours. Refusing with zero writes; remove it by hand."
fi
if [ -L "$ASM" ]; then
  die "the assembly path $ASM is a SYMLINK — this installer never creates one, so it is not ours. Refusing with zero writes; remove it by hand."
fi
if [ -e "$ASM" ] && [ ! -d "$ASM" ]; then
  die "the assembly path $ASM exists but is not a directory — it is not the assembly this install built. Refusing with zero writes; remove it by hand."
fi

if [ -e "$UNIT_DIR" ]; then
  # The installer wrote ownedUnitDir=false BEFORE it placed the unit and flipped it to true
  # only after the placement. A false flag beside an existing directory therefore records
  # that the placement never completed: what sits there is not provably what we placed.
  if [ "$STATE_OWNED" != "true" ]; then
    die "the ownership state records ownedUnitDir=false, so $UNIT_DIR is not provably the unit this install placed. Refusing with zero writes and keeping the state — inspect the directory and remove it by hand, then run this again."
  fi
  if [ ! -f "$UNIT_DIR/$STATE_ENTRY" ]; then
    die "$UNIT_DIR exists but does not carry the entry this install recorded ($STATE_ENTRY) — it is not provably the unit we placed. Refusing with zero writes."
  fi
  rm -rf "$UNIT_DIR"
  echo "[omp-bridge-uninstall] removed the installed unit: $UNIT_DIR"
else
  echo "[omp-bridge-uninstall] the installed unit was already absent: $UNIT_DIR"
fi

if [ -d "$ASM" ]; then
  rm -rf "$ASM"
  echo "[omp-bridge-uninstall] removed the assembly: $ASM"
fi
# The DEFAULT assembly's parent is a directory the installer made for it alone; emptied, it
# goes (an operator file there keeps it). The parent of an ENTWURF_OMP_ASM override is a
# directory the operator named — never ours to remove.
if [ "$ASM" = "$DEFAULT_ASM" ]; then
  rmdir "$(dirname "$ASM")" 2>/dev/null || true
fi

rm -f "$STATE_FILE"
rmdir "$STATE_DIR" 2>/dev/null || true
echo "[omp-bridge-uninstall] ownership state removed: $STATE_FILE"
echo "[omp-bridge-uninstall] DONE. Records are preserved, never deleted (AGENTS.md Hard"
echo "Rule 8): an omp record stays readable and listed, and no Entwurf rail delivers to it."
echo "The receive extension has its own inverse: ./run.sh uninstall-omp-receive. The"
echo "entwurf-bridge key in the OMP mcp.json is removed by hand (docs/setup-clean-host.md,"
echo "Removing an earlier OMP install)."
