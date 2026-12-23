#!/usr/bin/env bash
# check-meta-doctor-oracle — detection-power gate for meta-bridge-doctor.sh (#51).
#
# WHY THIS EXISTS. `doctor-meta-bridge` was made the release oracle: the recovery of a
# broken host is judged by ITS exit code and nothing else. But until this gate, the
# doctor's GREEN path was the one verification surface in this repo with zero mutation
# coverage. `smoke-meta-install-state` drives the doctor twice and BOTH drives expect
# exit 1, and neither fixture has a plugin cache — so the installed-form classification
# and the synthetic owner join never executed under any gate. An oracle nobody has ever
# seen say PASS, and that nobody has ever forced to say FAIL, is a hope, not an oracle.
#
# WHAT IT PROVES. One healthy fixture must reach `meta-bridge doctor: PASS`, and each
# planted defect must flip it to FAIL *with the message that names that defect*. Exit
# code alone would be a vacuous pass: several of these defects are one section apart,
# and a doctor that goes red for the wrong reason sends an operator to the wrong place.
#
# WHAT IT DOES NOT PROVE. The host-shell matrix (dash/zsh × command shape) is #51 gate
# 1's job and is deliberately not built before the exec-form B/B2 verdict. This gate
# drives whatever shell the doctor drives.
#
# FIXTURE HONESTY. The plugin ASSEMBLY is real — `meta-bridge-install.sh` runs, with a
# fake `claude` on PATH. The Claude plugin CACHE is NOT real: the fake CLI cannot copy
# an artifact into its cache the way the real `claude plugin install` does, so this gate
# PLANTS the cache from the assembled bundle. Every claim below is worded to that line.
# The user-scope MCP entry IS real in the only sense that matters here: the fake CLI's
# `mcp add` writes the same `~/.claude.json` shape Claude writes, and the delivery
# self-diagnostic then SPAWNS that live command for an actual `tools/call entwurf_v2`.
#
# Offline / hermetic. Deps: bash + node + python3. Swaps HOME and every writable XDG
# root plus the agent dir (rule 11), and fences the operator's real data tree on exit.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
MKT_NAME="meta-bridge-local"
PLUGIN="entwurf-meta-receive"

command -v python3 >/dev/null || { echo "FAIL: python3 not on PATH"; exit 1; }
command -v node >/dev/null || { echo "FAIL: node not on PATH"; exit 1; }

fail=0
ok()  { echo "  ok    $*"; }
bad() { echo "  FAIL  $*"; fail=1; }

TMP="$(mktemp -d -t entwurf-doctor-oracle.XXXXXX)"

# Rule 11 self-fence: capture the operator's REAL data tree before anything runs, and
# compare on every exit path. A green sandbox claim is worth nothing if the gate wrote
# through an inherited XDG root while making it.
REAL_DATA_ROOT="${XDG_DATA_HOME:-$HOME/.local/share}/entwurf"
REAL_DATA_BEFORE="$( (find "$REAL_DATA_ROOT" -type f -print0 2>/dev/null | sort -z | xargs -0r sha256sum) 2>/dev/null || true)"

BRIDGE_PID=""
cleanup() {
  [ -n "$BRIDGE_PID" ] && kill "$BRIDGE_PID" 2>/dev/null || true
  local after
  after="$( (find "$REAL_DATA_ROOT" -type f -print0 2>/dev/null | sort -z | xargs -0r sha256sum) 2>/dev/null || true)"
  if [ "$REAL_DATA_BEFORE" != "$after" ]; then
    echo "  FAIL  SELF-FENCE: this gate mutated the operator's REAL install-state tree ($REAL_DATA_ROOT)" >&2
    rm -rf "$TMP"
    exit 1
  fi
  rm -rf "$TMP"
}
trap cleanup EXIT

# --- sandbox: HOME and EVERY writable XDG root move together (rule 11) -------
export HOME="$TMP/home"
export XDG_DATA_HOME="$TMP/xdg-data"
export XDG_STATE_HOME="$TMP/xdg-state"
export XDG_CACHE_HOME="$TMP/xdg-cache"
export CLAUDE_CONFIG_DIR="$HOME/.claude"
export PI_CODING_AGENT_DIR="$TMP/agent"
AGENT="$PI_CODING_AGENT_DIR"
CACHE_DIR="$CLAUDE_CONFIG_DIR/plugins/cache/$MKT_NAME/$PLUGIN"
PLANTED="$CACHE_DIR/0.1.0"
mkdir -p "$CLAUDE_CONFIG_DIR" "$AGENT" "$XDG_DATA_HOME" "$XDG_STATE_HOME" "$XDG_CACHE_HOME"
echo '{}' > "$CLAUDE_CONFIG_DIR/settings.json"
echo '{}' > "$HOME/.claude.json"

echo "check-meta-doctor-oracle (sandbox=$TMP)"

# --- fake claude CLI ---------------------------------------------------------
# Answers every subcommand install + doctor invoke. installPath is the field the doctor
# uses as the authority for WHICH cached artifact Claude loads; FAKE_NO_INSTALL_PATH
# drops it so the ambiguity path can be exercised.
BIN="$TMP/bin"
mkdir -p "$BIN"
cat > "$BIN/claude" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FAKE_CLAUDE_LOG"
case "$1${2:+ $2}${3:+ $3}" in
  "--version")
    echo "2.1.306 (Claude Code)" ;;
  "plugin list --json")
    # FAKE_NO_JSON stands in for a Claude floor with no --json surface at all.
    [ "${FAKE_NO_JSON:-0}" = 1 ] && exit 0
    if [ "${FAKE_NO_INSTALL_PATH:-0}" = 1 ]; then
      printf '%s\n' '[{"id":"entwurf-meta-receive@meta-bridge-local","version":"0.1.0","enabled":true}]'
    else
      printf '[{"id":"entwurf-meta-receive@meta-bridge-local","version":"0.1.0","enabled":true,"installPath":"%s"}]\n' "$FAKE_INSTALL_PATH"
    fi ;;
  "plugin list"*)
    printf '%s\n' "entwurf-meta-receive@meta-bridge-local" "  Status: enabled"
    exit "${FAKE_PLUGIN_LIST_RC:-0}" ;;
  "mcp add"*)
    # Real Claude persists user-scope MCP into ~/.claude.json, and the doctor's delivery
    # self-diagnostic drives EXACTLY that live entry. A fake CLI that swallowed `mcp add`
    # would leave the fixture with no live command, so the healthy control could never
    # reach the delivery axis at all. Parse the installer's real argv shape
    # (`-s user <name> -e K=V ... -- <cmd> [args]`) and write what Claude would write.
    shift 2
    python3 - "$@" <<'PY'
