#!/usr/bin/env bash
# check-omp-uninstall-transition.sh — the proof behind the two kept `uninstall-omp-*`
# commands.
#
# OMP support was removed from the product on 2026-11-29. The installers, doctors and
# smokes went with it; two inverses stay for ONE reason: a host that installed OMP with an
# earlier release still carries two extension directories Entwurf placed inside the vendor's
# agent directory, and the package that placed them owes the operator the way to take them
# back.
#
# The earlier release also wrote one key into the vendor's mcp.json and possibly one line
# into its config.yml. Those have NO inverse here: an edit to a vendor config file could not
# prove the bytes were still Entwurf's, so the operator removes them by hand
# (docs/setup-clean-host.md). This gate holds that boundary too — both files are planted as
# the installers left them and must come out byte-identical.
#
# With the installers gone nothing in this repository can produce an installed host any
# more, so the subject is a CAPTURED one: scripts/fixtures/omp-uninstall-transition holds
# the two ownership states and the two vendor config files exactly as the last installers
# (a12ac891) wrote them, with the two host-specific prefixes replaced by @HOME@ / @REPO@.
# This gate plants that capture in a sandbox, runs the two commands through run.sh, and
# holds both halves of the claim: the two units Entwurf placed are taken back, and nothing
# else moves.
#
# The fixture is evidence, not a snapshot to refresh. It cannot be regenerated — the code
# that wrote it is deleted — so a cell that stops matching it is a regression in an
# inverse, never a reason to edit the capture.
#
# A shell gate rather than a vitest file because its subject is two shell entry points
# and the run.sh arms that reach them. Deterministic: no vendor binary, no network, no
# model; every write lands under one mktemp root.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$HERE/.." && pwd)"
FIX="$HERE/fixtures/omp-uninstall-transition"
export PYTHONDONTWRITEBYTECODE=1

SB="$(mktemp -d -t entwurf-omp-uninstall.XXXXXX)"
trap 'rm -rf "$SB"' EXIT
PASS=0
ok()   { PASS=$((PASS + 1)); printf '  ok    %s\n' "$*"; }
die()  { printf 'FAIL: %s\n' "$*" >&2; [ -n "${OUT:-}" ] && printf '%s\n%s\n' '--- output of the last command ---' "$OUT" >&2; exit 1; }
want() { if eval "$2"; then ok "$1"; else die "$1"; fi; }

# One byte-level digest of a whole tree: every path, its type, and every regular file's
# content. "Zero writes" is asserted against this, not against a list of expected files.
tree_digest() {
	(cd "$1" && find . -mindepth 1 \( -type f -printf 'f %p\n' -exec sha256sum {} \; \) -o \( -type l -printf 'l %p -> %l\n' \) -o \( -type d -printf 'd %p\n' \) | LC_ALL=C sort | sha256sum | cut -d' ' -f1)
}

materialize() { # $1 = fixture name, $2 = destination, $3 = sandbox HOME
	mkdir -p "$(dirname "$2")"
	HOME_ENV="$3" REPO_ENV="$REPO_DIR" python3 - "$FIX/$1" "$2" <<'PY'
import os, sys
text = open(sys.argv[1], encoding="utf-8").read()
text = text.replace("@HOME@", os.environ["HOME_ENV"]).replace("@REPO@", os.environ["REPO_ENV"])
open(sys.argv[2], "w", encoding="utf-8").write(text)
PY
}

# A host as the last installers left it, plus everything Entwurf must NOT touch: another
# extension, a vendor session transcript, a meta-store record and an operator file beside
# the assemblies.
plant_installed_host() { # $1 = sandbox HOME
	local h="$1" agent="$1/.omp/agent" data="$1/.local/share/entwurf"
	mkdir -p "$agent/extensions/entwurf-meta-omp/lib" "$agent/extensions/entwurf-receive-omp/lib" \
		"$agent/extensions/somebody-elses-extension" "$agent/sessions" \
		"$data/meta-bridge-omp/.assembled/entwurf-meta-omp" "$data/omp-receive/.assembled/entwurf-receive-omp" \
		"$data/meta-sessions"
	printf '// installed unit entry\n' > "$agent/extensions/entwurf-meta-omp/index.ts"
	printf '// installed unit entry\n' > "$agent/extensions/entwurf-receive-omp/index.ts"
	printf '// not ours\n' > "$agent/extensions/somebody-elses-extension/index.ts"
	printf '{"type":"session"}\n' > "$agent/sessions/vendor-transcript.jsonl"
	printf '{"schemaVersion":3,"backend":"omp"}\n' > "$data/meta-sessions/20260101T000000-aaaaaa.json"
	materialize omp-bridge.install-state.json "$data/omp-bridge/install-state.json" "$h"
	materialize omp-receive.install-state.json "$data/omp-receive/install-state.json" "$h"
	materialize mcp.after-install.json "$agent/mcp.json" "$h"
	cp "$FIX/config.after-install.yml" "$agent/config.yml"
}

