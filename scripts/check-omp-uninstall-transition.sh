#!/usr/bin/env bash
# check-omp-uninstall-transition.sh — the proof behind the four kept `uninstall-omp-*`
# commands.
#
# OMP support was removed from the product on 2026-11-29. The installers, doctors and
# smokes went with it; the four inverses stay for ONE reason: a host that installed OMP
# with an earlier release still carries Entwurf-owned bytes inside the vendor's agent
# directory, and the package that wrote them owes the operator the way to take them back.
#
# With the installers gone nothing in this repository can produce an installed host any
# more, so the subject is a CAPTURED one: scripts/fixtures/omp-uninstall-transition holds
# the four ownership states and the two vendor config files exactly as the last installers
# (a12ac891) wrote them, with the two host-specific prefixes replaced by @HOME@ / @REPO@.
# This gate plants that capture in a sandbox, runs the four commands through run.sh, and
# holds both halves of the claim: everything Entwurf wrote is taken back, and nothing it
# did not write moves.
#
# The fixture is evidence, not a snapshot to refresh. It cannot be regenerated — the code
# that wrote it is deleted — so a cell that stops matching it is a regression in an
# inverse, never a reason to edit the capture.
#
# A shell gate rather than a vitest file because its subject is four shell entry points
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
	materialize omp-mcp.install-state.json "$data/omp-mcp/install-state.json" "$h"
	materialize omp-config.install-state.json "$data/omp-config/install-state.json" "$h"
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

want "fixture: the captured config postimage is the bytes its ownership state vouches for" \
	"[ \"\$(sha256sum '$FIX/config.after-install.yml' | cut -d' ' -f1)\" = \"\$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))[\"postimageSha256\"])' '$FIX/omp-config.install-state.json')\" ]"

# ── T1: the transition itself — an installed host, four commands, a clean host ──
echo "[check-omp-uninstall-transition] T1 installed host → four inverses"
H1="$SB/home-1"; plant_installed_host "$H1"
A1="$H1/.omp/agent"; D1="$H1/.local/share/entwurf"
for cmd in uninstall-omp-receive uninstall-omp-bridge uninstall-omp-mcp uninstall-omp-config; do
	run_cmd "$H1" "$cmd"
	want "T1: $cmd exits 0 on the captured install" "[ '$RC' -eq 0 ]"
done
want "T1: both installed units and both assemblies are gone [QK:OMP-UNINSTALL-TAKES-BACK-UNITS]" \
	"[ ! -e '$A1/extensions/entwurf-meta-omp' ] && [ ! -e '$A1/extensions/entwurf-receive-omp' ] && [ ! -e '$D1/meta-bridge-omp/.assembled' ] && [ ! -e '$D1/omp-receive/.assembled' ]"
want "T1: the vendor config is byte-identical to its pre-install capture [QK:OMP-UNINSTALL-CONFIG-BYTE-RESTORE]" \
	"cmp -s '$A1/config.yml' '$FIX/config.before-install.yml'"
want "T1: the MCP file lost exactly our key and kept the operator's server [QK:OMP-UNINSTALL-MCP-KEEPS-FOREIGN]" \
	"python3 -c 'import json,sys; a=json.load(open(sys.argv[1])); b=json.load(open(sys.argv[2])); sys.exit(0 if a==b and \"entwurf-bridge\" not in a[\"mcpServers\"] and \"foreign-server\" in a[\"mcpServers\"] else 1)' '$A1/mcp.json' '$FIX/mcp.before-install.json'"
want "T1: all four ownership states are gone — nothing is left claiming an install" \
	"[ ! -e '$D1/omp-bridge/install-state.json' ] && [ ! -e '$D1/omp-receive/install-state.json' ] && [ ! -e '$D1/omp-mcp/install-state.json' ] && [ ! -e '$D1/omp-config/install-state.json' ]"