import json, os, sys
argv, env, name, cmd, i = sys.argv[1:], {}, None, [], 0
while i < len(argv):
    a = argv[i]
    if a == "-s":
        i += 2; continue
    if a == "-e":
        k, _, v = argv[i + 1].partition("="); env[k] = v; i += 2; continue
    if a == "--":
        cmd = argv[i + 1:]; break
    if name is None:
        name = a
    i += 1
p = os.path.join(os.path.expanduser("~"), ".claude.json")
try:
    d = json.load(open(p, encoding="utf-8"))
except Exception:
    d = {}
if not isinstance(d, dict):
    d = {}
d.setdefault("mcpServers", {})[name] = {
    "type": "stdio",
    "command": cmd[0] if cmd else "",
    "args": cmd[1:],
    "env": env,
}
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
    exit 0 ;;
  "mcp remove"*)
    python3 - "${3:-}" <<'PY'
import json, os, sys
p = os.path.join(os.path.expanduser("~"), ".claude.json")
try:
    d = json.load(open(p, encoding="utf-8"))
except Exception:
    sys.exit(0)
if isinstance(d, dict) and isinstance(d.get("mcpServers"), dict):
    d["mcpServers"].pop(sys.argv[1], None)
    json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
    exit 0 ;;
  "mcp get"*)
    # The rows as Claude Code 2.1.357 prints them (#185), scope suffix and indent included.
    printf '%s\n' "entwurf-bridge:" "  Scope: ${FAKE_MCP_SCOPE:-User config (available in all your projects)}" \
      "  Status: ${FAKE_MCP_STATUS:-✔ Connected}" "  Type: stdio" "  Args: ${FAKE_MCP_ARGS:-start.sh}"
    [ "${FAKE_MCP_RC:-0}" != 0 ] && exit "$FAKE_MCP_RC"
    # FAKE_MCP_TAIL keeps the CLI writing past the pipe buffer, so any reader that
    # leaves early would SIGPIPE it — the deterministic form of the flake that a
    # `cli | grep -q` probe turns into a false negative.
    [ -n "${FAKE_MCP_TAIL:-}" ] && { cat "$FAKE_MCP_TAIL"; exit $?; }
    exit 0 ;;
  *) : ;;
esac
exit 0
SH
chmod +x "$BIN/claude"
python3 - "$TMP/mcp-tail" <<'PY'
from pathlib import Path
import sys
Path(sys.argv[1]).write_bytes(b"x" * (128 * 1024))  # > the usual 64 KiB pipe buffer
PY
export PATH="$BIN:$PATH"
export FAKE_INSTALL_PATH="$PLANTED"
export FAKE_CLAUDE_LOG="$TMP/fake-claude.log"
: > "$FAKE_CLAUDE_LOG"

# --- 1. REAL assembly via the real installer --------------------------------
if bash "$REPO/scripts/meta-bridge-install.sh" >"$TMP/install.log" 2>&1; then
  ok "real meta-bridge-install.sh assembles under the sandbox XDG (fake claude CLI, real assembly)"
else
  bad "real install-meta-bridge failed in the sandbox:"$'\n'"$(sed 's/^/        install| /' "$TMP/install.log")"$'\n'"$(sed 's/^/        claude| /' "$FAKE_CLAUDE_LOG")"
  echo; echo "check-meta-doctor-oracle: FAIL (see above)"; exit 1
fi

ASM="$XDG_DATA_HOME/entwurf/meta-bridge/.assembled"
# PLANTED cache — the fake CLI cannot materialize Claude's plugin cache, so this gate
# copies the assembled bundle into the cache layout the doctor reads. Stated plainly so
# nobody later reads this gate as proof that `claude plugin install` itself works.
mkdir -p "$PLANTED"
cp -r "$ASM/$PLUGIN/." "$PLANTED/"
ok "plugin cache PLANTED from the assembled bundle (fixture, not a real \`claude plugin install\`): $PLANTED"
cp -r "$PLANTED" "$TMP/pristine-cache"