# Every identity and agent-dir carrier of the operator session is stripped, so the
# commands resolve the vendor directory from the sandbox HOME alone.
run_cmd() { # $1 = sandbox HOME, $2 = command, rest = extra env assignments → OUT/RC
	local h="$1" cmd="$2"; shift 2
	set +e
	OUT="$(env -u PI_CODING_AGENT_DIR -u PI_CONFIG_DIR -u PI_PROFILE -u OMP_PROFILE -u ENTWURF_OMP_AGENT_DIR -u ENTWURF_OMP_ASM -u ENTWURF_OMP_RECEIVE_ASM -u PI_SESSION_ID HOME="$h" XDG_DATA_HOME="$h/.local/share" XDG_STATE_HOME="$h/.local/state" XDG_CACHE_HOME="$h/.cache" XDG_CONFIG_HOME="$h/.config" "$@" bash "$REPO_DIR/run.sh" "$cmd" 2>&1)"
	RC=$?
	set -e
}

set_owned_false() { # $1 = state file: the flag as the installer left it before placement
	python3 - "$1" <<'PY'
import json, sys
state = json.load(open(sys.argv[1]))
state["ownedUnitDir"] = False
open(sys.argv[1], "w").write(json.dumps(state, indent=2) + "\n")
PY
}

# ── T1: the transition itself — an installed host, two commands ──
echo "[check-omp-uninstall-transition] T1 installed host → two inverses"
H1="$SB/home-1"; plant_installed_host "$H1"
A1="$H1/.omp/agent"; D1="$H1/.local/share/entwurf"
MCP_BEFORE="$(sha256sum "$A1/mcp.json" | cut -d' ' -f1)"
for cmd in uninstall-omp-receive uninstall-omp-bridge; do
	run_cmd "$H1" "$cmd"
	want "T1: $cmd exits 0 on the captured install" "[ '$RC' -eq 0 ]"
done
want "T1: both installed units and both assemblies are gone [QK:OMP-UNINSTALL-TAKES-BACK-UNITS]" \
	"[ ! -e '$A1/extensions/entwurf-meta-omp' ] && [ ! -e '$A1/extensions/entwurf-receive-omp' ] && [ ! -e '$D1/meta-bridge-omp/.assembled' ] && [ ! -e '$D1/omp-receive/.assembled' ]"
want "T1: both ownership states are gone and no emptied directory of ours is left behind" \
	"[ ! -e '$D1/omp-bridge' ] && [ ! -e '$D1/omp-receive' ] && [ ! -e '$D1/meta-bridge-omp' ]"
want "T1: the vendor's mcp.json and config.yml are byte-identical to what the installers left — no inverse edits a vendor config file [QK:OMP-UNINSTALL-VENDOR-CONFIG-UNTOUCHED]" \
	"[ \"\$(sha256sum '$A1/mcp.json' | cut -d' ' -f1)\" = '$MCP_BEFORE' ] && cmp -s '$A1/config.yml' '$FIX/config.after-install.yml'"
want "T1: another extension, the vendor transcript and the meta-store record are untouched" \
	"[ \"\$(cat '$A1/extensions/somebody-elses-extension/index.ts')\" = '// not ours' ] && [ -f '$A1/sessions/vendor-transcript.jsonl' ] && [ \"\$(cat '$D1/meta-sessions/20260101T000000-aaaaaa.json')\" = '{\"schemaVersion\":3,\"backend\":\"omp\"}' ]"

# ── T2: a host with units but no ownership state — nothing is provably ours ──
echo "[check-omp-uninstall-transition] T2 no ownership state"
H2="$SB/home-2"; plant_installed_host "$H2"
rm -rf "$H2/.local/share/entwurf/omp-bridge" "$H2/.local/share/entwurf/omp-receive/install-state.json"
BEFORE="$(tree_digest "$H2")"
run_cmd "$H2" uninstall-omp-bridge; RC_B=$RC; OUT_B="$OUT"
run_cmd "$H2" uninstall-omp-receive; RC_R=$RC
want "T2: both inverses refuse by name instead of cleaning up what looks like ours [QK:OMP-UNINSTALL-NO-STATE-REFUSES]" \
	"[ '$RC_B' -ne 0 ] && [ '$RC_R' -ne 0 ] && printf '%s' \"\$OUT_B\" | grep -q 'no ownership state'"
want "T2: the whole host is byte-identical after both commands" "[ \"\$(tree_digest '$H2')\" = '$BEFORE' ]"