want "T1: no emptied directory of ours is left behind (the four state dirs and the birth assembly's parent)" \
	"[ ! -e '$D1/omp-bridge' ] && [ ! -e '$D1/omp-receive' ] && [ ! -e '$D1/omp-mcp' ] && [ ! -e '$D1/omp-config' ] && [ ! -e '$D1/meta-bridge-omp' ]"
want "T1: another extension, the vendor transcript and the meta-store record are untouched" \
	"[ \"\$(cat '$A1/extensions/somebody-elses-extension/index.ts')\" = '// not ours' ] && [ -f '$A1/sessions/vendor-transcript.jsonl' ] && [ \"\$(cat '$D1/meta-sessions/20260101T000000-aaaaaa.json')\" = '{\"schemaVersion\":3,\"backend\":\"omp\"}' ]"

# ── T2: a host with units but no ownership state — nothing is provably ours ──
echo "[check-omp-uninstall-transition] T2 no ownership state"
H2="$SB/home-2"; plant_installed_host "$H2"
rm -rf "$H2/.local/share/entwurf/omp-bridge" "$H2/.local/share/entwurf/omp-receive/install-state.json" \
	"$H2/.local/share/entwurf/omp-mcp" "$H2/.local/share/entwurf/omp-config"
BEFORE="$(tree_digest "$H2")"
run_cmd "$H2" uninstall-omp-bridge; RC_B=$RC; OUT_B="$OUT"
run_cmd "$H2" uninstall-omp-receive; RC_R=$RC
want "T2: the two unit inverses refuse by name instead of cleaning up what looks like ours [QK:OMP-UNINSTALL-NO-STATE-REFUSES]" \
	"[ '$RC_B' -ne 0 ] && [ '$RC_R' -ne 0 ] && printf '%s' \"\$OUT_B\" | grep -q 'no ownership state'"
run_cmd "$H2" uninstall-omp-mcp; RC_M=$RC
run_cmd "$H2" uninstall-omp-config; RC_C=$RC
want "T2: the two config inverses report nothing to undo" "[ '$RC_M' -eq 0 ] && [ '$RC_C' -eq 0 ]"
want "T2: the whole host is byte-identical after all four commands" "[ \"\$(tree_digest '$H2')\" = '$BEFORE' ]"

# ── T3: the vendor config changed after install — the operator's later edit wins ──
echo "[check-omp-uninstall-transition] T3 config edited since install"
H3="$SB/home-3"; plant_installed_host "$H3"
printf 'theme: dark\n' >> "$H3/.omp/agent/config.yml"
BEFORE="$(tree_digest "$H3")"
run_cmd "$H3" uninstall-omp-config
want "T3: a config that no longer matches the recorded postimage is refused, never edited blind [QK:OMP-UNINSTALL-CONFIG-DRIFT-REFUSES]" \
	"[ '$RC' -ne 0 ] && printf '%s' \"\$OUT\" | grep -q 'changed since' && [ \"\$(tree_digest '$H3')\" = '$BEFORE' ]"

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

# ── T6: an inherited pi-shaped agent-dir variable — which harness it addresses is unknown ──
echo "[check-omp-uninstall-transition] T6 ambiguous agent directory"
H6="$SB/home-6"; plant_installed_host "$H6"
BEFORE="$(tree_digest "$H6")"
for cmd in uninstall-omp-bridge uninstall-omp-receive uninstall-omp-mcp uninstall-omp-config; do
	run_cmd "$H6" "$cmd" PI_CODING_AGENT_DIR="$H6/.pi/agent"
	want "T6: $cmd refuses to guess under an inherited PI_CODING_AGENT_DIR" "[ '$RC' -ne 0 ] && printf '%s' \"\$OUT\" | grep -q 'ambiguous'"
done
want "T6: none of the four refusals wrote anything" "[ \"\$(tree_digest '$H6')\" = '$BEFORE' ]"

echo ""
echo "check-omp-uninstall-transition: $PASS checks passed (sandbox only — no host path, vendor binary, record or transcript was touched)"