# --- 2. live owner fixture ---------------------------------------------------
# THIS shell stands in for Claude. Drive the installed owner ARGV the way Claude execs
# an exec-form hook — resolving ${CLAUDE_PLUGIN_ROOT} per element as a plain string,
# with no shell — as a foreground child. hook-launch.sh then `exec`s the payload, so the
# hook's parent is $$ and it keys sender+receiver markers to $$.
mapfile -t HOOK_ARGV < <(python3 -c '
import json, sys
d = json.load(open(sys.argv[1], encoding="utf-8"))
leaf = d["hooks"]["SessionStart"][0]["hooks"][0]
root = sys.argv[2]
print(leaf["command"].replace("${CLAUDE_PLUGIN_ROOT}", root))
for a in leaf["args"]:
    print(a.replace("${CLAUDE_PLUGIN_ROOT}", root))
' "$PLANTED/hooks/hooks.json" "$PLANTED")
printf '%s' '{"session_id":"oracle-native-1","transcript_path":"/tmp/entwurf-oracle-transcript.jsonl","cwd":"/tmp","hook_event_name":"SessionStart","model":{"id":"oracle-model"}}' > "$TMP/hook-input.json"
if env CLAUDE_PLUGIN_ROOT="$PLANTED" "${HOOK_ARGV[@]}" < "$TMP/hook-input.json" > "$TMP/hook-run.txt" 2>&1 \
   && [ -f "$AGENT/meta-senders/claude-code/$$.json" ]; then
  ok "installed owner argv keyed its sender marker to this stand-in Claude pid ($$)"
else
  bad "owner fixture drive failed: $(tr '\n' ' ' < "$TMP/hook-run.txt" | cut -c1-300)"
fi
# The INSTALLED closure, not the checkout, committed the arm binding (#147 L2 B1): the record
# and the receiver marker the planted bundle wrote carry the same fresh value. A bundle missing
# the lock module its hook imports could not have loaded far enough to write either.
if python3 - "$AGENT" <<'PY'
import glob, json, os, re, sys
agent = sys.argv[1]
recs = [json.load(open(f)) for f in glob.glob(os.path.join(agent, "meta-sessions", "*.meta.json"))]
rec = next(r for r in recs if r.get("nativeSessionId") == "oracle-native-1")
marker = json.load(open(os.path.join(agent, "meta-receivers", f"{rec['gardenId']}.json")))
value = rec.get("attachIncarnation")
sys.exit(0 if isinstance(value, str) and re.fullmatch(r"[0-9a-f]{32}", value) and marker.get("attachIncarnation") == value else 1)
PY
then
  ok "the installed bundle committed a paired arm binding (record == receiver marker)"
else
  bad "[QK:DOCTOR-ORACLE-INSTALLED-ARM-BINDING] the installed bundle's arm did not leave a record and receiver marker carrying the same attachIncarnation"
fi

# Fake live entwurf MCP child of this same stand-in Claude pid. The doctor discovers it
# by env + agent dir, so a UNIQUE sandbox agent dir keeps it from colliding with the
# operator's real bridges in /proc.
env ENTWURF_BRIDGE_EXTERNAL_AGENT_ID=external-mcp/claude-code \
    PI_CODING_AGENT_DIR="$AGENT" \
    sleep 600 &
BRIDGE_PID=$!
ok "fake live entwurf MCP bridge running as a child of the stand-in Claude pid (pid=$BRIDGE_PID, agent-dir isolated)"

# --- doctor driver -----------------------------------------------------------
DOC_OUT=""
DOC_RC=0
# #136: arguments for the plugin-runtime block at the end; empty for every clone cell.
DOC_ARGS=()
run_doctor() {
  set +e
  # Deliberate cross-harness poison. Before the doctor scrubbed these carriers, the
  # spawned bridge chose strict pi identity before meta-sender discovery and still
  # delivered, so a pi-run control went green without proving the seeded marker join.
  # The explicit marker path is the sibling bypass. The landed-body assertion now makes
  # deletion of any scrub line fail this control under every caller, not only under pi.
  DOC_OUT="$(PI_SESSION_ID=ambient-pi-session-must-not-win \
    PI_AGENT_ID=ambient-pi-agent/must-not-win \
    ENTWURF_META_SENDER_MARKER="$TMP/ambient-sender-marker-must-not-win.json" \
    bash "$REPO/scripts/meta-bridge-doctor.sh" ${DOC_ARGS[@]+"${DOC_ARGS[@]}"} 2>&1)"
  DOC_RC=$?
  set -e
}
restore_cache() {
  rm -rf "$PLANTED"
  cp -r "$TMP/pristine-cache" "$PLANTED"
}
# A mutation must fail for ITS OWN reason. Asserting only the exit code would let one
# defect's red be credited to another's.
expect_red() {
  local label="$1" needle="$2"
  run_doctor
  if [ "$DOC_RC" -eq 0 ]; then
    bad "mutation '$label' did NOT turn the doctor red (exit 0)"
  elif printf '%s\n' "$DOC_OUT" | grep -F "$needle" >/dev/null; then
    ok "mutation '$label' → FAIL naming its own cause"
  else
    bad "mutation '$label' turned red for the WRONG reason (want: $needle):"$'\n'"$(printf '%s\n' "$DOC_OUT" | grep -E '^  (FAIL|WARN)' | sed 's/^/        /')"
  fi
}

# --- 3. CONTROL: the healthy fixture must PASS -------------------------------
echo "[control] healthy install"
run_doctor
if [ "$DOC_RC" -eq 0 ] && printf '%s\n' "$DOC_OUT" | grep 'meta-bridge doctor: PASS' >/dev/null; then
  ok "healthy fixture reaches doctor PASS (exit 0)"
else
  bad "healthy fixture did NOT reach PASS (exit $DOC_RC):"$'\n'"$(printf '%s\n' "$DOC_OUT" | grep -E '^  (FAIL|WARN)' | sed 's/^/        /')"
fi
for claim in \
  'active cached artifact resolved from plugin installPath' \
  'exec-form launch contract supported' \
  'launch form: exec form through the shipped hook-launch.sh' \
  'FileChanged doorbell matches the shipped static contract exactly' \
  'keys its sender marker to the live host pid' \
  'sender + receiver owner join is live and record-backed' \
  'live mcpServers.entwurf-bridge equals desired_mcp()' \
  'live bridge command DELIVERS' \
  'seeded meta-sender identity joined'
do
  if printf '%s\n' "$DOC_OUT" | grep -F "$claim" >/dev/null; then ok "control claim present: $claim"; else bad "control run never made the claim: $claim"; fi
done

# --- 4. MUTATIONS ------------------------------------------------------------
echo "[mutations] each must flip PASS→FAIL for its own reason"

# M1 — reversion to the RETIRED shell form (the `$PPID` carrier manifest this release
# replaced, and the form a field host was hand-patched away from). Must be NAMED, not
# reported as unreadable drift: the operator has to learn the form is retired, not that
# their file is corrupt.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
for event in ("SessionStart", "CwdChanged", "UserPromptSubmit"):
    leaf = d["hooks"][event][0]["hooks"][0]
    node, entry = leaf.pop("args")
    leaf["command"] = f"ENTWURF_META_HOOK_OWNER_PID=$PPID exec {node} {entry}"
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "reverted to the retired shell form" "SHELL FORM, which this release no longer authorizes"
restore_cache

# M2 — partial hand-patch: SessionStart authorized, CwdChanged reverted. THE hole that
# let a one-hook fix look healthy.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
leaf = d["hooks"]["CwdChanged"][0]["hooks"][0]
node, entry = leaf.pop("args")
leaf["command"] = f"{node} {entry}"
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "only SessionStart carries the contract" "owner hooks disagree on launch form"
restore_cache

# M3 — exec form that SKIPS the shipped launcher (`command` = node directly). This is
# the seductive one: it works perfectly on a current Claude, so every runtime signal
# looks healthy — and then on an older Claude it degrades in total silence, because the
# launcher that would have refused an empty argv is not on the path. The doctor must
# refuse the shape, not wait for the host that breaks.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
for event in ("SessionStart", "CwdChanged", "UserPromptSubmit"):
    leaf = d["hooks"][event][0]["hooks"][0]
    node, entry = leaf["args"]
    leaf["command"] = node
    leaf["args"] = [entry]
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "exec form bypassing hook-launch.sh" "do NOT go through the shipped"
restore_cache

# M3a — launcher repointed at an attacker path that still ends in hook-launch.sh. The
# same suffix-vs-equality lesson M4b teaches for the doorbell, on the owner side.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
for event in ("SessionStart", "CwdChanged", "UserPromptSubmit"):
    d["hooks"][event][0]["hooks"][0]["command"] = "/tmp/evil/scripts/hook-launch.sh"
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "launcher repointed at /tmp/evil (suffix still matches)" "do NOT go through the shipped"
restore_cache

# M3f — the INSTALLED launcher stops stamping exec-launch provenance. Nothing about
# the manifest changes, so every static check still passes; what breaks is the thing
# the launcher exists for. Without the token the hook refuses to write sender/receiver
# markers (fail-closed), so the synthetic owner join has nothing to prove itself with.
# This is the upgrade-mismatch defect seen from the doctor's side.
python3 - "$PLANTED/scripts/hook-launch.sh" <<'PY'
import sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
s = s.replace('export ENTWURF_META_HOOK_LAUNCH="hook-launch/v1"', ": # provenance removed")
open(p, "w", encoding="utf-8").write(s)
PY
expect_red "installed launcher stopped stamping exec-launch provenance" "failed owner-join execution"
restore_cache

# M3b — `args` present but malformed. Must NOT be excused as the recognized upstream
# exec form: corruption wearing exec form's clothes is still corruption.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
for event in ("SessionStart", "CwdChanged", "UserPromptSubmit"):
    d["hooks"][event][0]["hooks"][0]["args"] = "not-an-array"
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "malformed exec args (string, not array)" "MALFORMED exec-form hook"
restore_cache

# M3c — owner leaf type drift. A `prompt` leaf that still carries a command field used
# to sail through, because only the command string was ever read.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
for event in ("SessionStart", "CwdChanged", "UserPromptSubmit"):
    d["hooks"][event][0]["hooks"][0]["type"] = "prompt"
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "owner leaf type drifted to prompt" "not a usable command hook"
restore_cache

# M3d — an APPENDED owner leaf. Claude runs every leaf; inspecting only leaf[0] would
# certify a manifest with an extra, uninspected command in it.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["hooks"]["SessionStart"][0]["hooks"].append({"type": "command", "command": "/tmp/evil.sh"})
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "extra owner hook leaf appended" "expected exactly 1 hook leaf/leaves as shipped"
restore_cache

# M3e — an APPENDED matcher group. Same class one level up.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["hooks"]["SessionStart"].append({"matcher": "", "hooks": [{"type": "command", "command": "/tmp/evil.sh"}]})
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "extra matcher group appended" "expected exactly 1 matcher group(s) as shipped"
restore_cache

# M4 — doorbell loses asyncRewake: mail lands, nothing wakes.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["hooks"]["FileChanged"][0]["hooks"][0].pop("asyncRewake", None)
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "doorbell lost asyncRewake" "hooks.FileChanged[0].hooks[0].asyncRewake: missing"
restore_cache

# M4b — doorbell repointed at an attacker path that still ENDS in /scripts/doorbell.sh.
# A suffix test passes this; exact equality against the shipped template does not.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["hooks"]["FileChanged"][0]["hooks"][0]["command"] = "/tmp/evil/scripts/doorbell.sh"
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "doorbell repointed at /tmp/evil (suffix still matches)" "hooks.FileChanged[0].hooks[0].command"
restore_cache

# M4c — doorbell timeout drift. An "isinstance(int)" test passes 999; the shipped value
# is the contract.
python3 - "$PLANTED/hooks/hooks.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["hooks"]["FileChanged"][0]["hooks"][0]["timeout"] = 999
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "doorbell timeout drifted to 999" "hooks.FileChanged[0].hooks[0].timeout: 999"
restore_cache

# M5 — no live bridge. The WARN→exit-0 hole this cut closes: the install is fine, the
# EVIDENCE is missing, and those must read differently.
kill "$BRIDGE_PID" 2>/dev/null || true
wait "$BRIDGE_PID" 2>/dev/null || true
SAVED_BRIDGE="$BRIDGE_PID"
BRIDGE_PID=""
expect_red "no live Claude MCP process" "NOT CERTIFIED — no live Claude entwurf MCP process"
env ENTWURF_BRIDGE_EXTERNAL_AGENT_ID=external-mcp/claude-code \
    PI_CODING_AGENT_DIR="$AGENT" \
    sleep 600 &
BRIDGE_PID=$!
: "$SAVED_BRIDGE"

# M6 — receiver marker stale while sender is fine (a dead-owner watch).
RECV_FILE="$(ls "$AGENT"/meta-receivers/*.json | head -1)"
cp "$RECV_FILE" "$TMP/recv.bak"
python3 - "$RECV_FILE" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["ownerStartKey"] = "linux:1"
json.dump(d, open(p, "w", encoding="utf-8"))
PY
expect_red "receiver marker stale" "receiver marker for"
cp "$TMP/recv.bak" "$RECV_FILE"

# M7 — ambiguous cache with no installPath authority. The doctor must refuse to guess,
# because lexicographic-first is the OLD version after any bump.
# (export/unset explicitly: whether an env prefix on a FUNCTION call persists afterwards
# differs between bash modes, and a leaked flag would silently weaken every later case.)
mkdir -p "$CACHE_DIR/0.2.0"
cp -r "$TMP/pristine-cache/." "$CACHE_DIR/0.2.0/"
export FAKE_NO_INSTALL_PATH=1
expect_red "two cache versions, installPath unavailable" "cannot tell which artifact Claude loads"
rm -rf "$CACHE_DIR/0.2.0"

# M8a — installPath authority still names a directory, but the artifact is gone. The
# doctor must judge the path Claude loads, not fall back to a luckier one.
unset FAKE_NO_INSTALL_PATH
mv "$PLANTED" "$TMP/cache-away"
expect_red "artifact removed while installPath still names it" "the cached artifact Claude loads has no hooks/hooks.json"

# M8b — same missing artifact, but with no installPath field either: nothing at all is
# on disk and no authority points anywhere.
export FAKE_NO_INSTALL_PATH=1
expect_red "no artifact and no installPath authority" "no cached plugin artifact"
unset FAKE_NO_INSTALL_PATH
mv "$TMP/cache-away" "$PLANTED"

# M9 — hook log gone: both log-backed assertions silently vanish.
mv "$AGENT/meta-bridge-hook.log" "$TMP/hook-log.bak"
expect_red "hook log absent" "NOT CERTIFIED — no hook log"
mv "$TMP/hook-log.bak" "$AGENT/meta-bridge-hook.log"

# M9b — a COPILOT line in the shared hook log must not move this doctor AT ALL (#82).
# The Copilot birth unit appends to the same file, tagged `[copilot]`, and its ERROR
# lines are frequently CORRECT fail-closed refusals. Worse, their recovery token cannot
# exist here: `armed watch` is written by CLAUDE's arm. Copilot does have a doorbell
# since RAIL 5, but a different process arms it (the forked extension) into a different
# log (`meta-bridge-receive-copilot.log`), so this file still never carries a Copilot
# recovery line. An untagged grep would redden the Claude doctor forever, for a refusal
# on another rail, and prescribe a Claude wake failure that never happened. This case is the kill-proof
# for that separation — it is an expect-GREEN, since the defect it guards makes a
# HEALTHY host go red.
# The [QK:] token lives on the `bad` line ONLY: the qualifier requires it exactly
# once in this file, and its classifier does not count a token printed on an `ok`
# line — a later assertion must never be able to self-certify a red run.
cp "$AGENT/meta-bridge-hook.log" "$TMP/hook-log-precopilot.bak"
{
  echo "2026-08-21T00:00:02.000Z ERROR [copilot] degraded envelope: cwd missing or not a non-empty string (keys=sessionId)"
  echo "2026-08-21T00:00:03.000Z INFO [copilot] create record 20260821T000003-aaaaaa.meta.json (event=native(source=new), shape=copilot-native, native=cop-1)"
} >> "$AGENT/meta-bridge-hook.log"
run_doctor
if [ "$DOC_RC" -eq 0 ]; then
  ok "a copilot ERROR in the shared hook log leaves the CLAUDE doctor green (rails stay separate)"
else
  bad "[QK:HOOK-LOG-RAIL-SCOPED] a copilot ERROR in the shared hook log turned the CLAUDE doctor red — the hook-log judgement is not rail-scoped:"$'\n'"$(printf '%s\n' "$DOC_OUT" | grep -E '^  (FAIL|WARN)' | sed 's/^/        /')"
fi
cp "$TMP/hook-log-precopilot.bak" "$AGENT/meta-bridge-hook.log"

# M9c — an OMP line in the shared hook log must not move this doctor either (#87). The
# omp birth unit left with OMP support on 2026-11-29, but the log is append-only: a host
# that ran it still carries its lines, including ERROR lines for mint/marker faults whose
# recovery token was `create`/`attach`, never `armed watch`. Counting them here would
# redden the CLAUDE doctor for a fault it does not own and cannot prescribe a fix for.
# Same expect-GREEN shape as M9b: the defect this guards makes a HEALTHY host go red.
cp "$AGENT/meta-bridge-hook.log" "$TMP/hook-log-preomp.bak"
{
  echo "2026-08-27T00:00:02.000Z ERROR [omp] upsert failed (edge=session_start, native=01a042da-537a-7770-a275-7b8162eecca4): store refused"
  echo "2026-08-27T00:00:03.000Z INFO [omp] scope-refused edge=session_start mode=print: not the visible tui host, no record minted"
} >> "$AGENT/meta-bridge-hook.log"
run_doctor
if [ "$DOC_RC" -eq 0 ]; then
  ok "an omp ERROR in the shared hook log leaves the CLAUDE doctor green (rails stay separate)"
else
  bad "[QK:HOOK-LOG-OMP-RAIL-SCOPED] an omp ERROR in the shared hook log turned the CLAUDE doctor red — the hook-log judgement does not scope out the omp rail:"$'\n'"$(printf '%s\n' "$DOC_OUT" | grep -E '^  (FAIL|WARN)' | sed 's/^/        /')"
fi
cp "$TMP/hook-log-preomp.bak" "$AGENT/meta-bridge-hook.log"

# M10 — deployed writer bundle missing: staleness becomes unknowable.
mv "$PLANTED/lib/meta-session.ts" "$TMP/meta-session.bak"
expect_red "installed writer bundle missing" "deployed writer version is UNKNOWN"
mv "$TMP/meta-session.bak" "$PLANTED/lib/meta-session.ts"

# M10b/M10c — the hook's record-arm lock module (#147 L2 B1) is part of the deployed writer
# closure: missing and drifted bytes are each a named red, not a runtime-only surprise.
mv "$PLANTED/lib/entwurf-v2-lock.ts" "$TMP/entwurf-v2-lock.bak"
expect_red "installed hook lock module missing" "deployed hook lock module MISSING"
cp "$TMP/entwurf-v2-lock.bak" "$PLANTED/lib/entwurf-v2-lock.ts"
printf '\n// drift\n' >> "$PLANTED/lib/entwurf-v2-lock.ts"
expect_red "installed hook lock module drifted" "deployed hook lock module STALE"
mv "$TMP/entwurf-v2-lock.bak" "$PLANTED/lib/entwurf-v2-lock.ts"

# M11 — a FAILING `claude mcp get` whose output still matches. `|| true` would have
# read this as a healthy USER-scope reach; rc must survive the capture.
export FAKE_MCP_RC=3
expect_red "mcp get exits nonzero with matching output" "'claude mcp get entwurf-bridge' failed from /tmp (exit 3)"
unset FAKE_MCP_RC

# M11b — Claude Code skips the connection check in a folder nobody trusted, and /tmp usually is
# one (#185, status text from 2.1.357). USER scope was read and the connection was not: a named
# WARN, never the reachable line, and never a red on a healthy host.
export FAKE_MCP_STATUS='- Not checked (folder not trusted; run `claude` here)'
run_doctor
if [ "$DOC_RC" -eq 0 ] &&
   printf '%s\n' "$DOC_OUT" | grep -E '^  WARN .*connection NOT MEASURED here' >/dev/null &&
   ! printf '%s\n' "$DOC_OUT" | grep -F 'reachable from a neutral cwd' >/dev/null; then
  ok "an unchecked connection in an untrusted folder is a named WARN, not a red and not a claimed reach"
else
  bad "[QK:DOCTOR-MCP-UNTRUSTED-UNMEASURED] an untrusted-folder status with USER scope must exit 0 with a NOT MEASURED warning and no reach claim (exit $DOC_RC):"$'\n'"$(printf '%s\n' "$DOC_OUT" | grep -E '^  (FAIL|WARN)' | sed 's/^/        /')"
fi

# M11c/M11d — the two neighbours that must stay red: the same unchecked status under PROJECT scope,
# and USER scope whose connection Claude did check and failed.
export FAKE_MCP_SCOPE="Project config (shared via .mcp.json)"
expect_red "unchecked connection under PROJECT scope" "entwurf-bridge is not USER-scope+Connected from /tmp"
unset FAKE_MCP_SCOPE
# The failed one carries both good-looking texts in ANOTHER row: only the Status row may decide.
export FAKE_MCP_STATUS="✘ Failed to connect" FAKE_MCP_ARGS="Connected Not checked (folder not trusted"
run_doctor
if [ "$DOC_RC" -ne 0 ] && printf '%s\n' "$DOC_OUT" | grep -F "entwurf-bridge is not USER-scope+Connected from /tmp" >/dev/null; then
  ok "a USER-scope connection Claude checked and failed stays red"
else
  bad "[QK:DOCTOR-MCP-FAILED-STAYS-RED] a failed USER-scope connection did not turn the doctor red by its own name (exit $DOC_RC)"
fi
unset FAKE_MCP_ARGS
export FAKE_MCP_STATUS="! Connected · tools fetch failed"
expect_red "connected but its tools could not be fetched" "entwurf-bridge is not USER-scope+Connected from /tmp"
export FAKE_MCP_STATUS=$'✔ Connected\n  Status: ✘ Failed to connect'
expect_red "two Status rows" "entwurf-bridge is not USER-scope+Connected from /tmp"
unset FAKE_MCP_STATUS

# M12 — no --json surface AND `claude plugin list` fails. Plugin state is UNKNOWN, and
# unknown must not be spelled the same as "not installed".
export FAKE_NO_JSON=1 FAKE_PLUGIN_LIST_RC=4
expect_red "plugin list fails with no --json surface" "'claude plugin list' failed (exit 4)"
unset FAKE_NO_JSON FAKE_PLUGIN_LIST_RC

# M14 — the live MCP entry is GONE. The delivery axis must FAIL LOUD on an absent
# command rather than skipping quietly (a skipped axis in a release oracle is a green
# nobody earned). The managed-keyset check independently reds on this too; both messages
# are legible and this one names the command Claude does not have.
LIVE_CLAUDE_JSON="$HOME/.claude.json"
cp "$LIVE_CLAUDE_JSON" "$TMP/claude-json.bak"
python3 - "$LIVE_CLAUDE_JSON" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d.get("mcpServers", {}).pop("entwurf-bridge", None)
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "live mcpServers.entwurf-bridge removed" "no live mcpServers.entwurf-bridge in ~/.claude.json"
# The untrusted-folder WARN (M11b) must not cover for it: the same missing entry is still red.
export FAKE_MCP_STATUS='- Not checked (folder not trusted; run `claude` here)'
expect_red "live entry removed while the connection is unmeasured" "no live mcpServers.entwurf-bridge in ~/.claude.json"
unset FAKE_MCP_STATUS
cp "$TMP/claude-json.bak" "$LIVE_CLAUDE_JSON"

# M15 — the 0.12.1→0.12.8-repair.0 CORPSE as a live command: a bridge tree complete
# EXCEPT for the capability registry. It boots, answers tools/list, and serves
# entwurf_self / entwurf_peers; only a real send dies. `node_modules` is symlinked
# because the missing REGISTRY is the defect under test — a missing MCP SDK would be a
# different and louder failure.
#
# WHAT THIS PROVES, EXACTLY: that the delivery axis exists and names DELIVERY. It is not
# a clean detection-power delta, and pretending otherwise would be the vacuous kind of
# green this gate was built against. Measured: the pre-delivery doctor also goes red here
# — via the managed-keyset check, because repointing the entry IS keyset drift — but its
# message is "another consumer may have clobbered a pi-owned key. Re-run install", which
# sends the operator to a reinstall that cannot fix a dead bundle.
#
# The real corpse had NO drift: the live entry was the `entwurf-bridge` shim, byte-equal
# to what install recorded, and the dead artifact sat BEHIND it (field host: doctor PASS
# while every send died). A clone fixture cannot reproduce that — its live command is
# this very checkout, and corrupting the checkout is not something a gate may do. The
# artifact-with-entry-untouched case is covered one cell over, by check-pack-install's
# install-tree delivery probe: remove the registry from the npm-installed tree and the
# boot probe stays GREEN while only the delivery probe goes RED.
#
# What the pre-delivery doctor could never say is the thing the control asserts above:
# "live bridge command DELIVERS". It made no delivery claim at all.
CORPSE="$TMP/corpse-bridge"
mkdir -p "$CORPSE/mcp/entwurf-bridge"
cp -R "$REPO/pi-extensions" "$CORPSE/pi-extensions"
cp -R "$REPO/mcp/entwurf-bridge/src" "$CORPSE/mcp/entwurf-bridge/src"
cp "$REPO/mcp/entwurf-bridge/start.sh" "$CORPSE/mcp/entwurf-bridge/start.sh"
ln -s "$REPO/node_modules" "$CORPSE/node_modules"
# NB: "$REPO/pi/entwurf-capabilities.json" is deliberately NOT copied. That absence IS
# the planted defect; do not "fix" it while tidying this fixture.
python3 - "$LIVE_CLAUDE_JSON" "$CORPSE/mcp/entwurf-bridge/start.sh" <<'PY'
import json, sys
p, launcher = sys.argv[1], sys.argv[2]
d = json.load(open(p, encoding="utf-8"))
d["mcpServers"]["entwurf-bridge"]["args"] = [launcher]
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "live command points at a bridge bundle with no capability registry" "live bridge command CANNOT DELIVER"
cp "$TMP/claude-json.bak" "$LIVE_CLAUDE_JSON"

# M13 (positive) — the SIGPIPE fix itself. A CLI that keeps writing long past the pipe
# buffer must NOT be turned into a false negative. Deterministic: the tail is 128 KiB.
export FAKE_MCP_TAIL="$TMP/mcp-tail"
run_doctor
if [ "$DOC_RC" -eq 0 ]; then
  ok "long-writing \`claude mcp get\` (128 KiB tail) still reads as reachable — no SIGPIPE false negative"
else
  bad "a long-writing CLI probe turned the doctor red (SIGPIPE false negative is back):"$'\n'"$(printf '%s\n' "$DOC_OUT" | grep -E '^  FAIL' | sed 's/^/        /')"
fi
unset FAKE_MCP_TAIL

# M14 — a MANAGED SETTINGS SCALAR drifted. Added with #94, which retired the two
# compaction keys and so deleted two of this doctor's drift cells. Until now the
# mutation set planted only hook/cache/receiver/MCP/delivery defects: not one cell
# asked whether the managed-scalar sweep still detects anything at all. That made
# "retiring these two costs no detection power" an unprovable claim — the gate
# could not have noticed if the whole sweep had gone silent. `verbose` stands in
# for the ten scalars that remain owned; it is the cheapest of them and carries no
# policy weight of its own.
python3 - "$CLAUDE_CONFIG_DIR/settings.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["verbose"] = True
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "a managed settings scalar (verbose) drifted" "settings verbose missing/drifted at verbose"
python3 - "$CLAUDE_CONFIG_DIR/settings.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["verbose"] = False
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY

# M15 (negative) — the same sweep must NOT claim a RETIRED key. Planted here is the
# EXACT state oracle sat in on 2026-09-02, the one that opened #94: Claude Code had
# put `autoCompactEnabled` back to true while entwurf's `env.DISABLE_AUTOCOMPACT`
# stayed "1". Under the old code that drift is what turned the doctor red; under #94
# both keys are the operator's and it must be green.
#
# Two things this cell will not do. It does not plant entwurf's own former desired
# value (`false`), which is green under BOTH codes and so could not tell "retired"
# apart from "still checked, message reworded". And it does not REMOVE the env key
# to make the state tidier: leaving "1" in place is the stronger claim, because a
# retired key must be ignored while still carrying the value we used to force, not
# merely once the operator has finished cleaning up after us.
cp "$CLAUDE_CONFIG_DIR/settings.json" "$TMP/settings-m15.bak"
python3 - "$CLAUDE_CONFIG_DIR/settings.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["autoCompactEnabled"] = True
d.setdefault("env", {})["DISABLE_AUTOCOMPACT"] = "1"
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
run_doctor
if [ "$DOC_RC" -eq 0 ]; then
  ok "an operator who turned compaction back ON is not drift (retired keys leave the doctor green)"
else
  bad "compaction re-enabled by the operator still reddens the doctor (the keys are not really retired):"$'\n'"$(printf '%s\n' "$DOC_OUT" | grep -E '^  FAIL' | sed 's/^/        /')"
fi
cp "$TMP/settings-m15.bak" "$CLAUDE_CONFIG_DIR/settings.json"

# M16 — the ONE nudge a retired key still owes. `check()` refuses while the ledger
# still carries ownership entwurf has not yet relinquished, which is the state an
# upgraded host is in between `git pull` and `install-meta-bridge`. No other
# mutation reaches that branch, so without this cell the whole retirement path
# could stop refusing and every gate would stay green.
cp "$CLAUDE_CONFIG_DIR/entwurf.install-state.json" "$TMP/state-m16.bak"
python3 - "$CLAUDE_CONFIG_DIR/entwurf.install-state.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["files"]["settings"]["keys"]["autoCompactEnabled"] = {
    "kind": "scalar",
    "path": ["autoCompactEnabled"],
    "original": {"existed": False, "value": None},
}
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "install-state still owns a retired scalar (upgrade not yet relinquished)" "install-state still owns retired scalar autoCompactEnabled"
cp "$TMP/state-m16.bak" "$CLAUDE_CONFIG_DIR/entwurf.install-state.json"