# ── T3: the state says the unit directory was never placed by this install ──
# The installer wrote ownedUnitDir=false before placement and true after it. A false flag
# beside an existing unit is a directory we cannot prove we placed.
echo "[check-omp-uninstall-transition] T3 unowned unit directory"
H3="$SB/home-3"; plant_installed_host "$H3"
set_owned_false "$H3/.local/share/entwurf/omp-bridge/install-state.json"
set_owned_false "$H3/.local/share/entwurf/omp-receive/install-state.json"
BEFORE="$(tree_digest "$H3")"
run_cmd "$H3" uninstall-omp-bridge; RC_B=$RC; OUT_B="$OUT"
want "T3: the birth inverse refuses an existing unit its state does not own — whole host and state unchanged [QK:OMP-UNINSTALL-UNOWNED-UNIT-REFUSES]" \
	"[ '$RC_B' -ne 0 ] && printf '%s' \"\$OUT_B\" | grep -q 'ownedUnitDir=false' && [ \"\$(tree_digest '$H3')\" = '$BEFORE' ]"
run_cmd "$H3" uninstall-omp-receive
want "T3: the receive inverse refuses the same way — whole host and state unchanged [QK:OMP-UNINSTALL-UNOWNED-RECEIVE-REFUSES]" \
	"[ '$RC' -ne 0 ] && printf '%s' \"\$OUT\" | grep -q 'ownedUnitDir=false' && [ \"\$(tree_digest '$H3')\" = '$BEFORE' ]"
# The other half: with the unit ABSENT, the assembly and the state are still ours to remove.
rm -rf "$H3/.omp/agent/extensions/entwurf-meta-omp"
run_cmd "$H3" uninstall-omp-bridge
want "T3: with the unit absent, an ownedUnitDir=false state still takes back its assembly and itself [QK:OMP-UNINSTALL-UNOWNED-ABSENT-STILL-REMOVES]" \
	"[ '$RC' -eq 0 ] && [ ! -e '$H3/.local/share/entwurf/meta-bridge-omp' ] && [ ! -e '$H3/.local/share/entwurf/omp-bridge' ]"
rm -rf "$H3/.omp/agent/extensions/entwurf-receive-omp"
run_cmd "$H3" uninstall-omp-receive
want "T3: the receive inverse does the same with its unit absent" \
	"[ '$RC' -eq 0 ] && [ ! -e '$H3/.local/share/entwurf/omp-receive' ]"

# ── T4: an ownership state that names a different installation ──
echo "[check-omp-uninstall-transition] T4 state names another installation"
H4="$SB/home-4"; plant_installed_host "$H4"
materialize omp-bridge.install-state.json "$H4/.local/share/entwurf/omp-bridge/install-state.json" "$SB/some-other-home"
BEFORE="$(tree_digest "$H4")"
run_cmd "$H4" uninstall-omp-bridge
want "T4: a state whose paths are not this installation's removes nothing [QK:OMP-UNINSTALL-FOREIGN-STATE-REFUSES]" \
	"[ '$RC' -ne 0 ] && printf '%s' \"\$OUT\" | grep -q 'names a different installation' && [ \"\$(tree_digest '$H4')\" = '$BEFORE' ]"

# ── T5: the unit path is a symlink — the installers never created one ──
echo "[check-omp-uninstall-transition] T5 symlinked unit"
H5="$SB/home-5"; plant_installed_host "$H5"
mkdir -p "$SB/elsewhere"; printf '// operator data\n' > "$SB/elsewhere/index.ts"
rm -rf "$H5/.omp/agent/extensions/entwurf-receive-omp"
ln -s "$SB/elsewhere" "$H5/.omp/agent/extensions/entwurf-receive-omp"
BEFORE="$(tree_digest "$H5")"
run_cmd "$H5" uninstall-omp-receive
want "T5: a symlinked unit is refused and its target survives" \
	"[ '$RC' -ne 0 ] && printf '%s' \"\$OUT\" | grep -q 'SYMLINK' && [ -f '$SB/elsewhere/index.ts' ] && [ \"\$(tree_digest '$H5')\" = '$BEFORE' ]"