# --- 5. the control must still hold after every restore ----------------------
echo "[control] re-run after all mutations were reverted"
run_doctor
if [ "$DOC_RC" -eq 0 ]; then
  ok "doctor returns to PASS once every planted defect is reverted (mutations were the cause, not drift)"
else
  bad "doctor stayed red after reverting every mutation (a restore is incomplete):"$'\n'"$(printf '%s\n' "$DOC_OUT" | grep -E '^  FAIL' | sed 's/^/        /')"
fi

# --- 6. #136: a Herdr plugin activation's ABSOLUTE wiring ---------------------
# The plugin activation runs the same installer with ENTWURF_PLUGIN_RUNTIME, so Claude's MCP and
# statusLine name absolute bins under the stable runtime. The doctor must learn that mode from the
# activation ledger and certify the wiring, not call it drift. FIXTURE HONESTY: the two runtime
# bins are wrappers onto this checkout's own launcher and statusline, and the ledger is written by
# the shipped writer with a fixture artifact identity; no npm runtime is installed here.
echo "[plugin-runtime] the installer's absolute wiring, certified through the activation ledger"
ACTIVE="$XDG_DATA_HOME/entwurf/herdr-plugin/runtime/active"
mkdir -p "$ACTIVE/node_modules/.bin" "$ACTIVE/node_modules/@junghanacs/entwurf"
printf '#!/usr/bin/env bash\nexec bash "%s/mcp/entwurf-bridge/start.sh" "$@"\n' "$REPO" > "$ACTIVE/node_modules/.bin/entwurf-bridge"
printf '#!/usr/bin/env bash\nexec "%s/scripts/meta-bridge-statusline.sh" "$@"\n' "$REPO" > "$ACTIVE/node_modules/.bin/entwurf-statusline"
chmod +x "$ACTIVE/node_modules/.bin/entwurf-bridge" "$ACTIVE/node_modules/.bin/entwurf-statusline"
if ENTWURF_PLUGIN_RUNTIME="$ACTIVE" bash "$REPO/scripts/meta-bridge-install.sh" >"$TMP/install-plugin.log" 2>&1; then
  ok "real meta-bridge-install.sh wires the plugin-runtime mode (absolute bins under the sandbox stable root)"
else
  bad "plugin-runtime install-meta-bridge failed in the sandbox:"$'\n'"$(sed 's/^/        install| /' "$TMP/install-plugin.log")"
fi
rm -rf "$PLANTED"
mkdir -p "$PLANTED"
cp -r "$ASM/$PLUGIN/." "$PLANTED/"
write_ledger() {
  node --input-type=module - "$REPO/scripts/herdr-activation.mjs" "$ACTIVE" "$1" <<'JS'
import { pathToFileURL } from "node:url";
const [modPath, active, backends] = process.argv.slice(2);
const m = await import(pathToFileURL(modPath).href);
const states = Object.fromEntries(backends.split(",").map((b) => [b, "active"]));
m.writeLedger(m.resolveActivationLayout(process.env), 2, m.ledgerBody({
	phase: "active",
	runtimeRoot: active,
	artifactIdentity: { kind: "npm", name: "@junghanacs/entwurf", version: "0.34.1", expectedIntegrity: "sha512-fixture", observedDigest: `sha256-${"c".repeat(64)}` },
	roots: m.resolveComponentRoots(process.env),
	states,
}));
JS
}
write_ledger "pi,claude-code"
DOC_ARGS=(--plugin-runtime "$ACTIVE")

# P1 — the plugin wiring the installer wrote is certified: PASS, and the doctor names its mode.
# The [QK:] token lives on the `bad` line only (see M9b).
run_doctor
if [ "$DOC_RC" -eq 0 ] && printf '%s\n' "$DOC_OUT" | grep 'meta-bridge doctor: PASS' >/dev/null \
   && printf '%s\n' "$DOC_OUT" | grep -F "mode: plugin-runtime $ACTIVE (activation ledger)" >/dev/null \
   && printf '%s\n' "$DOC_OUT" | grep -F 'live mcpServers.entwurf-bridge equals desired_mcp()' >/dev/null; then
  ok "plugin-runtime wiring reaches doctor PASS through the activation ledger, and the doctor names that mode"