# ── T8: something unexpected sits at a final path — refused before the first deletion ──
# Each cell runs BOTH inverses against a freshly planted host; in each, the whole tree
# (ownership state included) must come out byte-identical.
unexpected_cell() { # $1 = cell name, $2 = function that damages a planted host → sets CELL_OK, CELL_OUT
	local name="$1" damage="$2" h before
	CELL_OK=1; CELL_OUT=""
	for cmd in uninstall-omp-bridge uninstall-omp-receive; do
		h="$SB/home-8-$name-$cmd"; plant_installed_host "$h"
		"$damage" "$h"
		before="$(tree_digest "$h")"
		run_cmd "$h" "$cmd"
		CELL_OUT="$CELL_OUT$OUT"
		if [ "$RC" -eq 0 ] || [ "$(tree_digest "$h")" != "$before" ]; then CELL_OK=0; fi
	done
}
dangling_units() {
	rm -rf "$1/.omp/agent/extensions/entwurf-meta-omp" "$1/.omp/agent/extensions/entwurf-receive-omp"
	ln -s "$1/nowhere" "$1/.omp/agent/extensions/entwurf-meta-omp"
	ln -s "$1/nowhere" "$1/.omp/agent/extensions/entwurf-receive-omp"
}
file_assemblies() {
	rm -rf "$1/.local/share/entwurf/meta-bridge-omp/.assembled" "$1/.local/share/entwurf/omp-receive/.assembled"
	printf 'operator file\n' > "$1/.local/share/entwurf/meta-bridge-omp/.assembled"
	printf 'operator file\n' > "$1/.local/share/entwurf/omp-receive/.assembled"
}
linked_assemblies() {
	rm -rf "$1/.local/share/entwurf/meta-bridge-omp/.assembled" "$1/.local/share/entwurf/omp-receive/.assembled"
	mkdir -p "$1/operator-dir"; printf 'operator data\n' > "$1/operator-dir/keep"
	ln -s "$1/operator-dir" "$1/.local/share/entwurf/meta-bridge-omp/.assembled"
	ln -s "$1/operator-dir" "$1/.local/share/entwurf/omp-receive/.assembled"
}
echo "[check-omp-uninstall-transition] T8 unexpected entry at a final path"
unexpected_cell dangling dangling_units
want "T8: a DANGLING unit symlink is not 'absent' — both inverses refuse, tree and state unchanged [QK:OMP-UNINSTALL-DANGLING-UNIT-REFUSES]" \
	"[ '$CELL_OK' -eq 1 ] && printf '%s' \"\$CELL_OUT\" | grep -q 'SYMLINK'"
unexpected_cell asmfile file_assemblies
want "T8: an assembly path that is a regular file is refused by both inverses, tree and state unchanged [QK:OMP-UNINSTALL-ASSEMBLY-FILE-REFUSES]" \
	"[ '$CELL_OK' -eq 1 ] && printf '%s' \"\$CELL_OUT\" | grep -q 'not a directory'"
unexpected_cell asmlink linked_assemblies
want "T8: an assembly path that is a symlink to a directory is refused by both inverses — the operator's link and its target survive [QK:OMP-UNINSTALL-ASSEMBLY-LINK-REFUSES]" \
	"[ '$CELL_OK' -eq 1 ] && printf '%s' \"\$CELL_OUT\" | grep -q 'assembly path .* is a SYMLINK'"

# ── T6: an assembly the operator placed elsewhere (ENTWURF_OMP_ASM) ──
# The override's parent is a directory the operator named. The assembly inside it is ours;
# the parent is not, even when removing the assembly leaves it empty.
echo "[check-omp-uninstall-transition] T6 operator-named assembly path"
H7="$SB/home-7"; plant_installed_host "$H7"
OVR="$H7/operator-place/.assembled"
mkdir -p "$OVR/entwurf-meta-omp"
ASM_ENV="$OVR" python3 - "$H7/.local/share/entwurf/omp-bridge/install-state.json" <<'PY'
import json, os, sys
state = json.load(open(sys.argv[1]))
state["assemblyPath"] = os.environ["ASM_ENV"]
open(sys.argv[1], "w").write(json.dumps(state, indent=2) + "\n")
PY
run_cmd "$H7" uninstall-omp-bridge ENTWURF_OMP_ASM="$OVR"
want "T6: the overridden assembly is removed and its operator-named parent survives, empty [QK:OMP-UNINSTALL-OVERRIDE-PARENT-KEPT]" \
	"[ '$RC' -eq 0 ] && [ ! -e '$OVR' ] && [ -d '$H7/operator-place' ] && [ ! -e '$H7/.omp/agent/extensions/entwurf-meta-omp' ]"

# ── T7: an inherited pi-shaped agent-dir variable — which harness it addresses is unknown ──
echo "[check-omp-uninstall-transition] T7 ambiguous agent directory"
H6="$SB/home-6"; plant_installed_host "$H6"
BEFORE="$(tree_digest "$H6")"
for cmd in uninstall-omp-bridge uninstall-omp-receive; do
	run_cmd "$H6" "$cmd" PI_CODING_AGENT_DIR="$H6/.pi/agent"
	want "T7: $cmd refuses to guess under an inherited PI_CODING_AGENT_DIR" "[ '$RC' -ne 0 ] && printf '%s' \"\$OUT\" | grep -q 'ambiguous'"
done
want "T7: neither refusal wrote anything" "[ \"\$(tree_digest '$H6')\" = '$BEFORE' ]"

echo ""
echo "check-omp-uninstall-transition: $PASS checks passed (sandbox only — no host path, vendor binary, record or transcript was touched)"