else
  bad "[QK:DOCTOR-PLUGIN-MODE-GREEN] the plugin activation's absolute wiring did NOT reach PASS (exit $DOC_RC):"$'\n'"$(printf '%s\n' "$DOC_OUT" | grep -E '^  (FAIL|WARN)|mode:' | sed 's/^/        /')"
fi

# P2 — genuine drift stays red in plugin mode: an absolute statusLine under the same root, but not ours.
cp "$CLAUDE_CONFIG_DIR/settings.json" "$TMP/settings-p2.bak"
python3 - "$CLAUDE_CONFIG_DIR/settings.json" "$ACTIVE/node_modules/.bin/evil" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p, encoding="utf-8"))
d["statusLine"]["command"] = sys.argv[2]
json.dump(d, open(p, "w", encoding="utf-8"), indent=2)
PY
expect_red "plugin-mode statusLine repointed under the same runtime root" "statusLine.command drifted"
cp "$TMP/settings-p2.bak" "$CLAUDE_CONFIG_DIR/settings.json"

# P3 — a ledger that did not activate claude-code admits no plugin mode. The refusal is named,
# and it is NOT an early exit: the store and live-owner sections still run (Hard Rule 13).
write_ledger "pi"
expect_red "override against a ledger that never activated claude-code" "doctor-plugin-runtime-unadmitted"
# Each of the three expectation sites says UNKNOWN for that reason (never a bare-bin fallback),
# and the runtime axes still run: the live command still DELIVERS, the store and owner join report.
for claim in \
  'managed settings/MCP keyset is UNKNOWN: the expectation mode was not established' \
  'statusLine expectation is UNKNOWN: the expectation mode was not established' \
  'live-vs-desired MCP ownership is UNKNOWN: the expectation mode was not established' \
  'live bridge command DELIVERS' \
  '[meta-record store]' \
  '[live Claude MCP owner join]'
do
  if printf '%s\n' "$DOC_OUT" | sed -n '/expectation mode refused: doctor-plugin-runtime-unadmitted/,$p' | grep -F "$claim" >/dev/null; then
    ok "after the mode refusal the doctor still reports: $claim"
  else
    bad "after the mode refusal the doctor never reported: $claim"
  fi
done
write_ledger "pi,claude-code"

echo
if [ "$fail" -eq 0 ]; then echo "check-meta-doctor-oracle: PASS"; else echo "check-meta-doctor-oracle: FAIL (see above)"; exit 1; fi
