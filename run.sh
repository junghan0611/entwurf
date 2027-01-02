#!/usr/bin/env bash
#
# Model id convention (see AGENTS.md Hard Rule #1):
#   - User-facing examples use the qualified form `entwurf/<backend-model>`
#     (e.g. `entwurf/claude-sonnet-5-6`); the prefix routes to this provider
#     so `--provider` is redundant and is dropped in docs.
#   - Smoke helpers that feed `ensureBridgeSession({modelId})` directly (cancel,
#     model-switch) pass BARE backend ids (`claude-sonnet-5-6`, `gpt-5.4`)
#     because the bridge library contract is bare. Smoke helpers that invoke pi
#     via the CLI still pin `--provider entwurf` and can accept either
#     bare or qualified model, but we keep bare here to match the bridge-level
#     dispatch tables.
#
set -euo pipefail

SOURCE="${BASH_SOURCE[0]}"
while [ -L "$SOURCE" ]; do
  DIR="$(cd -P -- "$(dirname -- "$SOURCE")" && pwd)"
  TARGET="$(readlink "$SOURCE")"
  case "$TARGET" in
    /*) SOURCE="$TARGET" ;;
    *) SOURCE="$DIR/$TARGET" ;;
  esac
done
REPO_DIR=$(cd -P -- "$(dirname -- "$SOURCE")" && pwd)
PROJECT_DIR_DEFAULT=$(pwd)
TARGET_PROJECT_DIR=${2:-$PROJECT_DIR_DEFAULT}
# npm publish identity. Scoped 2026-05-18 — bare `entwurf` was not on npm
# and we adopted the same `@junghanacs` scope as the OpenClaw plugin sibling
# (`@junghanacs/openclaw-entwurf`) for source-of-origin parity. This
# variable documents intent; check-pack-install hardcodes the tarball name
# and install path against the same scope for traceability.
PACKAGE_NAME="@junghanacs/entwurf"
# Runtime provider id — DO NOT change. Embedded in model strings
# (`entwurf/claude-sonnet-5-6`), settings keys (`entwurfProvider`),
# log prefixes (`[entwurf:bootstrap]`), and the `--provider entwurf`
# CLI surface. Renaming this would break every consumer transcript and every
# saved session anchor.
PROVIDER_ID="entwurf"

# THE strip-types fence, in one place. Node REFUSES `--experimental-strip-types`
# for any .ts below node_modules (ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING), so
# an installed package MUST run the prepack-emitted JS twin — the same boundary
# start.sh (0.12.1), the store-doctor (0.12.4), the plugin hook (0.12.5), and the
# agy imprint (0.12.7) each cross. Every .ts entrypoint routes through here so a
# NEW one cannot silently reintroduce the class: it was hand-written per surface
# before, and three operator commands (doctor-pi-provider / new-session-id /
# meta-bridge-prune) shipped dead under node_modules because of exactly that.
#
# A dev-only gate has no emitted twin by design (check-*/smoke-* are not shipped
# surfaces). Under an installed package it REFUSES rather than falling back to raw
# .ts — a fallback would just re-raise the fence error with a worse message.
# check-install-surface pins both halves statically.
# Release-gate STEP OUTCOME protocol (P1) — loaded LAZILY, never at top level.
#
# Only two surfaces need it: `release_gate`, which classifies each step's exit
# code, and the LIVE smoke wrappers, which return `$ENTWURF_STEP_SKIP_EXIT` when
# a prerequisite is missing. Both are dev-only. Sourcing it unconditionally at
# the top made EVERY subcommand depend on `scripts/lib/` being present, and
# check-fresh-cut-gate I9c caught the consequence immediately: on an installed
# tree assembled without that path, run.sh died with a bash "No such file"
# instead of printing the refusal it is supposed to print. An operator verb must
# never fail on a dev-only dependency, so the load happens where it is used.
entwurf_require_step_outcome() {
  [ -n "${ENTWURF_STEP_SKIP_EXIT:-}" ] && return 0
  # shellcheck source=scripts/lib/step-outcome.sh
  . "$REPO_DIR/scripts/lib/step-outcome.sh"
}

run_ts() {
  local rel="$1"; shift
  case "$REPO_DIR" in
    */node_modules/*)
      local dist="$REPO_DIR/mcp/entwurf-bridge/dist/${rel%.ts}.js"
      if [ ! -f "$dist" ]; then
        echo "entwurf: '$rel' is a dev-clone-only surface — the installed package ships no compiled twin." >&2
        echo "         (Node cannot strip types below node_modules; run this from a checkout.)" >&2
        return 1
      fi
      (cd "$REPO_DIR" && node "$dist" "$@")
      ;;
    *)
      (cd "$REPO_DIR" && node --experimental-strip-types "$rel" "$@")
      ;;
  esac
}

# Vitest-backed gate lanes (issue #62). Same authority boundary as run_ts's dev-clone
# refusal: vitest is a devDependency, so an installed package has no runner and the
# gate refuses legibly instead of silently passing or crashing on a missing binary.
run_vitest() {
  case "$REPO_DIR" in
    */node_modules/*)
      echo "entwurf: this gate is a dev-clone-only surface — vitest is a devDependency the installed package does not ship." >&2
      echo "         (Run it from a checkout after 'pnpm install'.)" >&2
      return 1
      ;;
  esac
  local bin="$REPO_DIR/node_modules/.bin/vitest"
  if [ ! -x "$bin" ]; then
    echo "entwurf: vitest is not installed — run 'pnpm install' in the checkout first." >&2
    return 1
  fi
  if [ -n "${ENTWURF_MUTATION_VITEST_REPORT:-}" ]; then
    # Qualification asked for structured attribution: a kill is attributed from the
    # failed TEST TITLES in this report, never from Vitest's code frame (which quotes
    # the source lines around the assertion — including an adjacent PASSING test's
    # [QK:…] title). The marker declares the lane structured; the report goes to a
    # FILE because the runner merges stdout+stderr and one warning line ahead of the
    # JSON would break the parse. Human output still rides stdout.
    echo "__ENTWURF_VITEST_JSON__"
    (cd "$REPO_DIR" && "$bin" run --reporter=default --reporter=json \
      --outputFile.json="$ENTWURF_MUTATION_VITEST_REPORT" "$@")
    return
  fi
  (cd "$REPO_DIR" && "$bin" run "$@")
}

# A source-only UI over the existing owned developer-return procedure. No second
# installer, npm acquisition, automatic mode switch or ownership writer lives here.
developer_menu() {
  [ "$#" -eq 0 ] || { echo 'usage: ./run.sh menu' >&2; return 2; }
  if [ ! -d "$REPO_DIR/.git" ] || [ ! -f "$REPO_DIR/plugins/herdr/use-dev-checkout.sh" ]; then
    echo '[menu] developer-checkout-source-only — run ./run.sh menu from the prepared source checkout, not the npm installation.' >&2
    return 1
  fi
  if [ ! -t 0 ]; then
    echo '[menu] menu-tty-required — interactive stdin is required; nothing was changed.' >&2
    return 2
  fi
  local choice confirm
  printf '\nHerdr — npm installation check → developer board (local checkout)\n'
  printf 'Checkout: %s\n' "$REPO_DIR"
  printf '  1) Readiness check — read-only (not a full certificate of installation prerequisites)\n'
  printf '  2) Switch to the developer board — Pi / Claude Code / Herdr local link\n'
  printf '  0) Quit — nothing is changed\n'
  if ! IFS= read -r -p 'Choose [0/1/2]: ' choice; then
    echo '[menu] menu-input-closed — nothing was changed.' >&2
    return 2
  fi
  case "$choice" in
    0) return 0 ;;
    1) bash "$REPO_DIR/plugins/herdr/use-dev-checkout.sh" --check ;;
    2)
      # Show the real owner's readiness first. Busy sessions or bad ownership
      # stop here; confirmation grants no authority to bypass those guards.
      bash "$REPO_DIR/plugins/herdr/use-dev-checkout.sh" --check || return $?
      printf '\nClose the affected sessions yourself, and start no new session while switching.\n'
      printf 'The currently owned installation is deactivated, then this checkout is linked. There is no automatic recovery or retry.\n'
      if ! IFS= read -r -p 'Type DEV to switch (anything else cancels): ' confirm; then
        echo '[menu] menu-input-closed — apply was not called.' >&2
        return 2
      fi
      if [ "$confirm" != DEV ]; then
        echo '[menu] menu-cancelled — installation wiring is unchanged.'
        return 0
      fi
      bash "$REPO_DIR/plugins/herdr/use-dev-checkout.sh" --apply
      ;;
    *) echo '[menu] invalid-menu-choice — choose 0, 1 or 2; nothing was changed.' >&2; return 2 ;;
  esac
}

usage() {
  # The text lives in root ENTWURF-CLI.json, its one editable source; scripts/cli-help.mjs renders
  # it with plain `node` from the bytes this checkout or package carries. A missing or malformed
  # source fails here by name — there is no second copy of the text to fall back to.
  node "$REPO_DIR/scripts/cli-help.mjs"
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Missing command: $1" >&2
    exit 1
  }
}

log()  { echo "  $*"; }
ok()   { echo "  ✅ $*"; }
warn() { echo "  ⚠ $*"; }
fail() { echo "  ❌ $*"; }
section() { echo ""; echo "=== $* ==="; }

normalize_project_dir() {
  python3 - "$1" <<'PY'
import os, sys
print(os.path.abspath(os.path.expanduser(sys.argv[1])))
PY
}

# The old `sync_auth` credential mutation is GONE (#86 A5): setup composes what
# the operator already installed and NEVER reads, copies, aliases or backs up a
# harness credential store — the `entwurf` alias it wrote had no in-repo reader
# (the ACP provider passes pi's auth check with the no-auth sentinel), and the
# `auth.json.bak` it left is documented manual-operator-cleanup ONLY. Do not
# reintroduce credential copying as a convenience helper in any install path.

# Repo dependency integrity is a HARD requirement for install — NOT gated on
# backend (Claude/ACP) auth. A cloned-but-not-installed or a moved/renamed repo
# has missing or path-stale node_modules; `install` would otherwise happily wire
# settings.json and the failure only surfaces minutes later as a dead MCP bridge
# / pi-extension resolve error (the 2026-06-23 relocation failure: entwurf-bridge
# ✘ Failed to connect + check-entwurf-v2-surface ERR_MODULE_NOT_FOUND). Catch it
# HERE, before any settings file is written (no silent-red), with a package
# manifest access that follows the pnpm symlink to each dep — NOT a real module
# import (per-package "exports" maps forbid that uniformly) and NOT a bare
# `test -d node_modules`, which a dir-move breaks at the symlink-store level
# while the top-level dir still looks present.
# The store gate, in one place (fresh-cut generation policy). Every activation
# surface this repo owns wires up V3-ONLY readers (parse, birth, peers, self,
# v2, inbox, store-doctor). On a host whose meta-record store holds records the
# live schema cannot read — a previous generation, foreign bytes, corruption —
# activating them produces a host that installs clean, validates clean, and then
# rejects at RUNTIME. The active store carries NO cross-generation continuity
# (sessions flow; memory lives in the native transcript + andenken embedding
# axes, never in the bridge), so there is exactly ONE prescription and no
# diagnosis matrix: quiesce → `meta-bridge-fresh-cut` (archive the whole
# generation, open an empty one) → re-run.
#
# READ-ONLY by construction: it asks the store-doctor (fail-loud full scan) and
# reports. It never cuts — archiving a generation is the operator's conscious
# act, never an install side effect.
#
# The verdict is delegated rather than re-derived: store resolution (env +
# default) and the per-record causes live in the store-doctor, and a second
# implementation here would be a second truth that drifts. An absent store and
# a clean v3 store both exit 0, so a clean host needs no special case.
#
# WHAT THIS DOES NOT CLAIM: it is a preflight, not a lock. A session that writes
# a record between this check and the writes that follow is not prevented — the
# contract this proves is the ordering on a QUIESCED host. The rollout procedure
# for a host whose settings point straight at a checkout (quiesce sessions →
# pull → fresh-cut → setup) is the operational half, and it lives in the README.
preflight_v3_store() {
  local surface="$1" verdict
  # A tree carrying run.sh but not the doctor is a broken checkout/package, not a
  # host with a bad store. Say so, rather than letting node's MODULE_NOT_FOUND
  # stack stand in for a verdict this gate never reached.
  #
  # Guard the entry `run_ts` will ACTUALLY run — dev clone .ts, installed package
  # the dist .js twin — the way meta-bridge-install.sh already guards its own
  # DOCTOR_ENTRY. Checking the source .ts in both modes was a guard over the wrong
  # file: an installed package ships scripts/ (so the .ts is present) while a
  # broken prepack can leave the compiled twin missing, and there `run_ts` returns
  # its OWN 1 — indistinguishable from the doctor's exit 1 "certification defects",
  # so the rc branch below prescribed the destructive cut from an artifact failure
  # (2026-07-25 closure round; install.sh was already immune).
  local doctor_entry
  case "$REPO_DIR" in
    */node_modules/*) doctor_entry="$REPO_DIR/mcp/entwurf-bridge/dist/scripts/meta-bridge-store-doctor.js" ;;
    *) doctor_entry="$REPO_DIR/scripts/meta-bridge-store-doctor.ts" ;;
  esac
  if [ ! -f "$doctor_entry" ]; then
    fail "[$surface] cannot certify the meta-record store: the store-doctor entry this mode runs is missing ($doctor_entry)."
    echo "       This is a doctor/ARTIFACT failure, not a store verdict — no cut can help and none is prescribed." >&2
    echo "       Reinstall @junghanacs/entwurf (the package ships the compiled twin via prepack build-bridge), or run 'pnpm run build-bridge' in a dev clone, then re-run this step." >&2
    exit 1
  fi
  # The doctor's EXIT CODE is the verdict (see its header): 1 = certification defects,
  # 3 = the store could not be READ. Those take OPPOSITE prescriptions, and this function
  # prints the last line the operator (or an agent) acts on — so it must branch on the
  # code rather than end every refusal with "archive the generation".
  local rc=0
  verdict="$(run_ts scripts/meta-bridge-store-doctor.ts 2>&1)" || rc=$?
  if [ "$rc" -eq 0 ]; then
    echo "[$surface] meta-record store certifies clean v3 ($(printf '%s\n' "$verdict" | tail -1))"
    return 0
  fi
  if [ "$rc" -eq 3 ]; then
    printf '%s\n' "$verdict" | head -8 >&2
    fail "[$surface] refused BEFORE any write: this host's meta-record store could not be READ (details above)."
    echo "       Nothing was written. This is an ACCESS problem, not a generation problem — a fresh-cut CANNOT fix it and is not what to run here." >&2
    echo "       Repair the store path's ownership/permissions, or point ENTWURF_META_SESSIONS_DIR at the intended store, then re-run this step." >&2
    exit 1
  fi
  # Only exit 1 IS a defect list (the doctor's EXIT CONTRACT). Anything else —
  # 2 (usage), a node crash (9/134/139), a killed process — means the DOCTOR never
  # delivered a store verdict, and prescribing a destructive cut from a crash
  # would send the operator at an archive command over a store nobody examined.
  if [ "$rc" -ne 1 ]; then
    printf '%s\n' "$verdict" | head -8 >&2
    fail "[$surface] cannot certify the meta-record store: the store-doctor itself FAILED (exit $rc — neither a defect list nor an access verdict)."
    echo "       This is a doctor/runtime failure, not a store verdict. Nothing was written. Diagnose the output above (broken checkout/package, bad node runtime), then re-run this step." >&2
    exit 1
  fi
  # Aggregate, never a wall: a large previous-generation store fails every
  # record with the same cause, so show the first few + a count (F8 lesson).
  printf '%s\n' "$verdict" | head -8 >&2
  local nfail
  nfail="$(printf '%s\n' "$verdict" | grep -c '^FAIL' || true)"
  if [ -n "$nfail" ] && [ "$nfail" -gt 8 ] 2>/dev/null; then
    echo "       … and $((nfail - 8)) more record(s) with causes (full scan: the store-doctor)" >&2
  fi
  fail "[$surface] refused BEFORE any write: this host's meta-record store holds entry/entries the live generation cannot certify (details above)."
  echo "       Every surface this step activates is V3-only, and the store carries no cross-generation continuity — sessions flow; memory lives in the transcript and embedding axes." >&2
  echo "       Nothing was written. Quiesce this host's sessions, archive the generation with \`./run.sh meta-bridge-fresh-cut\` (from an installed package: \`entwurf meta-bridge-fresh-cut\`), then re-run this step." >&2
  exit 1
}

preflight_dep_integrity() {
  command -v node >/dev/null 2>&1 || { fail "node not on PATH — cannot verify repo dependency integrity"; exit 1; }
  # Each wired pi-extension / MCP bridge / ACP backend root-imports its bundled
  # runtime deps at load/spawn time. Assert they actually resolve from the
  # package's location BEFORE writing settings, so a broken install fails loud
  # here instead of surfacing later as a dead MCP bridge (entwurf-bridge ✘) or an
  # ERR_MODULE_NOT_FOUND at runtime.
  #
  # Resolution must follow Node's OWN algorithm, because the package lives in two
  # layouts: a pnpm clone (deps in $REPO_DIR/node_modules) OR a pi-managed
  # `pi install npm:@junghanacs/entwurf` (deps HOISTED to an ancestor node_modules,
  # e.g. ~/.pi/agent/npm/node_modules, with NO package-local node_modules). A
  # cwd-relative `node_modules/<dep>` probe only sees the clone layout and wrongly
  # rejects every pi-managed npm install. So walk Node's real module-resolution
  # paths (Module._nodeModulePaths) and accessSync each candidate package.json:
  # exports-immune (no bare-root / ./package.json import) and hoist-aware, while
  # still catching a pnpm dir-move that left the symlink store dangling
  # (accessSync follows the link).
  #
  # Probe set = the non-Earendil bundled runtime `dependencies` below. The
  # `@earendil-works/*` SDK set has been an exact production dependency since #130
  # (before that it was an optional peer trio this probe could not require), and #130
  # left it out of this probe: its installed integrity — every edge at the exact pin —
  # is the pi-durable carrier verifier's subject (setup's pi-durable row and
  # `entwurf pi-durable`), not a presence probe's.
  # pi runtime presence/version is covered by check-pi-runtime-version /
  # check-pi-import-surface, neither of which runs on a consumer host.
  local probe=(
    "@modelcontextprotocol/sdk" "@agentclientprotocol/sdk" "@agentclientprotocol/claude-agent-acp"
    "@anthropic-ai/sdk" "zod"
  )
  local missing=() dep
  for dep in "${probe[@]}"; do
    if ! (cd "$REPO_DIR" && node -e '
      const M = require("module"), fs = require("fs"), path = require("path");
      const dep = process.argv[1];
      for (const nm of M._nodeModulePaths(process.cwd())) {
        try { fs.accessSync(path.join(nm, dep, "package.json")); process.exit(0); } catch {}
      }
      process.exit(1);
    ' "$dep") >/dev/null 2>&1; then
      missing+=("$dep")
    fi
  done
  if [ ${#missing[@]} -gt 0 ]; then
    fail "repo dependency integrity check failed — cannot resolve: ${missing[*]}"
    echo "       node_modules is missing or path-stale (common right after a clone," >&2
    echo "       or a repo move/rename — pnpm's symlink store points at the old path)." >&2
    echo "       Fix: (cd \"$REPO_DIR\" && pnpm install)" >&2
    echo "       Then re-run ./run.sh install . — settings.json was NOT written." >&2
    exit 1
  fi
}

preflight_pi_settings_shapes() {
  local project_settings="$1"
  local user_settings="$2"
  python3 - "$project_settings" "$user_settings" <<'PY'
import json, sys
from pathlib import Path

project = Path(sys.argv[1])
user = Path(sys.argv[2])

def load_object(path: Path, label: str):
    if not path.exists():
        return None
    data = json.loads(path.read_text())
    if not isinstance(data, dict):
        raise SystemExit(f"{label} settings is not a JSON object: {path}")
    return data

def check_packages(data, path: Path, label: str):
    if data is None:
        return
    packages = data.get("packages")
    if packages is not None and not isinstance(packages, list):
        raise SystemExit(f"{label} settings packages is not a JSON array: {path}")

def check_project_provider(data, path: Path):
    if data is None:
        return
    provider = data.get("entwurfProvider")
    if provider is None:
        return
    if not isinstance(provider, dict):
        raise SystemExit(f"project settings entwurfProvider is not an object: {path}")
    servers = provider.get("mcpServers")
    if servers is not None and not isinstance(servers, dict):
        raise SystemExit(f"project settings entwurfProvider.mcpServers is not an object: {path}")

project_data = load_object(project, "project")
user_data = load_object(user, "user")
check_packages(project_data, project, "project")
check_packages(user_data, user, "user")
check_project_provider(project_data, project)
PY
}

install_local_package() {
  # Named interpreter prerequisite BEFORE any preflight/write (#86 E5): the
  # packages[]/provider writers below are python3-backed and `entwurf install`
  # dispatches here directly, so a python3-less host gets this verdict instead
  # of an accidental mid-write failure.
  command -v python3 >/dev/null 2>&1 || {
    echo "[install] entwurf install requires python3 on PATH (settings writers are python3-backed); nothing was written." >&2
    exit 1
  }
  local project_dir agent_dir
  project_dir=$(normalize_project_dir "$1")
  agent_dir="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"
  preflight_dep_integrity
  # Pre-cut store gate — repeated here on purpose. `setup` already gated, but
  # `run.sh install` reaches this function directly, and this is the step that
  # registers entwurf in project + USER scope packages[] (= the V3-only
  # extensions load from any cwd). A gate only at the setup entrypoint would be
  # bypassed by the documented direct call.
  #
  # It sits AFTER dependency integrity because both are read-only and a broken
  # checkout has to fail as a broken checkout: this gate runs a script out of
  # scripts/, so on a tree that has run.sh and nothing else it would otherwise
  # preempt the dep verdict with a less true one. Still ahead of every write.
  preflight_v3_store install
  # Fail BEFORE any settings write if either target config already has a corrupt
  # shape. The packages[] SSOT and provider writer run in two separate steps, so
  # without this preflight a bad entwurfProvider could leave a half-installed
  # packages[] entry behind (2026-07-03 install-boundary hardening).
  preflight_pi_settings_shapes "$project_dir/.pi/settings.json" "$agent_dir/settings.json"
  mkdir -p "$project_dir/.pi"
  # packages[] registration via the shared SSOT — same is_entwurf_source
  # predicate + idempotency as user-scope and remove (not a substring match).
  #
  # #110: entwurf's OWN checkout is the one project that never gets this entry.
  # pi's package identity is `local:<resolved path>` and dedupePackages collapses
  # only EQUAL identities (package-manager.js getPackageIdentity/dedupePackages),
  # so a project entry naming this checkout and the user-scope entry naming the
  # installed root are the same package only while they are the same directory.
  # In a SECOND checkout (worktree, release scratch) they differ, pi keeps both,
  # and both copies of pi-extensions/entwurf-control.ts declare
  # `--entwurf-control`: detectExtensionConflicts gives the flag to whoever
  # registered first — project scope — and fails the INSTALLED extension while
  # printing the installed path as the loser, which reads exactly backwards.
  # user-scope already owns self-registration from any cwd, so the project entry
  # was only ever a duplicate of it; dropping it removes the second identity in
  # written bytes, the way the tracked `.pi/settings.json` no longer carries one.
  # A FOREIGN project still gets its entry — that is what `entwurf install
  # <project>` is for, and an npm consumer's REPO_DIR is inside node_modules, so
  # it can never take this branch.
  if [ "$(cd -P -- "$project_dir" 2>/dev/null && pwd)" = "$REPO_DIR" ]; then
    echo "install: project-scope packages[] skipped — entwurf's own checkout self-registers through user scope (#110)"
  else
    python3 "$REPO_DIR/scripts/register-pi-package.py" "$project_dir/.pi/settings.json" "$REPO_DIR"
  fi
  # entwurfProvider.mcpServers.entwurf-bridge (project scope — checkout-local, NO state; #46
  # Task 2) via the shared register-pi-provider SSOT: normalize the command to the bare stable
  # bin `entwurf-bridge` (ownership-classified: absent/managed-current/managed-legacy adopt, a
  # true user-override is left untouched) + prune legacy bundles. project remove is the inverse.
  python3 "$REPO_DIR/scripts/register-pi-provider.py" install "$project_dir/.pi/settings.json" "$REPO_DIR" --scope project
  register_user_scope_citizen
}

# Register entwurf as a pi USER-SCOPE citizen so its extensions
# (entwurf-control.ts → --entwurf-control / --emacs-agent-socket) load from ANY
# cwd, not only inside the entwurf checkout. project-scope `.pi/settings.json`
# only applies when pi runs inside the repo; the `pit`/`pia`/`pihome` global
# launchers and the npm consumer's "installs → just works" both need the entry
# in ~/.pi/agent/settings.json's packages[]. This is the wiring that dropped when
# `pi install` was removed from setup (2026-07-03: `--entwurf-control` unknown in
# a foreign cwd). Idempotent for THIS root: absent → append + owner state, present
# same-root → no-op. #86 C2 retires the silent normalization of other roots'
# entries: a different owner (live or missing) is a zero-write refusal that names
# takeover-user-scope. Every other package and key is preserved untouched.
_pi_package_state() { echo "${XDG_DATA_HOME:-$HOME/.local/share}/entwurf/pi-package/install-state.json"; }
_pi_provider_state() { echo "${XDG_DATA_HOME:-$HOME/.local/share}/entwurf/pi-provider/install-state.json"; }

_codex_home() { echo "${CODEX_HOME:-$HOME/.codex}"; }
_codex_config() { echo "$(_codex_home)/config.toml"; }
_codex_mcp_state() { echo "${XDG_DATA_HOME:-$HOME/.local/share}/entwurf/codex-mcp/install-state.json"; }
_codex_statusline_state() { echo "${XDG_DATA_HOME:-$HOME/.local/share}/entwurf/codex-statusline/install-state.json"; }
_codex_terminal_title_state() { echo "${XDG_DATA_HOME:-$HOME/.local/share}/entwurf/codex-terminal-title/install-state.json"; }

codex_mcp() {
  local verb="$1" config state
  config="$(_codex_config)"
  state="$(_codex_mcp_state)"
  case "$verb" in
    install) python3 "$REPO_DIR/scripts/codex-mcp-config.py" install "$config" "entwurf-bridge" "$state" ;;
    uninstall) python3 "$REPO_DIR/scripts/codex-mcp-config.py" uninstall "$state" ;;
    doctor)
      python3 "$REPO_DIR/scripts/codex-mcp-config.py" doctor-static "$config" "entwurf-bridge" "$state"
      local invocation
      invocation="$(python3 "$REPO_DIR/scripts/codex-mcp-config.py" doctor-invocation "$config")"
      run_ts scripts/probe-bridge-command.ts --invocation-json "$invocation"
      ;;
  esac
}

codex_statusline() {
  local verb="$1" config state
  config="$(_codex_config)"
  state="$(_codex_statusline_state)"
  case "$verb" in
    install) python3 "$REPO_DIR/scripts/codex-statusline-config.py" install "$config" "$state" ;;
    uninstall) python3 "$REPO_DIR/scripts/codex-statusline-config.py" uninstall "$state" ;;
    doctor) python3 "$REPO_DIR/scripts/codex-statusline-config.py" doctor-static "$config" "$state" ;;
  esac
}

# #95 lane B: the SECOND visible-identity atom, and a different axis from the
# status line. `status_line`'s thread-title is what a HUMAN reads in the TUI;
# `terminal_title`'s thread-id is what the MULTIPLEXER reports back as
# `#{pane_title}`, which is the only value a Codex caller's `_meta.threadId`
# can be matched against to find the pane it is sitting in. Placement input
# only — never an address, delivery or liveness fact.
codex_terminal_title() {
  local verb="$1" config state
  config="$(_codex_config)"
  state="$(_codex_terminal_title_state)"
  case "$verb" in
    install) python3 "$REPO_DIR/scripts/codex-terminal-title-config.py" install "$config" "$state" ;;
    uninstall) python3 "$REPO_DIR/scripts/codex-terminal-title-config.py" uninstall "$state" ;;
    doctor) python3 "$REPO_DIR/scripts/codex-terminal-title-config.py" doctor-static "$config" "$state" ;;
  esac
}

# $1 (optional): a certified stable plugin runtime root. Given, the provider half is written in
# PLUGIN MODE — its managed command becomes the absolute bridge under that root instead of the bare
# bin. That is the whole difference, and it exists because a Herdr plugin activates on a host where
# nothing entwurf is on PATH, so a bare command cannot resolve. Absent, every byte is what it has
# always been (#116 M3-b2).
register_user_scope_citizen() {
  local agent_dir="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"
  local plugin_mode=()
  [ -n "${1:-}" ] && plugin_mode=(--plugin-runtime "$1")
  # Shared idempotent implementation (also driven by smoke-user-scope-citizen).
  # #86 C2: user scope carries a recorded OWNER (packageRoot in the pi-package
  # install-state). Another owner — live or missing — makes this a zero-write
  # ownership refusal (exit 6) that propagates: install fails, setup records the
  # pi component FAIL. The only writer over another owner is takeover-user-scope.
  #
  # ATOMIC (#86 C2 amendment): BOTH ownership halves are decided READ-ONLY before
  # either writer runs — a provider-side refusal must leave the package side
  # byte-identical (and vice versa), never a half-installed user scope.
  python3 "$REPO_DIR/scripts/register-pi-package.py" "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$(_pi_package_state)" --preflight >/dev/null
  python3 "$REPO_DIR/scripts/register-pi-provider.py" install "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$(_pi_provider_state)" ${plugin_mode[@]+"${plugin_mode[@]}"} --preflight >/dev/null
  python3 "$REPO_DIR/scripts/register-pi-package.py" "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$(_pi_package_state)"
  # #46 Task 2: own entwurfProvider.mcpServers.entwurf-bridge as the bare stable bin at USER scope
  # (GLOBAL/durable →파급s to every cwd), so its inverse needs an install-state honest inverse
  # under $XDG_DATA_HOME/entwurf/pi-provider/ (Task 0/1 discipline). project scope is checkout-
  # local and covered by `run.sh remove` (no state) — deliberate, reasoned asymmetry.
  # #86 C2: the provider state records installerRoot, so the same foreign-owner refusal
  # holds here — and the package refusal above fires FIRST, before any provider write.
  python3 "$REPO_DIR/scripts/register-pi-provider.py" install "$agent_dir/settings.json" "$REPO_DIR" --scope user --state "$(_pi_provider_state)" ${plugin_mode[@]+"${plugin_mode[@]}"}
}

# install-user-scope — the PLUGIN-ONLY forward seam (#116 M3-b2). Generic `install` writes both a
# project `.pi/settings.json` and the global user-scope citizen; a Herdr plugin activation has no
# project and must not invent one, so this verb composes the user-scope half and nothing else. Its
# inverse is the one that already existed, `remove-user-scope` — the asymmetry this closes is that
# the inverse was public and the forward was not.
install_user_scope() {
  command -v python3 >/dev/null 2>&1 || { echo "[install-user-scope] requires python3 on PATH; nothing was written." >&2; exit 1; }
  local plugin_runtime=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --plugin-runtime)
        shift
        # A flag with no value must not fall through to bare mode: the caller asked for the plugin
        # runtime and would otherwise be told, silently, that it got it.
        [ -n "${1:-}" ] || { echo "run.sh install-user-scope: --plugin-runtime requires a value" >&2; exit 2; }
        plugin_runtime="$1" ;;
      *) echo "usage: run.sh install-user-scope [--plugin-runtime <stable active root>]" >&2; exit 2 ;;
    esac
    shift
  done
  # pi FLOOR — the same closed range `setup` enforces (#119 door symmetry). setup refuses an
  # out-of-range pi by name before it writes any Pi wiring; this verb is the OTHER door onto the
  # same registration (herdr plugin activation reaches it through plugins/herdr/lib/build.mjs →
  # scripts/herdr-plugin-activate.mjs → `run.sh install-user-scope --plugin-runtime …`) and had no
  # version check at all, so a host pi setup would name as FAIL got its citizen written here in
  # silence. Both doors now tell the same truth, off the SAME derived range — `pi_supported_range`
  # reads the pinned SDK generation, so there is one range in the repo and no second parser.
  #
  # ABSENT pi is deliberately NOT changed here. This verb is called by an activation that has
  # already decided pi is one of its backends; inventing a presence verdict at the writer would put
  # a second detection authority next to setup's. Out-of-range is the asymmetry that was real, and
  # it is the only one closed. PI_BIN is the same probe seam setup uses (hermetic gates pin it;
  # production leaves it unset).
  local pi_bin="${PI_BIN:-pi}" pi_range pi_ver
  if command -v "$pi_bin" >/dev/null 2>&1; then
    pi_range=$(pi_supported_range)
    # Bounded capture, same reason as setup's: a resolvable pi whose --version crashes or prints
    # garbage must reach the refusal below, never abort through set -e with nothing said.
    pi_ver="$("$pi_bin" --version 2>/dev/null | head -n 1 | tr -d '[:space:]')" || pi_ver=""
    if ! pi_version_in_range "${pi_ver:-0}" "$pi_range"; then
      echo "[install-user-scope] pi: FAIL — detected pi ${pi_ver:-<unreadable version>} is outside the supported range $pi_range; nothing was written. Align pi, then re-run." >&2
      exit 1
    fi
  fi

  preflight_v3_store install-user-scope
  section "install-user-scope: the GLOBAL pi citizen only (no project wiring)"
  register_user_scope_citizen "$plugin_runtime"
  ok "install-user-scope: user-scope packages[] + provider registered${plugin_runtime:+ (plugin runtime: $plugin_runtime)}"
}

# takeover-user-scope — the operator-explicit ownership move (#86 C2). The ONLY
# writer that replaces another root's user-scope registration: normal install/
# setup/remove refuse instead. Reports old→new for both the packages[] entry
# (packageRoot) and the provider key (installerRoot). No --force variant exists.
takeover_user_scope() {
  local agent_dir="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}" pp_out
  command -v python3 >/dev/null 2>&1 || { echo "[takeover] requires python3 on PATH; nothing was written." >&2; exit 1; }
  section "takeover-user-scope: move the shared user-scope registration to this root"
  # ATOMIC (#86 C2 amendment): both halves decided READ-ONLY first — an exact-entry
  # mismatch on the package side or a refusal on the provider side leaves the other
  # half byte-identical.
  python3 "$REPO_DIR/scripts/register-pi-package.py" "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$(_pi_package_state)" --takeover --preflight >/dev/null
  python3 "$REPO_DIR/scripts/register-pi-provider.py" install "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$(_pi_provider_state)" --takeover --preflight >/dev/null
  python3 "$REPO_DIR/scripts/register-pi-package.py" "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$(_pi_package_state)" --takeover
  pp_out=$(python3 "$REPO_DIR/scripts/register-pi-provider.py" install "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$(_pi_provider_state)" --takeover)
  printf '%s\n' "$pp_out"
  # Split verdict (#86 C2 amendment): a user-override provider key is preserved and
  # stays UNOWNED — say exactly which half moved instead of a false "both owned".
  if printf '%s' "$pp_out" | grep -q 'provider override preserved'; then
    ok "takeover-user-scope: package owner moved to this root ($REPO_DIR); provider key preserved as the operator's override (unowned — doctor-pi-provider reports it as such)"
  else
    ok "takeover-user-scope: this root now owns the user-scope registration ($REPO_DIR)"
  fi
}

# doctor-pi-package — package-side ownership verdict only (#86 C2): unregistered /
# owned / owned-by-other(live) / legacy-no-state / mismatch / missing-owner.
# Deliberately NOT mixed into doctor-pi-provider (provider runtime verdicts stay there).
doctor_pi_package() {
  local agent_dir="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"
  command -v python3 >/dev/null 2>&1 || { echo "[doctor-pi-package] requires python3 on PATH." >&2; exit 1; }
  # #86 C2 amendment: the provider state rides along for the OWNERSHIP coupling
  # verdict only (installerRoot vs packageRoot mismatch = FAIL); provider RUNTIME
  # verdicts stay with doctor-pi-provider.
  python3 "$REPO_DIR/scripts/register-pi-package.py" "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$(_pi_package_state)" --provider-state "$(_pi_provider_state)" --doctor
}

# The honest inverse of register_user_scope_citizen: drop entwurf from the GLOBAL
# ~/.pi/agent/settings.json packages[]. Deliberately NOT folded into `run.sh remove`
# (project scope): the user-scope citizen is a single GLOBAL entry keyed on this
# checkout and SHARED by every project + every foreign cwd, so tearing it down as a
# side effect of one project's remove would break `--entwurf-control` everywhere else
# (the exact "install → just works from any cwd" invariant register_user_scope_citizen
# exists to hold). Same explicit-global-lifecycle shape as install/uninstall-meta-bridge.
# Uses the same is_entwurf_source SSOT + --remove, so it never over-deletes a look-alike
# (entwurf-notes, openclaw-entwurf) and preserves every other package/key. Idempotent:
# no entwurf entry → no-op. A settings-relative entry naming this repo is preserved and
# reported rather than deleted — install never writes that form (#53 B).
remove_user_scope_citizen() {
  local agent_dir="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"
  local pkg_state pp_state orphan_args=()
  pkg_state="$(_pi_package_state)"; pp_state="$(_pi_provider_state)"
  # #86 C2 aligned orphan path: --orphan-cleanup is passed ONLY when the package
  # entry, the package state's packageRoot and the provider state's installerRoot
  # all name the SAME root and that root is MISSING on disk. Any live foreign
  # owner, or any mismatch between the three, refuses inside the SSOTs instead.
  if python3 - "$agent_dir/settings.json" "$pkg_state" "$pp_state" <<'PY'
import json, os, sys
settings_path, pkg_state_path, pp_state_path = sys.argv[1:4]
def load(p):
    try:
        with open(p) as fh: return json.load(fh)
    except (OSError, json.JSONDecodeError): return None
pkg = load(pkg_state_path)
if not isinstance(pkg, dict) or not isinstance(pkg.get("packageRoot"), str): sys.exit(1)
owner = pkg["packageRoot"]
if os.path.isdir(owner): sys.exit(1)                      # live owner: never orphan
# Alignment REQUIRES the provider state to exist AND to be bound to the same
# missing root (#86 C2 amendment): an absent, legacy (no installerRoot) or
# elsewhere-bound provider state is NOT alignment — both sides refuse instead.
pp = load(pp_state_path)
if not isinstance(pp, dict): sys.exit(1)
if pp.get("installerRoot") != owner: sys.exit(1)
settings = load(settings_path)
pkgs = settings.get("packages") if isinstance(settings, dict) else None
if not isinstance(pkgs, list): sys.exit(1)
def src(x): return x.get("source") if isinstance(x, dict) else x
if not any(isinstance(src(x), str) and src(x).rstrip("/") == owner for x in pkgs): sys.exit(1)
sys.exit(0)
PY
  then
    orphan_args=(--orphan-cleanup)
    log "remove-user-scope: package entry + package state + provider installerRoot align on a MISSING owner — reported orphan cleanup"
  fi
  # ATOMIC (#86 C2 amendment): both removal halves are decided READ-ONLY first, so
  # a provider-side refusal (live-other, legacy, mismatch) leaves the package
  # entry/state byte-identical instead of a half-removed user scope.
  python3 "$REPO_DIR/scripts/register-pi-package.py" "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$pkg_state" --remove ${orphan_args[@]+"${orphan_args[@]}"} --preflight >/dev/null
  python3 "$REPO_DIR/scripts/register-pi-provider.py" remove "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$pp_state" ${orphan_args[@]+"${orphan_args[@]}"} --preflight >/dev/null
  python3 "$REPO_DIR/scripts/register-pi-package.py" "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$pkg_state" --remove ${orphan_args[@]+"${orphan_args[@]}"}
  # #46 Task 2: honest inverse of the user-scope entwurfProvider ownership — the install-state
  # drives it (absent/managed-* → remove OUR key; a user-override we never owned is untouched).
  # #86 C2: installerRoot makes this same-owner-only; the aligned orphan flag rides along.
  python3 "$REPO_DIR/scripts/register-pi-provider.py" remove "$agent_dir/settings.json" "$REPO_DIR" \
    --scope user --state "$pp_state" ${orphan_args[@]+"${orphan_args[@]}"}
}

# The ~/.pi/agent/entwurf-targets.json symlink machinery (ensure_agent_dir_symlinks
# + the `setup:links` command) is GONE (#50 C3): the target registry it linked has
# no reader anymore — v2 addresses record-backed citizens and never resolves a spawn
# model from a file. An operator's existing link/copy is inert; nothing reads it.

remove_local_package() {
  local project_dir
  project_dir=$(normalize_project_dir "$1")
  # Same fail-before-write rule as install: remove has two writers too
  # (packages[] SSOT, then entwurfProvider cleanup), so a malformed provider must
  # not leave a half-removed packages[] entry behind.
  preflight_pi_settings_shapes "$project_dir/.pi/settings.json" "$(mktemp -u)"
  # packages[] cleanup via the shared SSOT — same is_entwurf_source predicate as
  # install, so remove never over-deletes a look-alike repo (entwurf-notes, …)
  # that install would never have registered. Same rule, one shape further (#53 B):
  # register only ever WRITES the absolute path, so a settings-RELATIVE entry naming
  # this repo is source an operator hand-wrote, not install state — remove leaves it
  # and says so instead of editing bytes it never authored. entwurf's own checkout
  # no longer ships such an entry (#110: user scope owns self-registration), so for
  # THIS repo the call is a reported no-op; the predicate stays because the shape is
  # still writable by hand and still must not be over-deleted.
  python3 "$REPO_DIR/scripts/register-pi-package.py" "$project_dir/.pi/settings.json" "$REPO_DIR" --remove
  # entwurfProvider.mcpServers.entwurf-bridge cleanup (project scope) via the shared SSOT: strip
  # our-managed shapes (the bare stable bin AND the legacy repo start.sh path — a true user
  # override is left in place) + prune legacy bundles. Mirrors install's ownership predicate so it
  # never over-deletes a look-alike, and now also catches the bare bin the Task-2 install writes.
  python3 "$REPO_DIR/scripts/register-pi-provider.py" remove "$project_dir/.pi/settings.json" "$REPO_DIR" --scope project
  # `remove` is project-scope only. The GLOBAL user-scope citizen in
  # ~/.pi/agent/settings.json (written by install's register_user_scope_citizen)
  # is shared across every project + foreign cwd, so it is left intact here to
  # avoid breaking `--entwurf-control` elsewhere. Point the operator at the
  # explicit global inverse so the install↔remove asymmetry is never silent.
  local agent_settings="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}/settings.json"
  if python3 "$REPO_DIR/scripts/register-pi-package.py" "$agent_settings" "$REPO_DIR" --remove --dry-run 2>/dev/null | grep -q 'would remove'; then
    log "note: global user-scope citizen still registered in $agent_settings"
    log "      run './run.sh remove-user-scope' to remove it (affects ALL cwds)"
  fi
}

check_model_lock() {
  # Deterministic policy unit test for pi-extensions/model-lock.ts.
  # No pi process, no network, no API cost. Mocks ExtensionAPI/Context and
  # drives the model_select handler through every quadrant + edge case
  # (see scripts/check-model-lock.ts header for the full matrix).
  run_ts scripts/check-model-lock.ts
}

check_shell_quote() {
  # POSIX-safety gate for the shellQuote helper used in remote SSH command
  # builders (entwurf.ts + entwurf-core.ts). Verifies source-string parity
  # across the two duplication sites AND behavioral correctness on the
  # payload classes that caused the 2026-05-18 remote entwurf incident
  # (backtick / $(...) / $VAR / korean tokens). No process spawn, no SSH.
  run_ts scripts/check-shell-quote.ts
}

check_entwurf_session_identity() {
  # Deterministic gate for the record-era session identity contract: garden-id
  # grammar (validator/generator — the RECORD's gardenId shape), readSessionIdentity
  # (resume-path last-model_change authority, one provider on the path, structure
  # refused not repaired — #177 M; name-blind — #50 C3), and the
  # 🪛 status label. Isolates the sessions base to a temp dir. No backend, no API,
  # no spawn.
  run_ts scripts/check-entwurf-session-identity.ts
}

check_meta_session() {
  # Deterministic gate for the meta-bridge STORE authority (#30 step 2, V3-only
  # since the #50 cut — the pure record contract moved to check-meta-v3-record,
  # the scan/read seam to check-meta-identity-consumers): idempotent
  # existence-keyed decideUpsert + identity-drift
  # refusal, and the pre-drilled read-receipt mutators. Pure functions; no
  # backend, no hook, no API.
  run_ts scripts/check-meta-session.ts
}

check_meta_v3_record() {
  # Deterministic gate for the ONE live record schema (v3). Canonical serialize
  # + round-trip, v3 mint, the reader rejecting any foreign generation naming
  # the fresh-cut command (with the actual version value), and the strict
  # keyset (retired/unknown fields are stray, never coerced). Pure functions;
  # no backend, no hook, no API.
  run_ts scripts/check-meta-v3-record.ts
}

check_mailbox_receipt_state() {
  # Deterministic gate for 0.11 Stage 0 step 3B: the mailbox receipt state
  # schema + store — the SOLE home of the read-receipt since 3D-4 deleted
  # record.delivery with the rest of delivery{} (#50 is V3-only, and v3 never
  # had the field). Pure schema round-trip + strict keyset, then the fs store
  # (stamp → persist → read-back) in a temp mailbox dir. Schema/store only —
  # the live enqueue/read path landed in 3D-4 and is gated by
  # check-meta-mailbox-state-write. No backend, no hook, no API.
  run_ts scripts/check-mailbox-receipt-state.ts
}

check_entwurf_capabilities() {
  # Deterministic gate for 0.11 Stage 0 step 3C: the backend capability source
  # (pi/entwurf-capabilities.json) — the SOLE home of wakeMode/deliveryLevel/
  # nativeIdLabel since 3D-4 dropped delivery{} from the record (frozen decision
  # 1; v3 never carried it). Asserts coverage == META_CITIZEN_BACKENDS (pi included),
  # agreement with META_BACKEND_DESCRIPTORS for the three existing backends —
  # which since the 3D-3 cut-over survives ONLY as that drift-guard reference —
  # and strict keyset/coverage/field crashes. Parser/gate only — the consumer
  # seam it feeds is gated by check-meta-capability-source. No backend, no API.
  run_ts scripts/check-entwurf-capabilities.ts
}

smoke_pi_durable_fresh_live() {
  # #129 first-admission acceptance, RELEASE MUST: docs/adding-a-harness.md step 9 clause 7 and
  # the two cross-harness dispatch receipts. A collector fixture opens a REAL visible Pi through
  # the public entwurf_fresh_call; Pi's live turn opens pi-durable through the managed verb; pd's
  # first action calls back into Pi by exact nonce; Pi's live turn → pd (mailbox, drained by pd's
  # live turn) and pd's live turn → Pi (control socket), relayed to the fixture. pd's actual
  # offering and model are read from its native store via an online node:sqlite backup. Private
  # tmux server; REAL meta roots (one Pi + one pd minted, asserted); records/transcripts/DB kept.
  # pi-durable absent from FRESH_CALL_BACKENDS or without a mailbox rail, or LIVE!=1, is a
  # protocol SKIP; with LIVE=1 every missing prerequisite (a verified carrier, pi, tmux, bridge) FAILs.
  run_ts scripts/smoke-pi-durable-fresh-live.ts
}

smoke_codex_fresh_live() {
  # #95 first-admission RELEASE MUST. The explicit operator-owned app-server PID is the
  # seat authority: validate its Codex app-server argv and /proc TMUX/TMUX_PANE, then use
  # that exact environment for the record-backed receipt fixture and stable-id cleanup.
  # Through public MCP calls: fixture opens visible Pi; Pi opens visible Codex, correlates
  # its exact callback and addresses it through native-push v2; Codex opens visible Pi,
  # correlates that callback, and sends final evidence. The four actor/seat coordinates
  # travel in receipts and Codex/app-server-MCP/outbound-Pi sessions must be identical.
  # LIVE!=1 is the only host-prerequisite SKIP after admission; missing facts FAIL.
  run_ts scripts/smoke-codex-fresh-live.ts
}

check_harness_admission_parity() {
  # #87 Bundle C. The EDGE between two parity loops that were each closed and had
  # nothing between them: check-entwurf-capabilities held registry ==
  # META_CITIZEN_BACKENDS, the fresh-call surfaces contract held surfaces ==
  # FRESH_CALL_BACKENDS, and no file read both constants. So a harness could be a
  # full D6 citizen that entwurf_fresh_call cannot open, with every gate green and
  # only prose saying it was not supported — which is how an `unsupported` label
  # started reading as a partial-release permit. Asserts every citizen backend is
  # either fresh-openable or a DECLARED pre-#82 legacy admission whose exception a
  # reader can find in DELIVERY.md, both directions, no third state. Pure parse.
  run_ts scripts/check-harness-admission-parity.ts
}

check_capability_bundle_reach() {
  # The gate check-entwurf-capabilities structurally cannot be. That gate imports
  # metaCapabilitiesFilePath() from ../pi-extensions/lib/ — the one location where
  # its relative path arithmetic is correct — so "the registry resolves" is a
  # tautology there. This one DISCOVERS every shipped copy of the module and
  # re-asks each from where it actually lives, including the bridge bundle emit at
  # mcp/entwurf-bridge/dist/pi-extensions/lib/ that answers the real entwurf_v2.
  # Requires a built bridge; a missing dist FAILS (never skips).
  run_ts scripts/check-capability-bundle-reach.ts
}

check_demo_reproducibility() {
  # Source-only Node strip-types/CLI and subprocess fixtures, not adapter Vitest tests.
  # Discovery lives beside demo behavior; no filename list or npm TS crossing.
  section "demo reproducibility (offline source fixtures, no model or recording)"
  case "$REPO_DIR" in */node_modules/*) fail "check-demo-reproducibility is source-checkout-only"; return 1 ;; esac
  local -a tests=()
  local f
  while IFS= read -r f; do [ -n "$f" ] && tests+=("$f"); done < <(cd "$REPO_DIR" && find demo -type f -name '*.test.ts' -print | LC_ALL=C sort)
  if [ "${#tests[@]}" -eq 0 ]; then
    fail "[QK:DEMO-TEST-DISCOVERY] demo test discovery is empty — no fixtures is not a passing floor"
    return 1
  fi
  (
    local sandbox name
    sandbox=$(mktemp -d /tmp/entwurf-demo-unit.XXXXXX)
    trap 'rm -rf -- "$sandbox"' EXIT
    while IFS= read -r name; do
      case "$name" in ENTWURF_*|HERDR_*|PI_SESSION_ID|PI_AGENT_ID|CLAUDECODE|CLAUDE_CODE_SESSION_ID|TMUX|TMUX_PANE|LIVE) unset "$name" ;; esac
    done < <(compgen -e)
    export HOME="$sandbox/home" PI_CODING_AGENT_DIR="$sandbox/pi"
    export XDG_CONFIG_HOME="$sandbox/config" XDG_DATA_HOME="$sandbox/data" XDG_STATE_HOME="$sandbox/state" XDG_CACHE_HOME="$sandbox/cache" XDG_RUNTIME_DIR="$sandbox/runtime"
    mkdir -m 700 "$HOME" "$PI_CODING_AGENT_DIR" "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$XDG_STATE_HOME" "$XDG_CACHE_HOME" "$XDG_RUNTIME_DIR" "$sandbox/bin"
    # Take.finish records PATH versions; fixtures must not depend on an installed Pi or run it.
    printf '#!/bin/sh\n[ "$1" = --version ] && { printf "offline-fixture\\n"; exit 0; }\nexit 81\n' > "$sandbox/bin/pi"
    chmod +x "$sandbox/bin/pi"
    export PATH="$sandbox/bin:$PATH"
    cd "$REPO_DIR"
    node --test "${tests[@]}"
  )
}

check_bridge_delivery() {
  # demo/demo.sh scene 3, recovered as a deterministic gate. demo drove two real pi
  # panes so it proved DELIVERY through the installed binary (at model cost); what
  # replaced it split in half — matrix-live C2 delivers but from repo source
  # in-process, while bridge-boot/pack-install/install-container run the artifact but
  # only tools/list. entwurf_v2 through the shipped bundle was never executed once,
  # and it shipped dead through 0.12.8-repair.0. This seeds an armed self-fetch
  # citizen (C2 recipe) into an env-isolated temp world, then drives the BUILT DIST
  # ENTRY as its own process over MCP stdio through a real tools/call entwurf_v2 and
  # asserts the .msg physically landed + the doorbell was poked. Seeder is source,
  # subject is the artifact, separate processes. No model, no network, no cost.
  run_ts scripts/check-bridge-delivery.ts
}

smoke_pi_attach() {
  # The #50 C2 checkpoint gate: pi attaches as a meta-record citizen and the BUILT
  # ARTIFACT routes that garden id to its control socket. Two halves, deliberately
  # different in kind: the record+address half drives `birthPiCitizen` (the exact seam
  # entwurf-control's session_start calls) so the gate is deterministic and lives in
  # `pnpm run check:full`; the delivery half spawns the dist entry as its own process and speaks
  # MCP stdio (check-bridge-delivery's driver, socket-rail fixture). P4 is the one with
  # teeth — re-opening the same pi session must ATTACH to the same gardenId, never mint
  # a second address under peers that already hold it. P8 (#50 C3 tail) gates goal 3:
  # the REAL ACP env enrichment carries the host record's gardenId into the bridge
  # child, and a send from that child lands AS the host record identity. That a REAL
  # pi process runs the seam is the LIVE axis (smoke-resident-garden-guard), not this one.
  run_ts scripts/smoke-pi-attach.ts
}

check_meta_mailbox_state_write() {
  # Deterministic gate for 0.11 Stage 0 step 3D-4 commit2 (the cut). Renamed from
  # check-meta-mailbox-dualwrite: after the cut the receipt is no longer dual-written
  # (there is no record.delivery on the identity record) — it lives SOLELY in the mailbox
  # state store. Asserts the meta-record FILE is byte-identical before/after enqueue
  # AND read (enqueue/read no longer touch the record — invariant ⑤), the state
  # carries lastEnqueuedAt/lastReadAt with field isolation, lastDeliveredAt is never
  # invented, an empty inbox is a no-op on BOTH record and state (⑥), and a state
  # drift surfaces fail-loud. v2 citizen seeded via upsertMetaSession. No API.
  run_ts scripts/check-meta-mailbox-state-write.ts
}

check_meta_receiver_marker() {
  # Deterministic gate for the meta-receiver presence marker (SE-2 slice 2b). The
  # active-receiver signal a self-fetch backend (Claude Code) needs: a meta-record
  # proves a session once existed; this marker proves a live watch owner is still
  # there to be woken, so a terminated session's lingering record does not read as a
  # ghost active receiver (mailbox garbage). Asserts: write→read round-trip keyed by
  # GARDEN id, atomic 0600; dead-owner/pid-reuse start-key guard reads null (distinct
  # from "no marker"); armProvenance constrained to the arm-capable events so
  # UserPromptSubmit cannot mint presence; reader does NOT gate on record existence
  # (recordBacked is the deliverability predicate's fact). Real tmpdir, no API.
  run_ts scripts/check-meta-receiver-marker.ts
}

check_meta_hook_session_switch() {
  # #101 gate: a Claude Code SESSION SWITCH — one native process that stops serving one
  # garden and starts serving another. The resume picker (and `/clear`) fire SessionStart
  # twice inside one pid: once for the TUI's placeholder id, once for the id the operator
  # picked. Before this gate nothing asked "one owner pid, two gardens", so a placeholder
  # citizen stayed registered with an armed-looking doorbell and real mail rotted in it.
  # Plays Claude the way check-hook-launch-topology does (spawn the SHIPPED launcher with
  # the manifest's argv, so the hook's parent is this process = one fake owner pid) with
  # every meta root sandboxed. Asserts: both records survive (marker retired, never the
  # record); the retired garden's marker is gone; a same-garden re-registration retires
  # NOTHING; a re-planted stale marker is still undeliverable (the sender-marker join,
  # fail-closed at the reader); production dispatch refuses it and carries the predicate's
  # reason to the rendered surface; exactly one garden is deliverable and it is the served
  # one. Real tmpdir, no API.
  run_ts scripts/check-meta-hook-session-switch.ts
}

check_copilot_birth_hook() {
  # #82 gate: the Copilot BIRTH path, proven without Copilot. Drives the REAL
  # assembler (--assemble-only, into a temp dir), then fires the baked launcher the
  # way Copilot fires it — NO ARGV, envelope on stdin — and requires a v3 record with
  # backend "copilot", an attach on the second event of the same prompt, no
  # mailbox/marker of any kind, and a peer row with liveness `unsupported`. Refusals
  # (disagreeing ids, missing cwd, no id, malformed) must refuse rather than guess.
  # It proves the MECHANISM, never the admission: §6 acceptance is a record minted by
  # a real Copilot session, which costs a model turn.
  run_ts scripts/check-copilot-birth-hook.ts
}

check_copilot_statusline() {
  # #82 Copilot custom-footer renderer. Drives scripts/copilot-statusline.sh with
  # session_id on stdin in an isolated store. ready / ? / exact gid; exit 0.
  run_ts scripts/check-copilot-statusline.ts
}

check_copilot_launch() {
  # #82 RAIL 7. The subject is a process REPLACEMENT, so the oracle is a fake vendor
  # executable on a sandboxed PATH that reports the argv/env/pid/cwd it was handed —
  # never a reading of the launcher's source. HOME/XDG/PATH are all redirected, so the
  # install-state, the extensions root and the resolved binary are the fixture's.
  run_ts scripts/check-copilot-launch.ts
}

check_pi_launch() {
  # #118 홉 2. Same oracle as check-copilot-launch and for the same reason: the subject is
  # a process replacement, so a fake vendor named `pi` on a sandbox PATH reports the argv,
  # env and pid it was handed — never a reading of the launcher's source. Also carries the
  # --entwurf-control literal cross-check, because the shell cannot import the TS constant.
  run_ts scripts/check-pi-launch.ts
}

check_claude_launch() {
  # #157 stage 4. The same fake-vendor oracle as check-pi-launch: a real executable named `claude`
  # on a sandbox PATH reports the argv, cwd, env and pid it was handed, driven through the public
  # `run.sh claude`. A process replacement has no beside-test home — its subject is this
  # dispatcher's arm, which the vitest globs do not reach — so it is a spawning gate here.
  run_ts scripts/check-claude-launch.ts
}

check_codex_app_server_launch() {
  # #95: the managed app-server SPELLING, proved against a fake vendor. There is no second
  # spelling of the address to compare any more — the launcher asks `codex-socket-path` — so
  # these cells are a WIRING oracle, and they carry the hostile inputs a transcription was
  # measured to diverge on so that re-deriving the path here goes red rather than passing.
  run_ts scripts/check-codex-app-server-launch.ts
}

check_copilot_receive_arm() {
  # #82 RAIL 5 gate: drives the REAL receiver installer into a temp extensions dir, then
  # forks the REAL extension.mjs with the SDK specifier resolved by a loader hook (the
  # vendor's own mechanism). Binds arm-after-birth, watcher-owned marker, the self-fetch
  # dispatch answer, a doorbell that carries the id and not the body, and every refusal.
  # Needs the compiled bridge closure; hermetic otherwise (no Copilot, no model turn).
  run_ts scripts/check-copilot-receive-arm.ts
}

check_hook_launch_topology() {
  # #51 gate 1, deliberately built only AFTER the B/B2 verdict. Binds the SHIPPED
  # hooks.json to real child topology: every leaf is exec form through the shipped
  # hook-launch.sh, the launcher refuses an empty argv (the only visible symptom of an
  # older Claude silently dropping `args`), and `exec` preserves the pid so the hook's
  # parent is the process that stood in for Claude. Includes a plugin path containing
  # space/$/backtick/;& — under exec form that is one opaque argv element, which is
  # exactly what the retired shell form could not promise. No API, no live session.
  run_ts scripts/check-hook-launch-topology.ts
}

check_meta_identity_consumers() {
  # Deterministic gate for the V3-only identity consumer seam (#50 hard cut).
  # readMetaIdentityByGardenId reads v3 to identity (drift fail-fast, a
  # foreign-generation record names fresh-cut), and certifyActiveStore holds the
  # ONE active-store contract the doctor and every writer share: regular files,
  # live schema, no body/filename drift, globally unique nativeSessionId (THE G1
  # invariant). Each rule is proven on its own store, and a writer refuses even a
  # defect that involves neither of its own ids. Temp dir, no API.
  run_ts scripts/check-meta-identity-consumers.ts
}

check_meta_capability_source() {
  # Deterministic gate for 0.11 Stage 0 step 3D-3: the capability-source cut-over.
  # mint/parse now read backend honesty metadata (wakeMode/deliveryLevel) from the
  # capability registry (3C) via metaCapabilityFor, NOT META_BACKEND_DESCRIPTORS.
  # Proves the seam is registry-DRIVEN (a doctored registry injection is followed),
  # mint sources delivery metadata through it, the parse drift guard is now
  # registry-sourced, and the cut-over preserves behaviour (registry ≡ const for the
  # 3 backends). At 3D-3 only the SOURCE moved and the record.delivery.wakeMode SLOT
  # still existed; 3D-4 then deleted that slot with the rest of delivery{}, so today
  # the registry is the sole home. check-entwurf-capabilities still owns the registry ≡ const drift
  # guard. Pure — no fs writes, no backend, no hook, no API.
  run_ts scripts/check-meta-capability-source.ts
}

check_socket_probe() {
  # Deterministic gate for 0.11 Stage 0 (F3 fix): three-valued control-socket
  # liveness. classifyConnectError is a pure boundary (ECONNREFUSED/ENOENT →
  # dead; timeout/EACCES/unknown → indeterminate). GC reclaims dead only;
  # indeterminate (a load-stalled live socket) survives the sweep — the F3
  # invariant. Listing lists alive only. Pure classify + GC/listing policy +
  # a two-socket integration (live listener → alive survives; nonexistent →
  # dead GC-eligible). No wire timeout fixture, no backend, no API.
  run_ts scripts/check-socket-probe.ts
}

check_project_trust_handler() {
  # Deterministic gate for 0.11 Stage 0 (Trust 2층 active-prompt escape): the
  # project_trust handler. Pure decideProjectTrust over real preflight outcomes —
  # approve/trusted-no-arg→{yes,remember:false}; direct distrust→{no}; inherited
  # distrust + interactive + "trust-here"→{yes,remember:true} (THE escape, beats
  # the ancestor false); non-interactive (pi -p / rpc)→{undecided}, never prompts;
  # never undefined. Plus the thin adapter: fake ctx.ui.select, single-writer
  # (handler never calls store.set — pi persists on remember:true), F5a evidence
  # in the prompt title. No real UI, no backend, no API.
  run_ts scripts/check-project-trust-handler.ts
}

check_entwurf_v2_contract() {
  # Deterministic gate for 0.11 Stage 0 step 4-pre: the FROZEN entwurf_v2
  # contract (동결결정 10 + 버킷 B F1/F4/F6 + Fable R1-R5). The intent×liveness
  # decision table is a constant; the "table cell ↔ dispatch receipt" round-trip
  # is asserted exhaustively — THE executable proof F6 demands ("산문 금지").
  # R1 control-socket capability domain (currently pi; claude-code/codex/antigravity =
  # unsupported, never folded into dead/indeterminate). 3-cell table since the
  # visible-first cut, single verdict per cell, 1 allow / 2 reject. N1
  # indeterminate never dispatches, and nothing on any cell starts a process.
  # R5 taxonomy covers table reasons + pre-claims bad-target/target-locked. Plus
  # a schema↔types drift guard on the pi-schema input/receipt. Pure, no API.
  run_ts scripts/check-entwurf-v2-contract.ts
}

check_entwurf_v2_send() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — the test is found by
  # check-tests-beside-behavior like every other beside-behaviour lane. This case exists
  # because the V2SEND-INBAND-REJECT-REASON mutant names it as gate argv, and attribution is
  # read from the JSON test titles `run_vitest` emits (run.sh:104-113). Narrow file filter: a
  # mutant pointed at the glob shim would re-run every beside-behaviour test once per mutant.
  # It stays inside check:contracts even though the discovery door also runs this file — see
  # check-release-gate-outcomes: a gate a mutant names must be reachable outside qualification.
  section "control-socket send hand (mutant execution coordinate)"
  run_vitest pi-extensions/lib/entwurf-v2-send.test.ts
}

check_entwurf_v2_runner() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — the file is found by
  # check-tests-beside-behavior like every other beside-behaviour lane. This case exists because
  # the #120 P2 SEND-DIRTY-LOCK-RUNNER-MOVES-ACCEPTANCE mutant names it as gate argv, and
  # attribution is read from the JSON test titles `run_vitest` emits. Narrow file filter, same
  # reason as check-entwurf-v2-send: a mutant pointed at the discovery door would re-run every
  # beside-behaviour test once per mutant.
  # It stays inside check:contracts even though the discovery door also runs this file — see
  # check-release-gate-outcomes: a gate a mutant names must be reachable outside qualification.
  section "v2 dispatch runner (mutant execution coordinate)"
  run_vitest pi-extensions/lib/entwurf-v2-runner.test.ts pi-extensions/lib/entwurf-v2-handoff.test.ts
}

check_control_send_receipt() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — the test is found by
  # check-tests-beside-behavior like every other beside-behaviour lane. This case exists because
  # the #120 P2 SEND-RECEIPT-* mutants name it as gate argv, and attribution is read from the JSON
  # test titles `run_vitest` emits. Narrow file filter, same reason as check-entwurf-v2-send.
  # It stays inside check:contracts even though the discovery door also runs this file — see
  # check-release-gate-outcomes: a gate a mutant names must be reachable outside qualification.
  # #159 adds the three delivery-input seams here as a shared mutant coordinate; discovery remains
  # the beside glob. This reuses the existing gate instead of adding a second help/catalog surface.
  section "control-socket acceptance and received guidance (mutant execution coordinate)"
  run_vitest pi-extensions/lib/control-send-receipt.test.ts pi-extensions/lib/control-steer.test.ts pi-extensions/entwurf-control.test.ts pi-extensions/lib/entwurf-v2-mailbox.test.ts pi-extensions/lib/entwurf-v2-native-push.test.ts
}

check_control_retire() {
  # Mutant execution coordinate only; the existing beside glob owns test discovery.
  section "Pi idle-only shutdown boundary (mutant execution coordinate)"
  run_vitest pi-extensions/lib/control-retire.test.ts
}

check_pi_retire_request() {
  # Mutant execution coordinate only; the existing beside glob owns test discovery.
  section "Pi retire request adapter (mutant execution coordinate)"
  run_vitest pi-extensions/lib/pi-retire-request.test.ts
}

check_cc_retire_pidfd() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — check-tests-beside-behavior finds the test
  # like every other beside lane. This case exists because the #147 G3 CCRETIRE-* mutants name it as
  # gate argv; it stays in check:contracts for the same reason as check-control-send-receipt.
  section "Linux pidfd retire helper (mutant execution coordinate)"
  run_vitest pi-extensions/lib/cc-retire-pidfd.test.ts
}

check_owner_start_key() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — check-tests-beside-behavior finds the test.
  # The #173 STARTKEY-* mutants name this as gate argv: the owner start-key leaf and the one case
  # that skips `ps` (meta-session.ts processStartKeyWith). It stays in check:contracts for the same
  # reason as check-cc-retire-pidfd.
  section "owner start-key leaf (mutant execution coordinate)"
  run_vitest pi-extensions/lib/meta-session.start-key.test.ts
}

check_peer_presentation() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — check-tests-beside-behavior finds the test.
  # The #173 PEERPRES-* mutants name this as gate argv: what the two human listings (the entwurf
  # resume list and the entwurf_peers text) show first and what they only count. It stays in
  # check:contracts for the same reason as check-cc-retire-pidfd.
  section "human listing presentation (mutant execution coordinate)"
  run_vitest pi-extensions/lib/peer-presentation.test.ts
}

check_cc_retire_request() {
  # Mutant execution coordinate only; the existing beside glob owns test discovery.
  section "Claude Code retire request adapter (mutant execution coordinate)"
  run_vitest pi-extensions/lib/cc-retire-request.test.ts
}

check_retirement_event() {
  # Mutant execution coordinate only; the existing beside glob owns test discovery.
  section "Retirement append leaf (mutant execution coordinate)"
  run_vitest pi-extensions/lib/retirement-event.test.ts
}

check_entwurf_v2_retire() {
  # Mutant execution coordinate only; the existing beside glob owns test discovery.
  section "Requested retirement dispatcher and production binding (mutant execution coordinate)"
  run_vitest pi-extensions/lib/entwurf-v2-retire.test.ts pi-extensions/lib/entwurf-v2-retire-production.test.ts
}

check_win32_preview() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — the Windows preview's (#78) loader and
  # platform wiring tests are found by check-tests-beside-behavior like every other beside-behaviour
  # lane. This case exists because the WIN32-* mutants name it as gate argv. The addon's own Win32
  # behaviour is measured only on Windows, by windows-native-preview.yml.
  section "Windows preview loader + platform wiring (mutant execution coordinate)"
  run_vitest pi-extensions/lib/win32-native.test.ts pi-extensions/lib/win32-wiring.test.ts
}

check_entwurf_v2_native_push() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — the test is found by
  # check-tests-beside-behavior like every other beside-behaviour lane. This case exists
  # because the NATIVE-PUSH-RETRY-BYTE-IDENTITY mutant names it as gate argv, and attribution
  # is read from the JSON test titles `run_vitest` emits (run.sh:104-113). Narrow file filter:
  # a mutant pointed at the glob shim would re-run every beside-behaviour test once per mutant.
  # It stays inside check:contracts even though the discovery door also runs this file — see
  # check-release-gate-outcomes: a gate a mutant names must be reachable outside qualification.
  section "native-push send hand (mutant execution coordinate)"
  run_vitest pi-extensions/lib/entwurf-v2-native-push.test.ts
}

check_native_push_paused() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — paused.test.ts is found by
  # check-tests-beside-behavior like every other beside-behaviour lane. This case exists
  # because the AGY-NATIVE-PUSH-PAUSED mutant (#152) names it as gate argv; the narrow file
  # filter keeps that mutant from re-running every beside-behaviour test. It stays inside
  # check:contracts for the same reason as check-entwurf-v2-native-push above.
  section "native-push pause policy (#152, mutant execution coordinate)"
  run_vitest pi-extensions/lib/native-push/paused.test.ts
}

check_backend_retired() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — backend-retired.test.ts is found by
  # check-tests-beside-behavior like every other beside-behaviour lane. This case exists because
  # the four OMP-RETIRED mutants name it as gate argv; the narrow file filter keeps them from
  # re-running every beside-behaviour test. It stays inside check:contracts for the same reason
  # as check-native-push-paused above.
  section "retired backend (OMP): records read, no route (mutant execution coordinate)"
  run_vitest pi-extensions/lib/backend-retired.test.ts
}

check_omp_uninstall_transition() {
  # The proof behind the two kept `uninstall-omp-*` arms. The installers are gone, so the
  # subject is a host CAPTURED from the last ones (scripts/fixtures/omp-uninstall-transition),
  # planted in a sandbox. A shell gate because its subject is two shell entry points.
  section "OMP uninstall transition: a captured install is taken back, nothing else moves"
  (cd "$REPO_DIR" && bash scripts/check-omp-uninstall-transition.sh)
}

check_chain_terminus_publication() {
  # MUTANT EXECUTION COORDINATE for the CHAIN-TERMINUS-WAITS-FOR-SIGNAL mutant: run_vitest over
  # test/chain-terminus-publication.test.ts alone — the terminus wait of smoke-entwurf-chain-live
  # (scripts/lib/chain-terminus-publication.ts) driven offline through the two-write publication
  # enqueueMetaMessage produces (.msg first, inbox.signal last). It stays inside check:contracts
  # because a gate a mutant names must be reachable outside qualification.
  section "chain terminus publication wait (mutant execution coordinate)"
  run_vitest test/chain-terminus-publication.test.ts
}

check_entwurf_v2_surface() {
  # Deterministic gate for 0.11 Stage 0 step 5d-3a: the ctx-free surface adapter
  # (entwurf-v2-surface.ts) + the entwurf-control.ts wiring contract. Proves the pure parts:
  # toDispatchInput (wants_reply→wantsReply, absent mode/wants_reply undefined) / renderEntwurfV2Result
  # per result kind ({text,isError} surfacing reject diagnostic, control N3 rejectReason,
  # N1 delivered-but-dirty) + the dormant/indeterminate reject HINTS an operator meets after the
  # visible-first cut / surface ctx-free source guard / entwurf-control
  # registers entwurf_v2 + reaches the fence via a NON-LITERAL dynamic import (no static fence
  # import → TS5097 stays closed) + decorates sender origin:pi-session/replyable:true.
  run_ts scripts/check-entwurf-v2-surface.ts
}

check_entwurf_bridge_boot() {
  # Deterministic gate for 0.11 step 5d-5-pre (G1a/G1b): boots the entwurf-bridge MCP server
  # as it ships (start.sh → node --experimental-strip-types, no build) and asserts what the
  # source-shape gate check-entwurf-v2-surface cannot — that the whole v2 fence graph LOADS at
  # boot under strip-types (G1a: a parseable tools/list proves it) and that entwurf_v2 is
  # registered on the runtime surface with its schema (G1b). tools/list only → no tools/call,
  # no lock/fs side effect, no auth → safe in pnpm run check:full. Broad protocol/negative suite stays
  # in check-bridge/test.sh (D1=A안).
  run_ts scripts/check-entwurf-bridge-boot.ts
}

check_entwurf_bridge_pi_free() {
  # 0.12.1 A-gate (static half): the entwurf-bridge MCP server must boot WITHOUT any
  # pi package. entwurf is a harness-neutral npm package; pi is one adapter lane, not a
  # boot dependency — since #130 the pi SDK is installed (the pi-durable carrier's), but
  # the bridge must still not import it. Walks the EAGER static value-import closure of
  # mcp/entwurf-bridge/src/index.ts and fails if any reachable module statically
  # value-imports @earendil-works/pi-*. Type-only imports and dynamic `await import()`
  # (the intended lazy preflight boundary) are excluded — the runtime boot smoke is the
  # final authority that peers/self/list/mailbox-deliver come up pi-free.
  run_ts scripts/check-entwurf-bridge-pi-free.ts
}

check_entwurf_v2_production() {
  # Deterministic gate for 0.11 Stage 0 step 5d-2b: makeProductionEntwurfV2Deps — the ctx-free
  # PRODUCTION assembly of runEntwurfV2's deps. Proves the wiring over fake leaf-IO spies (no
  # real socket/lock/meta-record): decide wraps decideDispatch and acquires under the
  # wired lockDir / control sendOverSocket builds the RpcSendCommand + maps + releases under
  # lockDir / the mailbox hand enqueues onto the wired dirs / a dead control send
  # re-resolves to the SAME sendViaMailbox instance on the SAME dirs (Q3+Q5 no drift).
  run_ts scripts/check-entwurf-v2-production.ts
}

check_entwurf_control_rpc() {
  # Gate for 0.11 Stage 0 step 5d-2 (RPC-helper extraction micro-slice): the --entwurf-control
  # socket protocol (wire types + the newline-JSON client sendRpcCommand) moved to the ctx-free
  # SSOT lib/entwurf-control-rpc.ts behaviour-preservingly. Proves: lib is ctx-free (no
  # ExtensionContext/ExtensionAPI/@earendil-works/pi-ai) / entwurf-control.ts imports
  # sendRpcCommand from the lib and no longer defines its own / real short unix-socket round-trip
  # (write command -> matched {type:response,command,success:true} -> resolve) / close-before-
  # response rejects 'connection closed before response'. net.Server only, no model/pi process.
  run_ts scripts/check-entwurf-control-rpc.ts
}

check_compaction_send_guard() {
  # Deterministic gate for #111: a compacting Pi citizen is neither idle nor an ordinary
  # streaming turn. Event-armed refuse is `compacting`; quiet unknown non-idle is `busy`
  # (`ctx.signal` is not isStreaming). Either token: no pi.sendMessage, no delivered:true.
  # Pure admission predicate + resident wiring/event source guard. No IO.
  run_ts scripts/check-compaction-send-guard.ts
}

check_entwurf_resume_args() {
  # NOT a discovery path — the test is found by check-tests-beside-behavior like every other
  # beside-behaviour lane. This case exists as the MUTANT EXECUTION COORDINATE: the six
  # resume-args mutants name it as their gate argv, the qualification runner re-invokes that
  # argv once per mutant, and attribution is read from the JSON test titles `run_vitest` emits
  # under ENTWURF_MUTATION_VITEST_REPORT (run.sh:104-113). A gate argv that called vitest
  # directly would skip that reporter and every kill would come back unattributed.
  #
  # The file filter is NARROW on purpose. Pointing a mutant at the glob shim would make the
  # runner re-run every beside-behaviour test once per mutant.
  #
  # It stays inside check:contracts even though the discovery door also runs this file, and the
  # duplicate is deliberate: check-release-gate-outcomes requires every gate a mutant names to
  # run inside check:full, because a gate reachable ONLY through qualification makes the
  # 28-minute mutant body the only thing that can notice it going red on a clean tree.
  section "resume-argv SSOT (mutant execution coordinate)"
  run_vitest pi-extensions/lib/entwurf-resume-args.test.ts
}

check_hook_model() {
  # NOT a discovery path — check-tests-beside-behavior finds the test by glob. This case is the
  # MUTANT EXECUTION COORDINATE for scripts/mutants/hook-model.json (same reasoning as
  # check_entwurf_resume_args above), with a file filter narrow on purpose: the four mutants sit
  # in pi-extensions/lib/meta-session.ts, and the glob shim would re-run every beside-behaviour
  # test once per mutant. It is its own case, not a line in check-meta-hook-session-switch: that
  # arm runs a script first, and a leaf mutant that also breaks the script would be attributed to
  # the script's failure line instead of this file's test titles.
  section "hook envelope model table (mutant execution coordinate)"
  run_vitest pi-extensions/lib/hook-model.test.ts
}

check_acp_foreground_only() {
  # NOT a discovery path — check-tests-beside-behavior finds the test by glob. This case is the
  # MUTANT EXECUTION COORDINATE for scripts/mutants/acp-foreground-only.json (same reasoning as
  # check_entwurf_resume_args above), with a file filter narrow on purpose.
  section "claude ACP foreground-only launch env (mutant execution coordinate)"
  run_vitest pi-extensions/lib/acp/backend-adapter.test.ts
}

check_fresh_call_provider() {
  # NOT a discovery path — check-tests-beside-behavior finds the test by glob. This case is the
  # MUTANT EXECUTION COORDINATE for the #76 provider claims in scripts/mutants/fresh-call-dispatch.json
  # (same reasoning as check_entwurf_resume_args above): pi and pi-durable refuse a model that names
  # the openrouter provider, and pi refuses one that names no provider, at the dispatch root.
  # #178: the same coordinate carries the Herdr Core claims of that test file — the resume rail table,
  # the ambiguous-marker refusal and the no-fallback rule. #181: and the fresh call's own hc claims —
  # the routing at the root and the hc leaf (scripts/mutants/hc-fresh-call.json). #182: and the opt-in
  # Herdr App placement of that leaf (scripts/mutants/hc-app-placement.json). #183: and the App
  # connected once per core, its record and `entwurf hc-app` (scripts/mutants/hc-app-connection.json).
  section "fresh-call provider contract (mutant execution coordinate)"
  run_vitest pi-extensions/lib/fresh-call-dispatch.test.ts pi-extensions/lib/hc-fresh-call.test.ts pi-extensions/lib/hc-app-placement.test.ts pi-extensions/lib/hc-app-launch.test.ts pi-extensions/lib/hc-app-connection.test.ts pi-extensions/lib/hc-app-remote.test.ts pi-extensions/lib/hc-app-cli.test.ts
}

check_acp_set_model_readback() {
  # NOT a discovery path — check-tests-beside-behavior finds the test by glob. This case is the
  # MUTANT EXECUTION COORDINATE for scripts/mutants/acp-set-model-readback.json (#128): the claude
  # adapter refuses a set-model answer that does not name the requested model, before the prompt;
  # and (#142) pi's thinking level reaches Claude effort, set and read back before the prompt;
  # and (#142) what a cancel leaves: the operator notice and the aborted-turn status in a rebuild;
  # and (#163) Pi's summary request as a one-shot tool-less turn, and the child closed on compaction;
  # and (#151) the child closed when this process replaces its session (/new, /resume, /fork, /renew);
  # and (#163) the display-only tool title, output preview and compaction lines in the event mapper;
  # and (#167) the Antigravity ACP adapter: routing, rows, launch argv, carrier seat, model and
  # thought-level readback, the overlay link policy, the refused summary turn and operator
  # narrowing, what the first-user augment tells an agy child about its own wire, and the
  # #171 ACP baseline table's row/QK integrity contract.
  # and (#171 step 8) the fixed stop texts against Pi's retry and overflow classifiers.
  # and (#171 step 8) the branch gate of a live session and the resident's payload-hook stop.
  # and (#171 step 8) the holder lease of a vendor session.
  # and (#175) the vendor's own compaction after a Pi compaction.
  # and (#176) an ACP permission allow rule that names the MCP server it widens.
  # ACP oracle mutant execution coordinate as well.
  section "claude ACP set-model + effort readback (mutant execution coordinate)"
  run_vitest pi-extensions/lib/acp/backend-adapter.test.ts pi-extensions/lib/acp/backend.thinking.test.ts pi-extensions/lib/acp/birth-reservation.test.ts pi-extensions/lib/acp/branch-gate.test.ts pi-extensions/lib/acp/client-baseline.test.ts pi-extensions/lib/acp/receipt-versions.test.ts pi-extensions/lib/acp/session-store.test.ts pi-extensions/lib/acp/context.test.ts pi-extensions/lib/acp/cortex-admission.test.ts pi-extensions/lib/acp/backend.summary-turn.test.ts pi-extensions/lib/acp/event-mapper.test.ts pi-extensions/lib/acp/agy-adapter.test.ts pi-extensions/lib/acp/augment.test.ts pi-extensions/lib/acp/stop-texts.test.ts pi-extensions/lib/acp/holder-lease.test.ts pi-extensions/lib/acp/vendor-compaction.test.ts pi-extensions/lib/acp/config.permission-allow.test.ts
}

check_acp_vendor_rejection() {
  # Behaviour-adjacent tests are discovered by the glob lane. This narrow case is the
  # mutant execution coordinate: include the adapter admission and real turn pipeline,
  # and keep run_vitest's failed-title attribution for qualification.
  section "ACP vendor rejection admission (mutant execution coordinate)"
  run_vitest pi-extensions/lib/acp/backend-adapter.test.ts pi-extensions/lib/acp/backend.vendor-rejection.test.ts
}

check_pi_mcp_register() {
  # NOT a discovery path — check-tests-beside-behavior finds the test by glob. This case is the
  # MUTANT EXECUTION COORDINATE for scripts/mutants/pi-mcp-register.json (same reasoning as
  # check_entwurf_resume_args above): run_vitest is what emits the structured failed-test titles a
  # kill is attributed from. It sits in check:hermetic, not check:contracts, because the subject
  # registers the COMPILED bridge and refuses by name when `build-bridge` has not run.
  section "pi MCP registration after birth (mutant execution coordinate)"
  run_vitest pi-extensions/entwurf-control.test.ts
}

check_mux_launcher_fence() {
  # Deterministic gate for the shared operator-launcher fence (issue #67):
  # scripts/lib/claude-launcher-fence.ts plus its wiring into BOTH mux LIVE smokes. Replants the
  # observed install-destruction shape (real HOME + fixture XDG_DATA_HOME → self-update retargets
  # the real `claude` launcher into the fixture tree, teardown deletes it) entirely inside
  # disposable mkdtemp roots — the operator's real launcher is never inspected or touched. Pins:
  # fail-closed preflight (launcher and resolved target present, regular, executable, OUTSIDE the
  # fixture cleanup root), retarget/content-change detection before cleanup, removal BLOCKED when
  # the launcher references the fixture OR safety cannot be proven OR tracked panes are not gone
  # (known reference and unproven state each named as itself), exact operator-parity XDG restore
  # (absent means DELETED, never canonical defaults; RUNTIME_DIR stays fixture by design), the
  # lifecycle pi/claude cell-branch topology, and both smokes consuming the one shared helper.
  run_ts scripts/check-mux-launcher-fence.ts
}

check_typing_call_fence() {
  # The rule kept since day one, now kept by NAME: entwurf composes arguments and letters, never
  # keystrokes. An outside reader measured the tree on 2026-09-17 and found the law perfectly kept
  # and nothing keeping it — zero typing calls in pi-extensions/, zero checks and zero mutants that
  # would notice one arriving. Scans tracked production sources under pi-extensions/ and mcp/ with
  # comments blanked and string literals kept, because a typing call spelled as a string is the
  # call. Comment exemption is load-bearing: the sentence that states the rule contains the names
  # the rule forbids. Offline, no binaries, no fixtures on disk.
  run_ts scripts/check-typing-call-fence.ts
}

check_mux_parent_artifact() {
  # Deterministic gate for the tracked scrubbed parent-transcript fixture
  # (scripts/fixtures/mux-parent-transcript.scrubbed.jsonl). The fixture is a version-pinned
  # SAMPLE OF THE PARENT-SIDE SHAPE — what an entwurf_fresh_call and the sibling's nonce callback
  # look like in the transcript of the citizen that made the call — so a downstream parser never
  # has to open a private transcript to learn it. Structure came from a fixture-only real Pi
  # parent retake and was then scrubbed. Pins: event order (fresh_call toolResult, then the later
  # callback custom_message), the toolCallId join on the RESULT (measured: pi writes no separate
  # toolCall row), the launch nonce reappearing verbatim in the callback body, the <sender_info>
  # envelope field names, and the absence of any operator path / real garden id / real uuid.
  # It is NOT placement evidence and the gate says so.
  run_ts scripts/check-mux-parent-artifact.ts
}

check_mux_resume_call() {
  # Deterministic gate for the S1 resume placement composition (mux-resume-call.ts). Same scope
  # as check-mux-launch/check-mux-fresh-call: no fake tmux, only what is decidable without one.
  # The cwd rules are MEASURED tmux 3.6a behaviours, each a way a resume looks successful while
  # being wrong — a nonexistent `-c` exits 0 and lands the child in $HOME, and `-c` is
  # FORMAT-EXPANDED so `#{…}` rewrites the path and `#(…)` was observed running a command.
  # Whitespace measured SAFE, so the refusal set stays at two rules with no escaping layer.
  # Also pins: `-c` reaches tmux, runtime after `--`, carrier-free argv, no identity in this
  # module, and the surface seam that keeps the v2 composition from importing mux.
  run_ts scripts/check-mux-resume-call.ts
}

check_entwurf_v2_visible_resume() {
  # MUTANT EXECUTION COORDINATE, not a discovery path — the test is found by
  # check-tests-beside-behavior like every other beside-behaviour lane. This case exists
  # because SEVENTEEN mutants name it as gate argv, and attribution is read from the JSON test
  # titles `run_vitest` emits (run.sh:104-113), which is why each of those claims is its own
  # test title. Narrow file filter: pointing them at the glob shim would re-run every
  # beside-behaviour test seventeen times. It stays inside check:contracts even though the
  # discovery door also runs this file — see check-release-gate-outcomes: a gate a mutant names
  # must be reachable outside qualification.
  #
  # #157 G1a: the herdr launch of a pi resume (herdr-resume-call.ts) is the other half of this
  # seam, and its mutants name THIS coordinate rather than a new gate verb — a new run.sh command
  # would be one more undescribed name for check-install-surface S9. #157 B3: the tmux leaf's
  # pi-durable window (mux-resume-call.test.ts) joins it for the same reason. #157 S3 joint review:
  # the owner fence's release-failure facts the pi-durable resume reports (pi-durable-release-failure.test.ts)
  # join it too, rather than the glob shim's every-test replay per mutant. #173 C2: the operator's
  # terminal entry to this same leaf (resume-cli.test.ts) joins it for that reason as well.
  # Named files, no glob.
  section "visible same-id resume + its herdr and tmux launches (mutant execution coordinate)"
  run_vitest pi-extensions/lib/entwurf-v2-visible-resume.test.ts pi-extensions/lib/herdr-resume-call.test.ts pi-extensions/lib/hc-launch.test.ts pi-extensions/lib/hc-placement.test.ts pi-extensions/lib/hc-placement-wiring.test.ts pi-extensions/lib/placement-compose.test.ts pi-extensions/lib/owner-foreground.test.ts pi-extensions/lib/pi-owner-pass.test.ts pi-extensions/lib/proc-witness.test.ts pi-extensions/lib/setup-note.test.ts pi-extensions/lib/mux-resume-call.test.ts pi-extensions/lib/pi-durable-release-failure.test.ts pi-extensions/lib/resume-cli.test.ts pi-extensions/lib/resume-in-place.test.ts pi-extensions/lib/resume-picker-rows.test.ts pi-extensions/lib/resume-picker.test.ts pi-extensions/lib/resume-picker-production.test.ts
}

check_resume_in_place_pty() {
  # #180 CHECKOUT-ONLY real-process proof of `entwurf resume` opening a pi, pi-durable or Claude Code citizen in the
  # calling terminal (pi-extensions/lib/resume-in-place.ts behind scripts/resume.ts). A private PTY
  # (python3's builtin pty), an interactive bash typing `run.sh resume <id>`, a sandbox HOME, store
  # and session directory with a real record and claim, the REAL per-gid lock and owner fence, and a
  # controlled stub `entwurf` on PATH that adopts through the real fence and follows barrier
  # commands. What the vitest lane beside the leaf cannot hold: terminal inheritance, job control,
  # the parent's silence, SIGKILL cells. Receipts: a fresh temp dir named on stdout (the by-name
  # dispatch passes no argv; run directly with node for --receipt). python3 absent → SKIP 97.
  # Touches no operating store or terminal.
  case "$REPO_DIR" in
    */node_modules/*)
      echo "entwurf: check-resume-in-place-pty is a dev-clone-only surface." >&2
      return 1
      ;;
  esac
  if ! python3 -c 'import pty' >/dev/null 2>&1; then
    echo "check-resume-in-place-pty: SKIP — python3 with the pty module is required" >&2
    return 97
  fi
  run_ts scripts/check-resume-in-place-pty.ts "$@"
}

check_resume_launch_identity() {
  # Deterministic gate for resume-launch-identity.ts, the record-authoritative launch-identity
  # leaf preserved when the visible-first cut deleted spawn-bg and every caller it had. Identity
  # authority is fail-closed risk, so the preserved leaf does not ship on its header comment:
  # a temp meta-store fixture drives gardenId → record.transcriptPath → header-id integrity
  # (a foreign/stale transcript is refused, never resumed), the #52 ADDRESSABLE read (a garden id
  # that no longer holds its nativeSessionId alone is refused from either side), and cause
  # fidelity for every impossible resume — including the F7 pin that a recorded-but-deleted
  # transcript is reported as MISSING rather than as "no recorded model". No spawn, socket, or
  # timer: the launch this identity would feed is deliberately out of scope.
  run_ts scripts/check-resume-launch-identity.ts
}

check_mux_placement() {
  # Deterministic gate for the T0-b placement primitives (mux-placement.ts): the argv shapes,
  # the anchor precondition, the parse, and the close classification — everything decidable
  # without tmux. It does NOT simulate tmux; no fake tmux exists in this repo on purpose.
  # Topology is judged by check-mux-placement-tmux against a real private server.
  run_ts scripts/check-mux-placement.ts
}

check_mux_placement_tmux() {
  # REAL tmux acceptance: drives the production placement functions against a private fixture
  # server (unique -S socket, never the operator's), with TMUX/TMUX_PANE actually INHERITED by
  # a fixture pane. Proves one session throughout, 1,2 -> 1,2,3 -> 1,2,3,4 -> 1,2, surviving
  # pane pids and focus, stable @window/%pane handles, the display-message rc=0 trap and its
  # refusal, and both close paths (closed / already-gone). Skips (97) without tmux or /proc.
  # Operator-run: kept OUT of pnpm check, and it is not a release-gate MUST at T0.
  run_ts scripts/check-mux-placement-tmux.ts
}

check_mux_launch() {
  # Deterministic gate for the T1-a visible launch (mux-launch.ts): the named preconditions
  # that run BEFORE any window opens, the PATH resolution rule, the `--` argv shape, and the
  # docs §11 import boundary. It does NOT simulate tmux. The measured trap it exists for — a
  # failed exec exits 0, prints a handle, and its window is still listed on an immediate
  # re-read — is judged against a real server by check-mux-launch-tmux.
  run_ts scripts/check-mux-launch.ts
}

check_mux_fresh_call() {
  # Transition shim (issue #62): this lane is the vitest pilot, so the gate NAME is preserved
  # while the contracts live in test/*.test.ts. Same scope as before — the per-backend argv
  # dialects (both measured to fail the other way round), first-turn framing order, named
  # refusals, per-surface caller identity — PLUS the runtime axes the retired source-text gate
  # could not see: real bridge boot → tools/list schema/description, Rust-regex-family pattern
  # validity on every emitted pattern (the #62 escape), and the schema riding the actual
  # anthropic-messages request body. No fake tmux: the real-window axis is smoke-mux-fresh-call-live.
  # copilot-fresh-preflight and codex-fresh-preflight ride here rather than in
  # separate gates: each exists only as freshCall's pre-mutation branch, and
  # splitting one would let the two halves of a refusal be certified separately.
  # tmux-coordinate-row rides here because it is the parse every tmux COORDINATE in this lane's
  # LIVE siblings depends on, and because it is the only half of a measured LIVE failure that a
  # deterministic gate can own: the row is the input, so no tmux and no model turn is needed.
  # codex-caller-seat rides here for the same reason as the two preflights: the leaf exists
  # only as freshCall's Codex placement input (#95 lane B), so certifying it apart from the
  # composition it feeds would let the two halves of one seat decision drift.
  # pi-durable-fresh-live-receipts rides here for tmux-coordinate-row's reason: it is the
  # deterministic half of a LIVE sibling (smoke-pi-durable-fresh-live, #129) — the oracles that judge
  # that gate's receipts, proven on inline rows, so no model turn and no durable host is needed.
  # codex-socket-listener rides here for the same reason (#128): it is the ownership precondition
  # of smoke-codex-fresh-live, judged on synthetic wrapper/self shapes and observed on a throwaway
  # wrapper → listener pair of its own, so no Codex, no app-server and no model turn is needed.
  run_vitest test/mux-fresh-call.test.ts test/fresh-call-composition.contract.test.ts test/copilot-fresh-preflight.test.ts test/codex-fresh-preflight.test.ts test/fresh-call-surfaces.contract.test.ts test/fresh-call-provider.contract.test.ts test/tmux-coordinate-row.test.ts test/codex-fresh-live-protocol.test.ts test/codex-caller-seat.test.ts test/pi-durable-fresh-live-receipts.test.ts test/codex-socket-listener.test.ts
}

check_agent_guidance_beside() {
  # #154: mutation execution coordinate only; the beside-behavior glob already discovers it.
  # Keep the existing run_vitest reporter/attribution, without a build or package lifecycle.
  run_vitest pi-extensions/lib/agent-guidance.test.ts
}

check_pi_durable_beside() {
  # #129: the pi-durable qualification lane's execution coordinate (VERIFY 「Four rules」 rule 3). It is
  # not a discovery path — check-tests-beside-behavior already finds these files. It exists because the
  # qualification runner re-invokes a gate argv once per mutant, and the narrow filter keeps one mutant
  # from re-running every beside test. The four files are one contact: the adapter and its packaged
  # bootstrap, the installed carrier/SDK-set verifier (which also reads the three checkout gates as
  # SOURCE), the fresh preflight, and the owner join that admits the durable host. The carrier and the
  # bootstrap's native-module ingress have their own coordinates, check-pi-durable-carrier and
  # check-pi-durable-native-module (#144), and so have Code Mode, check-pi-durable-codemode (#189), and the
  # built-in recall extension, check-pi-durable-recall.
  run_vitest pi-extensions/meta-bridge-pi-durable.test.ts pi-extensions/lib/pi-durable-runtime.test.ts pi-extensions/lib/pi-durable-fresh-preflight.test.ts pi-extensions/lib/entwurf-deliverability.owner-join.test.ts
}

check_pi_durable_carrier() {
  # #144: the execution coordinate for the carrier — its relocation grammar, resolver, owned-source
  # emitter (#130, #141), source fence and package file list, its task footer (#134), and the real
  # bootstrap driving it on the pinned SDK, the stream transport and the skills prompt (#141, #143), and the
  # external editor key of its screen. Every claim on it carries its QK only in these two files, and a kill
  # is attributed from the mutant's own QK, so its mutants run these files alone. They reach the bridge
  # through the bootstrap, so the mutants still declare the bridge build. Not a discovery path either.
  run_vitest pi-extensions/lib/pi-durable-carrier.test.ts pi-extensions/lib/pi-durable-external-editor.test.ts
}

check_pi_durable_native_module() {
  # #144: the execution coordinate for the bootstrap's explicit --native-module ingress (#130 P2) and its
  # --native-module-dir (#134). Every claim on that ingress carries its QK only in this one file, and a
  # kill is attributed from the mutant's own QK, so its mutants run this file alone rather than
  # re-running the carrier and adapter tests once per mutant. Not a discovery path either.
  run_vitest pi-extensions/lib/pi-durable-native-module.test.ts
}

check_pi_durable_codemode() {
  # #189: the execution coordinate for Code Mode in the durable shell — the existing Pi opt-in read by the
  # carrier, and entwurf_inbox_read kept to the model's direct call. Every claim on it carries its QK only
  # in this one file, so its mutants run this file alone and declare the bridge build. Not a discovery path.
  run_vitest pi-extensions/lib/pi-durable-codemode.test.ts
}

check_pi_durable_recall() {
  # The execution coordinate for the built-in entwurf-recall extension: its lookup, and the real carrier across a
  # compaction and a reopen. Declares the bridge build. Not a discovery path.
  run_vitest pi-extensions/lib/pi-durable-recall.test.ts
}

check_remote_pair_beside() {
  # #149: the execution coordinate for the declared remote pairs (VERIFY 「Four rules」 rule 3). Not a
  # discovery path — check-tests-beside-behavior already finds these files. Every remote-pair claim
  # carries its QK in one of them, and the qualification runner re-invokes a gate argv once per
  # mutant, so the narrow filter keeps one mutant from re-running every beside test.
  run_vitest pi-extensions/lib/remote-pair-send.test.ts pi-extensions/lib/remote-pair-receive.test.ts pi-extensions/lib/remote-pair-roundtrip.test.ts pi-extensions/lib/remote-pair-transport.test.ts pi-extensions/lib/meta-mailbox-body.test.ts
}

check_openclaw_beside() {
  # #160 S5.4: the execution coordinate for the OpenClaw claims (VERIFY 「Four rules」 rule 3). Not a
  # discovery path — check-tests-beside-behavior already finds these files. Every openclaw QK lives
  # in one of them, so one mutant re-runs these files rather than every beside test.
  # Qualification snapshots link the dependency root. This lane must not write Vite's
  # bundled config or Vitest's result cache into that shared tree.
  run_vitest --configLoader runner --no-cache pi-extensions/lib/openclaw-citizens.test.ts pi-extensions/lib/native-push/openclaw-gateway.test.ts pi-extensions/lib/openclaw-birth.test.ts pi-extensions/lib/openclaw-send.test.ts pi-extensions/lib/openclaw-send-roundtrip.test.ts pi-extensions/lib/openclaw-home-receipt.test.ts pi-extensions/lib/openclaw-address.test.ts plugins/openclaw/core.test.mjs plugins/openclaw/address.test.mjs
}

check_openclaw_home_receipt() {
  # #160 S6 §7: the landlord-home first-admission release MUST. Judges the receipt named by
  # ENTWURF_OPENCLAW_HOME_RECEIPT for this HEAD; no receipt → SKIP (97). Touches no Gateway or store.
  run_ts scripts/check-openclaw-home-receipt.ts "$@"
}

check_acp_steer() {
  # #163 S7: the execution coordinate for the ACP steer claims (VERIFY 「Four rules」 rule 3). Not a
  # discovery path — check-tests-beside-behavior already finds these files; one steer mutant re-runs
  # only the steer beside tests rather than every beside test.
  run_vitest pi-extensions/lib/acp/acp-client.steer.test.ts pi-extensions/lib/acp/backend.steer.test.ts pi-extensions/lib/acp/steer-record.test.ts
}

check_acp_compaction() {
  # #163 S8: the execution coordinate for the ACP compaction-record claims (VERIFY 「Four rules」
  # rule 3). Not a discovery path — check-tests-beside-behavior already finds these files.
  run_vitest pi-extensions/lib/acp/compaction-record.test.ts pi-extensions/lib/acp/backend.compaction.test.ts pi-extensions/lib/acp/compaction-roundtrip.test.ts
}

check_renew_beside() {
  # #151 R-1: the execution coordinate for the /renew reader-boundary claims (VERIFY 「Four rules」
  # rule 3), (R-2) for the named refusals of delivery and same-id resume on a record mid-/renew, and
  # (③) for the front gate's candidate grammar, body checks and confirm binding, and (④-a) for the
  # /renew command's decisions and its registered handler (a child-process harness), and (b1) for the
  # ordinary pi record write serializing on the record-arm lock — the birth itself and the registered
  # turn_end refresh (a second child-process harness), and (b2) for the transition writer's conditional
  # writes (renew-writer.ts), and (b3) for the switch admission (renew-admission.ts and the registered
  # before-switch/before-fork guards, a third child-process harness), and (b3-2) for the transition carried
  # out end to end through the registered handler (a fourth child-process harness) and the transition's own
  # conditions without Pi (renew-transition.ts), and (C1.4o) the offline recovery: the owner hand-over
  # beside the writer and its orchestration (renew-recover.ts).
  # Not a discovery path — check-tests-beside-behavior already finds the files; one renew mutant
  # re-runs only these beside tests.
  run_vitest pi-extensions/lib/meta-session.renew.test.ts pi-extensions/lib/entwurf-v2-renew.test.ts pi-extensions/lib/renew-front-gate.test.ts pi-extensions/lib/renew-command.test.ts pi-extensions/entwurf-control.renew.test.ts pi-extensions/lib/pi-citizen-birth.test.ts pi-extensions/entwurf-control.refresh.test.ts pi-extensions/lib/renew-writer.test.ts pi-extensions/lib/record-arm-lock.test.ts pi-extensions/lib/renew-admission.test.ts pi-extensions/entwurf-control.admission.test.ts pi-extensions/lib/renew-transition.test.ts pi-extensions/entwurf-control.transition.test.ts pi-extensions/lib/renew-recover.test.ts
}

check_native_push_runner() {
  # #160 S5 SOL D1: the execution coordinate for the production native-push runner's deadline
  # (VERIFY 「Four rules」 rule 3). Not a discovery path — check-tests-beside-behavior already finds the
  # file; one runner mutant re-runs this file alone.
  run_vitest pi-extensions/lib/native-push/adapter.test.ts
}

smoke_mux_fresh_call_live() {
  # LIVE acceptance for entwurf_fresh_call — OUT of pnpm check, needs LIVE=1, spends two model
  # turns. The one axis no deterministic gate reaches: a real window, a real runtime, a real first
  # turn, and a real nonce callback whose SENDER ENVELOPE carries the new sibling's garden id.
  # Entwurf-owned write axes (XDG, all four meta roots, v2 locks, cwd) are fixture-bound; Pi also
  # gets fixture HOME so its control socket is isolated. Runtime-owned auth/config stays real and
  # native transcripts remain as evidence. Private tmux servers plus entry-set/GID residue checks
  # prove no fixture citizen lands in the operator's real record or control-socket directories.
  run_ts scripts/smoke-mux-fresh-call-live.ts
}

smoke_mux_lifecycle_live() {
  # RELEASE MUST integrated LIVE acceptance for the whole mux lifecycle, through the REAL MCP
  # surface. Needs LIVE=1; spends model turns on the operator's configured runtimes (two pi
  # siblings — native provider and recorded-ACP provider — each resumed once, plus one Claude
  # Code sibling). Enters via tools/call on the shipped bridge launcher and follows one citizen
  # around: fresh_call launch receipt -> nonce callback SENDER ENVELOPE -> entwurf_v2 control
  # send landing in the sibling's own transcript -> resume_call REFUSED while live (window count
  # unchanged) -> stable-handle close proving pane/socket gone with the record preserved ->
  # dormant delivery refused honestly -> public entwurf_resume_call with its LAUNCH and
  # OBSERVATION receipts kept apart, same-gid socket alive, no new citizen, no lock residue,
  # resumed pane_start_path == the RECORD's cwd (separate tmux query, never pane text), and the
  # transcript byte-identical across the resume itself -> entwurf_v2 recalling the fact from
  # BEFORE the close, which is what proves the same CONVERSATION returned. Claude Code runs the
  # callback+mailbox half and its resume, while that sibling is still live, is refused as target-live with no
  # window opened and no lock residue (#147 L2: Claude Code's dormant resume is certified deterministically).
  # Fixture-fenced writes (XDG, four meta roots, v2 lock dir, control socket via fixture HOME);
  # the runtime auth roots stay REAL and sibling transcripts remain in the real pi agent dir as
  # evidence. Private tmux server per cell, bounded teardown, operator real-root entry sets
  # proven unchanged.
  run_ts scripts/smoke-mux-lifecycle-live.ts
}

check_mux_launch_tmux() {
  # REAL tmux acceptance for T1-a: drives production launchPi against a private fixture server
  # (unique -S socket, never the operator's) with TMUX/TMUX_PANE actually INHERITED. Proves the
  # window lands at {end} of the caller's own session, the pane process IS the runtime (no
  # shell wrapper), focus and the original panes survive, a precondition refusal opens NO
  # window, and the failed-exec trap is real. The runtime is a fixture stand-in, never the
  # operator's pi. Skips (97) without tmux or /proc. Operator-run: kept OUT of pnpm check.
  run_ts scripts/check-mux-launch-tmux.ts
}


smoke_acp_socket_citizen_live() {
  # S1 acceptance smoke (ACP plugin on v2) — OUT of pnpm check, needs LIVE=1.
  # Spawns a REAL `pi --entwurf-control` resident on an ACP model
  # (entwurf/claude-opus-5-6) and proves it is a first-class socket-citizen:
  # the control socket stands up, get_info answers with the ACP model (model-lock
  # did NOT revert — QM1), idle/cwd are reported, and the fail-loud streamSimple
  # stub never fires (turn-free launch — QM2). No prompt is sent: S1 proves
  # citizenship, never a backend turn (that is S2). Honest skip when LIVE!=1.
  # Model override: ENTWURF_S1_MODEL (default claude-opus-5-6).
  #   LIVE=1 ./run.sh smoke-acp-socket-citizen-live
  run_ts scripts/smoke-acp-socket-citizen-live.ts
}

smoke_acp_raw_turn_live() {
  # S2a-2 acceptance smoke (ACP plugin on v2) — OUT of pnpm check, needs LIVE=1.
  # Drives ONE real ACP turn through the pinned Claude adapter: spawns
  # claude-agent-acp from its resolved package bin, speaks ACP over stdio NDJSON
  # (ndJsonStream + the connectAcpClient adapter), runs initialize -> newSession ->
  # (sonnet) setSessionConfigOption(model) -> prompt("say OK"), and asserts a live "OK" reply
  # plus captured raw NDJSON bytes. NO provider/overlay/streamSimple/_meta — the
  # raw backend pipe only. Launch source must be the package bin (PATH fallback
  # fails acceptance unless ENTWURF_ACP_RAW_TURN_ALLOW_PATH_FALLBACK=1, debug).
  # Model override: ENTWURF_ACP_RAW_TURN_MODEL (default claude-sonnet-5-6).
  #   LIVE=1 ./run.sh smoke-acp-raw-turn-live
  run_ts scripts/smoke-acp-raw-turn-live.ts
}

smoke_acp_overlay_live() {
  # S2b acceptance smoke (ACP plugin on v2) — OUT of pnpm check, needs LIVE=1.
  # One layer above the S2a raw turn: materializes the Claude config overlay
  # (realDir = operator ~/.claude for live creds; overlay settings.json is ours,
  # hooks:{}), spawns claude-agent-acp with CLAUDE_CONFIG_DIR=<overlay> (verified
  # in the child's /proc/<pid>/environ), opens a session with a tool-narrowed
  # _meta.claudeCode.options (tools + disallowedTools) and NO _meta.systemPrompt
  # (billing carrier stays absent), then drives one live "OK" turn. NO
  # provider/streamSimple (backend-stub stays fail-loud — that is S2c); no
  # event-mapping/session-reuse/engraving (S2d). Does NOT diff the live
  # meta-store for mailbox absence (flaky — concurrent sessions); the honest
  # claim is overlay-supplies-hooks:{}. Launch must be the package bin (PATH
  # fallback fails acceptance unless ENTWURF_ACP_OVERLAY_ALLOW_PATH_FALLBACK=1).
  # Model override: ENTWURF_ACP_OVERLAY_MODEL (default claude-sonnet-5-6).
  #   LIVE=1 ./run.sh smoke-acp-overlay-live
  run_ts scripts/smoke-acp-overlay-live.ts
}

smoke_acp_memory_containment_live() {
  # Gate D — ACP Claude memory containment, end-to-end. OUT of pnpm check, LIVE=1.
  # THE regression guard that was missing: drives the SHIPPED config (overlay +
  # PRESENT engraving carrier = the v1 preset-replacement lever) with a turn that
  # EXPLICITLY asks the model to persist a nonce to its memory, then asserts NO
  # file appears under <overlay>/projects/**/memory/**. Permission is GRANTED (not
  # cancelled) and writeTextFile delegation is PERFORMED, so the only thing that
  # can stop a memory write is the lever — not us. Fails loud if engraving.md is
  # empty (carrier OFF = no containment). Launch must be the package bin (PATH
  # fallback fails acceptance unless ENTWURF_ACP_MEMORY_ALLOW_PATH_FALLBACK=1).
  # Model override: ENTWURF_ACP_MEMORY_MODEL (default claude-sonnet-5-6).
  #   LIVE=1 ./run.sh smoke-acp-memory-containment-live
  run_ts scripts/smoke-acp-memory-containment-live.ts
}

smoke_acp_long_turn_live() {
  # 0.13.1 LIVE acceptance for the prompt-lifecycle contract — OUT of pnpm check,
  # needs LIVE=1. Drives ONE real pi provider turn whose tool work (default
  # 3 x 240s foreground wait) deliberately outlasts the RETIRED 600s prompt cutoff, and
  # requires it to finish as ONE turn: the nonce arrives, elapsed > 600000ms, the
  # persisted transcript shows exactly ONE cold ACP bootstrap (no replay), and no
  # retry/timeout is reported anywhere. Takes >12 minutes by construction.
  # Overrides: ENTWURF_ACP_LONG_TURN_{MODEL,SLEEP_SECONDS,ROUNDS,HORIZON_MS}.
  #   LIVE=1 ./run.sh smoke-acp-long-turn-live
  run_ts scripts/smoke-acp-long-turn-live.ts
}

smoke_acp_provider_live() {
  # S2c acceptance smoke (ACP plugin on v2) — OUT of pnpm check, needs LIVE=1.
  # Drives the REAL pi PROVIDER path end to end: a real `pi` loads this
  # checkout's extension (--no-extensions -e REPO_ROOT), selects
  # entwurf/<model>, and pi's runner calls our streamSimple (backend.ts),
  # which spawns claude-agent-acp under the overlay, runs one turn, and maps the
  # result back through the S2c event mapper. Asserts a unique nonce in the
  # assistant reply (live model proof) + the removed S0 stub error never appears
  # (provider path actually opened) + pi exits 0. Tool-free prompt; the
  # event-mapper gate owns the tool→notice contract.
  # Model override: ENTWURF_ACP_PROVIDER_MODEL (default claude-sonnet-5-6).
  #   LIVE=1 ./run.sh smoke-acp-provider-live
  run_ts scripts/smoke-acp-provider-live.ts
}

smoke_acp_session_reuse_live() {
  # S2d-1b-2b acceptance smoke (in-memory session reuse) — OUT of pnpm check,
  # needs LIVE=1. Drives a REAL resident (`pi --entwurf-control --mode rpc` on an
  # ACP model, so the turn reads a real Pi session: #171) through TWO turns in one
  # process: turn 1 introduces a codeword, turn 2 asks for it. The REUSE lifecycle
  # notice on turn 2, with no new bootstrap, is the verdict; codeword recall is
  # supporting only (a rebuilt or resumed session could recall it too). The
  # one-shot exit0 half is owned by smoke-acp-provider-live.
  # Model override: ENTWURF_ACP_PROVIDER_MODEL (default claude-sonnet-5-6).
  #   LIVE=1 ./run.sh smoke-acp-session-reuse-live
  run_ts scripts/smoke-acp-session-reuse-live.ts
}

smoke_acp_carrier_augment_live() {
  # S2e-1 acceptance smoke (billing carrier + first-user augment) — OUT of pnpm
  # check, needs LIVE=1. Writes a unique secret into the scratch cwd's AGENTS.md
  # (never the prompt) and drives one real provider turn: the reply must carry the
  # secret (the augment rode the wire to the model) and the EMPTY default carrier
  # must bill clean (exit 0, no HTTP-400 canary — 핀1 live). Optional tiny carrier
  # check via SMOKE_ACP_CARRIER_PRESENT=1 (non-blocking).
  # Model override: ENTWURF_ACP_PROVIDER_MODEL (default claude-sonnet-5-6).
  #   LIVE=1 ./run.sh smoke-acp-carrier-augment-live
  run_ts scripts/smoke-acp-carrier-augment-live.ts
}

smoke_acp_mcp_live() {
  # S2g LIVE 1 — operator MCP passthrough acceptance. OUT of pnpm check, needs
  # LIVE=1. Registers a TINY isolated probe MCP server (scripts/fixtures/
  # probe-mcp-server.ts, one tool probe_nonce) in a scratch .pi/settings.json and
  # drives one real provider turn: the model must CALL the tool and echo the nonce
  # that lives only inside the MCP server env. Proves the operator's
  # entwurfProvider.mcpServers reaches the live ACP session (the GLG-baseline
  # fix). Isolated probe (not entwurf-bridge) so a failure does not blur into
  # identity/env wiring. Model override: ENTWURF_ACP_PROVIDER_MODEL.
  #   LIVE=1 ./run.sh smoke-acp-mcp-live
  run_ts scripts/smoke-acp-mcp-live.ts
}

smoke_acp_skill_live() {
  # S2g LIVE 2 — operator skillPlugins passthrough acceptance. OUT of pnpm check,
  # needs LIVE=1. Builds a temp skill plugin (.claude-plugin/plugin.json +
  # skills/<name>/SKILL.md carrying a unique nonce instruction), points
  # entwurfProvider.skillPlugins at it, and drives one real provider turn: the
  # model must surface/use the skill and echo the nonce. Proves skillPlugins +
  # the Skill/Skill(*) auto-add reach the live session (the other half of the GLG
  # baseline). Model override: ENTWURF_ACP_PROVIDER_MODEL.
  #   LIVE=1 ./run.sh smoke-acp-skill-live
  run_ts scripts/smoke-acp-skill-live.ts
}

smoke_acp_bundled_mcp_live() {
  # S2g LIVE 3 (axis 3) — the BUNDLED entwurf-bridge reaches the live ACP session
  # via the 0.11.0 resident/RPC circuit. OUT of pnpm check, needs LIVE=1. Launches a
  # real `pi --entwurf-control --mode rpc` resident on an ACP model and drives ONE
  # model turn over the stdin RPC asking it to call mcp__entwurf-bridge__entwurf_self;
  # captures the identity envelope (the resident's own fresh gid — never told to the
  # model, only in the bridge env — + agentId + socketState alive) and agent_end
  # DIRECTLY from the stdout RPC event stream (resident-rpc-drive shape). Complements
  # smoke-acp-mcp-live (tiny isolated probe): this proves the REAL bundled bridge with
  # envelope injection.
  #
  # Why the resident/RPC circuit and not a `pi -p` one-shot: the resident IS the
  # long-lived socket-citizen circuit this release ships — a citizen that stays
  # addressable across turns. (This comment used to justify the choice by a
  # "bundled-MCP teardown hang" in one-shot mode; that claim was re-tested on
  # 2026-07-24 against pi 0.82.0 + claude-agent-acp 0.61.0 and did NOT reproduce
  # — one-shot exits 0, with and without a bundled tool call. The circuit, not a
  # hang, is the reason.) A one-shot run WITHOUT `--entwurf-control` is a
  # provider-surface run and has no garden identity by contract; see
  # docs/setup-clean-host.md Stage 6. Model override: ENTWURF_ACP_PROVIDER_MODEL.
  #   LIVE=1 ./run.sh smoke-acp-bundled-mcp-live
  run_ts scripts/smoke-acp-bundled-mcp-live.ts
}

smoke_acp_v2_send_live() {
  # S2g LIVE 4 (axis 4) — an ACP-backed model SENDS through entwurf_v2 and the message
  # lands in a peer's mailbox carrying the sender's real garden identity. OUT of pnpm
  # check, needs LIVE=1. Seeds an isolated world (store+mailbox+receivers under one temp
  # root) holding ONE armed self-fetch receiver, launches a real `pi --entwurf-control
  # --mode rpc` resident on an ACP model with that world in its env, and drives one turn
  # asking the model to call mcp__entwurf-bridge__entwurf_v2 at that exact target with a
  # nonce. Asserts ON DISK: exactly one `.msg`, doorbell poked, nonce intact, and the
  # rendered sender naming the RESIDENT's own gid + entwurf/<model> + replyable +
  # pi-session shape. The sender gid is never in the prompt.
  #
  # WHY it is not covered elsewhere: smoke-entwurf-v2-matrix-live dispatches
  # PROGRAMMATICALLY (no model in the loop) and smoke-acp-bundled-mcp-live is
  # RECEIVE-only (entwurf_self reads identity, writes no `.msg`). This is the SEND half
  # of "a Claude behind ACP is a garden citizen" — the half GLG hit as missing in real
  # use on 2026-07-24. MUST, not BEHAVIOR: the model is TOLD which tool to call, so a
  # failure here is a defect in OUR wiring, not a model preference — which is exactly
  # what its one measured failure turned out to be (see the MCP-readiness note in the
  # script header). It was briefly demoted on a misread of that sample and restored
  # once the transcripts were read. Model override: ENTWURF_ACP_PROVIDER_MODEL.
  #   LIVE=1 ./run.sh smoke-acp-v2-send-live
  run_ts scripts/smoke-acp-v2-send-live.ts
}

smoke_acp_rgg_live() {
  # S2e-2 — ACP-provider resident garden guard (RGG). Thin wrapper (GPT c32a6c8):
  # runs the SHARED resident-garden-guard runner against the entwurf provider
  # target with the DETERMINISTIC half only (SMOKE_RGG_POSITIVE=0). What this lane
  # treats as release-blocking is that resident CITIZEN discipline (#50 C2: record
  # birth, record-keyed socket, attach-on-reopen, no pi-session-id socket) holds
  # under the ACP provider too — the logic is provider-agnostic. The POSITIVE cell
  # (one real turn completing transcriptPath/model) is the only model-in-loop part.
  # Target override: ENTWURF_RGG_TARGET (default entwurf/claude-sonnet-5-6).
  #   ./run.sh smoke-acp-rgg-live
  local target="${ENTWURF_RGG_TARGET:-entwurf/claude-sonnet-5-6}"
  (cd "$REPO_DIR" && ENTWURF_LIVE_TARGET="$target" SMOKE_RGG_POSITIVE=0 bash scripts/smoke-resident-garden-guard.sh)
}

smoke_acp_cortex_live() {
  echo "[entwurf:cortex-acp-disabled] Cortex ACP is not supported; no live probe was started." >&2
  return 2
}

smoke_entwurf_v2_matrix_live() {
  # LIVE sentinel for 0.11 Stage 0 step 5d-5 (D4-b) — kept OUT of `pnpm check`. The deterministic
  # sibling (pi-extensions/lib/entwurf-v2-decider.matrix.test.ts) fixes every (target kind → transport → lock) cell over fakes
  # with ZERO IO; this drives the REAL production runEntwurfV2 deps against REAL OS objects on the
  # substrate happy path across 3 cells: C1 control-socket (a real `pi --entwurf-control` resident
  # → control-socket RPC send → lock acquire→release ×1), C2 meta-mailbox deliverable (armed
  # self-fetch citizen → real .msg enqueue, lock-free), C3 meta-mailbox guard (no armed receiver →
  # reject, no garbage). Model-in-loop is OUT (GPT Q2): "does the sender model call entwurf_v2"
  # is a separate behavior test — this is a transport/lock/enqueue gate. Negative/timeout/contention
  # stay deterministic. Honest skip when LIVE!=1 so the release-gate is runnable unattended.
  # Model: ENTWURF_LIVE_TARGET=<provider>/<model> (default openai-codex/gpt-5.6-luna).
  #   LIVE=1 ./run.sh smoke-entwurf-v2-matrix-live
  entwurf_require_step_outcome
  if [ "${LIVE:-}" != "1" ]; then
    echo "[entwurf:skip] smoke-entwurf-v2-matrix-live — set LIVE=1 to run (spawns a real pi --entwurf-control + opens a real socket)."
    return "$ENTWURF_STEP_SKIP_EXIT"
  fi
  run_ts scripts/smoke-entwurf-v2-matrix-live.ts
}

check_control_socket_path() {
  # Deterministic gate: the control-socket path grammar `<dir>/<gid>.sock` has ONE
  # definition (pi-extensions/lib/control-socket-path.js) instead of one per
  # importer. Two duties: the leaf's own forward/inverse/round-trip behaviour
  # including the null case, and a re-implementation fence over all three adapters
  # (socket-discovery, entwurf-control, the MCP bridge) so a local ".sock" literal,
  # an inline join, an inline filename parse, or a dropped leaf import goes RED.
  run_ts scripts/check-control-socket-path.ts
}

check_meta_listing() {
  # Deterministic gate for 0.11 Stage 0 step 4 (fact-provider slice 4a): the
  # meta-store axis listAllMetaIdentities. Explicit-partial: a parse failure or
  # body/filename drift does NOT blind the listing (valid records still surface)
  # and does NOT throw (0.10 "corrupt blocks registration forever" lesson) — it
  # becomes an explicit error carrying ONLY {filename, message}, verbatim (a
  # salvaged gid string as a fact = synthetic backdoor). mode strict throws on
  # any error, collect returns partial. entries/readRecord injected, no IO.
  run_ts scripts/check-meta-listing.ts
}

check_meta_facts() {
  # Deterministic gate for the #65 owner-normalized store projection. Drives the
  # REAL scripts/meta-facts.ts as a subprocess against sandboxed fixture stores:
  # full verbatim v3 records in the join, parse-before-uniqueness (a schema-invalid
  # rival never quarantines a healthy citizen), no-winner duplicates, drift /
  # symlink / invalid-UTF-8 defects in-band with exit 0, byte-deterministic JSON,
  # missing store = readable empty store, unreadable store = exit 3 with NO JSON,
  # usage = exit 2, plus dispatch + compiled-twin emit reachability.
  run_ts scripts/check-meta-facts.ts
}

check_herdr_plugin() {
  # Deterministic gate for the #116 M2-b herdr plugin (`plugins/herdr/`). Two halves.
  # STATIC: the manifest is parsed with the package's own TOML reader and held to the
  # shape herdr 0.9.0 accepts (min_herdr_version required + semver, dot-free pane id,
  # popup-only sizing, argv arrays), and the ABSENT sections are asserted as hard as the
  # present ones — [[startup]]/[[events]] are where a watcher would grow, [[actions]]
  # would send a report nobody can read into a 64 KiB log. ([[build]] LEFT that list in
  # #116 M3-b3; the one runner it may call is check-herdr-plugin-build's subject.)
  # BEHAVIOURAL: the REAL pane entry is
  # spawned with a stub `entwurf` and a stub HERDR_BIN_PATH that log every call, so
  # "exactly one read each per open" is COUNTED; success, skip-by-name, four distinct
  # named refusals, the ambiguous pane, diagnostics and the no-write claim are each
  # driven for real. The stub stands for the CONSUMER's input, never for herdr's
  # behaviour — no claim about herdr is made here, which is why this is not the fake
  # fixture check-herdr-sandbox forbids. No herdr binary, no Entwurf install, no writes
  # outside mkdtemp.
  run_ts scripts/check-herdr-plugin.ts
}

check_herdr_activation() {
  # Deterministic gate for the #116 M3-b2 scoped activation. The pi cells drive the REAL writers
  # (run.sh install-user-scope, register-pi-provider.py, remove-user-scope) against a sandboxed
  # HOME/XDG/PI_CODING_AGENT_DIR, so the bytes asserted are bytes those writers produced. The Claude
  # cells drive the REAL state owner's pure surfaces; the vendor `claude` CLI is NOT invoked and its
  # acceptance of an absolute executable stays a named LIVE boundary. The oracle for a roundtrip is
  # JSON equality plus unrelated-key survival, never byte equality: the pi settings writer preserves
  # semantics but may reindent (measured 2026-09-16). No network, no operator HOME.
  run_ts scripts/check-herdr-activation.ts
}

check_herdr_runtime_bootstrap() {
  # Deterministic gate for the #116 M3-b1 runtime transaction. Every root comes from XDG, so the
  # gate hands the module a mkdtemp HOME and asserts nothing appeared outside the two XDG roots it
  # was given. `acquire` is a FUNCTION seam: the fixture stands in for the REGISTRY, so this gate
  # proves the transaction (ownership certification, torn-swap recovery, leftover states, rollback,
  # idempotence, the inverse) but NOT that the real Entwurf package boots — that actual-package
  # proof is a named cell inside check-pack-install, which runs this module's own
  # verifyInstalledRuntime against the tarball it packed and installed. npm is pinned here the only
  # way a hermetic gate honestly can: the production pack/install argv and the npm environment are
  # pure functions and are asserted directly. No network, no npm, no operator HOME, no writes
  # outside mkdtemp.
  run_ts scripts/check-herdr-runtime-bootstrap.ts
}

check_herdr_plugin_profile() {
  # Deterministic gate for the #116 M3-a pure leaf: the function that turns ONE
  # `herdr integration status` listing into this plugin's activation plan. Every listing
  # is an INPUT STRING (verbatim herdr 0.9.0 rows measured 2026-09-16 in a sandboxed
  # HOME/XDG, plus the two forms cross-checked in herdr source at c77af189), so nothing
  # here claims a fact about herdr. Pins: the closed atom->backend table, exactly one row
  # per selected atom or a NAMED refusal (never a first/last-match guess), the state read
  # FRONT-ANCHORED so an operator's directory name cannot spell a verdict, the display
  # path leaving no trace in the plan, outdated/needs-repair as named FAILs (measured:
  # empty, unreadable and marker-less files all collapse into `outdated`), not-installed
  # as a zero-write SKIP, `current` as herdr's admission with no second floor invented
  # here, OpenCode observed but never planned, and the leaf's purity. No herdr binary, no
  # Entwurf install, no environment read, no writes.
  run_ts scripts/check-herdr-plugin-profile.ts
}

check_herdr_plugin_build() {
  # Deterministic gate for the #116 M3-b3 build runner (`plugins/herdr/lib/build.mjs`) — the ONE
  # command Herdr's `[[build]]` calls, and the order it composes: integration status -> pure
  # profile -> runtime bootstrap -> activation THROUGH THE INSTALLED PACKAGE. There is no fake
  # herdr binary here (the repo forbids one); the listing arrives through the runner's own spawn
  # seam as the prose shape 0.9.0 emits, and one cell drives the REAL binary with a named SKIP
  # when the host has none (ENTWURF_REQUIRE_HERDR=1 makes absence red). Pins: exactly one
  # [[build]] whose argv is `node lib/build.mjs` and a runner the npm package does NOT ship;
  # missing herdr vs unanswerable status as separate named refusals with zero writes; a selected
  # atom that is outdated/needs-repair/malformed/duplicated failing BEFORE any runtime work;
  # A-empty as a clean exit 0 that writes nothing (no runtime, no wiring, no removal); the
  # activation entry resolved under the stable runtime with absent/incapable as distinct named
  # refusals and no checkout fallback; the two-stage {pi} -> {pi, claude-code} composition where a
  # new commit reinstalls and OpenCode is never named; and the post-build Herdr commit gap being a
  # NAMED gap, not an atomic transaction. The real `herdr plugin install` + real `npm pack
  # git+https://...#<sha>` journey needs the network and lives in smoke-herdr-plugin-build-live.
  run_ts scripts/check-herdr-plugin-build.ts
}

smoke_herdr_plugin_build_live() {
  # #116 M3-b3 LIVE: a REAL `herdr plugin install` drives this plugin's REAL `[[build]]`, which
  # packs the FIXED product git spec for real. Needs LIVE=1, herdr/git/npm, and the NETWORK (a
  # git-spec pack builds the bridge through `prepare`, which installs devDependencies) — which is
  # the axis check-herdr-plugin-build cannot have and does not claim. Hermetic by two substitutions
  # only: sandbox HOME/XDG, and git `insteadOf` redirecting the unchanged product remote to a local
  # bare clone of this worktree, so an unpushed candidate is testable without weakening the argv.
  # Cells 1/2/4 are the real-Herdr journey: remote-commit available, reinstall widening to
  # {pi, claude-code} with OpenCode zero-write and ONE COUNTED vendor MCP owner entry, and the
  # post-build gap where herdr's own commit fails after our runner already rebound the activation.
  # Cell 3 is deliberately NOT a journey: it calls the shipped runtime leaf directly with the fixed
  # product argv at a commit the remote lacks, so it is acquisition-leaf evidence — named refusal,
  # active runtime/ledger/harness bytes preserved, journal left as the certified retry authority.
  run_ts scripts/smoke-herdr-plugin-build-live.ts
}

check_peer_facts() {
  # Deterministic gate for the #116 M2-a observed-peer projection. Drives the REAL
  # scripts/peer-facts.ts as a subprocess with every ambient root replaced (store,
  # ENTWURF_DIR, HOME, XDG_DATA_HOME, pi agent dir), so the live store, sockets and
  # markers are never read. Owns only what this verb ADDS on top of the provider:
  # placement crosses as the structured tagged union rather than the human string,
  # the peer keyset is exactly the provider's facts (no herdr agent_status may enter
  # an entwurf payload — that is the door observed activity would use to become
  # delivery liveness) and no socket coordinate is published at all, diagnostics ride
  # in-band, the probed socket world is the one ENTWURF_DIR names (proved by a
  # record-less socket surfacing — there is no field to echo), no observation budget
  # rations a machine projection, exit contract 0/2/3,
  # plus dispatch + compiled-twin reachability. No herdr binary, no model turn.
  run_ts scripts/check-peer-facts.ts
}

check_entwurf_fact_provider() {
  # Deterministic gate for 0.11 Stage 0 step 4 (fact-provider slice 4b): the
  # ASSEMBLY layer listEntwurfFacts. listAllMetaIdentities → scanSocketProbes →
  # pre-quarantine out-of-socket-domain/socket conflicts → resolveFactList(clean) →
  # {facts, diagnostics}. #112 keeps the whole-store parse/probe/diagnostic/payload
  # while running expensive receiver/transcript observation for exactly the newest
  # 32 human-rendered rows; older payload rows say unobserved. Q112 pins that budget.
  # Throw-vs-diagnostics policy (GPT힣 C-원칙): expected corruption (parse failure /
  # gardenId↔socket collision) → diagnostics, listing survives; impossible wiring
  # invariant (resolveFactList duplicate/unprobed) → throw, never swallowed. A
  # collision quarantines BOTH the PeerFact and socket. deps injected, no IO.
  run_ts scripts/check-entwurf-fact-provider.ts
}

check_herdr_placement() {
  # Deterministic gate for #116 S1: the placement evidence axis
  # (pi-extensions/lib/herdr-placement.ts) plus the ONE read the fact provider is
  # allowed. Pins only what is decidable WITHOUT a herdr binary — payload parse, the
  # two measured join rules, the ambiguity rule, the four-word vocabulary, the render,
  # the once-per-listing read, and the STRUCTURAL absence of placement from every
  # entwurf_v2 dispatch module. There is no fake herdr here for the same reason
  # check-mux-placement refuses a fake tmux: a stand-in authors the contract before the
  # real thing is measured. Every payload literal is verbatim herdr 0.9.0 output
  # recorded 2026-09-14. The real-binary half is an isolated private herdr server
  # (sandbox HOME/XDG, no client attach); the join/callback round trip stays LIVE.
  run_ts scripts/check-herdr-placement.ts
}

check_herdr_fresh_call() {
  # Deterministic gate for #116 S2-c1: the herdr LAUNCH rail core
  # (pi-extensions/lib/herdr-fresh-call.ts). Pins only what is decidable WITHOUT a herdr
  # binary — the import fence that keeps the two rails separately deletable, the closed
  # pi|claude-code pilot, the option-G one-line JSON encoding (exact round trip, zero
  # Unicode Cc including the C1 block JSON.stringify leaves literal, max public task),
  # the pre-mutation refusals with the CLI never invoked, the ONE placement policy (a new
  # tab in the caller's own workspace, read from herdr's own answer about the caller's pane
  # and never from a pane id's shape, focus left alone), tab-create/start/get/close argv
  # grammar, strict response parsing, the opaque pane id, the receipt's missing address,
  # and the conditional-close matrix. No fake herdr executable and no fake server, for the
  # reason check-mux-placement refuses a fake tmux. Payload literals are verbatim herdr
  # 0.9.0 output (pane/tab replies 2026-09-15, agent_started 2026-09-14); the real-binary
  # half is an isolated private server (c2).
  #
  # #157 A-L1: pi-durable's herdr LAYOUT branch (one layout.apply on the caller's own socket) is
  # proven beside its module, and its mutants name THIS coordinate rather than a new gate verb —
  # a new run.sh command would be one more undescribed name for check-install-surface S9. The
  # legacy script runs FIRST and returns on its own failure, so its mutants keep the failure-line
  # attribution; only when it passes does the beside file run, whose kills are attributed from
  # its JSON test titles (run.sh:104-113). One named file, no glob.
  run_ts scripts/check-herdr-fresh-call.ts || return $?
  run_vitest pi-extensions/lib/herdr-layout-fresh-call.test.ts
}

check_herdr_sandbox() {
  # REAL herdr acceptance for #116 C2a: a PRIVATE herdr server in a fully sandboxed
  # HOME/XDG/PI_CODING_AGENT_DIR creates a tab with the production placement argv, installs
  # herdr's own pi integration, and starts a BLANK pi in that tab's initial pane from ONE
  # checkout package registration. Asserts the official witness
  # triple, the strict path->native id join, exactly one sandbox V3 record, a control socket
  # that answers the production probe, and the conditional-close decision in both directions
  # (refuses a pane holding an agent, reclaims one we own and with it the tab it was the
  # whole of). No fake herdr, no model turn, no
  # credentials, no keystrokes; the fixture's `pi --approve` is a one-run authorisation that
  # writes no trust state and never enters production argv. herdr is an OPTIONAL rail: an
  # absent binary prints a named SKIP and exits 0, a PRESENT-but-incomplete rail FAILS, and
  # ENTWURF_REQUIRE_HERDR=1 turns absence itself into a failure (CI admission is C2b).
  run_ts scripts/check-herdr-sandbox.ts
}

check_herdr_supply() {
  # Deterministic supply-authority gate for #116 C2b: WHICH herdr bytes CI runs, and who
  # decides. No herdr binary and no network — it reads scripts/fixtures/herdr-supply.json,
  # scripts/install-herdr-ci.sh and .github/workflows/ci.yml as text. Pins the manifest as the
  # only copy of version/tag/digest, the digest shape, the fail-closed architecture map, the
  # verify-before-chmod order, the absence of curl-pipe/latest/package-manager/global install,
  # the absence of a `gh attestation verify` dependency (measured: gh 2.97.0 cannot close
  # herdr's in-toto release predicate), the CI install-before-floor order with
  # ENTWURF_REQUIRE_HERDR=1, Linux-job-only wiring, that no product script or bin reaches the
  # installer (Hard Rule 17), and that the x86_64 asset stays recorded as never executed.
  run_ts scripts/check-herdr-supply.ts
}

check_fresh_call_dispatch() {
  # Deterministic gate for #116 C3: the seam ABOVE the two rails. Pins that the rail is a
  # capability fact (exactly HERDR_ENV=1) and never a caller parameter, that neither direction
  # falls back, that a non-pilot backend refuses inside herdr before any preflight or mutation,
  # that the Codex preflight keeps its pre-existing ordering on the tmux path only, that one
  # nonce per call reaches the selected rail, that BOTH public surfaces reach one composition
  # root (no second copy of rail choice, preflight ordering or rendering), that pi still uses
  # its lazy dynamic import, and that herdr rendering shows view-not-address plus which recovery
  # happened. No tmux and no herdr binary: the seam runs with an injected spawn.
  run_ts scripts/check-fresh-call-dispatch.ts
}

smoke_herdr_fresh_call_live() {
  # LIVE acceptance for the #116 herdr rail: a REAL caller that is itself inside a herdr pane
  # invokes the REAL PUBLIC entwurf_fresh_call, and a REAL child's first model action is the
  # nonce callback. Opt-in (LIVE=1), four model turns, one private herdr server PER CELL —
  # herdr's socket follows XDG_CONFIG_HOME and each cell is fenced into its own.
  # `[측정 2026-09-14]` BOTH runtimes keep the operator's REAL HOME and real auth roots: a pi
  # given a fixture HOME dies before readiness (an installed extension resolves its npm
  # dependency through $HOME) and a claude given one enters first-run onboarding. Only
  # Entwurf-OWNED writes are fenced into the fixture (XDG roots, the meta roots, the v2 lock
  # dir). Evidence is source receipts only, in two named grades: pi from its own vendor
  # transcript, claude from the runtime's own entwurf-bridge MCP activity log joined by exact
  # sessionId plus entwurf's mailbox artifact and hook journal — never screen text, never a
  # keystroke. The operator's herdr panes are snapshotted before and after.
  run_ts scripts/smoke-herdr-fresh-call-live.ts
}

check_entwurf_peers_surface() {
  # Deterministic gate for 0.11 Stage 0 step 4 (fact-provider slice 4c; #50 C4
  # re-author): the MCP entwurf_peers RENDER/PAYLOAD layer renderEntwurfPeers.
  # Payload keyset is exactly {peers, diagnostics} — the legacy `sessions`
  # projection, socketOnly section, controlDir/count and every socketPath left
  # with the socket identity axis; FORBIDDEN_C4_KEYS + "no .sock in text" pin
  # that. A record-less socket surfaces ONLY as an aggregated record-less-socket
  # diagnostic (F8, liveness-keyed message). NO verb-routing field in JSON (deep
  # key scan) NOR word in text (title leak); diagnostics in both surfaces; empty
  # → "(none)"; unsupported shown. WIRING guard: both surfaces call
  # listEntwurfFacts+renderEntwurfPeers; getLiveSessions and the /entwurf-sessions
  # socket-scan command stay gone. Facts fabricated, no IO (only static source read).
  run_ts scripts/check-entwurf-peers-surface.ts
}


check_entwurf_self_address() {
  # Deterministic gate for the self-addressability honesty predicate (SE-1/SE-2
  # slice 1). Guards the bug where the MCP bridge / pi-native claim replyable:true
  # from env presence alone: a socketless pi session, or a meta citizen whose owner
  # exited / whose idle-watch was never armed, all advertised replyable while
  # delivery silently failed (SE-1). Asserts: PURE truth table (pi replyable ⟺
  # socketAlive; external never; meta BY RAIL — self-fetch ⟺ recordBacked ∧ ownerAlive ∧
  # watchArmed, native-push ⟺ recordBacked ∧ probeAlive, unsupplied rail fail-closed),
  # incl. the two regression-proof rows (record-present + owner-dead / watch-unarmed)
  # that stay meaningful after slice 3 mints records; SOURCE GUARD that
  # buildStrictPiSenderEnvelope drops the hardcoded `replyable: true` and existsSync-
  # probes the socket, and entwurf_self renders alive vs expected (no path lie).
  # Slice boundary: meta watchArmed is wired from the slice-2 presence marker; do NOT
  # claim slice 1 green standalone (1+2 close in the same release block).
  run_ts scripts/check-entwurf-self-address.ts
}

check_entwurf_deliverability() {
  # Deterministic gate for the conversational-mailbox deliverability predicate
  # (SE-1/SE-2 slice 2c). The predicate the enqueue sites must consult (slice 2d)
  # before writing a .msg. Asserts: computeMetaReceiverActive (active iff recordBacked
  # AND ownerAlive AND watchArmed, fail-closed, per-cause reasons); mailboxConversational-
  # Deliverable (deliverable iff wakeMode self-fetch AND active) — KEY rows: direct-inject
  # (pi) refused even when active (SE-1, no mailbox drain), self-fetch + dead-owner/unarmed
  # refused (SE-2, would rot); WIRING that the self-addressability predicate shares the
  # SAME active-receiver atom (one source of truth). Pure, no IO.
  run_ts scripts/check-entwurf-deliverability.ts
}

check_native_push_adapter() {
  # Deterministic gate for the native-push adapter LEAF (봉인 3/8). Drives
  # createAntigravityAdapter with a FAKE runner (no real agy/ss/pgrep). Asserts: FULL pid
  # scan (only the 2nd host pid serves the conv → probe still finds the route; raw-agy-send
  # head -1 corrected); dead (no host) vs indeterminate (host alive, no LS port served the
  # conv, never coerced to dead); VOLATILE route / no cache (a repeated probe re-discovers a
  # CHANGED route); send argv === [binary,agentapi,send-message,conv,body] with
  # ANTIGRAVITY_LS_ADDRESS env, non-zero exit THROWS; NO retry in the adapter (single send,
  # no re-probe — retry is the executor hand's job, step ⑥); resolveNativePushAdapter fail-fast.
  run_ts scripts/check-native-push-adapter.ts
}

check_native_push_register() {
  # Deterministic gate for 봉인 5: registerNativeConversation (the core of the
  # entwurf_register_native MCP tool). Drives it with a FAKE adapter + an ISOLATED mkdtemp
  # store (never the real ~/.pi). Asserts: live probe -> CREATE (record carries backend/
  # nativeSessionId/caller-cwd); re-register -> ATTACH (SAME garden id, cwd refreshed, ONE
  # record, no duplicate mint); dead/indeterminate probe -> REFUSE (throws, NO record written);
  # RECEIVER-MARKER ABSTINENCE (보정①) — the register source references no receiver-marker
  # writer (writeMetaReceiverMarker / armProvenance / META_RECEIVER_ARM_PROVENANCES).
  run_ts scripts/check-native-push-register.ts
}

check_agy_sender_identity() {
  # Deterministic gate for the #46 sender-identity lane — WHO is calling the bridge.
  # A birthed agy conversation could already CALL entwurf_v2 for real, yet its message
  # landed as external-mcp/unknown-host (non-replyable): the hook wrote only the
  # meta-record, and the bridge's resolver looked markers up under `claude-code` alone.
  # Behavioral, not source-regex: the real hook runs as a child process (so the marker's
  # ownerPid is the gate's own pid — the same parent-pid join production performs), and
  # the resolver runs against isolated marker/record stores.
  # Rows: hook writes an antigravity marker keyed by its PARENT pid; an upsert failure
  # writes NO marker (record authority first); resolver 0→null, 1→identity on EITHER
  # backend, no-record/drifted marker→null, two distinct live identities on one owner pid
  # →THROW (never guess, never downgrade to anonymous), two markers naming the SAME
  # identity→not a conflict; antigravity is native-push so its replyable comes from the
  # adapter probe, never from a mailbox watch it can never arm (보정①).
  run_ts scripts/check-agy-sender-identity.ts
}



check_package_source_routing() {
  # Deterministic gate for #29 (package-installed Entwurf ACP routing). Pins
  # resolveExplicitExtensionSpec()'s package-source -> install-root mapping and
  # the fail-fast routing contract through the two public routing surfaces
  # (getRegistryRouting spawn path, getEntwurfExplicitExtensions resume path).
  # Covers the install matrix: local path / git user / npm user (+version) /
  # install-missing / project-scope-unseen / no-source, across local + remote,
  # plus self-root fallback and the resume unresolvedAcpIntent signal. Isolated
  # via a temp PI_CODING_AGENT_DIR — the real ~/.pi/agent is never touched. No
  # backend, no spawn, no API cost.
  run_ts scripts/check-package-source-routing.ts
}


# smoke-session-id-name is GONE (#50 C3): it proved the pi --session-id/--name
# substrate entwurf used to stand on. C2 removed every entwurf use of that
# substrate (the record mints the address; pi owns id and name), so the smoke's
# subject no longer exists. The resident identity axis is covered by
# smoke-pi-attach (deterministic, in pnpm run check:full) + smoke-resident-garden-guard (LIVE).



check_dep_versions() {
  run_ts scripts/version-mentions.ts --check
  # Catches pi version-pin drift across package.json, run.sh, and the baseline
  # docs. Concretely the kind of skew that produced commit 21de0f9's "0.11.1
  # leftover" review comment: package.json bumped to 0.12.0 while README
  # and run.sh's setup gate still claimed 0.11.1. Static check, no
  # subprocess — fast enough to run inside `pnpm check`.
  # The doc half of that promise was prose only until 0.12.8 — see the
  # BASELINE DOCS block below, which finally makes this comment true.
  (cd "$REPO_DIR" && node --input-type=module <<'EOF'
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const geminiBundled = pkg.dependencies['@google/gemini-cli'] ?? pkg.optionalDependencies?.['@google/gemini-cli'];
assert.equal(geminiBundled, undefined, 'package.json must not bundle @google/gemini-cli — gemini is an external PATH runtime');

// `^` + `m` flag anchors to the start-of-line shell assignment so we don't
// accidentally pick up the regex literal inside this very check function's
// heredoc (which is indented, so won't match `^...`).
const runSh = readFileSync('run.sh', 'utf8');

// pi SDK alignment (#26 / 0.8.0 dep-alignment gate; #130 production set). Since 0.32 the pi SDK is
// a PRODUCTION dependency set — the pi-durable carrier runs against it — declared once, exactly, in
// pi/pi-durable/overlay/upstream-pin.json (`sdk.members` + `sdk.direct`). package.json must carry
// exactly that set in `dependencies`, and no @earendil-works package as a dev, peer or optional
// dependency beside it: one name in two dependency classes is install behaviour nothing here has
// measured. The members are one SDK generation, and that version is the FLOOR every other surface
// below names (the check-pack-install constellation, the workspace closure, the docs) — the host
// range `>=<floor> <<major>.<minor+1>` is derived from it, never retyped.
const durablePin = JSON.parse(readFileSync('pi/pi-durable/overlay/upstream-pin.json', 'utf8'));
const sdkMembers = durablePin.sdk?.members ?? {};
const sdkDirect = durablePin.sdk?.direct ?? {};
const piAi = sdkMembers['@earendil-works/pi-ai'];
assert.ok(/^\d+\.\d+\.\d+$/.test(piAi ?? ''), 'pi/pi-durable/overlay/upstream-pin.json sdk.members must pin @earendil-works/pi-ai exactly');
// #120 P2: pi-agent-core is DIRECTLY imported by test/pi-queue.oracle.test.ts, which proves what the
// control-socket receipt says about a receiver's queues. An oracle pinned to a DIFFERENT pi than the
// one this repo targets would answer honestly about a pi nobody runs, so its exact pin moves with
// the floor or the floor is not a floor.
const piCore = pkg.dependencies?.['@earendil-works/pi-agent-core'];
assert.equal(piCore, piAi,
  `[QK:PI-CORE-PIN-TRACKS-FLOOR] @earendil-works/pi-agent-core (${piCore}) must match @earendil-works/pi-ai (${piAi}) — the queue oracle imports it directly to prove what the control-socket receipt claims about a receiver's queues, so a pin that drifts off the floor would answer honestly about a pi nobody here runs`);
// `[측정 2026-12-04]` 1.8.0: pi-images is versioned on its own (0.1.1), declared exactly by pi-durable 1.8.0 and by no
// other member. It is the one member off the generation, admitted BY NAME at exactly that version and only while the
// installed declarer's own manifest carries that exact edge: no rule admits a member for being off the generation or
// declared by one, so a second such member, another version of this one or a declarer that moves fails here.
const OFF_GENERATION = { '@earendil-works/pi-images': { version: '0.1.1', declaredBy: '@earendil-works/pi-durable' } };
const memberVersion = (name) => OFF_GENERATION[name]?.version ?? piAi;
const OFF_GENERATION_NAMED = '[QK:PI-SDK-OFF-GENERATION-NAMED]';
const OFF_GENERATION_EDGE = '[QK:PI-SDK-OFF-GENERATION-EDGE]';
for (const [name, ver] of Object.entries(sdkMembers)) {
  assert.equal(ver, memberVersion(name), OFF_GENERATION[name] === undefined
    ? `pi/pi-durable/overlay/upstream-pin.json: sdk member ${name}@${ver} is not the one SDK generation ${piAi}`
    : `${OFF_GENERATION_NAMED} pi/pi-durable/overlay/upstream-pin.json: sdk member ${name}@${ver} is not its named off-generation version ${OFF_GENERATION[name].version}`);
}
for (const [name, { version, declaredBy }] of Object.entries(OFF_GENERATION)) {
  assert.equal(sdkMembers[name], version, `${OFF_GENERATION_NAMED} ${name} is named off the generation at ${version} but the pin's sdk.members carries ${sdkMembers[name]}`);
  const declarerDir = realpathSync(`node_modules/${declaredBy}`);
  const declarer = JSON.parse(readFileSync(join(declarerDir, 'package.json'), 'utf8'));
  // The copy the declarer itself resolves: Node's own walk up from its real directory (in pnpm's store, a sibling).
  let resolved;
  for (let dir = declarerDir; resolved === undefined; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name, 'package.json');
    if (existsSync(candidate)) resolved = candidate;
    else assert.notEqual(dirname(dir), dir, `${OFF_GENERATION_EDGE} the installed ${declaredBy} resolves no ${name}`);
  }
  const installed = JSON.parse(readFileSync(resolved, 'utf8'));
  assert.deepEqual(
    { declarer: `${declarer.name}@${declarer.version}`, edge: declarer.dependencies?.[name], installed: `${installed.name}@${installed.version}` },
    { declarer: `${declaredBy}@${piAi}`, edge: version, installed: `${name}@${version}` },
    `${OFF_GENERATION_EDGE} ${name} is admitted off the generation only as the exact edge the installed ${declaredBy}@${piAi} declares and resolves`);
}
for (const [name, ver] of Object.entries({ ...sdkMembers, ...sdkDirect })) {
  assert.equal(pkg.dependencies?.[name], ver,
    `[QK:PI-SDK-PRODUCTION-SET] package.json dependencies ${name} (${pkg.dependencies?.[name]}) must be exactly the pinned ${ver} (pi/pi-durable/overlay/upstream-pin.json sdk) — the carrier runs against the package's own production set, not whatever a host provides`);
}
for (const name of Object.keys(pkg.dependencies ?? {}).filter((n) => n.startsWith('@earendil-works/'))) {
  assert.ok(name in sdkMembers, `package.json dependencies ${name} is not a declared sdk member — declare it in the pin or remove it`);
}
for (const field of ['devDependencies', 'peerDependencies', 'optionalDependencies', 'peerDependenciesMeta']) {
  const dual = Object.keys(pkg[field] ?? {}).filter((n) => n.startsWith('@earendil-works/'));
  assert.deepEqual(dual, [], `[QK:PI-SDK-NO-DUAL-DECLARATION] package.json ${field} must carry no @earendil-works package beside the production set (found ${dual.join(', ')}) — one name in two dependency classes is install behaviour nothing here has measured`);
}

// check-pack-install install pins (quoted `@earendil-works/pi-*@<ver>`
// args; the `\d`-anchored version avoids matching this regex literal itself).
const peerAi = runSh.match(/"@earendil-works\/pi-ai@(\d[\d.]*)"/)?.[1];
const peerCoding = runSh.match(/"@earendil-works\/pi-coding-agent@(\d[\d.]*)"/)?.[1];
const peerTui = runSh.match(/"@earendil-works\/pi-tui@(\d[\d.]*)"/)?.[1];
assert.equal(peerAi, piAi,
  `run.sh check-pack-install pi-ai install pin (${peerAi}) must match the pinned SDK (${piAi})`);
assert.equal(peerCoding, piAi,
  `run.sh check-pack-install pi-coding-agent install pin (${peerCoding}) must match (${piAi})`);
assert.equal(peerTui, piAi,
  `run.sh check-pack-install pi-tui install pin (${peerTui}) must match (${piAi})`);

// The supported HOST range a doc may declare is derived, closed: `>=<floor> <<major>.<minor+1>`.
// pi moves its public surface every minor (the 0.79→0.80 getModels churn, the 0.86 TranscriptContext
// change), so an unverified minor is still unverified; the ceiling stays the next minor of the floor.
const [piMaj, piMin] = piAi.split('.').map(Number);

// BASELINE DOCS (0.12.8). This gate was BORN reading a doc: 362becd added it
// after the 21de0f9 drift and asserted README.md's codex-acp install pin against
// package.json. bf4a533 then dropped the openclaw/ACP lane and took that
// assertion out with it — but left the coverage CLAIM standing in the usage line
// and the comment above. So the doc half of the promise has been prose ever
// since, and pi's baseline docs were never bound here at all. The 0.80.3→0.80.6
// bump touched FIVE such files, and a hand-grep — not a gate — is what kept
// demo/README.md from being left behind. A declaration no gate reads is exactly
// what this repair cut exists to delete, so the docs are back IN the gate.
// Scope is deliberately narrow: only sentences that DECLARE the pi pin. History
// (CHANGELOG/NEXT) keeps its old versions, and a pi mention without a version
// (an uninstall line, a type import) is not a declaration.
// VERIFY.md joined on 2026-09-06: it declared the pi range in prose that no gate
// read, and sat two bumps stale (`>=0.84.3 <0.85` at a 0.85.1 pin) precisely
// because it was outside this list. Its declaration is a plain range, so the
// range scan below binds it — no new PROSE_DECL is needed for it.
// plugins/herdr/README.md joined on 2026-09-20, the same repair one bump later:
// its step-1 `npm install -g @earendil-works/pi-coding-agent` was UNPINNED, so
// from the hour 0.86.0 published it installed a pi outside the range the plugin
// ships against — and nothing read that line. It now carries the range and is
// scanned here, which is the only reason writing the number down is allowed.
// docs/acp-backend-rail.md joined on 2026-09-20 for the same reason the two before it did:
// its support table declared `peer >=0.85.1 <0.86` in prose no gate read, and the 0.86.0 bump
// would have carried that into a release. Its declaration is a plain closed range and it is the
// ONLY one in that file (the other rows declare exact versions of non-pi packages, which neither
// pattern below matches), so the range scan binds it with no new PROSE_DECL. The bare `0.86.0`
// devDep mentions in the same cell are prose, not an install pin, and stay unscanned — the range
// half is what holds the row honest.
const BASELINE_DOCS = ['README.md', 'ROADMAP.md', 'docs/setup-clean-host.md', 'demo/README.md', 'VERIFY.md', 'plugins/herdr/README.md', 'docs/acp-backend-rail.md'];

// ROADMAP.md is a baseline doc AND the home of the dated bump ledger, and those
// are opposite kinds of sentence. A ledger entry is a RECEIPT: `2026-09-06 bump
// — pi 0.84.4 → 0.85.1` records the range that landed THAT day, and rewriting it
// at the next bump would destroy the evidence trail the entry exists to keep.
// The comment above always said history keeps its old versions; until 0.86.0
// that was only true because the newest entry happened to name the live pin, so
// the FIRST bump after an entry was written is what exposed it. A ledger entry
// opens at its dated bullet and runs until the enclosing list resumes at column
// 0 (measured: every `  - ` bullet inside the Dep-bump block is a bump entry).
function stripBumpLedger(file, text) {
  if (file !== 'ROADMAP.md') return text;
  let inLedger = false, dropped = 0;
  const kept = text.split('\n').filter((line) => {
    if (/^  - \*\*\d{4}-\d{2}-\d{2} bump — /.test(line)) { inLedger = true; }
    else if (inLedger && /^(- |#|\S)/.test(line)) { inLedger = false; }
    if (inLedger) dropped++;
    return !inLedger;
  });
  // Guard the exclusion itself: it must find a real ledger and must not eat the
  // whole file. Either way the range/exact scans below would pass vacuously.
  assert.ok(dropped > 0, 'ROADMAP.md: no dated bump-ledger entry found — the ledger moved or its bullet shape changed; re-point stripBumpLedger instead of leaving history inside the pin scan');
  assert.ok(kept.length > 100, `ROADMAP.md: the bump-ledger exclusion swallowed the document (${kept.length} lines left) — the live pin declarations would no longer be scanned`);
  return kept.join('\n');
}

// PUBLISHED-SCOPE REGIONS (#155). Between an SDK bump in this checkout and the release that ships it,
// an operator doc must keep telling a reader how to install the package that IS on npm — whose Pi
// range is the previous floor — while the checkout's own sentences already name the new one. Those
// are two different subjects in one file, so the doc marks the published one explicitly:
//   <!-- entwurf:published @junghanacs/entwurf@<version> pi <sdk> -->  …  <!-- /entwurf:published -->
// Inside a region every scan below binds to <sdk>, outside it to the pinned floor. The region is not
// a skip: it is scanned, it must hold at least one declaration, and after the four-surface assertion
// below the published-scope claim holds its pair to PUBLISHED_ARTIFACT — a published package's own
// manifest, frozen here. It is deliberately NOT derived from this checkout (package.json's version,
// the workspace closure): a published package's contract stays true when the checkout moves on, so a
// release preparation must not falsify it. `[측정 2026-11-03]` the source-only qualification snapshot
// has no .git, so a release tag cannot be that oracle either.
const PUBLISHED_OPEN = /<!-- entwurf:published @junghanacs\/entwurf@(\d+\.\d+\.\d+) pi (\d+\.\d+\.\d+) -->/g;
const PUBLISHED_CLOSE = '<!-- /entwurf:published -->';
function publishedRegions(text) {
  const regions = [], problems = [];
  let from = 0;
  for (const open of text.matchAll(PUBLISHED_OPEN)) {
    if (open.index < from) { problems.push(`a region opens inside the previous one at offset ${open.index}`); continue; }
    const end = text.indexOf(PUBLISHED_CLOSE, open.index);
    const next = text.slice(open.index + open[0].length).search(/<!-- entwurf:published /);
    if (end < 0 || (next >= 0 && open.index + open[0].length + next < end)) { problems.push(`the region opened by "${open[0]}" is not closed before the next one`); continue; }
    regions.push({ start: open.index, end, version: open[1], sdk: open[2], body: text.slice(open.index, end) });
    from = end + PUBLISHED_CLOSE.length;
  }
  const opens = [...text.matchAll(/<!-- entwurf:published /g)].length;
  const closes = text.split(PUBLISHED_CLOSE).length - 1;
  if (opens !== regions.length + problems.length) problems.push(`${opens - regions.length} published marker(s) do not have the exact opening shape`);
  if (closes !== regions.length) problems.push(`${closes} closing marker(s) for ${regions.length} region(s)`);
  return { regions, problems };
}
const floorAt = (regions, index) => regions.find((r) => index > r.start && index < r.end)?.sdk ?? piAi;
const nextMinor = (v) => { const [a, b] = v.split('.').map(Number); return `${a}.${b + 1}`; };

let rangeDecls = 0, exactDecls = 0, sourceRangeDecls = 0;
for (const file of BASELINE_DOCS) {
  const text = stripBumpLedger(file, readFileSync(file, 'utf8'));
  const { regions } = publishedRegions(text);
  // Closed-range declarations: `>=<floor> <<major>.<ceiling>` (spaces optional).
  for (const m of text.matchAll(/>=\s?(\d+\.\d+\.\d+)\s?<\s?(\d+)\.(\d+)/g)) {
    const [decl, floor, ceilMajor, ceilMinor] = m;
    const want = floorAt(regions, m.index);
    rangeDecls++;
    if (want === piAi) sourceRangeDecls++;
    assert.equal(floor, want, want === piAi
      ? `${file}: declared pi floor in "${decl}" is ${floor}, but the pinned SDK is ${piAi} — a baseline doc may not advertise a version no gate drives`
      : `${file}: declared pi floor in "${decl}" is ${floor}, but its published-scope region names pi ${want}`);
    assert.equal(`${ceilMajor}.${ceilMinor}`, nextMinor(want),
      `${file}: declared pi ceiling in "${decl}" must be the next minor (${nextMinor(want)})`);
  }
  // Exact install pins: `@earendil-works/pi-<pkg>@<version>`.
  for (const m of text.matchAll(/@earendil-works\/pi-(?:ai|coding-agent|tui)@(\d+\.\d+\.\d+)/g)) {
    const [decl, ver] = m;
    const want = floorAt(regions, m.index);
    exactDecls++;
    assert.equal(ver, want, want === piAi
      ? `${file}: install example "${decl}" pins ${ver}, but the pinned SDK is ${piAi}`
      : `${file}: install example "${decl}" pins ${ver}, but its published-scope region names pi ${want}`);
  }
}
// Prose declarations carry the pin in sentences the two patterns above cannot
// see. Each MUST still be found: a reworded baseline sentence has to fail loud
// here, never pass by matching nothing.
const PROSE_DECLS = [
  ['demo/README.md', /current floor (\d+\.\d+\.\d+)/, 'current floor <version>'],
  ['ROADMAP.md', /\bpi (\d+\.\d+\.\d+) fence\b/, 'pi <version> fence'],
  ['ROADMAP.md', /floor = \*\*(\d+\.\d+\.\d+)\*\*/, 'floor = **<version>**'],
];
for (const [file, re, shape] of PROSE_DECLS) {
  const text = readFileSync(file, 'utf8');
  const m = text.match(re);
  assert.ok(m, `${file}: the baseline sentence "${shape}" is gone — restore it or update check-dep-versions; a doc reword must not silently drop the pin from the gate`);
  const want = floorAt(publishedRegions(text).regions, m.index);
  assert.equal(m[1], want, `${file}: "${shape}" declares ${m[1]}, but the ${want === piAi ? 'pinned SDK' : 'published-scope region'} is ${want}`);
}
// ── #120 P4: ONE FLOOR, FOUR MECHANICAL SURFACES ──────────────────────────
// The bump is mostly a number substitution, and that is exactly how a bump goes
// wrong: three surfaces move and the fourth is noticed months later by an install
// that fails somewhere else. `[측정 2026-09-22]` the workspace closure was already
// outside this gate — nothing here read `pnpm-workspace.yaml` at all — so a stale
// row there could only surface at `pnpm install` time, far from the change.
//
// ONE assertion, because the claim token may appear exactly once in a gate source.
// Every way the floor can fragment is collected first and named individually in the
// failure, so "which surface" is never lost to the single-token rule.
const nextFloorRange = `>=${piAi} <${piMaj}.${piMin + 1}`;
const floorGaps = [];
const PI_CONSTELLATION = [
  '@earendil-works/pi-ai', '@earendil-works/pi-coding-agent', '@earendil-works/pi-tui',
  '@earendil-works/pi-agent-core', '@earendil-works/pi-telemetry', '@earendil-works/chord',
  // `[측정 2026-10-13]` 1.2.0: pi-client and pi-protocol left — upstream removed both, E404 at 1.2.0.
  // `[측정 2026-09-30]` 0.99.1: pi-coding-agent's runtime deps gained the built-in extensions' packages.
  '@earendil-works/pi-codemode', '@earendil-works/pi-mcp',
  // #130: the durable library the pi-durable carrier imports — a production dependency since 0.32.
  '@earendil-works/pi-durable',
  // `[측정 2026-11-03]` 1.5.0 (#155): pi-schema joins — declared by chord, pi-agent-core, pi-ai and pi-durable.
  '@earendil-works/pi-schema',
  // `[측정 2026-12-04]` 1.8.0: pi-images joins at its own version (OFF_GENERATION above), declared by pi-durable alone.
  '@earendil-works/pi-images',
];
const sameSet = (got, want, where) => {
  const missing = want.filter((n) => !got.includes(n));
  const extra = got.filter((n) => !want.includes(n));
  if (missing.length > 0) floorGaps.push(`${where}: missing ${missing.join(', ')}`);
  if (extra.length > 0) floorGaps.push(`${where}: unexpected ${extra.join(', ')}`);
};
// run.sh check-pack-install: the packages a consumer's fresh tree must resolve.
const installed = [];
for (const [, name, ver] of runSh.matchAll(/"(@earendil-works\/[a-z-]+)@(\d+\.\d+\.\d+)"/g)) {
  installed.push(name);
  if (ver !== memberVersion(name)) floorGaps.push(`run.sh install constellation: ${name}@${ver} is not ${OFF_GENERATION[name] === undefined ? `the floor ${piAi}` : `its named off-generation version ${memberVersion(name)}`}`);
}
sameSet(installed, PI_CONSTELLATION, 'run.sh install constellation');
// pnpm-workspace.yaml minimumReleaseAgeExclude: the same constellation. A member's pinned version is
// either ADMITTED by its row (an explicit exception, the only way in for a version younger than the
// release-age policy) or named in RELEASE_AGE_MATURED below, a frozen record that it was already past
// that age when the pinned set was verified. History stays (`0.85.0 || 0.85.1 || …`). A version in
// neither surfaces only at install time, far from the change that stranded it.
// #184 changes this gate on purpose: it used to require every pin in a row. The record adds no pnpm
// supply authority and no exception; pnpm still applies its own policy at install. It is measured for
// pnpm 12.9's 1440-minute default and this candidate's set only.
// RELEASE_AGE_MATURED is data, not policy: one entry per pinned member version that no row admits,
// copied from two receipts and replaced whole on each bump. `published` is the registry's own time
// (`npm view <name>@<version> time`); `verified` is the strict `pnpm install --lockfile-only`
// (minimumReleaseAgeStrict) run that passed the pinned set without a new exception. The check is
// constant arithmetic on these strings: it never reads the clock or the registry.
// `[측정 2026-12-27]` #186: the 1.12.0 set, npm view time; strict lockfile-only rc=0, 305 entries, no exclude
// written, 2026-12-26T23:07:39Z.
const RELEASE_AGE_MINUTES = 1440; // pnpm 12.9's default minimumReleaseAge; the workspace sets none (checked below)
const RELEASE_AGE_MATURED = {
  '@earendil-works/chord@1.12.0': { published: '2026-12-25T18:47:28.053Z', verified: '2026-12-26T23:07:39Z' },
  '@earendil-works/pi-agent-core@1.12.0': { published: '2026-12-25T18:44:38.806Z', verified: '2026-12-26T23:07:39Z' },
  '@earendil-works/pi-ai@1.12.0': { published: '2026-12-25T18:46:04.883Z', verified: '2026-12-26T23:07:39Z' },
  '@earendil-works/pi-codemode@1.12.0': { published: '2026-12-25T18:46:39.043Z', verified: '2026-12-26T23:07:39Z' },
  '@earendil-works/pi-coding-agent@1.12.0': { published: '2026-12-25T18:49:48.034Z', verified: '2026-12-26T23:07:39Z' },
  '@earendil-works/pi-durable@1.12.0': { published: '2026-12-25T18:47:51.015Z', verified: '2026-12-26T23:07:39Z' },
  '@earendil-works/pi-mcp@1.12.0': { published: '2026-12-25T18:45:09.180Z', verified: '2026-12-26T23:07:39Z' },
  '@earendil-works/pi-schema@1.12.0': { published: '2026-12-25T18:46:03.566Z', verified: '2026-12-26T23:07:39Z' },
  '@earendil-works/pi-telemetry@1.12.0': { published: '2026-12-25T18:46:38.501Z', verified: '2026-12-26T23:07:39Z' },
  '@earendil-works/pi-tui@1.12.0': { published: '2026-12-25T18:46:43.392Z', verified: '2026-12-26T23:07:39Z' },
};
const workspaceText = readFileSync('pnpm-workspace.yaml', 'utf8');
if (/^minimumReleaseAge\s*:/m.test(workspaceText)) floorGaps.push('pnpm-workspace.yaml sets minimumReleaseAge, but RELEASE_AGE_MATURED is judged against the pnpm default RELEASE_AGE_MINUTES — make them one number');
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;
const matured = (name) => {
  const entry = RELEASE_AGE_MATURED[`${name}@${memberVersion(name)}`];
  if (!entry) return false;
  if (!ISO.test(entry.published ?? '') || !ISO.test(entry.verified ?? '')) {
    floorGaps.push(`run.sh RELEASE_AGE_MATURED: ${name}@${memberVersion(name)} does not carry two exact UTC times`);
    return true;
  }
  const minutes = (Date.parse(entry.verified) - Date.parse(entry.published)) / 60000;
  if (!(minutes >= RELEASE_AGE_MINUTES)) floorGaps.push(`run.sh RELEASE_AGE_MATURED: ${name}@${memberVersion(name)} was verified ${minutes.toFixed(1)} min after publication, under the ${RELEASE_AGE_MINUTES}-minute release age`);
  return true;
};
for (const key of Object.keys(RELEASE_AGE_MATURED)) {
  const at = key.lastIndexOf('@');
  const name = key.slice(0, at);
  if (!PI_CONSTELLATION.includes(name) || key.slice(at + 1) !== memberVersion(name)) floorGaps.push(`run.sh RELEASE_AGE_MATURED: ${key} is not a pinned constellation version — replace the record whole on a bump`);
}
const closure = [...workspaceText.matchAll(/^\s*-\s*'(@earendil-works\/[a-z-]+)@([^']+)'/gm)];
sameSet(closure.map(([, name]) => name), PI_CONSTELLATION, 'pnpm-workspace.yaml closure');
for (const [, name, spec] of closure) {
  const admitted = spec.split('||').map((t) => t.trim()).includes(memberVersion(name));
  if (!matured(name) && !admitted) {
    floorGaps.push(`pnpm-workspace.yaml closure: ${name}@${spec} does not admit ${memberVersion(name)} and RELEASE_AGE_MATURED does not record it — a stranded row fails only at install time`);
  }
}
// The PIN-LEAK MATCHER's own version bound. `[측정 2026-09-22]` this one was missed by the
// first cut of this very claim and only surfaced when check-pack-install actually ran: the
// install resolved 0.87.0 correctly and the gate refused it, because the matcher still said
// `@0\.86\.0`. It is a regex literal, not a quoted `@pkg@version` spec, so the scan above
// walked straight past it — which is exactly the "surface nothing else reads" this claim is
// about, found the hard way. It is bound by name now.
// Since 1.8.0 it is per name: one clause admits the generation members it lists at the floor, one admits each named
// off-generation member at its own version; both are bound here, names and versions.
const unescape = (v) => v.replace(/\\/g, '');
const matcherPin = runSh.match(/grep -Ev '\^@earendil-works\\\+\(([a-z|-]+)\)@(\d+\\?\.\d+\\?\.\d+)\(_\|\$\)'/);
if (!matcherPin) {
  floorGaps.push("run.sh pack_install_leaked_pi: the version-bounded per-name pin regex is gone — a matcher that stopped bounding the version would pass every leaked runtime");
} else {
  if (unescape(matcherPin[2]) !== piAi) floorGaps.push(`run.sh pack_install_leaked_pi: the pin-leak matcher bounds @${unescape(matcherPin[2])}, but the floor is ${piAi} — the consumer install proof would refuse the very runtime this repo pins`);
  sameSet(matcherPin[1].split('|').map((short) => `@earendil-works/${short}`), PI_CONSTELLATION.filter((name) => OFF_GENERATION[name] === undefined), 'run.sh pack_install_leaked_pi generation clause');
}
for (const [name, { version }] of Object.entries(OFF_GENERATION)) {
  const clause = runSh.match(new RegExp(`grep -Ev '\\^@earendil-works\\\\\\+${name.slice('@earendil-works/'.length)}@(\\d+\\\\?\\.\\d+\\\\?\\.\\d+)\\(_\\|\\$\\)'`));
  if (!clause) floorGaps.push(`run.sh pack_install_leaked_pi: no clause admits the named off-generation ${name}`);
  else if (unescape(clause[1]) !== version) floorGaps.push(`run.sh pack_install_leaked_pi: ${name} is admitted at ${unescape(clause[1])}, but its named off-generation version is ${version}`);
}

// The three CURRENT-contract doc sentences the range/exact scans above cannot see,
// each anchored on its own wording. Historical samples (the 0.84.x placement
// measurement in docs/mux-launch-rail.md, for one) are deliberately NOT scanned:
// they record what was true then, and rewriting them would falsify evidence.
const CURRENT_CONTRACT_DECLS = [
  ['plugins/herdr/README.md', /npm install -g "@earendil-works\/pi-coding-agent@(>=[\d.]+ <\d+\.\d+)"/, 'the herdr install line'],
  ['docs/mux-launch-rail.md', /현 supported range 는 `(>=[\d.]+ <\d+\.\d+)`/, "mux-launch-rail's current supported range"],
  ['docs/acp-backend-rail.md', /SDK exact `(\d+\.\d+\.\d+)`, host `(>=[\d.]+ <\d+\.\d+)`/, "the ACP support row's exact+range pair"],
];
for (const [file, re, shape] of CURRENT_CONTRACT_DECLS) {
  const text = readFileSync(file, 'utf8');
  const m = text.match(re);
  if (!m) { floorGaps.push(`${file}: ${shape} is gone — a reworded current-contract sentence must fail loud, not drop out silently`); continue; }
  // A sentence inside a published-scope region states the published package's contract; it is
  // held to that region's pi here and the region itself to its oracles below.
  const floor = floorAt(publishedRegions(text).regions, m.index);
  const range = `>=${floor} <${nextMinor(floor)}`;
  for (const captured of m.slice(1)) {
    const expected = captured.startsWith('>=') ? range : floor;
    if (captured !== expected) floorGaps.push(`${file}: ${shape} declares "${captured}", but the ${floor === piAi ? 'floor' : 'published-scope region'} is ${floor} (${range})`);
  }
}
assert.deepEqual(floorGaps, [],
  `[QK:PI-FLOOR-SINGLE-SOURCE] the pi floor is declared on four mechanical surfaces — the durable pin's SDK set with package.json's exact production dependencies, run.sh's install constellation, the pnpm workspace closure, and the current-contract sentences in the docs — and every one of them must name the SAME floor. A bump that moves three of the four is the ordinary way this breaks, and the surface left behind is the one nothing else reads`);

// The published-scope regions' own oracle (see PUBLISHED-SCOPE REGIONS above). Checked after the
// four surfaces so a stranded closure row is still attributed to the claim above.
// PUBLISHED_ARTIFACT is the one published pair a region may name, copied from the artifact, not from
// this checkout. Read 2026-11-30 from package/package.json in the registry's 0.70.0 TGZ
// (`npm pack @junghanacs/entwurf@0.70.0`; TGZ SHA256 cc856ef7cf94e4f3ad2aec4ef6c309dd88f83bb843be405a1cc318da91d27c69;
// raw manifest SHA256 d970d044805a793b327e11bb2a4edb1548197275464e0b5ed46c9c8f5e46747e).
// Its ten @earendil-works production dependencies are exact 1.6.1, independent of this checkout.
// Until #177 it was 0.63.0 / pi 1.6.0 (#176); 0.64.0 through 0.70.0 shipped the checkout's then 1.6.1.
const PUBLISHED_ARTIFACT = {
  version: '0.70.0',
  dependencies: {
    '@earendil-works/chord': '1.6.1', '@earendil-works/pi-agent-core': '1.6.1', '@earendil-works/pi-ai': '1.6.1',
    '@earendil-works/pi-codemode': '1.6.1', '@earendil-works/pi-coding-agent': '1.6.1', '@earendil-works/pi-durable': '1.6.1',
    '@earendil-works/pi-mcp': '1.6.1', '@earendil-works/pi-schema': '1.6.1', '@earendil-works/pi-telemetry': '1.6.1', '@earendil-works/pi-tui': '1.6.1',
  },
};
const publishedSdk = [...new Set(Object.values(PUBLISHED_ARTIFACT.dependencies))];
const publishedGaps = [];
if (publishedSdk.length !== 1) publishedGaps.push(`PUBLISHED_ARTIFACT ${PUBLISHED_ARTIFACT.version} carries no single SDK generation (${publishedSdk.join(', ')})`);
let publishedRegionCount = 0;
const PUBLISHED_REGION_MAX_LINES = 40;
for (const file of [...new Set([...BASELINE_DOCS, ...CURRENT_CONTRACT_DECLS.map(([f]) => f)])]) {
  const { regions, problems } = publishedRegions(readFileSync(file, 'utf8'));
  for (const p of problems) publishedGaps.push(`${file}: ${p}`);
  for (const r of regions) {
    publishedRegionCount++;
    const where = `${file}: region "@junghanacs/entwurf@${r.version} pi ${r.sdk}"`;
    if (r.version !== PUBLISHED_ARTIFACT.version) publishedGaps.push(`${where} names a package no frozen published manifest records (only @junghanacs/entwurf@${PUBLISHED_ARTIFACT.version})`);
    else if (publishedSdk.length !== 1 || r.sdk !== publishedSdk[0]) publishedGaps.push(`${where} names pi ${r.sdk}, but the published ${r.version} manifest ships pi ${publishedSdk.join(' | ')}`);
    const decls = [...r.body.matchAll(/>=\s?\d+\.\d+\.\d+\s?<\s?\d+\.\d+|@earendil-works\/pi-(?:ai|coding-agent|tui)@\d+\.\d+\.\d+/g)].length;
    if (decls === 0) publishedGaps.push(`${where} holds no pi declaration — an empty region only hides prose from the scan`);
    const lines = r.body.split('\n').length;
    if (lines > PUBLISHED_REGION_MAX_LINES) publishedGaps.push(`${where} spans ${lines} lines (max ${PUBLISHED_REGION_MAX_LINES}) — mark the table, example or sentence, not the section around it`);
  }
}
if (publishedRegionCount > 0 && sourceRangeDecls < 2) publishedGaps.push(`only ${sourceRangeDecls} range declaration(s) remain outside published-scope regions — the checkout's own floor must still be declared where this gate reads it`);
assert.deepEqual(publishedGaps, [],
  `[QK:PI-FLOOR-PUBLISHED-SCOPE] a published-scope region in a baseline doc names a published package and the SDK its frozen manifest ships (PUBLISHED_ARTIFACT, independent of this checkout's version and closure), holds at least one declaration, stays narrow, and leaves the checkout's floor declared outside it`);

// Guard the guard: if the patterns ever stop matching, the loops above pass
// vacuously and the docs fall back OUT of the gate without a word.
assert.ok(rangeDecls >= 5, `expected at least 5 pi range declarations across the baseline docs, found ${rangeDecls} — the doc scan matched (almost) nothing and would pass vacuously`);
assert.ok(exactDecls >= 1, `expected at least 1 exact pi install pin in the baseline docs, found ${exactDecls}`);

console.log(`[check-dep-versions] ok — pi ${piAi} is coherent across the durable pin's SDK set, package.json (exact production dependencies, no dev/peer duplicate), run.sh (install pins), and ${BASELINE_DOCS.length} baseline docs (${rangeDecls} range + ${exactDecls} exact + ${PROSE_DECLS.length} prose declarations; ${publishedRegionCount} published-scope region(s))`);
EOF
  )
}

check_node_floor_coherence() {
  # #51 gate 3. The Node floor is declared across SIX contract surfaces
  # (package.json engines, run.sh setup preflight, meta-bridge install + doctor,
  # docs/setup-clean-host.md, mcp/entwurf-bridge/start.sh) plus the CI runner's
  # node-version, and TWO of those are live judgment logic (the installer `die`,
  # the doctor ok/bad branch), not prose. Before this gate they were bound to
  # nothing: the contract said one thing, CI exercised another, and the docs
  # advertised a dual "recommended / minimum" floor that no consumer image ever
  # ran. That is the same shape as check-dep-versions' regression — the
  # assertion was removed and the declaration survived, advertising a coverage
  # that had stopped existing.
  #
  # package.json engines.node is the SSOT; every other spelling is DERIVED and
  # compared against it. There must be exactly ONE number to move.
  (cd "$REPO_DIR" && node --input-type=module <<'EOF'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const declared = pkg.engines?.node;
// The derived sites below compare MAJORS only (`-lt 24`, `>= 24`). A SSOT of
// `>=24.3.0` would therefore be unenforceable: installer and doctor would bless
// 24.0 while the contract demanded 24.3, and this gate would print green. The
// supported axis is a MAJOR lane, so pin the SSOT to a `.0.0` floor and reject
// anything finer rather than silently under-enforcing it. (Raising this to a
// minor floor means implementing a full semver compare at every derived site.)
assert.match(String(declared), /^>=\d+\.0\.0$/,
  `package.json engines.node must be a major-lane floor ">=<major>.0.0" — the derived sites compare majors only and cannot enforce a finer floor (got ${declared ?? 'nothing'})`);
const MAJOR = Number(String(declared).slice(2).split('.')[0]);

// The gate itself must not run BELOW the axis it certifies: a coherence green
// printed by an unsupported runtime is exactly the "declared ≠ verified" split
// this gate exists to close.
const runner = Number(process.versions.node.split('.')[0]);
assert.ok(runner >= MAJOR,
  `this gate is running on Node ${process.versions.node}, below the floor it certifies (${declared}) — a green from an unsupported runtime proves nothing`);

// Every site that must agree with the SSOT. `min` is the guard-the-guard: if a
// pattern ever stops matching, the site has drifted out of the gate and we fail
// loud instead of passing vacuously on zero matches.
const SITES = [
  ['run.sh', /process\.versions\.node\.split\("\."\)\[0\]\) >= (\d+)/g, 1, 'setup preflight logic'],
  ['run.sh', /entwurf requires Node >= (\d+)/g, 1, 'setup preflight message'],
  ['scripts/meta-bridge-install.sh', /NODE_MAJOR" -lt (\d+)/g, 1, 'installer die condition'],
  ['scripts/meta-bridge-install.sh', /entwurf requires Node >= (\d+)/g, 1, 'installer die message'],
  ['scripts/meta-bridge-doctor.sh', /MJ:-0}" -ge (\d+)/g, 1, 'doctor judgment logic'],
  ['scripts/meta-bridge-doctor.sh', /need >= (\d+)/g, 1, 'doctor bad message'],
  // Anchored to the Node ROW, not to any `>=x.y.z` in the file. The loose pattern
  // matched the Claude Code floor row the moment that table grew one (2026-07-22) and
  // read its major as the Node major. A site rule has to name its own site.
  ['docs/setup-clean-host.md', /\| Node \| \*\*`>=(\d+)\.\d+\.\d+`\*\*/g, 1, 'clean-host pin matrix'],
  ['mcp/entwurf-bridge/start.sh', /Node >= (\d+) \(engines\.node/g, 1, 'bridge launcher header'],
  ['.github/workflows/ci.yml', /node-version: (\d+)/g, 2, 'CI runner node-version'],
];

let bound = 0;
for (const [file, re, min, label] of SITES) {
  const text = readFileSync(file, 'utf8');
  const hits = [...text.matchAll(re)];
  assert.ok(hits.length >= min,
    `${file}: ${label} — pattern matched ${hits.length} time(s), expected >= ${min}. The declaration left the gate; re-bind it instead of deleting the assertion.`);
  for (const [decl, major] of hits) {
    assert.equal(Number(major), MAJOR,
      `${file}: ${label} declares Node major ${major} in "${decl.trim()}", but engines.node is ${declared}`);
  }
  bound += hits.length;
}

// #141: the pi-durable carrier's emitter identity, the one place CI runs an EXACT Node. The check job
// runs the Node the pin records as the carrier's emitter (CI-BOUND), and its check:full floor step runs
// with ENTWURF_REQUIRE_EMITTER_NODE=1 (CI-REQUIRED), so that floor proves the emission under that
// identity; every other job floats the major so the newest release of the lane stays covered. Both are
// read from ACTIVE workflow lines only — the step's own `with:` / `env:` mapping, comments stripped —
// so commented-out text or the same key on another step can never stand in for them.
const EMITTER_BOUND_QK = '[QK:PI-DURABLE-EMITTER-NODE-CI-BOUND]';
const EMITTER_REQUIRED_QK = '[QK:PI-DURABLE-EMITTER-NODE-CI-REQUIRED]';
const emitterNode = JSON.parse(readFileSync('pi/pi-durable/overlay/upstream-pin.json', 'utf8')).carrier?.emitter?.node;
assert.match(String(emitterNode), /^v\d+\.\d+\.\d+$/,
  `${EMITTER_BOUND_QK} pi/pi-durable/overlay/upstream-pin.json carrier.emitter.node must be an exact vX.Y.Z (got ${emitterNode})`);
// jobs → steps → active lines. A full-line comment is dropped and a trailing ` # …` is cut; job heads are
// the two-space keys under `jobs:`, a step starts at its six-space `- ` item.
const ciJobs = new Map();
{
  let inJobs = false;
  let steps;
  for (const raw of readFileSync('.github/workflows/ci.yml', 'utf8').split('\n')) {
    const line = raw.replace(/\s+#.*$/, '');
    if (/^\s*#/.test(raw) || line.trim() === '') continue;
    if (/^\S/.test(line)) { inJobs = line === 'jobs:'; steps = undefined; continue; }
    if (!inJobs) continue;
    const head = /^  ([a-z][a-z0-9-]*):$/.exec(line);
    if (head) { steps = []; ciJobs.set(head[1], steps); continue; }
    if (steps === undefined) continue;
    if (/^      - /.test(line)) steps.push([`        ${line.slice(8)}`]);
    else if (steps.length > 0 && /^        /.test(line)) steps.at(-1).push(line);
  }
}
// A step's own value for `key` (`with:` / `env:` child at ten spaces), or a top-level step key at eight.
const stepKey = (step, key) => step.find((l) => l.startsWith(`        ${key}: `))?.slice(10 + key.length);
const stepChild = (step, block, key) => {
  const at = step.indexOf(`        ${block}:`);
  if (at === -1) return undefined;
  const children = [];
  for (const l of step.slice(at + 1)) { if (!l.startsWith('          ')) break; children.push(l); }
  return children.find((l) => l.startsWith(`          ${key}: `))?.slice(12 + key.length);
};
const setupNodes = (job) => (ciJobs.get(job) ?? []).filter((s) => /^actions\/setup-node@/.test(stepKey(s, 'uses') ?? ''));
const checkSetup = setupNodes('check');
assert.equal(checkSetup.length, 1,
  `${EMITTER_BOUND_QK} .github/workflows/ci.yml: the check job must have exactly one actions/setup-node step (found ${checkSetup.length})`);
const checkNode = stepChild(checkSetup[0], 'with', 'node-version');
assert.equal(`v${checkNode}`, emitterNode,
  `${EMITTER_BOUND_QK} .github/workflows/ci.yml: the check job's setup-node runs Node ${checkNode}, but the carrier's pinned emitter is ${emitterNode} — its floor would prove the emission under another identity`);
const floors = (ciJobs.get('check') ?? []).filter((s) => stepKey(s, 'run') === 'pnpm run check:full');
assert.equal(floors.length, 1,
  `${EMITTER_REQUIRED_QK} .github/workflows/ci.yml: the check job must run \`pnpm run check:full\` in exactly one step (found ${floors.length})`);
assert.equal(stepChild(floors[0], 'env', 'ENTWURF_REQUIRE_EMITTER_NODE'), '"1"',
  `${EMITTER_REQUIRED_QK} .github/workflows/ci.yml: the check job's check:full step does not set ENTWURF_REQUIRE_EMITTER_NODE: "1" in its own env, so an emitter-identity mismatch on that floor would be a skip, not red`);
for (const [job] of ciJobs) {
  if (job === 'check') continue;
  for (const s of setupNodes(job)) {
    const value = stepChild(s, 'with', 'node-version');
    assert.match(String(value), /^\d+$/,
      `${EMITTER_BOUND_QK} .github/workflows/ci.yml: job ${job} pins node-version ${value}; only the check job is exact, the others float the major`);
  }
}

// Sweep the tracked first-party contract TEXT surfaces, NOT just the files
// already registered above. The first cut of this gate swept only SITES' own
// files and therefore could not see a declaration in an UNREGISTERED file —
// which is precisely how `mcp/entwurf-bridge/start.sh` kept advertising the old
// floor while the gate printed green (review lane, 2026-07-21). A sweep scoped
// to what is already bound is not a safety net; it is a restatement.
// pnpm-lock.yaml is excluded on purpose: those engine ranges belong to third-
// party dependencies and are not this repo's supported axis.
// native/win32/package-lock.json (#78) is excluded for the same reason: a generated
// lock of the Windows addon's build-only dependency tree (node-gyp), never shipped.
// `--cached` ONLY — deliberately not `--others`. The corpus must be the
// candidate contract (what is tracked/staged), never the operator's working
// directory: an un-ignored scratch file would otherwise turn this gate RED on
// one host and green on another, which is the read-coupling this cut exists to
// remove (rule 11 — a gate may not READ operator state any more than WRITE it).
// A genuinely new source file enters `--cached` the moment it is staged, i.e.
// before the commit that would ship it. (Review lane, 2026-07-21.)
const tracked = execFileSync('git', ['ls-files', '--cached', '--', '*.sh', '*.json', '*.ts', '*.md', '*.yml', '*.yaml'], { encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && f !== 'pnpm-lock.yaml' && f !== 'native/win32/package-lock.json' && f !== 'CHANGELOG.md' && f !== 'NEXT.md');
assert.ok(tracked.length >= 20,
  `git ls-files returned ${tracked.length} first-party files — the sweep lost its corpus and would pass vacuously`);

// A floor declaration = the word node, then a comparison operator, then a
// two-digit major. Case-insensitive: the miss above was literally a capital N.
const FLOOR_DECL = /node[^0-9\n]{0,20}(?:>=|-lt|-ge|-gt)\s*(\d{2})/gi;
let swept = 0;
for (const file of tracked) {
  // `git ls-files --cached` still names an UNSTAGED deletion. That is a valid
  // release-surface migration before the commit workflow stages it, not an
  // unreadable candidate file. Skip ENOENT only; every other read failure crashes.
  let text;
  try { text = readFileSync(file, 'utf8'); }
  catch (error) {
    if (error?.code === 'ENOENT') continue;
    throw error;
  }
  for (const line of text.split('\n')) {
    if (line.includes('check_node_floor_coherence') || line.includes('FLOOR_DECL')) continue;
    for (const [decl, major] of line.matchAll(FLOOR_DECL)) {
      swept++;
      assert.equal(Number(major), MAJOR,
        `${file}: unregistered Node floor "${decl.trim()}" — expected major ${MAJOR}. Bind it in SITES or fix it.`);
    }
  }
}
assert.ok(swept >= 6,
  `sweep found only ${swept} node floor declarations across ${tracked.length} tracked files — the pattern rotted and would pass vacuously`);

// `bound` is the real declaration count; SITES.length is the number of RULES
// (the CI rule alone matches two node-version lines). Naming the rule count a
// declaration count would be this gate telling a small lie about its own reach.
console.log(`[check-node-floor-coherence] ok — Node >=${MAJOR} is coherent across engines.node, ${bound} bound declarations from ${SITES.length} site rules, and ${swept} declarations swept over ${tracked.length} tracked first-party contract text surfaces (single supported axis, no legacy lane); the pi-durable emitter ${emitterNode} is the CI check job's exact Node. Non-text carriers (e.g. a Dockerfile \`FROM node:*\`) are OUTSIDE this pattern and must be bound by their own gate.`);
EOF
  )
}

check_claude_floor_coherence() {
  # #51 policy A. The Claude Code floor is a THREE-PART version, unlike the Node
  # floor's major lane: the discriminator lives in the patch position (2.1.138 drops
  # `args`, 2.1.139 introduces the exec form, 2.1.217 is the version the exec form was proven on
  # in a live session). So it cannot borrow check-node-floor-coherence's major-only
  # comparison and needs its own binding.
  #
  # package.json `entwurf.claudeCodeFloor` is the SSOT. The installer and the doctor
  # DERIVE it at runtime through scripts/meta-bridge-claude-floor.sh, so they carry no
  # literal to drift — that shared file is itself part of the contract and is asserted
  # below. What remains are the human-facing declarations (the launcher's refusal
  # message and docs) plus every fake `claude` CLI stub the gates spawn: a stub
  # that reports a version BELOW the floor would make the doctor legitimately refuse
  # its own fixture, so those are bound too — as `>=`, not equality, since a stub may
  # honestly claim a newer version.
  (cd "$REPO_DIR" && node --input-type=module <<'EOF'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const declared = pkg.entwurf?.claudeCodeFloor;
assert.match(String(declared), /^>=\d+\.\d+\.\d+$/,
  `package.json entwurf.claudeCodeFloor must be a ">=X.Y.Z" spec (got ${declared ?? 'nothing'})`);
const FLOOR = String(declared).slice(2);
const cmp = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};

// The installer and doctor must DERIVE, never retype. If either grows a literal
// floor, the number stops being single and this gate has to say so.
const DERIVERS = ['scripts/meta-bridge-install.sh', 'scripts/meta-bridge-doctor.sh'];
for (const file of DERIVERS) {
  const text = readFileSync(file, 'utf8');
  assert.ok(text.includes('meta-bridge-claude-floor.sh'),
    `${file}: must source scripts/meta-bridge-claude-floor.sh — the floor is derived from package.json, never retyped`);
  assert.ok(text.includes('claude_floor_satisfied'),
    `${file}: sources the floor helper but never calls claude_floor_satisfied — a floor that is read and not enforced is decoration`);
  const stray = [...text.matchAll(/Claude Code >=\s*(\d+\.\d+\.\d+)/g)];
  for (const [decl, ver] of stray) {
    assert.equal(ver, FLOOR, `${file}: hardcodes "${decl.trim()}" but the SSOT floor is ${FLOOR}`);
  }
}

// Exact-equality declarations: prose and user-facing text that names the floor.
const SITES = [
  ['pi/meta-bridge/entwurf-meta-receive/scripts/hook-launch.sh', /Claude Code >= (\d+\.\d+\.\d+)/g, 1, 'launcher refusal message'],
  ['scripts/meta-bridge-claude-floor.sh', /THE FLOOR IS (\d+\.\d+\.\d+)/g, 1, 'floor helper rationale header'],
  ['docs/setup-clean-host.md', /`>=(\d+\.\d+\.\d+)`\*\* — the exec-form hook floor/g, 1, 'clean-host pin matrix'],
  ['docs/setup-clean-host.md', /supported floor `>=(\d+\.\d+\.\d+)`/g, 1, 'clean-host doctor description'],
  ['scripts/check-hook-launch-topology.ts', /\/(\d+)\\\.(\d+)\\\.(\d+)\//g, 1, 'topology gate floor assertion'],
];
let bound = 0;
for (const [file, re, min, label] of SITES) {
  const text = readFileSync(file, 'utf8');
  const hits = [...text.matchAll(re)];
  assert.ok(hits.length >= min,
    `${file}: ${label} — pattern matched ${hits.length} time(s), expected >= ${min}. The declaration left the gate; re-bind it instead of deleting the assertion.`);
  for (const hit of hits) {
    const ver = hit.length > 2 ? `${hit[1]}.${hit[2]}.${hit[3]}` : hit[1];
    assert.equal(ver, FLOOR, `${file}: ${label} declares ${ver} in "${hit[0].trim()}", but the SSOT floor is ${FLOOR}`);
  }
  bound += hits.length;
}

// Every fake `claude` CLI a gate spawns. These are not prose: the doctor reads them
// and judges the version, so a stub below the floor turns a healthy fixture RED for
// the wrong reason. Swept over tracked files rather than a registered list, because
// the miss this repo already paid for was a declaration in an UNREGISTERED file.
const tracked = execFileSync('git', ['ls-files', '--cached', '--', '*.sh', '*.ts'], { encoding: 'utf8' })
  .split('\n').filter(Boolean);
assert.ok(tracked.length >= 20, `git ls-files returned ${tracked.length} files — the sweep lost its corpus`);
const STUB = /echo\s+"(\d+\.\d+\.\d+) \(Claude Code\)"/g;
// `git ls-files --cached` still names an UNSTAGED deletion (same contract as the
// node-floor sweep): a valid release-surface migration before the commit workflow
// stages it. Skip ENOENT only; every other read failure crashes.
const readTracked = (file) => {
  try { return readFileSync(file, 'utf8'); }
  catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
};
let stubs = 0;
for (const file of tracked) {
  const text = readTracked(file);
  if (text === null) continue;
  for (const [decl, ver] of text.matchAll(STUB)) {
    stubs++;
    assert.ok(cmp(ver, FLOOR) >= 0,
      `${file}: fake claude CLI reports ${ver} in "${decl.trim()}", BELOW the floor ${FLOOR} — the doctor would refuse this fixture for the version, not for what the fixture is testing`);
  }
}
assert.ok(stubs >= 4,
  `sweep found only ${stubs} fake claude version stubs — the pattern rotted and would pass vacuously`);

// The sweep above can only judge stubs that ANSWER `--version`. A fake `claude` with
// no version arm at all is invisible to it — and that is not hypothetical: adding the
// installer's floor check turned three such stubs into silent installer deaths on the
// first full run (2026-07-22), caught by the smoke rather than by this gate. A gate
// that binds only the declarations that exist is the same "sweep what is already
// bound" mistake check-node-floor-coherence had to fix. So: if a file MINTS a fake
// claude, that stub must be able to say who it is.
const MINT = /(?:cat|tee)\s*>+\s*"?\$?\{?\w+\}?\/claude"?\s*<<-?\s*'?(\w+)'?/g;
let stubsMinted = 0;
for (const file of tracked) {
  const text = readTracked(file);
  if (text === null) continue;
  for (const m of text.matchAll(MINT)) {
    stubsMinted++;
    const body = text.slice(m.index + m[0].length);
    const end = body.search(new RegExp(`^\\s*${m[1]}\\s*$`, 'm'));
    const stub = end >= 0 ? body.slice(0, end) : body;
    assert.ok(stub.includes('--version'),
      `${file}: a fake \`claude\` stub is minted here with no \`--version\` arm. The installer and doctor read the version to enforce the floor, so this stub makes them die (or pass) for a reason that has nothing to do with what the fixture is testing.`);
  }
}
assert.ok(stubsMinted >= 4,
  `sweep found only ${stubsMinted} fake claude stub definitions — the mint pattern rotted and would pass vacuously`);

// PROSE SWEEP over the tracked contract text, not just SITES' own files. Binding only
// the declarations someone remembered to register is the "sweep what is already bound"
// restatement check-node-floor-coherence had to fix, and this gate shipped with the same
// shape: measured 2026-07-22, THREE floor declarations (DELIVERY.md x2, the clean-host
// upgrade note) sat outside SITES, so moving the floor would have left them advertising
// the old number while this gate printed green.
//
// Scope is deliberately narrow: only a COMPARISON (`>=`) next to the word Claude is a
// floor declaration. A bare "Claude Code 2.1.217 actual session" in VERIFY/BASELINE is an
// OBSERVATION — the version some evidence was taken at — and must not be rewritten when
// the floor moves. CHANGELOG.md and NEXT.md are excluded for the same reason
// check-node-floor-coherence excludes them: they are history, and history keeps the number
// it was written with.
const proseCorpus = execFileSync('git', ['ls-files', '--cached', '--', '*.sh', '*.json', '*.ts', '*.md', '*.yml', '*.yaml'], { encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && f !== 'pnpm-lock.yaml' && f !== 'CHANGELOG.md' && f !== 'NEXT.md');
assert.ok(proseCorpus.length >= 20,
  `git ls-files returned ${proseCorpus.length} first-party files — the prose sweep lost its corpus and would pass vacuously`);
const FLOOR_DECL = /[Cc]laude[^0-9\n]{0,24}>=\s*(\d+\.\d+\.\d+)/g;
let sweptProse = 0;
for (const file of proseCorpus) {
  // As above, an unstaged deletion remains in `git ls-files --cached` until the
  // commit workflow stages it. Skip only that ENOENT transition; do not hide any
  // other read failure.
  let text;
  try { text = readFileSync(file, 'utf8'); }
  catch (error) {
    if (error?.code === 'ENOENT') continue;
    throw error;
  }
  for (const line of text.split('\n')) {
    if (line.includes('check_claude_floor_coherence') || line.includes('FLOOR_DECL')) continue;
    for (const [decl, ver] of line.matchAll(FLOOR_DECL)) {
      sweptProse++;
      assert.equal(ver, FLOOR,
        `${file}: unregistered Claude Code floor declaration "${decl.trim()}" — the SSOT floor is ${FLOOR}. Bind it in SITES or fix it.`);
    }
  }
}
assert.ok(sweptProse >= 8,
  `prose sweep found only ${sweptProse} Claude floor declarations across ${proseCorpus.length} tracked files — the pattern rotted and would pass vacuously`);

console.log(`[check-claude-floor-coherence] ok — Claude Code >=${FLOOR} is coherent across package.json (SSOT), ${DERIVERS.length} runtime derivers that never retype it, ${bound} bound declarations from ${SITES.length} site rules, ${stubs} fake-CLI version declarations (>= floor, since a stub may honestly claim newer), ${stubsMinted} minted fake-claude stubs each able to answer --version, and ${sweptProse} floor declarations swept over ${proseCorpus.length} tracked contract text surfaces (observations without a comparison operator are OUT of scope; CHANGELOG/NEXT keep their history).`);
EOF
  )

  # The shared detector is called from a bare assignment under `set -euo pipefail`.
  # A failed or unparseable probe must therefore return success-with-empty so each
  # caller reaches its own explicit NOT CERTIFIED / install-refusal diagnosis instead
  # of dying at the assignment. The long-writer cell reproduces the old early-reader
  # SIGPIPE class with 128 KiB before the version line; the parser must consume it all.
  local probe_tmp
  probe_tmp="$(mktemp -d -t entwurf-claude-floor.XXXXXX)"
  cat > "$probe_tmp/claude" <<'SH'
#!/usr/bin/env bash
[ "${1:-}" = "--version" ] || exit 2
case "${FAKE_CLAUDE_VERSION_MODE:-ok}" in
  ok)          printf '%s\n' 'diagnostic prelude' '2.1.217 (Claude Code)' ;;
  unparseable) printf '%s\n' 'Claude Code version unknown' ;;
  nonzero)     printf '%s\n' '2.1.217 (failed probe)'; exit 7 ;;
  longwriter)  python3 - <<'PY'
import sys
sys.stdout.write("x" * (128 * 1024) + "\n2.1.217 (Claude Code)\n")
PY
    ;;
esac
SH
  chmod +x "$probe_tmp/claude"
  for mode in ok longwriter; do
    FAKE_CLAUDE_VERSION_MODE="$mode" PATH="$probe_tmp:$PATH" bash -c '
      set -euo pipefail
      source "$1"
      [ "$(claude_detected_version)" = 2.1.217 ]
    ' _ "$REPO_DIR/scripts/meta-bridge-claude-floor.sh"
  done
  for mode in unparseable nonzero; do
    FAKE_CLAUDE_VERSION_MODE="$mode" PATH="$probe_tmp:$PATH" bash -c '
      set -euo pipefail
      source "$1"
      [ -z "$(claude_detected_version)" ]
    ' _ "$REPO_DIR/scripts/meta-bridge-claude-floor.sh"
  done
  ok "[check-claude-floor-coherence] detector returns the intended value for normal, nonzero, unparseable, and 128-KiB long-writer probes"

  # Do not stop at helper behavior: prove both production callers reach THEIR OWN
  # diagnostic branches. Every writable/readable root is sandboxed; these probes stop
  # before an installer side effect and let the doctor finish its normal FAIL summary.
  local probe_home="$probe_tmp/home" install_out doctor_out
  mkdir -p "$probe_home" "$probe_tmp/xdg-data" "$probe_tmp/xdg-state" "$probe_tmp/xdg-cache" "$probe_tmp/agent"
  if install_out="$(env \
      HOME="$probe_home" XDG_DATA_HOME="$probe_tmp/xdg-data" XDG_STATE_HOME="$probe_tmp/xdg-state" XDG_CACHE_HOME="$probe_tmp/xdg-cache" \
      PI_CODING_AGENT_DIR="$probe_tmp/agent" CLAUDE_CONFIG_DIR="$probe_home/.claude" \
      FAKE_CLAUDE_VERSION_MODE=unparseable PATH="$probe_tmp:$PATH" \
      bash "$REPO_DIR/scripts/meta-bridge-install.sh" 2>&1)"; then
    echo "[check-claude-floor-coherence] FAIL: installer accepted an unparseable Claude version" >&2
    rm -rf "$probe_tmp"
    return 1
  fi
  case "$install_out" in
    *"meta-bridge-install: could not read a version from 'claude --version'"*) ;;
    *) echo "[check-claude-floor-coherence] FAIL: installer died before its own unidentifiable-version diagnosis: $install_out" >&2; rm -rf "$probe_tmp"; return 1 ;;
  esac
  ok "[check-claude-floor-coherence] installer reaches its own unidentifiable-version refusal branch"

  if doctor_out="$(env \
      HOME="$probe_home" XDG_DATA_HOME="$probe_tmp/xdg-data" XDG_STATE_HOME="$probe_tmp/xdg-state" XDG_CACHE_HOME="$probe_tmp/xdg-cache" \
      PI_CODING_AGENT_DIR="$probe_tmp/agent" CLAUDE_CONFIG_DIR="$probe_home/.claude" \
      FAKE_CLAUDE_VERSION_MODE=nonzero PATH="$probe_tmp:$PATH" \
      bash "$REPO_DIR/scripts/meta-bridge-doctor.sh" 2>&1)"; then
    echo "[check-claude-floor-coherence] FAIL: doctor certified a failed Claude version probe" >&2
    rm -rf "$probe_tmp"
    return 1
  fi
  case "$doctor_out" in
    *"could not read a version from 'claude --version' — NOT CERTIFIED"*"meta-bridge doctor: FAIL"*) ;;
    *) echo "[check-claude-floor-coherence] FAIL: doctor did not reach its own NOT CERTIFIED branch and final FAIL summary: $doctor_out" >&2; rm -rf "$probe_tmp"; return 1 ;;
  esac
  ok "[check-claude-floor-coherence] doctor reaches its own NOT CERTIFIED branch and final FAIL summary"
  rm -rf "$probe_tmp"
}

check_pi_import_surface() {
  # 0.11 Stage 0 (동결결정 9): the bridge may reference @earendil-works/pi-*
  # ONLY by the package root. ANY subpath (`/dist`, `/core`, `/src`, `/foo`, …)
  # reaches pi's private surface and silently breaks on pi internal reshuffles.
  # The check is intentionally SPECIFIER-shaped, not import-keyword-shaped: it
  # matches a quoted/backtick module specifier `@earendil-works/pi-*/…`, so one
  # pattern catches static `from`, dynamic `import()`, `require()`,
  # `export … from`, side-effect `import "…"`, and whitespace variants alike.
  # Root import `@earendil-works/pi-coding-agent` (no trailing slash) is allowed.
  # Scans the whole git WORK SURFACE (tracked + untracked-non-ignored), not a
  # hardcoded or index-only file list. The index-only corpus was the #62 measured
  # escape: a brand-new test file carrying a forbidden subpath was invisible to the
  # floor until it happened to be staged, so the gate went green on a candidate CI
  # then rejected. The denominator is re-proved every run against an EXTERNAL
  # throwaway git repo (never this worktree — the frozen candidate must not be
  # written to) holding one tracked-clean and one untracked-forbidden fixture.
  #
  # pi 0.80 EXCEPTION — exactly ONE allowlisted subpath:
  #   @earendil-works/pi-ai/compat
  # 0.80 moved the standalone root `getModels()` to the deprecated `/compat`
  # entrypoint. This repo's pi-extensions/** are loaded by pi's EXTENSION loader
  # (pi-coding-agent `core/extensions/loader.ts`), whose jiti alias map resolves
  # FOUR pi-ai specifiers for extensions — the bare root, `/compat`, `/oauth`, and
  # (since pi 0.81) `/providers/all`. Other `providers/*` subpaths are NOT in that
  # map: jiti prefix-matches the bare `@earendil-works/pi-ai` alias and appends
  # the remainder, producing the unresolvable `…/dist/compat.js/providers/
  # anthropic` (verified live: extension load crash — invisible to static
  # typecheck, which resolves against node_modules `exports`). So `/compat` is the
  # sanctioned extension entrypoint, and the ONLY allowlisted exception. It has TWO
  # consumers: lib/acp/models.ts (`getModels`, the old global model-catalog API) and
  # test/fresh-call-provider.contract.test.ts (`stream`, the loopback provider-conversion
  # contract — pi-ai 0.84's package ROOT exports no stream/streamAnthropic at all, and
  # root `lazyStream(model, setup)` only defers the same private import into `setup`,
  # so /compat is the only surface that can observe the real anthropic request body). The
  # allow-pattern is closing-quote-anchored (`@earendil-works/pi-ai/compat["'\`]`)
  # so it permits ONLY that exact specifier: `/compat-foo`, `/oauth`, every
  # `/providers/*`, and any deeper path stay FORBIDDEN (we use only `/compat`).
  # Do NOT widen this to a `providers/*` subpath — it typechecks but CANNOT
  # resolve under the extension loader.
  #
  # #130 CARRIER FENCE (replaces the #129 bootstrap exception, retired with the source runtime):
  # the pi-durable carrier (pi/pi-durable/carrier/*.js, emitted from Entwurf's owned source by
  # scripts/emit-pi-durable-carrier.ts) is the ONE place pi-coding-agent internals are reached,
  # and only through the reserved `entwurf-pi-dist:` scheme its resolver answers. The fence is
  # declared and asserted here, not inferred from the root-only scan staying quiet:
  #   - the scheme is quoted ONLY in carrier files and at its one definition
  #     (pi/pi-durable/carrier-relocation.mjs);
  #   - a carrier file names no pi-coding-agent specifier at all, and every bare specifier it does
  #     name is `node:*`, a declared sdk member (root or subpath) or a declared direct dependency
  #     (pi/pi-durable/overlay/upstream-pin.json `sdk`).
  # Proved on an external fixture repo below, like the work-surface denominator.
  # ONE corpus, TWO callers. The real scan and the denominator fixture must run the
  # SAME two lines, or the fixture would prove a command the gate does not use.
  pi_import_work_surface() {
    git ls-files -z --cached --others --exclude-standard -- '*.ts' '*.js' '*.mjs' '*.cjs'
  }
  pi_import_scan() {
    pi_import_work_surface \
      | xargs -0r grep -HnE "[\"'\`]@earendil-works/pi-(ai|coding-agent|tui)/" 2>/dev/null \
      | grep -vE "[\"'\`]@earendil-works/pi-ai/compat[\"'\`]" 2>/dev/null || true
  }
  # The carrier fence over the same work surface: prints one line per violation. $1 = the pin.
  pi_carrier_fence_scan() {
    pi_import_work_surface | node -e '
      const fs = require("node:fs");
      const pin = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
      const declared = new Set([...Object.keys(pin.sdk?.members ?? {}), ...Object.keys(pin.sdk?.direct ?? {})]);
      const files = fs.readFileSync(0, "utf8").split("\0").filter(Boolean);
      const carrier = (f) => /^pi\/pi-durable\/carrier\/[^/]+\.js$/.test(f);
      const scheme = /["\x27`]entwurf-pi-dist:/g;
      for (const f of files) {
        const text = fs.readFileSync(f, "utf8");
        const quoted = (text.match(scheme) ?? []).length;
        if (!carrier(f) && quoted > (f === "pi/pi-durable/carrier-relocation.mjs" ? 1 : 0)) {
          console.log(`${f}: quotes the reserved entwurf-pi-dist: scheme outside the carrier`);
        }
        if (!carrier(f)) continue;
        for (const m of text.matchAll(/^\s*(?:import|export|\})[^;]*?\bfrom\s*"([^"]+)";|^\s*import\s*"([^"]+)";/gm)) {
          const spec = m[1] ?? m[2];
          if (spec.startsWith("./") || spec.startsWith("entwurf-pi-dist:") || spec.startsWith("node:")) continue;
          const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
          if (name === "@earendil-works/pi-coding-agent" || !declared.has(name)) console.log(`${f}: imports ${spec}, outside the declared carrier set`);
        }
      }
    ' "$1"
  }

  local probe_dir probe_hits probe_fence hits fence
  probe_dir=$(mktemp -d "${TMPDIR:-/tmp}/entwurf-pi-import-denominator.XXXXXX")
  (
    cd "$probe_dir" || exit 1
    git -c init.defaultBranch=main init -q .
    printf '%s\n' 'import { getModels } from "@earendil-works/pi-ai/compat";' > tracked-allowed.ts
    git add tracked-allowed.ts
    printf '%s\n' 'import "@earendil-works/pi-ai/private-probe";' > untracked-forbidden.ts
    mkdir -p pi/pi-durable/carrier pi/pi-durable/overlay
    printf '%s\n' '{"sdk":{"members":{"@earendil-works/pi-ai":"1.0.4","@earendil-works/pi-durable":"1.0.4"},"direct":{"proper-lockfile":"4.1.2"}}}' \
      > pi/pi-durable/overlay/upstream-pin.json
    printf '%s\n' 'import { a } from "@earendil-works/pi-ai";' 'import { b } from "@earendil-works/pi-durable/tools";' \
      'import lock from "proper-lockfile";' 'import { c } from "entwurf-pi-dist:core/x.js";' 'import { d } from "./sibling.js";' \
      > pi/pi-durable/carrier/allowed.js
    printf '%s\n' 'import { e } from "@earendil-works/pi-coding-agent";' > pi/pi-durable/carrier/coding-agent.js
    printf '%s\n' 'import { f } from "left-pad";' > pi/pi-durable/carrier/undeclared.js
    printf '%s\n' 'import { g } from "entwurf-pi-dist:core/x.js";' > elsewhere.mjs
    git add pi/pi-durable elsewhere.mjs
  ) || { fail "[check-pi-import-surface] could not build the denominator fixture in $probe_dir"; rm -rf "$probe_dir"; return 1; }
  probe_hits=$(cd "$probe_dir" && pi_import_scan)
  probe_fence=$(cd "$probe_dir" && pi_carrier_fence_scan pi/pi-durable/overlay/upstream-pin.json)
  rm -rf "$probe_dir"
  # ONE assertion, ONE claim token: the manifest contract requires the signature to
  # occur exactly once in this file, so both fixture conditions are folded into a
  # single failure whose message still names which half broke.
  local saw_untracked_forbidden="no" saw_tracked_allowed="no"
  grep -qF 'untracked-forbidden.ts' <<<"$probe_hits" && saw_untracked_forbidden="yes"
  grep -qF 'tracked-allowed.ts' <<<"$probe_hits" && saw_tracked_allowed="yes"
  if [ "$saw_untracked_forbidden" != "yes" ] || [ "$saw_tracked_allowed" != "no" ]; then
    fail "[QK:PIIMPORT-WORK-SURFACE] the denominator fixture disagrees with the corpus — untracked-forbidden reached=$saw_untracked_forbidden (want yes: a brand-new forbidden import must not escape until it is staged), tracked-allowed flagged=$saw_tracked_allowed (want no: the /compat exception must survive)"
    return 1
  fi
  local fence_allowed="no" fence_coding_agent="no" fence_undeclared="no" fence_elsewhere="no"
  grep -qF 'carrier/allowed.js' <<<"$probe_fence" && fence_allowed="yes"
  grep -qF 'carrier/coding-agent.js' <<<"$probe_fence" && fence_coding_agent="yes"
  grep -qF 'carrier/undeclared.js' <<<"$probe_fence" && fence_undeclared="yes"
  grep -qF 'elsewhere.mjs' <<<"$probe_fence" && fence_elsewhere="yes"
  if [ "$fence_allowed" != "no" ] || [ "$fence_coding_agent" != "yes" ] || [ "$fence_undeclared" != "yes" ] || [ "$fence_elsewhere" != "yes" ]; then
    fail "[QK:PIIMPORT-CARRIER-FENCE] the #130 carrier fence is not exact — declared imports in a carrier file flagged=$fence_allowed (want no), a pi-coding-agent specifier in a carrier file reached=$fence_coding_agent (want yes), an undeclared package in a carrier file reached=$fence_undeclared (want yes), the reserved scheme outside the carrier reached=$fence_elsewhere (want yes)"
    return 1
  fi

  hits=$(cd "$REPO_DIR" && pi_import_scan)
  if [ -n "$hits" ]; then
    echo "[check-pi-import-surface] FAIL: pi private subpath reference(s) — import @earendil-works/pi-* by the package ROOT only:"
    echo "$hits"
    exit 1
  fi
  fence=$(cd "$REPO_DIR" && pi_carrier_fence_scan pi/pi-durable/overlay/upstream-pin.json)
  if [ -n "$fence" ]; then
    echo "[check-pi-import-surface] FAIL: the #130 pi-durable carrier fence is broken:"
    echo "$fence"
    exit 1
  fi
  ok "[check-pi-import-surface] pi references are root/compat-only across tracked + untracked-non-ignored ts/js, and the pi-durable carrier reaches pi-coding-agent only through its reserved scheme with declared bare imports; the untracked denominator and the carrier fence are proved on an external fixture repo"
}

check_env_namespace() {
  # 0.11 S3 cutover lock: after the env-namespace rename, NO tracked source may
  # carry the old pi-centric env/const prefixes (PI_SHELL_ACP*, PI_META*,
  # PI_TOOLS_BRIDGE*, PI_ENTWURF*). This deterministic guard keeps the cutover
  # from silently regressing — a single old prefix slipping back in fails loud.
  # KEEP pi-adapter env (PI_SESSION_ID, PI_AGENT_ID, PI_CODING_AGENT_DIR,
  # PI_SETTINGS_PATH, PI_EMACS_AGENT_SOCKET) is NOT in the forbidden set, so it
  # passes untouched. The forbidden pattern uses a [_] char-class for the
  # trailing underscore so THIS gate's own definition never self-matches; for
  # the same reason every prose mention above uses a `*`, not a trailing `_`.
  # Docs/CHANGELOG/NEXT keep historical mentions and are excluded.
  local hits
  hits=$(cd "$REPO_DIR" && git ls-files \
    | grep -vE '\.(md|org)$|(^|/)NEXT|(^|/)CHANGELOG|^docs/' \
    | xargs -r grep -HnE 'PI_SHELL_ACP[_]|PI_META[_]|PI_TOOLS_BRIDGE[_]|PI_ENTWURF[_]' 2>/dev/null || true)
  if [ -n "$hits" ]; then
    echo "[check-env-namespace] FAIL: old pi env/const prefix survived the S3 cutover — rename to ENTWURF_*/ENTWURF_ACP_*/ENTWURF_META_*/ENTWURF_BRIDGE_*:"
    echo "$hits"
    exit 1
  fi
  ok "[check-env-namespace] env namespace is entwurf-only (no old pi env/const prefix in tracked source)"
}

check_pi_runtime_version() {
  # 0.11 Stage 0 (동결결정 9, runtime half), re-scoped by #130. tsc catches a missing export at
  # dev time, but an environment can still resolve a pi other than the one this repo pins at
  # runtime. Since 0.32 the pi SDK is a production dependency set (the pi-durable carrier runs
  # against it), so the runtime this checkout's tests, bridge and carrier import IS that set, and
  # the question is no longer "inside a range" but "exactly the pinned generation, edge by edge".
  # It is answered by the ONE native-set verifier the launcher, setup and the fresh preflight use
  # (pi-extensions/lib/pi-durable-runtime.ts): every declared member and direct dependency resolves
  # from the carrier, and every member's own member edge, at exactly the pinned version. A stale
  # development node_modules (an older pi left behind a bump) is a named sdk-absent/sdk-mismatch.
  #
  # What this deliberately does NOT answer: the ordinary Pi HOST on PATH. That is a separate
  # subject with its own range (`pi_supported_range`, enforced by setup and install-user-scope on a
  # real `pi --version`), and a green here says nothing about it.
  local out rc=0
  out=$(cd "$REPO_DIR" && run_ts pi-extensions/lib/pi-durable-runtime.ts resolve 2>&1) || rc=$?
  if [ "$rc" -ne 0 ]; then
    fail "[check-pi-runtime-version] the pinned pi SDK set is not what this checkout resolves: ${out##*$'\n'}"
    return 1
  fi
  echo "[check-pi-runtime-version] ok — this checkout resolves exactly the pinned pi SDK set (native set; the PATH host is setup's subject)"
}

check_install_preflight() {
  # 0.12 relocation guard (2026-06-23): `install` MUST fail loud on a repo whose
  # node_modules is missing (fresh clone, no pnpm install) or path-stale (a dir
  # move/rename broke the pnpm symlink store) — and it must fail BEFORE writing
  # settings.json, so the breakage is not a silent-red that only surfaces minutes
  # later as a dead MCP bridge (entwurf-bridge ✘ Failed to connect) + a
  # check-entwurf-v2-surface ERR_MODULE_NOT_FOUND. The preflight follows each
  # dep's symlink to its real package.json (immune to per-package "exports" maps
  # that forbid a bare-root or ./package.json import), which a bare
  # `test -d node_modules` cannot do for a dir-move. REPO_DIR is the dir holding
  # run.sh (line 16), so the negative cases copy run.sh into a temp dir to point
  # REPO_DIR at a deliberately-broken tree.
  local rc out proj fake dep

  # positive — the live repo passes the REAL preflight. Calling it directly keeps
  # preflight_dep_integrity the single source of truth for the probe set (no
  # second hardcoded list to drift). Subshell so its exit-on-fail can't kill us.
  if ! ( preflight_dep_integrity ) >/dev/null 2>&1; then
    fail "[check-install-preflight] live repo fails preflight_dep_integrity — run 'pnpm install' (gate cannot validate against a broken repo)"
    exit 1
  fi
  ok "[check-install-preflight] live repo passes preflight (all runtime hard deps resolve)"

  # negative 1 — missing node_modules (fresh clone)
  fake=$(mktemp -d); proj=$(mktemp -d)
  cp "$REPO_DIR/run.sh" "$fake/run.sh"
  rc=0; out=$("$fake/run.sh" install "$proj" 2>&1) || rc=$?
  if [ "$rc" -eq 0 ]; then
    fail "[check-install-preflight] missing node_modules did NOT fail install"; rm -rf "$fake" "$proj"; exit 1
  fi
  if [ -f "$proj/.pi/settings.json" ]; then
    fail "[check-install-preflight] install wrote settings.json with missing deps (SILENT-RED)"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  if ! printf '%s' "$out" | grep -q "repo dependency integrity check failed"; then
    fail "[check-install-preflight] missing node_modules failed for the WRONG reason:"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  rm -rf "$fake" "$proj"
  ok "[check-install-preflight] missing node_modules → fails before writing settings"

  # negative 2 — representative dangling symlink (dir move): node_modules/ EXISTS
  # (a bare `test -d` would pass) with the other runtime deps symlinked live, but a
  # representative dep (@anthropic-ai/sdk) dangles. Asserts the dir-move blind spot
  # is closed AND that the failure names the broken dep. Uses a BUNDLED runtime dep
  # because the @earendil-works SDK set is not part of the install preflight probe
  # set (the carrier verifier owns its integrity).
  fake=$(mktemp -d); proj=$(mktemp -d)
  cp "$REPO_DIR/run.sh" "$fake/run.sh"
  mkdir -p "$fake/node_modules/@modelcontextprotocol" "$fake/node_modules/@agentclientprotocol" "$fake/node_modules/@anthropic-ai"
  ln -s "$REPO_DIR/node_modules/@modelcontextprotocol/sdk" "$fake/node_modules/@modelcontextprotocol/sdk"
  ln -s "$REPO_DIR/node_modules/@agentclientprotocol/sdk" "$fake/node_modules/@agentclientprotocol/sdk"
  ln -s "$REPO_DIR/node_modules/@agentclientprotocol/claude-agent-acp" "$fake/node_modules/@agentclientprotocol/claude-agent-acp"
  ln -s "$REPO_DIR/node_modules/zod" "$fake/node_modules/zod"
  ln -s /nonexistent/pnpm-store/anthropic-sdk "$fake/node_modules/@anthropic-ai/sdk"
  rc=0; out=$("$fake/run.sh" install "$proj" 2>&1) || rc=$?
  if [ "$rc" -eq 0 ]; then
    fail "[check-install-preflight] dangling dep symlink did NOT fail install (test -d blind spot)"; rm -rf "$fake" "$proj"; exit 1
  fi
  if [ -f "$proj/.pi/settings.json" ]; then
    fail "[check-install-preflight] install wrote settings.json with a dangling dep (SILENT-RED)"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  if ! printf '%s' "$out" | grep -q "repo dependency integrity check failed"; then
    fail "[check-install-preflight] dangling symlink failed for the WRONG reason:"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  if ! printf '%s' "$out" | grep -q "@anthropic-ai/sdk"; then
    fail "[check-install-preflight] dangling case did not name the broken dep (@anthropic-ai/sdk):"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  rm -rf "$fake" "$proj"
  ok "[check-install-preflight] representative dangling symlink (test -d blind spot) → fails before writing settings, names the dep"

  # negative 3 — corrupt project provider shape. install_local_package now has a
  # two-step writer (packages[] SSOT, then entwurfProvider.mcpServers), so a
  # malformed provider MUST fail before the packages[] step writes anything.
  fake=$(mktemp -d); proj=$(mktemp -d)
  mkdir -p "$proj/.pi" "$fake/home"
  printf '{"entwurfProvider": []}\n' > "$proj/.pi/settings.json"
  local before after
  before=$(sha256sum "$proj/.pi/settings.json" | cut -d' ' -f1)
  rc=0; out=$(HOME="$fake/home" PI_CODING_AGENT_DIR="$fake/home/.pi/agent" "$REPO_DIR/run.sh" install "$proj" 2>&1) || rc=$?
  after=$(sha256sum "$proj/.pi/settings.json" | cut -d' ' -f1)
  if [ "$rc" -eq 0 ]; then
    fail "[check-install-preflight] corrupt entwurfProvider did NOT fail install"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  if [ "$before" != "$after" ]; then
    fail "[check-install-preflight] corrupt entwurfProvider was partially rewritten (packages[] leak)"; echo "$out"; cat "$proj/.pi/settings.json"; rm -rf "$fake" "$proj"; exit 1
  fi
  if ! printf '%s' "$out" | grep -q "entwurfProvider is not an object"; then
    fail "[check-install-preflight] corrupt entwurfProvider failed for the WRONG reason:"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  if [ -f "$fake/home/.pi/agent/settings.json" ]; then
    fail "[check-install-preflight] corrupt project provider still wrote user-scope settings"; cat "$fake/home/.pi/agent/settings.json"; rm -rf "$fake" "$proj"; exit 1
  fi
  rm -rf "$fake" "$proj"
  ok "[check-install-preflight] corrupt project entwurfProvider → fails before any project/user settings write"

  # negative 4 — corrupt project mcpServers shape, same no-partial-write contract.
  fake=$(mktemp -d); proj=$(mktemp -d)
  mkdir -p "$proj/.pi" "$fake/home"
  printf '{"entwurfProvider": {"mcpServers": []}}\n' > "$proj/.pi/settings.json"
  before=$(sha256sum "$proj/.pi/settings.json" | cut -d' ' -f1)
  rc=0; out=$(HOME="$fake/home" PI_CODING_AGENT_DIR="$fake/home/.pi/agent" "$REPO_DIR/run.sh" install "$proj" 2>&1) || rc=$?
  after=$(sha256sum "$proj/.pi/settings.json" | cut -d' ' -f1)
  if [ "$rc" -eq 0 ]; then
    fail "[check-install-preflight] corrupt entwurfProvider.mcpServers did NOT fail install"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  if [ "$before" != "$after" ]; then
    fail "[check-install-preflight] corrupt mcpServers was partially rewritten (packages[] leak)"; echo "$out"; cat "$proj/.pi/settings.json"; rm -rf "$fake" "$proj"; exit 1
  fi
  if ! printf '%s' "$out" | grep -q "entwurfProvider.mcpServers is not an object"; then
    fail "[check-install-preflight] corrupt mcpServers failed for the WRONG reason:"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  rm -rf "$fake" "$proj"
  ok "[check-install-preflight] corrupt project entwurfProvider.mcpServers → fails before any project settings write"

  # negative 5 — corrupt user-scope packages shape. Since install writes project
  # settings before user registration, this preflight must catch the user file up
  # front so a bad ~/.pi/agent/settings.json cannot leave the project half-wired.
  fake=$(mktemp -d); proj=$(mktemp -d)
  mkdir -p "$fake/home/.pi/agent"
  printf '{"packages": {"broken": true}}\n' > "$fake/home/.pi/agent/settings.json"
  rc=0; out=$(HOME="$fake/home" PI_CODING_AGENT_DIR="$fake/home/.pi/agent" "$REPO_DIR/run.sh" install "$proj" 2>&1) || rc=$?
  if [ "$rc" -eq 0 ]; then
    fail "[check-install-preflight] corrupt user packages did NOT fail install"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  if [ -f "$proj/.pi/settings.json" ]; then
    fail "[check-install-preflight] corrupt user packages still wrote project settings (partial install)"; echo "$out"; cat "$proj/.pi/settings.json"; rm -rf "$fake" "$proj"; exit 1
  fi
  if ! printf '%s' "$out" | grep -q "user settings packages is not a JSON array"; then
    fail "[check-install-preflight] corrupt user packages failed for the WRONG reason:"; echo "$out"; rm -rf "$fake" "$proj"; exit 1
  fi
  rm -rf "$fake" "$proj"
  ok "[check-install-preflight] corrupt user-scope packages → fails before project settings write"

  # negative 6 — remove has the same two-step write risk (packages[] remove,
  # then provider cleanup). A corrupt provider must fail before packages[] is
  # altered, otherwise uninstall becomes a partial destructive write.
  proj=$(mktemp -d)
  mkdir -p "$proj/.pi"
  printf '{"entwurfProvider": [], "packages": ["%s"]}\n' "$REPO_DIR" > "$proj/.pi/settings.json"
  before=$(sha256sum "$proj/.pi/settings.json" | cut -d' ' -f1)
  rc=0; out=$("$REPO_DIR/run.sh" remove "$proj" 2>&1) || rc=$?
  after=$(sha256sum "$proj/.pi/settings.json" | cut -d' ' -f1)
  if [ "$rc" -eq 0 ]; then
    fail "[check-install-preflight] corrupt provider did NOT fail remove"; echo "$out"; rm -rf "$proj"; exit 1
  fi
  if [ "$before" != "$after" ]; then
    fail "[check-install-preflight] corrupt provider remove partially rewrote packages[]"; echo "$out"; cat "$proj/.pi/settings.json"; rm -rf "$proj"; exit 1
  fi
  rm -rf "$proj"
  ok "[check-install-preflight] remove with corrupt provider → fails before packages[] removal"
}

check_pi_preflight() {
  # 0.11 Stage 0 (2): the controlled-launch trust decision. Proves frozen
  # decision 8 precedence (saved false > saved true > prefix > no-inputs >
  # fail-fast) and decision 7's separator-boundary prefix against pi's own
  # ProjectTrustStore in a temp agentDir. Deterministic, no network/backend.
  run_ts scripts/check-pi-preflight.ts
}



check_auth_boundary() {
  # Auth-boundary guard (re-introduced for the ACP plugin on v2, retargeted off
  # the deleted 0.11.0 index.ts/acp-bridge.ts onto the new provider entry). This
  # is the code-level pair of AGENTS §Operating boundaries (trust invariants):
  # entwurf is a no-auth ACP plugin at the pi provider layer — it does NOT
  # provide, resell, or bypass any backend credentials.
  #
  # pi.registerProvider requires an apiKey when defining custom models, but the
  # plugin consumes none: backend auth belongs to the operator's own Claude CLI
  # child process. The registration MUST therefore use the lowercase+hyphen
  # no-auth sentinel, NOT a bare ALL-CAPS legacy-ENV reference (e.g.
  # "ANTHROPIC_API_KEY") which trips pi's legacy-env deprecation AND falsely
  # presents the plugin as API-key dependent.
  #
  # Scope: the new provider entry + its lib/acp/* modules. The regex matches only
  # an `apiKey:` field assigned a quoted ALL-CAPS env name, so explanatory
  # comments and the no-auth sentinel identifier pass.
  section "auth boundary (ACP plugin no-auth sentinel)"
  (cd "$REPO_DIR" && node --input-type=module <<'EOF'
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
const files = ['pi-extensions/acp-provider.ts'];
for (const f of readdirSync('pi-extensions/lib/acp')) {
  if (f.endsWith('.ts')) files.push(`pi-extensions/lib/acp/${f}`);
}
const offenders = [];
let sentinelSeen = false;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const re = /apiKey:\s*"([A-Z][A-Z0-9_]*)"/g;
  let m;
  while ((m = re.exec(src)) !== null) offenders.push(`${f}: apiKey: "${m[1]}"`);
  if (src.includes('entwurf-no-auth')) sentinelSeen = true;
}
assert.equal(offenders.length, 0,
  `ACP provider apiKey must be a no-auth sentinel, not a legacy-ENV reference. Offenders:\n  ${offenders.join('\n  ')}`);
assert.ok(sentinelSeen,
  'no-auth sentinel literal "entwurf-no-auth" not found in the ACP provider surface — auth boundary unverified');
console.log(`[check-auth-boundary] ok — no legacy-ENV apiKey literal across ${files.length} ACP provider file(s); no-auth sentinel present`);
EOF
  )
}

check_acp_provider_surface() {
  # Deterministic gate for the ACP provider registration surface. Loads the REAL
  # provider lib modules AND compiles + drives the REAL entry against a fake pi,
  # asserting: one surface name, the no-auth sentinel shape, full
  # ProviderModelConfig rows on the curated Claude anchor, the exact supported
  # set — Claude three + agy three, no Cortex [QK:ACP-PROVIDER-CLAUDE-ONLY] — and that streamSimple is the real
  # streamShellAcp backend (checked BY NAME, never invoked — invoking spawns an
  # ACP child). Pure, no pi runtime, no API.
  section "ACP provider surface (registration + exact curated model set)"
  run_ts scripts/check-acp-provider-surface.ts
}

check_acp_sdk_surface() {
  # Transition shim (issue #62 Phase 3): the gate NAME is preserved while the S2a
  # ACP SDK dependency-surface contracts live in the vitest lane. Same layers as
  # the retired scripts gate — exact dep pins, pnpm-lock peer-resolution lock,
  # runtime resolver probes (anthropic peer / shared wire SDK / MCP peer edge),
  # wire-SDK value-export surface, and the forbidden anthropic-import sweep. The
  # per-layer mapping table is in the test file's header.
  section "ACP SDK surface (S2a dep pin + peer-resolution + no-client-use)"
  run_vitest test/acp-sdk-surface.contract.test.ts
}

check_remote_pair_installed_audit() {
  # #107 rail 3. The deterministic counterpart of `check-remote-pair-installed`: that gate needs a
  # caller-supplied tarball, so it cannot run in the floor or carry mutants, and its
  # checkout-invisibility verdict rests on one acceptance primitive
  # (scripts/lib/remote-pair-installed-audit.ts). This proves that primitive on tiny synthetic
  # logs and files. `test/**` is not discovered by check-tests-beside-behavior, so it needs this
  # public coordinate. Zero network, zero child process.
  section "remote-pair installed-closure audit (synthetic logs)"
  run_vitest test/remote-pair-installed-audit.test.ts
}

check_pi_queue_oracle() {
  # #120 P2. The PUBLIC execution coordinate for `test/pi-queue.oracle.test.ts`, and the reason it
  # needs one: the discovery door below selects `pi-extensions/**/*.test.ts` and
  # `plugins/herdr/**/*.test.mjs` and deliberately NOT `test/**`, so a file under `test/` that
  # nothing names is green only when somebody runs `pnpm test` by hand. This oracle backs every
  # sentence the receipt and DELIVERY.md make about `queued-steer` / `queued-follow-up`, which is
  # exactly the kind of claim that must not rest on a manual run.
  #
  # It is a Vitest file, not a new hand-built gate: the subject is the INSTALLED
  # @earendil-works/pi-agent-core (exact dev pin), driven with a fake stream function. Zero model,
  # zero network, zero child process.
  section "pi receiver queue oracle (installed pi-agent-core, no model)"
  run_vitest test/pi-queue.oracle.test.ts
}

check_tests_beside_behavior() {
  # The DISCOVERY door (issue #119 V2). A `.test.ts` beside a pi extension or a
  # `.test.mjs` beside the herdr or openclaw plugin is run by public `pnpm check` without
  # anyone adding its filename anywhere. That is the whole contract: the other two
  # vitest shims list their files, and a door that also listed files would shut
  # again the first time someone forgot.
  #
  # The globs are EXPANDED here, not handed to vitest as positional filters. The first
  # cut passed `pi-extensions plugins/herdr` as positionals, and vitest reads a positional
  # as a path SUBSTRING — so `test/pi-extensions-probe.test.ts` was selected too, which is
  # the opposite of the two-locations contract this gate exists to hold (measured: that file
  # ran as "Test Files 1 passed"). Expanding first keeps the selected set exactly the two
  # globs while the shim still contains no filename: it computes them every run.
  #
  # Keeping these globs out of the other two shims stays deliberate — those are mutant gate
  # argv (mux-fresh-call carries 56), and widening their include would rerun unrelated tests
  # once per mutant.
  #
  # An empty expansion RETURNS rather than calling vitest with no arguments, because a
  # vitest run with no filter runs the whole include — that is, all of test/**. The honest
  # steady state is "the door is open and unused", and it must not be spelled as a run.
  section "tests beside behavior (discovery, not a filename list)"
  local cfg="$REPO_DIR/vitest.config.ts" glob
  for glob in 'pi-extensions/**/*.test.ts' 'plugins/herdr/**/*.test.mjs' 'plugins/openclaw/**/*.test.mjs'; do
    if ! grep -qF "\"$glob\"" "$cfg"; then
      fail "[check-tests-beside-behavior] vitest.config.ts no longer includes $glob — the discovery door is shut, and an expansion that found nothing would still pass"
      return 1
    fi
  done

  # #120 P2 — THE OTHER HALF OF THE SAME CONTRACT: what this door deliberately does NOT open.
  # `test/**` is excluded on purpose (see the positional-substring measurement above), so a vitest
  # file under `test/` is reached by public `pnpm check` ONLY if some run.sh verb names it AND that
  # verb is in the `check:vitest` chain. Measured: a queue-oracle file under test/ landed green under
  # a manual `pnpm test` while the floor never ran it at all. A claim proven only when somebody
  # remembers to run it by hand is not on the floor, so the reachability is asserted rather than
  # assumed — every file, every time, with no filename list living here either.
  #
  # AND NO PATH IS SPELLED IN THIS FUNCTION. Measured: naming the oracle's path in the comment above
  # made the scan match its OWN comment — this verb is in the chain, so every file appeared reachable
  # and the regression mutant survived. A checker that can satisfy itself is not a checker.
  local chain tf verb
  chain="$(cd "$REPO_DIR" && node -e 'process.stdout.write(require("./package.json").scripts["check:vitest"] ?? "")')"
  while IFS= read -r tf; do
    [ -n "$tf" ] || continue
    # The enclosing `check_xxx()` is the coordinate; `check:vitest` must call its `check-xxx` form.
    # ONE failure message, because the claim token may appear exactly once in a gate source — and
    # the two ways this can break ("nothing names it" / "what names it is never called") are the
    # same defect seen from two sides: the file is not on the floor.
      # THE COORDINATE IS AN EXECUTABLE LINE, NOT A MENTION. Measured: when this scan accepted any
    # line inside an enclosing function that contained the path, deleting the `run_vitest` call
    # itself left the function's own COMMENT matching — the file stopped being run and the checker
    # stayed green. So only `run_vitest <path>` counts, and the two seams are separated: does
    # something execute it, and is that something on the floor.
    verb="$(awk -v needle="$tf" -v chain="$chain" '
      /^check_[a-z0-9_]+\(\) \{/ { fn = $1; sub(/\(\).*/, "", fn); gsub(/_/, "-", fn) }
      $1 == "run_vitest" && fn != "" { for (i = 2; i <= NF; i++) if ($i == needle) { print fn; found = 1; exit } }
      END { if (!found) print "" }' "$REPO_DIR/run.sh")"
    if [ -z "$verb" ]; then
      fail "[QK:VITEST-TEST-DIR-HAS-COORDINATE] $tf is under test/, which the discovery door deliberately excludes, and no run.sh verb EXECUTES it — a mention in a comment is not a coordinate, so nothing runs this file at all"
      return 1
    fi
    if ! printf '%s' "$chain" | grep -qF "$verb"; then
      fail "[QK:VITEST-TEST-DIR-ON-THE-FLOOR] $tf is executed by run.sh verb '$verb', which check:vitest does not call — the file has a coordinate nobody walks, so it is green only when somebody remembers to run pnpm test by hand"
      return 1
    fi
  done < <(cd "$REPO_DIR" && find test -type f -name '*.test.ts' -print | LC_ALL=C sort)

  local -a selected=()
  local f
  while IFS= read -r f; do
    [ -n "$f" ] && selected+=("$f")
  done < <(cd "$REPO_DIR" && {
    find pi-extensions -name node_modules -prune -o -type f -name '*.test.ts' -print
    find plugins/herdr -name node_modules -prune -o -type f -name '*.test.mjs' -print
    find plugins/openclaw -name node_modules -prune -o -type f -name '*.test.mjs' -print
  } 2>/dev/null | LC_ALL=C sort)

  # Independent of HOW the expansion was produced: every selected path must be under one of
  # the declared locations, and none may come from test/. The second clause is the one
  # that names the defect above, so it is asserted rather than left implied by the first.
  for f in "${selected[@]}"; do
    case "$f" in
      test/*)
        fail "[check-tests-beside-behavior] selected $f — this gate covers the behavior-adjacent locations, never test/**"
        return 1
        ;;
      pi-extensions/*.test.ts | plugins/herdr/*.test.mjs | plugins/openclaw/*.test.mjs) ;;
      *)
        fail "[check-tests-beside-behavior] selected $f, which matches neither declared glob"
        return 1
        ;;
    esac
  done

  if [ "${#selected[@]}" -eq 0 ]; then
    echo "  the door is open and unused — 0 tests beside behavior at this HEAD"
    return 0
  fi
  echo "  selected ${#selected[@]}: ${selected[*]}"
  run_vitest "${selected[@]}"
}

check_acp_overlay() {
  # Deterministic gate for the S2b Claude config overlay materializer. Drives
  # ensureClaudeConfigOverlay against injected temp realDir/overlayDir (no
  # operator ~/.claude touched) and asserts: settings.json hooks:{} +
  # defaultMode bypassPermissions (unattended turns never prompt) + autoMemory off; whitelisted entries symlinked;
  # projects/sessions overlay-private real dirs (NOT symlinks); operator
  # personal config (CLAUDE.md/settings.local.json/plugins/agents) never leaks;
  # stale symlinks cleaned; binary-owned files preserved; CLAUDE_CONFIG_DIR
  # launch-env planted; idempotent. Pure, no live model.
  section "ACP overlay (S2b claude-config-overlay)"
  run_ts scripts/check-acp-overlay.ts
}

check_acp_tool_surface() {
  # Deterministic gate for the S2b Claude tool surface + exclude-tools
  # truthfulness preflight. Matrix over assertExcludeToolsHonored (claude
  # narrows via tools / native always-exposes / extension-tool exclusion is
  # honest) + buildClaudeSessionMeta shape lock (tools/allow/disallowed/
  # extraArgs/plugins) + the S2b billing-carrier guard (no _meta.systemPrompt
  # unless a caller supplies one). Pure preflight — NOT a backend wire read.
  section "ACP tool surface (S2b exclude-tools preflight + session meta)"
  run_ts scripts/check-acp-tool-surface.ts
}

check_acp_event_mapper() {
  # Deterministic gate for the S2c ACP→pi event mapper + context conversion.
  # Feeds synthetic ACP session_notification updates through the mapper and
  # asserts the pi AssistantMessageEvent sequence, including the hard boundary:
  # tool_call / tool_call_update render as TEXT NOTICES, never structured
  # toolcall_* (the ACP child already executed the tool). Also locks the
  # context→ACP-prompt transcript passthrough (excludes systemPrompt/thinking,
  # single text block). Pure, no live backend.
  section "ACP event mapper (S2c notification→stream + context)"
  run_ts scripts/check-acp-event-mapper.ts
}

check_acp_usage_accounting() {
  # Deterministic gate for the ACP USAGE ACCOUNTING contract (#93). A long-lived
  # Claude ACP session's dashboard read 10-18x high on three live ledgers,
  # because the per-turn token partition was dropped at the type boundary while
  # the backend's RUNNING SESSION TOTAL was assigned to a per-turn cost field pi
  # then summed. Drives streamAcpTurn against a fake ACP child + connection whose
  # turns are scripted (usage_update notification + PromptResponse.usage) for
  # five cells: the four-way token partition reaches the pi message; per-turn
  # costs are adjacent diffs of the running total and sum back to it across a
  # reused session; a turn with no cost notification attributes $0 and HOLDS the
  # baseline; a decreasing total rebaselines, attributes $0 and tells the
  # operator; totalTokens stays CONTEXT OCCUPANCY (asserted through pi's own
  # calculateContextTokens) and carries forward; and cortex — no measured
  # extractor — keeps its pre-#93 output untouched.
  section "ACP usage accounting (turn partition + adjacent-diff cost)"
  run_ts scripts/check-acp-usage-accounting.ts
}

check_acp_stop_reason() {
  # Deterministic gate for the ACP stop-reason contract. Drives every member of
  # the closed ACP terminal set (end_turn / max_tokens / max_turn_requests /
  # refusal / cancelled), plus an unrecognized reason and an ABSENT one, end to
  # end through streamAcpTurn against a fake connection — asserting the event
  # kind, the event reason, and the final message's stopReason / rawStopReason /
  # errorMessage together. Forbids the collapse-to-"stop" default that reported
  # refusals and exhausted turn budgets as finished answers. Also pins the
  # "pending" seed on the freshly created stream state.
  section "ACP stop reason (terminal set → pi verdict)"
  run_ts scripts/check-acp-stop-reason.ts
}

check_acp_prompt_lifecycle() {
  # Deterministic gate for the ACP prompt LIFECYCLE contract. A prompt has no
  # wall-clock cutoff: it ends when it resolves, when the operator aborts, or
  # when the child dies / its stdio ends. Drives streamAcpTurn against a fake
  # ACP child + connection for eight cells — a quiet in-flight turn is not
  # sealed and later completes on its ORIGINAL prompt; an abort sends ACP
  # session/cancel first (cancelled→aborted, no signal to a cooperating child);
  # a wedged agent is torn down after the bounded grace and still returns; a
  # mid-prompt child death reports exit status + stderr tail on BOTH the new and
  # the reuse path; a death BETWEEN turns is announced once by the next turn
  # while a teardown WE performed stays silent — plus pi's own
  # isRetryableAssistantError as
  # the oracle that our prompt-phase failure text is not a transient
  # (cold-replay) error.
  section "ACP prompt lifecycle (no wall clock; abort/child-death endings)"
  run_ts scripts/check-acp-prompt-lifecycle.ts
}

check_acp_launch_namespace() {
  # #72: the Claude ACP child must launch under a name entwurf OWNS. A janitor
  # installed on the host for ANOTHER harness selects the vendor process name
  # `claude-agent-acp` by argv substring and SIGTERMs it by age; entwurf retains
  # its child across turns, so its age is the session's. This gate holds the
  # name split, holds the launcher transparent (the vendor still answers
  # --version through it), and keeps an explicit operator override verbatim.
  section "ACP launch namespace (#72 — no vendor process name in our argv)"
  run_ts scripts/check-acp-launch-namespace.ts
}

check_acp_stream_hooks() {
  # Deterministic gate for the pi 0.84 streamSimple hook contract on the ACP rail
  # (#63; upstream pi-mono #7372 → doc-only #7576). before_provider_request
  # (onPayload) receives the EXACT ACP session/prompt wire params on new AND
  # reuse turns and its replacement becomes the wire — fail-closed: a non-null/
  # non-array-object violation, a changed bootstrapped sessionId, or an emptied
  # prompt array refuses the turn loudly with zero sends, a hook rejection fails
  # loud, and an abort raised while the hook is awaited wins before the wire
  # write on BOTH the new and the reuse path. after_provider_response (onResponse)
  # is an explicit local non-HTTP exemption: ACP has no truthful {status,
  # headers} and its terminal result arrives after the body was consumed, so the
  # gate pins ZERO invocations across success/error/abort turns.
  section "ACP streamSimple hooks (truthful onPayload; onResponse exemption)"
  run_ts scripts/check-acp-stream-hooks.ts
}

check_acp_prompt_builder() {
  # Deterministic gate for the S2d bootstrapPath-scoped ACP prompt builder (핀4).
  # Proves prompt SCOPE follows bootstrapPath: new=full transcript (history
  # carrier), reuse/resume/load=latest user delta (first user after last
  # assistant, SessionStart hook skipped, image marker kept, prior history
  # excluded so a reuse session is not re-injected its own history). Pure — it
  # touches no session store; the store and the reuse paths it feeds landed in
  # S2d-1b and carry their own gates (check-acp-session-store / -session-reuse).
  section "ACP prompt builder (S2d bootstrapPath prompt scope)"
  run_ts scripts/check-acp-prompt-builder.ts
}

check_acp_config() {
  # Deterministic gate for the S2g operator provider-config loader. Locks:
  # global+project merge (project overrides defined keys only; mcpServers merge
  # per-name with project win), defaults (strict-mcp-config on, [] sources,
  # baseline tools), fail-loud on invalid mcpServers/skillPlugins/
  # appendSystemPrompt:true/strictMcpConfig:false, nonempty skillPlugins auto-add
  # Skill+Skill(*), deterministic sorted mcp hash sensitive to command/env/url/
  # headers, and envelope enrich (PI_SESSION_ID/PI_AGENT_ID into entwurf-bridge
  # only, stale filtered, post-hash). Pure + temp-dir settings I/O, no child/spawn.
  section "ACP provider config (S2g operator mcpServers/skillPlugins/tools passthrough)"
  run_ts scripts/check-acp-config.ts
}

check_acp_session_store() {
  # Deterministic gate for the S2d-1b-1 session store / signature / bootstrap
  # decision. Locks: model-lock fail-loud throw in the pure decision, prefix-
  # compat (only a prefix history reuses; edited/compaction → new), carrier
  # drift → signature change → incompatible, and bootstrapPath ⟂ lifecyclePolicy
  # (turn-scoped/-p one-shot is ALWAYS new — no in-memory reuse, no persisted
  # resume/load in the first cut). Pure + temp-dir record I/O, no child/spawn.
  section "ACP session store (S2d-1b-1 signature/compat/bootstrap decision)"
  run_ts scripts/check-acp-session-store.ts
}

check_acp_backend_preflight() {
  # Deterministic gate for the S2c runtime tool-surface preflight. Calls
  # streamShellAcp with a context whose declared tools exclude a built-in the
  # Claude child still exposes (read) and asserts the turn fails fast into the
  # returned stream as an error event BEFORE any spawn — proving
  # assertExcludeToolsHonored is wired into the live provider path, not just the
  # pure gate. No backend launched (preflight throws first). Pure.
  section "ACP backend preflight (S2c runtime exclude-tools wiring)"
  run_ts scripts/check-acp-backend-preflight.ts
}

check_acp_session_reuse() {
  # Deterministic gate for S2d-1b-2b in-memory session reuse (backend.ts). Injects
  # a fake spawn/connection seam and CAPTURES each turn's prompt payload to prove
  # reuse is DELTA-ONLY: turn 2 carries the new nonce, never the turn-1 history,
  # with no second spawn/newSession. Also proves the mutable activePromptHandler
  # routes each turn's notices to its own stream, a persisted record is NOT
  # resumed in 1b-2b, a concurrent prompt fails loud (busy), the reused child is
  # never torn down between turns, and source-locks buildAcpPrompt wiring +
  # single-site applyAcpSessionUpdate via the router. No real child launched.
  section "ACP session reuse (S2d-1b-2b delta-only capture + mutable routing)"
  run_ts scripts/check-acp-session-reuse.ts
}

check_acp_carrier_augment() {
  # Deterministic gate for S2d-1c billing carrier (engraving) + first-user augment.
  # Separate axis from the reuse gate (GPT c32a6c8): locks that the carrier is
  # SHORT/empty-by-default/pure and folds into bridgeConfigSignature (so a carrier
  # change invalidates reuse but a stable carrier never rebuilds), and that the
  # rich augment rides the `new` prompt on the WIRE only — never the pi Context,
  # so it never enters contextMessageSignatures — with entwurf cwd/AGENTS.md
  # de-dup. Pure + temp-dir fs, no spawn.
  section "ACP carrier + augment (S2d-1c engraving + first-user augment)"
  run_ts scripts/check-acp-carrier-augment.ts
}

check_acp_cortex() {
  # The old positive Cortex adapter contract is retired. Exercise the production
  # admission and direct adapter refusal without launching a vendor process.
  section "ACP Cortex disabled admission"
  run_vitest pi-extensions/lib/acp/cortex-admission.test.ts
}

check_pack() {
  # Dry-run tarball invariant gate for the public npm surface.
  #
  # Runs `npm pack --dry-run --json`, then asserts:
  #   - runtime-critical files and the public verification/docs
  #     surface (run.sh, scripts/, curated docs/assets/*.gif,
  #     demo/) are present;
  #   - private/dev residue is absent (session dumps, debug logs,
  #     dev configs, workspace metadata, plugin test files).
  #
  # Scope: this is the first of four checks in #13's publish gate.
  # The remaining three — actual `npm pack`, `tar -tf`, and local
  # install smoke from the packed tarball — are covered by
  # check_pack_install() below (commit 9e2a2ca, Phase 2.3 closeout).
  # The qualification snapshot links node_modules to the origin. Detect that
  # layout directly: pnpm's prepack verification needs real project-local deps.
  # Copy CURRENT tracked bytes (including the mutant, not HEAD) and prepared
  # content/store metadata into a disposable input. Regular physical roots use
  # the standard gate below; nothing writes through the snapshot dependency link.
  if [ -L "$REPO_DIR/node_modules" ]; then
    (
      set -euo pipefail
      local candidate seed=${QUALIFICATION_PACK_PNPM_SEED:-}
      if [[ "$seed" != /* || ! -d "$seed/store" || ! -d "$seed/cache" || -L "$seed" || -L "$seed/store" || -L "$seed/cache" ]]; then
        fail "[check-pack] qualification provisioning: set QUALIFICATION_PACK_PNPM_SEED to a prepared absolute directory with pnpm store/ and cache/ (no product verdict)"
        exit 1
      fi
      candidate=$(mktemp -d -t entwurf-pack-candidate.XXXXXX) || {
        fail "[check-pack] qualification provisioning: cannot create disposable input (no product verdict)"
        exit 1
      }
      trap 'rm -rf -- "$candidate"' EXIT
      if ! git -C "$REPO_DIR" ls-files -z | tar -C "$REPO_DIR" --null -T - -cf - | tar -C "$candidate" -xf -; then
        fail "[check-pack] qualification provisioning: cannot copy current tracked input (no product verdict)"
        exit 1
      fi
      if ! cp -a --reflink=auto -- "$seed/store" "$candidate/.pnpm-store" ||
        ! cp -a --reflink=auto -- "$seed/cache" "$candidate/.pnpm-cache" || ! cd "$candidate"; then
        fail "[check-pack] qualification provisioning: cannot prepare private pnpm store/cache copy (no product verdict)"
        exit 1
      fi
      export pnpm_config_store_dir="$candidate/.pnpm-store" pnpm_config_offline=true XDG_CACHE_HOME="$candidate/.pnpm-cache"
      if ! pnpm install --store-dir "$pnpm_config_store_dir" --offline --frozen-lockfile --ignore-scripts; then
        fail "[check-pack] qualification provisioning: frozen offline dependency setup failed (no product verdict)"
        exit 1
      fi
      if [ ! -d node_modules ] || [ -L node_modules ]; then
        fail "[check-pack] qualification provisioning: expected a physical candidate dependency root (no product verdict)"
        exit 1
      fi
      bash run.sh check-pack
    )
    return $?
  fi
  # Intent + policy live in NEXT.md Phase 2.3.
  section "pack invariants (dry-run)"

  local json pack_err
  # --silent keeps npm's own lifecycle banner off stdout, and prepack sends its build
  # output to stderr (`pnpm run build-bridge 1>&2`); either on stdout would pollute the
  # --json payload this parses. --foreground-scripts streams that stderr instead of
  # npm's pipe buffer, and it is CAPTURED, not discarded: a pnpm verify-deps refusal
  # inside prepack used to fail this gate with no reason anywhere. prepack runs on
  # dry-run too, which is how dist lands in this gate's file list.
  # with-dist-lock wraps the WHOLE pack (prepack build-bridge emit + npm's
  # post-build dist read) so a concurrent pack/build can't `rm -rf dist` mid-read
  # (the 2026-07-03 phantom "dist missing" race). The nested prepack build-bridge
  # is reentrant via ENTWURF_BUILD_LOCK_HELD.
  pack_err=$(mktemp)
  json=$(cd "$REPO_DIR" && bash scripts/with-dist-lock.sh npm pack --dry-run --json --silent --foreground-scripts 2>"$pack_err") || {
    fail "[check-pack] npm pack --dry-run failed"
    sed 's/^/    /' "$pack_err" >&2
    rm -f "$pack_err"
    return 1
  }
  rm -f "$pack_err"

  local file_list
  file_list=$(node -e '
    const data = JSON.parse(require("fs").readFileSync(0, "utf8"));
    if (!Array.isArray(data) || data.length !== 1) {
      console.error("[check-pack] expected single tarball entry, got " +
        (Array.isArray(data) ? data.length : "non-array"));
      process.exit(2);
    }
    for (const f of data[0].files) console.log(f.path);
  ' <<<"$json") || {
    fail "[check-pack] failed to parse npm pack output"
    return 1
  }

  # .sh mode regression gate. The repo tracks 100755 in git, but if a
  # contributor's umask or a stray `git update-index --chmod=-x` drops
  # the bit the tarball will ship 0644 — and pi install hands the
  # tarball straight to `npm install`, so the bit needs to survive the
  # whole publish pipeline. Catch it here at dry-run time.
  local sh_mode_violations
  sh_mode_violations=$(node -e '
    const data = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const bad = data[0].files
      .filter(f => f.path.endsWith(".sh"))
      .filter(f => (f.mode & 0o111) === 0);
    for (const f of bad) console.log(f.path + " mode=0" + (f.mode || 0).toString(8));
  ' <<<"$json") || {
    fail "[check-pack] failed to inspect tarball modes"
    return 1
  }
  if [ -n "$sh_mode_violations" ]; then
    fail "[check-pack] .sh files missing executable bit in tarball:"
    echo "$sh_mode_violations" | sed 's/^/    /' >&2
    return 1
  fi

  local required=(
    "package.json" "README.md" "LICENSE" "CHANGELOG.md"
    "protocol.js" "run.sh"
    # #153 — `entwurf --help` renders from these two at run time and run.sh keeps no copy of the
    # text to fall back to: without either one the installed CLI cannot describe itself.
    "ENTWURF-CLI.json" "scripts/cli-help.mjs"
    # #157 — the files the shipped guide topics point at (`entwurf help team` / `help remote-pair`).
    "team.json.example" "docs/setup-clean-host.md"
    "pi-extensions/acp-provider.ts"
    "pi-extensions/lib/acp/models.ts" "pi-extensions/lib/acp/model-ids.js" "pi-extensions/lib/acp/backend.ts"
    "pi-extensions/lib/acp/overlay.ts" "pi-extensions/lib/acp/tool-surface.ts"
    "pi-extensions/lib/acp/event-mapper.ts" "pi-extensions/lib/acp/context.ts"
    # #168 ① — the agy ACP child's PreToolUse hook. The overlay names it by absolute path beside
    # backend-adapter.ts; a tarball without it would leave every agy tool call denied.
    "pi-extensions/lib/acp/agy-acp-hook.mjs"
    "pi-extensions/entwurf-control.ts"
    "pi-extensions/model-lock.ts" "pi-extensions/lib/entwurf-core.ts"
    "mcp/entwurf-bridge/src/index.ts"
    # 0.12.1 C — the prepack-built node_modules-safe boot artifact. start.sh runs
    # this dist JS when present (the .ts source can't strip-types under
    # node_modules). prepack runs on `npm pack --dry-run`, so it is in this gate.
    "mcp/entwurf-bridge/dist/mcp/entwurf-bridge/src/index.js"
    # 0.12.4 — the doctor's node_modules-safe store-scan artifact. meta-bridge-
    # doctor.sh runs this prebuilt JS when installed under node_modules (strip-types
    # refuses the .ts there), same boundary start.sh crosses. build-bridge emits it.
    "mcp/entwurf-bridge/dist/scripts/meta-bridge-store-doctor.js"
    # 0.12.7 — node_modules-safe agy PreInvocation hook. The stable npm bin
    # dispatches here because Node refuses raw .ts below node_modules.
    "mcp/entwurf-bridge/dist/scripts/agy-imprint.js"
    # 0.12.7 — the three OPERATOR commands run.sh dispatches. Installed, REPO_DIR is
    # under node_modules, so run_ts must find a compiled twin or the command is dead.
    "mcp/entwurf-bridge/dist/scripts/doctor-pi-provider.js"
    "mcp/entwurf-bridge/dist/scripts/new-session-id.js"
    "mcp/entwurf-bridge/dist/scripts/meta-bridge-prune.js"
    # #81 — the boot probe doctor-pi-provider imports (and `entwurf probe-bridge-command` runs).
    # Without the twin the installed doctor dies on the import before printing a verdict.
    "mcp/entwurf-bridge/dist/scripts/probe-bridge-command.js"
    # The generation verb. The hosts that need it are installed hosts on a
    # previous-generation store; without this twin the prescription every
    # v3-only rejection names would be dead exactly where it matters.
    "mcp/entwurf-bridge/dist/scripts/meta-bridge-fresh-cut.js"
    # #65 — the owner-normalized store projection consumers call INSTEAD of
    # parsing the store; installed hosts are exactly where those consumers live.
    "mcp/entwurf-bridge/dist/scripts/meta-facts.js"
    # #116 M2-a — the owner-normalized PEER projection, for the same reason one step
    # out: the placement join it emits is the copy a herdr-side consumer would
    # otherwise fork, and such a consumer runs against an installed host.
    "mcp/entwurf-bridge/dist/scripts/peer-facts.js"
    # #173 — the operator's `entwurf resume` (run_ts twin) and the two libs it adds: its own
    # entry lib, and the shared resume launcher the bridge's entwurf_resume_call now imports too —
    # without that one the installed bridge dies at boot, not just this command.
    "mcp/entwurf-bridge/dist/scripts/resume.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/resume-cli.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/visible-resume-launch.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/resume-picker.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/resume-picker-rows.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/resume-picker-production.js"
    # #107 — the receiving host's entry the sender's ssh runs (run_ts twin), plus the three
    # remote-pair libs the bridge's entwurf_v2 handler and that entry import.
    "mcp/entwurf-bridge/dist/scripts/remote-pair-receive.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/remote-pair-receive.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/remote-pair-send.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/remote-pair-transport.js"
    # #160 — the OpenClaw send, read-only address and birth entries (run_ts twins),
    # plus their leaf libs and the OpenClaw libs the native-push adapter imports.
    "mcp/entwurf-bridge/dist/scripts/openclaw-send.js"
    "mcp/entwurf-bridge/dist/scripts/openclaw-address.js"
    "mcp/entwurf-bridge/dist/scripts/openclaw-birth.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-send.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-address.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-birth.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-citizens.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/native-push/openclaw-gateway.js"
    # 0.12.5 — the node_modules-safe plugin hook + its lib. install-meta-bridge copies
    # these compiled JS into the assembled plugin when installed (raw .ts can't
    # strip-types under node_modules). meta-session.js is shared with the store-doctor
    # above; listed here too so the hook axis fails loud if the emit graph drops it.
    "mcp/entwurf-bridge/dist/pi-extensions/meta-bridge-hook.js"
    # #82 — the Copilot birth entry's compiled closure, for the same node_modules
    # strip-types refusal that forces the Claude one.
    "mcp/entwurf-bridge/dist/pi-extensions/meta-bridge-hook-copilot.js"
    # The `{v,task}` bootstrap payload leaf: pi/pi-durable/bootstrap.mjs imports this compiled
    # path by name, so it is pinned by name rather than left to the emit graph.
    "mcp/entwurf-bridge/dist/pi-extensions/lib/bootstrap-payload.js"
    "mcp/entwurf-bridge/dist/pi-extensions/meta-bridge-pi-durable.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-runtime.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-fresh-preflight.js"
    "pi/pi-durable/bootstrap.mjs"
    "pi/pi-durable/overlay/upstream-pin.json"
    "pi/pi-durable/carrier-resolver.mjs"
    "pi/pi-durable/carrier-relocation.mjs"
    "pi/pi-durable/extensions/entwurf-recall.mjs"
    "pi/pi-durable/carrier/runtime.js"
    "pi/pi-durable/carrier/tui.js"
    "pi/pi-durable/carrier/harness-setup.js"
    "pi/pi-durable/carrier/prompt.js"
    "pi/pi-durable/carrier/sessions.js"
    "pi/pi-durable/carrier/session-name.js"
    "pi/pi-durable/carrier/program-status.js"
    "pi/pi-durable/carrier/subagent.js"
    "pi/pi-durable/carrier/LICENSE"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/meta-session.js"
    # #78 — the Windows preview loader. The compiled meta-session reaches it only through a
    # win32-only createRequire, not the import graph, so its compiled copy is pinned by name.
    "pi-extensions/lib/win32-native.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/win32-native.js"
    # #78 — the MIT notice for node-gyp's win_delay_load_hook.cc, which build.mjs compiles into the
    # Windows addon. It rides every pack (one per-FILE entry), so the preview carrier never ships
    # without it; build.mjs refuses unless it equals the pinned node-gyp LICENSE.
    "LICENSES/node-gyp.txt"
    "scripts/postinstall-chmod.cjs"
    "pi/entwurf-capabilities.json"
    "pi/meta-bridge/.claude-plugin/marketplace.json"
    "pi/meta-bridge/entwurf-meta-receive/.claude-plugin/plugin.json"
    "pi/meta-bridge/entwurf-meta-receive/hooks/hooks.json"
    "pi/meta-bridge/entwurf-meta-receive/scripts/doorbell.sh"
    # 0.12.8 (#51) — the exec form names hook-launch.sh as the EXECUTABLE, so its
    # absence is not a degraded path: install dies at the chmod and no hook can run.
    # It rides a per-FILE entry in the files array (not a whole directory), so one
    # deleted line drops it from the tarball while every other gate stays green.
    "pi/meta-bridge/entwurf-meta-receive/scripts/hook-launch.sh"
    # #82 — the Copilot BIRTH unit. It is a SECOND marketplace root, not a second
    # plugin inside the Claude one: the Claude installer assembles one root and copies
    # one plugin out of it, so a shared marketplace.json would publish a `source` the
    # assembly does not contain. Same per-FILE listing discipline as the Claude unit.
    "pi/meta-bridge-copilot/.claude-plugin/marketplace.json"
    "pi/meta-bridge-copilot/entwurf-meta-receive-copilot/.claude-plugin/plugin.json"
    "pi/meta-bridge-copilot/entwurf-meta-receive-copilot/hooks/hooks.json"
    "pi/meta-bridge-copilot/entwurf-meta-receive-copilot/scripts/copilot-hook-launch.sh"
    "pi-extensions/meta-bridge-hook-copilot.ts"
    "scripts/copilot-bridge-install.sh"
    "scripts/copilot-bridge-uninstall.sh"
    "scripts/copilot-bridge-oracle.sh"
    "scripts/copilot-bridge-doctor.sh"
    # #82 RAIL 5 — the Copilot RECEIVER. A vendor EXTENSION (forked child, stdio
    # JSON-RPC), not a plugin, so it ships as its own unit and installs into the user
    # extensions dir. `extension.mjs` is the vendor's required entry NAME: a rename in
    # the tarball is not a degraded path, it is a unit Copilot never discovers.
    "pi/copilot-receive/entwurf-receive/extension.mjs"
    "scripts/copilot-receive-bridge.sh"
    "pi-extensions/meta-bridge-hook.ts"
    "pi-extensions/lib/meta-session.ts"
    "pi-extensions/lib/session-id.js"
    "scripts/meta-bridge-install.sh"
    # Both the installer and the doctor `source` this floor helper under `set -e`.
    # Missing, the doctor dies before printing a single line — the release oracle
    # would be silent rather than red.
    "scripts/meta-bridge-claude-floor.sh"
    "scripts/meta-bridge-state.py"
  )

  # Patterns that must NOT appear in the tarball. Anchored where the
  # match should be exact (e.g. ^bench\.sh$); loose where the residue
  # may appear under any path (e.g. \.log$).
  local forbidden_patterns=(
    'pi-session-.*\.html$'
    '\.log$'
    '\.cast$'
    '^bench\.sh$'
    '^biome\.json$'
    '^tsconfig\.json$'
    '^pnpm-(lock\.yaml|workspace\.yaml)$'
    '^NEXT\.md$'
    '^node_modules/'
    '\.tmp-verify/'
    '\.agent-(reports|shell)/'
    'pi/meta-bridge/\.assembled/'
    # Python bytecode residue — `scripts/` ships whole via the files allowlist,
    # which BYPASSES .gitignore/.npmignore for its contents, so a `pnpm run check:full`
    # run's generated scripts/__pycache__/*.pyc rode into the 0.12.6 tarball. The
    # files-array `!**/__pycache__` / `!**/*.pyc` negations exclude it; this is the
    # tripwire that fails loud if that negation is ever dropped (결합 규칙).
    '__pycache__'
    '\.pyc$'
    # Tests written beside behavior (#119 V2) are a dev surface, and `pi-extensions/`
    # ships WHOLE through the files allowlist, so the `!pi-extensions/**/*.test.ts`
    # negation is the only thing keeping them out — same 결합 규칙 as __pycache__ above,
    # this pattern is its tripwire. Written loose rather than anchored under
    # pi-extensions/ so it also covers any future allowlist entry. The exact
    # plugin payload check below independently refuses plugin test files.
    '\.test\.[cm]?[jt]s$'
    # Maintainer take/renderer/helper TS is source-only, including non-test implementations.
    '^demo/.*\.ts$'
    # #78 — the Windows addon's C source, gyp file and build pin are CI build inputs, never a
    # consumer repair surface: only the built native/win32-x64/ carrier may ship.
    '^native/win32/'
  )
  # #141: the owned pi-durable source, its typecheck fence and the retired overlay patch are maintainer
  # input. An installed consumer runs the emitted carrier JS (and its LICENSE) only — Rule 11: compiled
  # JS for installed entrypoints. The files array lists pi/pi-durable per FILE, so nothing admits these
  # today; this tripwire is what fails loud the day an allowlist entry would.
  local durable_source_pattern='^pi/pi-durable/(src/|tsconfig\.json$|overlay/runtime-contacts\.patch$)'
  # #148 S1b: the goldens and generator a beside test reads (pi-extensions/lib/fixtures/) are test input,
  # not product. `pi-extensions/` ships whole, so the `!pi-extensions/**/fixtures/**` negation is the only
  # thing keeping them out, and this is its tripwire (same 결합 규칙 as the `.test.ts` pattern above).
  local test_fixture_pattern='^pi-extensions/(.*/)?fixtures/'

  local pass=1 f pat hit

  for f in "${required[@]}"; do
    if ! grep -qxF "$f" <<<"$file_list"; then
      fail "[check-pack] MISSING required: $f"
      pass=0
    fi
  done

  for pat in "${forbidden_patterns[@]}"; do
    hit=$(grep -E "$pat" <<<"$file_list" || true)
    if [ -n "$hit" ]; then
      fail "[check-pack] FORBIDDEN matches pattern $pat:"
      echo "$hit" | sed 's/^/    /' >&2
      pass=0
    fi
  done

  hit=$(grep -E "$durable_source_pattern" <<<"$file_list" || true)
  if [ -n "$hit" ]; then
    fail "[check-pack] [QK:PI-DURABLE-SOURCE-NOT-SHIPPED] the owned pi-durable source rides the tarball — an installed consumer runs the carrier JS only:"
    echo "$hit" | sed 's/^/    /' >&2
    pass=0
  fi

  hit=$(grep -E "$test_fixture_pattern" <<<"$file_list" || true)
  if [ -n "$hit" ]; then
    fail "[check-pack] a beside test's fixtures (pi-extensions/**/fixtures/) ride the tarball — test input is not product; restore the files-array negation:"
    echo "$hit" | sed 's/^/    /' >&2
    pass=0
  fi

  # #78 — a pack carries the Windows addon not at all, or as exactly a verified addon + manifest
  # pair (pack_win32_carrier_verdict, proven on owned fixtures by check-pack-win32-carrier).
  # "present" means the carrier verified, never that the build was approved for publication.
  local carrier_verdict
  carrier_verdict=$(pack_win32_carrier_verdict "$file_list" "$REPO_DIR")
  case "$carrier_verdict" in
    absent) echo "[check-pack] win32 addon: absent (not a Windows preview artifact)" ;;
    present\ *) echo "[check-pack] win32 addon: present sha256=${carrier_verdict#present } (carrier verified; not a publication approval)" ;;
    *)
      fail "[check-pack] native/win32-x64/ is not one verified addon + manifest pair: $carrier_verdict"
      pass=0
      ;;
  esac

  require_pack_openclaw_plugin_files "$file_list" || pass=0

  local total
  total=$(printf '%s\n' "$file_list" | wc -l | tr -d ' ')
  echo "[check-pack] $total files in tarball"

  if [ "$pass" = "1" ]; then
    ok "[check-pack] invariants pass"
    return 0
  fi
  fail "[check-pack] invariants violated"
  return 1
}

# #160 — the entire plugins/ tree may ship only these four OpenClaw files.
# Independent of package.json's files list; keep duplicates visible.
require_pack_openclaw_plugin_files() {
  local actual expected
  actual=$(printf '%s\n' "$1" | awk '/^plugins\//' | LC_ALL=C sort)
  expected=$'plugins/openclaw/dist/core.js\nplugins/openclaw/dist/index.js\nplugins/openclaw/openclaw.plugin.json\nplugins/openclaw/package.json'
  if [ "$actual" != "$expected" ]; then
    fail "[QK:OPENCLAW-NPM-PLUGIN-CONSUMER-FILES] expected exactly the four native plugin files; got: ${actual:-none}"
    return 1
  fi
}

# #78 — the Windows addon carrier decision, shared by check_pack (the real tarball list) and
# check_pack_win32_carrier (owned fake-byte fixtures). $1 = tarball file list, $2 = the package root
# holding native/win32-x64/. Prints ONE verdict: `absent`, `pair-broken`, `invalid <code>` or
# `present <sha256>`. The manifest + bytes check IS the loader's own verifyWin32NativeAt (manifest
# shape, N-API 8, digest), so the pack and the consumer cannot disagree about what a carrier is.
pack_win32_carrier_verdict() {
  local list="$1" root="$2" carrier
  carrier=$(grep -E '^native/win32-x64/' <<<"$list" | sort || true)
  if [ -z "$carrier" ]; then echo "absent"; return 0; fi
  if [ "$carrier" != $'native/win32-x64/entwurf_win.node\nnative/win32-x64/manifest.json' ]; then echo "pair-broken"; return 0; fi
  node -e '
    import(require("node:url").pathToFileURL(process.argv[1]).href).then((m) => {
      try { process.stdout.write(`present ${m.verifyWin32NativeAt(process.argv[2], { napi: "8" }).sha256}`); }
      catch (err) { process.stdout.write(`invalid ${err.code ?? "uncoded"}`); }
    });' "$REPO_DIR/pi-extensions/lib/win32-native.js" "$root"
}

check_pack_win32_carrier() {
  section "pack: Windows addon carrier verdict (owned fake-byte fixtures)"
  # Fake bytes and node-written manifests, never a PE: this proves the pair/digest/ABI decision,
  # not a loadable addon (windows-native-preview.yml owns that, on installed bytes).
  local fx pair=$'native/win32-x64/entwurf_win.node\nnative/win32-x64/manifest.json' got
  fx=$(mktemp -d "${TMPDIR:-/tmp}/entwurf-pack-carrier.XXXXXX")
  trap 'rm -rf -- "$fx"' RETURN
  win32_carrier_cell() { # name napiVersion -> a root with a matching addon + manifest
    mkdir -p "$fx/$1/native/win32-x64"
    printf 'fake addon %s\n' "$1" >"$fx/$1/native/win32-x64/entwurf_win.node"
    node -e '
      const fs = require("node:fs"), dir = process.argv[1];
      const sha = require("node:crypto").createHash("sha256").update(fs.readFileSync(dir + "/entwurf_win.node")).digest("hex");
      fs.writeFileSync(dir + "/manifest.json", JSON.stringify({ schema: 1, platform: "win32", arch: "x64", file: "entwurf_win.node", sha256: sha, napiVersion: Number(process.argv[2]) }));
    ' "$fx/$1/native/win32-x64" "$2"
  }
  win32_carrier_cell match 8
  win32_carrier_cell drift 8 && printf 'changed\n' >"$fx/drift/native/win32-x64/entwurf_win.node"
  win32_carrier_cell abi 7
  win32_carrier_cell garbled 8 && printf 'not json' >"$fx/garbled/native/win32-x64/manifest.json"
  local want_sha
  want_sha=$(sha256sum "$fx/match/native/win32-x64/entwurf_win.node" | cut -d' ' -f1)
  got=$(pack_win32_carrier_verdict "package.json" "$fx/match")
  [ "$got" = "absent" ] || { fail "[check-pack-win32-carrier] a list without native/win32-x64/ must be absent — got: $got"; return 1; }
  for cell in drift abi garbled; do
    got=$(pack_win32_carrier_verdict "$pair" "$fx/$cell")
    [ "$got" = "invalid ENTWURF_WIN32_NATIVE_DRIFT" ] || {
      fail "[QK:WIN32-PACK-DIGEST] the $cell carrier (changed byte / N-API 7 / unparsable manifest) must be invalid as drift, never present — got: $got"
      return 1
    }
  done
  # The positive cell comes after the refusals, so a weakened check dies on its own QK first.
  got=$(pack_win32_carrier_verdict "$pair" "$fx/match")
  [ "$got" = "present $want_sha" ] || { fail "[check-pack-win32-carrier] a matching pair must be present $want_sha — got: $got"; return 1; }
  local list
  for list in 'native/win32-x64/entwurf_win.node' 'native/win32-x64/manifest.json' "$pair"$'\nnative/win32-x64/x.dll'; do
    got=$(pack_win32_carrier_verdict "$list" "$fx/match")
    [ "$got" = "pair-broken" ] || {
      fail "[QK:WIN32-PACK-PAIR] native/win32-x64/ must carry exactly the addon + manifest pair — $(tr '\n' ' ' <<<"$list") gave: $got"
      return 1
    }
  done
  echo "[check-pack-win32-carrier] ok — absent, present, three drift shapes and three broken pairs decided by the shared verdict"
}

# The pin-leak filter for the install tree's .pnpm listing, shared by the real scan and its
# self-test below. TWO properties are load-bearing and each has its own cell below.
#
# (1) The version BOUNDARY. A pnpm .pnpm entry is `<name>@<version>` followed by either
#     `_<peer-hash>` or end-of-name (measured pnpm 11.20.0 on this tree), so an unbounded
#     substring match would bless a lookalike whose version merely STARTS with the pin — a
#     prerelease such as `@0.86.0-beta.1`, or the `@0.85.10` shape that first exposed this —
#     while announcing the pinned floor: a false-green oracle (found by independent review,
#     2026-08-25).
# (2) The name PREFIX covers the whole @earendil-works closure, not the `pi-` families alone.
#     0.85.0 added `@earendil-works/chord`, declared as a runtime `dependencies` entry by
#     pi-coding-agent, pi-agent-core, pi-client and pi-protocol — inside the closure, with a
#     name that carries no `pi-` prefix. `[측정 2026-09-06]` a real 0.85.1 install tree lists
#     `@earendil-works+chord@0.85.1` next to the seven pi entries, and the old
#     `^@earendil-works+pi-` filter did not see it: chord would have floated silently while
#     this gate printed a verified pin. The prefix is the closure's org, not one family in it.
#     (The measured peer-hash suffix keeps moving — `_@modelcontextprotocol+sdk@…` at 0.84.4,
#     `_ws@8.21.3` at 0.85.1, and `[측정 2026-09-20]` the combined
#     `_@modelcontextprotocol+sdk@1.29.0_zod@4.3.6__ws@8.21.3_zod@4.3.6` on a 0.86.0 tree —
#     which is exactly what property (1)'s `(_|$)` absorbs; all three shapes are fixtures
#     below so a future suffix change cannot pass vacuously.)
# (3) Since 1.8.0 the bound is PER NAME: pi-images is versioned on its own (0.1.1, declared by
#     pi-durable 1.8.0), so a single version bound cannot hold the closure. The generation clause
#     lists the ten generation members by name at the floor, the second admits pi-images at its own
#     version, and anything else under the org leaks: an unknown member at the floor, a member at
#     another member's version, or either at a prerelease. check-dep-versions binds both clauses.
pack_install_leaked_pi() {
  grep '^@earendil-works+' \
    | grep -Ev '^@earendil-works\+(chord|pi-agent-core|pi-ai|pi-codemode|pi-coding-agent|pi-durable|pi-mcp|pi-schema|pi-telemetry|pi-tui)@1\.12\.0(_|$)' \
    | grep -Ev '^@earendil-works\+pi-images@0\.1\.1(_|$)' || true
}

# Matcher self-test on SYNTHETIC lookalikes: a healthy install tree cannot exercise either
# false-green shape (it contains no prefix-extended version and no off-pin chord), so the oracle is proven
# against fixture listings. One cell per property of pack_install_leaked_pi, so a regression
# in either is named by its own signature rather than folded into a single verdict. Exposed
# as its own snapshot-safe subcommand because the heavy check-pack-install cannot run inside
# the qualification snapshot (no install environment), and a kill-proof needs a control-green
# gate there; check-pack-install still runs this first so the heavy gate cannot proceed on a
# broken oracle.
check_pack_pin_matcher() {
  local matcher_probe

  # Cell 1 — the version boundary. Every measured peer-hash shape is a fixture: the
  # 0.84.4-era `_@modelcontextprotocol+sdk@…`, the `_ws@8.21.3` observed on a real
  # 0.85.1 tree, and `[측정 2026-09-20]` the combined suffix a 0.86.0 install carries.
  # None may leak; the two lookalikes must — a PREFIX-EXTENDED version (`1.12.0-beta.1`,
  # the prerelease shape that an unanchored match would bless) and an off-pin version.
  matcher_probe=$(printf '%s\n' \
    '@earendil-works+pi-ai@1.12.0' \
    '@earendil-works+pi-ai@1.12.0_@modelcontextprotocol+sdk@1.29.0_zod@4.3.6' \
    '@earendil-works+pi-ai@1.12.0_ws@8.21.3' \
    '@earendil-works+pi-ai@1.12.0_@modelcontextprotocol+sdk@1.29.0_zod@4.3.6__ws@8.21.3_zod@4.3.6' \
    '@earendil-works+pi-ai@1.12.0_@modelcontextprotocol+sdk@1.29.0_zod@4.3.6__@smithy+signatu_f9449e5a00cd3680a036c6df25d7d89b' \
    '@earendil-works+pi-ai@1.12.0-beta.1' \
    '@earendil-works+pi-agent-core@0.87.1' | pack_install_leaked_pi)
  if [ "$matcher_probe" != '@earendil-works+pi-ai@1.12.0-beta.1
@earendil-works+pi-agent-core@0.87.1' ]; then
    fail "[QK:PACK-INSTALL-PIN-MATCHER-BOUNDED] the pin-leak matcher must flag the prefix-extended 1.12.0-beta.1 and the off-pin 0.87.1 lookalikes, and pass 1.12.0 bare or with any measured peer-hash — got: ${matcher_probe:-<nothing leaked>}"
    return 1
  fi

  # Cell 2 — the closure prefix. chord is a non-`pi-` member of the same runtime closure
  # (0.85.0 onward, still true at 0.99.1). An off-pin chord MUST leak; the pinned one must not. A matcher narrowed
  # back to `^@earendil-works+pi-` sees nothing here and dies at this signature.
  matcher_probe=$(printf '%s\n' \
    '@earendil-works+chord@1.12.0' \
    '@earendil-works+chord@0.87.1' \
    '@earendil-works+pi-ai@1.12.0' | pack_install_leaked_pi)
  if [ "$matcher_probe" != '@earendil-works+chord@0.87.1' ]; then
    fail "[QK:PACK-INSTALL-PIN-MATCHER-COVERS-CLOSURE] the pin-leak matcher must cover every @earendil-works closure member, not just the pi-* families — an off-pin @earendil-works/chord has to leak (it was a runtime dependency of pi-coding-agent, pi-agent-core, pi-client and pi-protocol — `[측정 2026-09-20]` at 0.86.0, re-measured `[측정 2026-09-22]` at 0.87.0, `[측정 2026-09-23]` at 0.87.1 and `[측정 2026-09-30]` at 0.99.1, where pi-coding-agent adds pi-codemode and pi-mcp beside them; `[측정 2026-10-13]` at 1.2.0 pi-durable alone declares it) — got: ${matcher_probe:-<nothing leaked>}"
    return 1
  fi

  # Cell 3 — per name. `[측정 2026-12-04]` the 1.8.0 tree lists `@earendil-works+pi-images@0.1.1`
  # bare beside ten members at 1.8.0. Each generation member passes only at the floor: pi-images at
  # the floor leaks, a generation member at pi-images' version leaks, and so does a member the
  # matcher does not name.
  matcher_probe=$(printf '%s\n' \
    '@earendil-works+pi-ai@1.12.0' \
    '@earendil-works+pi-images@1.12.0' \
    '@earendil-works+pi-ai@0.1.1' \
    '@earendil-works+pi-client@1.12.0' | pack_install_leaked_pi)
  if [ "$matcher_probe" != '@earendil-works+pi-images@1.12.0
@earendil-works+pi-ai@0.1.1
@earendil-works+pi-client@1.12.0' ]; then
    fail "[QK:PACK-INSTALL-PIN-MATCHER-PER-NAME] the pin-leak matcher must hold each generation member to 1.12.0 by name: pi-images at 1.12.0, a generation member at 0.1.1 and a member it does not name all leak — got: ${matcher_probe:-<nothing leaked>}"
    return 1
  fi

  # Cell 4 — the named off-generation member. pi-images passes only at its own 0.1.1, bare or with
  # a peer-hash; another patch or a prerelease of it leaks.
  matcher_probe=$(printf '%s\n' \
    '@earendil-works+pi-images@0.1.1' \
    '@earendil-works+pi-images@0.1.1_ws@8.21.3' \
    '@earendil-works+pi-images@0.1.2' \
    '@earendil-works+pi-images@0.1.1-beta.1' | pack_install_leaked_pi)
  if [ "$matcher_probe" != '@earendil-works+pi-images@0.1.2
@earendil-works+pi-images@0.1.1-beta.1' ]; then
    fail "[QK:PACK-INSTALL-PIN-MATCHER-OFF-GENERATION-EXACT] the pin-leak matcher must admit pi-images only at its named 0.1.1, bare or with a peer-hash; 0.1.2 and 0.1.1-beta.1 leak — got: ${matcher_probe:-<nothing leaked>}"
    return 1
  fi

  echo "[check-pack-pin-matcher] ok — the pin-leak matcher is version-bounded (lookalikes leak, pinned version passes bare and with every measured peer-hash), covers the whole @earendil-works closure (chord included) and holds each name to its own version (pi-images 0.1.1, the rest 1.12.0, unknown names leak)"
}

# The dispatcher-verb leak refusal of check-pack-install's copilot and codex-app-server cells: the
# vendor stand-in prints one `ARG<…>` line per argument, and the dispatcher verb among them means it
# leaked into the vendor's argv. The search it replaces, `printf '%s' "$op_out" | grep -qF …`,
# refused only when that pipeline exited 0: bash's printf writes a multi-line value a line at a
# time, `-q` closes the pipe at the first match, and pipefail turned the producer's 141 into a pass
# (pipefail audit, 2026-10-23: latent, no false green observed in CI). A here-string has no
# producer to kill, and the verdict reads the search's own rc: 1 (clean) passes, 0 (leaked) and any
# other rc (the search itself failed) refuse with the cell's diagnostic.
pack_install_refuse_argv_leak() {
  local label="$1" out="$2" token="$3" argv_search_rc=0
  grep -qF -- "$token" <<<"$out" || argv_search_rc=$?
  case "$argv_search_rc" in
    1) return 0 ;;
    0)
      fail "[check-pack-install] installed 'entwurf $label' leaked the dispatcher verb into the vendor's argv:"
      echo "$out" | tail -8 | sed 's/^/    /' >&2
      ;;
    *) fail "[check-pack-install] installed 'entwurf $label': the dispatcher-verb search itself failed (rc=$argv_search_rc) — refused, never read as no leak" ;;
  esac
  return 1
}

# Self-test of pack_install_refuse_argv_leak — the SAME verdict both cells return through, never a
# re-typed predicate — on synthetic stand-in output: its pass/refuse result and the diagnostic that
# names why, one QK per verdict, plus a text check that both cells still return through it.
# Snapshot-safe like check-pack-pin-matcher, and run first inside check-pack-install. The large
# fixtures put the leak ahead of ~260 KB, past the default 64 KiB pipe buffer. The teeth control
# measures, on THIS host, that the retired pipe shape misses it there (grep matched, the pipeline
# still failed); a fixture that stops biting is a red of its own, not a vacuous green.
check_pack_argv_matcher() {
  local cop_leak cop_clean cx_leak cx_clean big_tail big_leak_front big_leak_end big_clean
  local rc out label fx token missed shim bound_copilot bound_codex red=0 teeth=()
  cop_leak=$'FLAG=[EXTENSIONS]\nARG<copilot>\nARG<-p>\nARG<hi>\nARG<--model>\nARG<auto>\nARG<--yolo>'
  cop_clean=$'FLAG=[EXTENSIONS]\nARG<-p>\nARG<hi>\nARG<--model>\nARG<auto>\nARG<--yolo>'
  cx_leak=$'ARG<codex-app-server>\nARG<app-server>\nARG<--listen>\nARG<unix:///h/.codex/app-server.sock>\nARG<--config>\nARG<probe=1>'
  cx_clean=$'ARG<app-server>\nARG<--listen>\nARG<unix:///h/.codex/app-server.sock>\nARG<--config>\nARG<probe=1>'
  big_tail=$(seq 1 24000 | sed 's/^/ARG<x/; s/$/>/')
  big_leak_front=$'FLAG=[EXTENSIONS]\nARG<copilot>\n'"$big_tail"
  big_leak_end="$big_tail"$'\nARG<codex-app-server>'
  big_clean=$'FLAG=[EXTENSIONS]\n'"$big_tail"

  # Teeth control: the defect's own signature — grep matched (its PIPESTATUS is 0) yet the pipeline
  # failed. A grep error is not teeth, and an exact 141 is not required (an inherited ignored
  # SIGPIPE still makes the producer fail, and the miss is just as real).
  { printf '%s' "$big_leak_front" | grep -qF -- 'ARG<copilot>'; teeth=("$?" "${PIPESTATUS[@]}"); } || true
  if [ "${teeth[0]}" -eq 0 ] || [ "${teeth[2]:-unset}" != 0 ]; then
    fail "[check-pack-argv-matcher] the planted fixture has no teeth here: the retired printf | grep -qF shape did not miss a leak it matched (pipeline=${teeth[0]} PIPESTATUS=${teeth[*]:1}), so the cells below would prove nothing — enlarge it"
    return 1
  fi

  missed=""
  for fx in "copilot cop_leak ARG<copilot>" "codex-app-server cx_leak ARG<codex-app-server>" "copilot big_leak_front ARG<copilot>" "codex-app-server big_leak_end ARG<codex-app-server>"; do
    read -r label fx token <<<"$fx"
    rc=0; out=$(pack_install_refuse_argv_leak "$label" "${!fx}" "$token" 2>&1) || rc=$?
    { [ "$rc" -eq 1 ] && [[ "$out" == *"leaked the dispatcher verb"* ]]; } || missed+=" $fx(rc=$rc)"
  done
  if [ -n "$missed" ]; then
    fail "[QK:PACK-INSTALL-ARGV-LEAK-CAUGHT] a leaked dispatcher verb must be refused as a leak wherever it sits and however long the output — passed or misnamed:$missed"
    red=1
  fi

  missed=""
  for fx in "copilot cop_clean ARG<copilot>" "codex-app-server cx_clean ARG<codex-app-server>" "copilot big_clean ARG<copilot>"; do
    read -r label fx token <<<"$fx"
    rc=0; out=$(pack_install_refuse_argv_leak "$label" "${!fx}" "$token" 2>&1) || rc=$?
    { [ "$rc" -eq 0 ] && [ -z "$out" ]; } || missed+=" $fx(rc=$rc)"
  done
  if [ -n "$missed" ]; then
    fail "[QK:PACK-INSTALL-ARGV-CLEAN-PASSES] stand-in output without the verb must pass silently, small or large — refused:$missed"
    red=1
  fi

  # A search that fails is refused, never read as clean: a `grep` that exits 2 on PATH.
  shim=$(mktemp -d "${TMPDIR:-/tmp}/entwurf-argv-shim.XXXXXX")
  printf '#!/bin/sh\n: > "%s/reached"\nexit 2\n' "$shim" > "$shim/grep"
  chmod +x "$shim/grep"
  rc=0; out=$(PATH="$shim:$PATH"; pack_install_refuse_argv_leak copilot "$cop_clean" 'ARG<copilot>' 2>&1) || rc=$?
  if [ ! -e "$shim/reached" ]; then
    rm -rf "$shim"
    fail "[check-pack-argv-matcher] the failing grep stand-in was never reached, so the search-error cell would prove nothing"
    return 1
  fi
  rm -rf "$shim"
  if [ "$rc" -ne 1 ] || [[ "$out" != *"search itself failed (rc=2)"* ]]; then
    fail "[QK:PACK-INSTALL-ARGV-SEARCH-ERROR-REFUSED] a search that fails (grep rc=2) must refuse the cell and say so, never pass it as clean — got rc=$rc: ${out:-<silent>}"
    red=1
  fi

  # Both cells must return through this verdict; a reverted cell would leave the cells above green.
  bound_copilot=$(grep -cxF "  pack_install_refuse_argv_leak copilot \"\$op_out\" 'ARG<copilot>' || return 1" "$REPO_DIR/run.sh" || true)
  bound_codex=$(grep -cxF "  pack_install_refuse_argv_leak codex-app-server \"\$op_out\" 'ARG<codex-app-server>' || return 1" "$REPO_DIR/run.sh" || true)
  if [ "$bound_copilot" != 1 ] || [ "$bound_codex" != 1 ]; then
    fail "[QK:PACK-INSTALL-ARGV-CELLS-BOUND] the copilot and codex-app-server leak refusals of check-pack-install must each return through pack_install_refuse_argv_leak once (copilot=$bound_copilot codex=$bound_codex)"
    red=1
  fi

  [ "$red" -eq 0 ] || return 1
  echo "[check-pack-argv-matcher] ok — the dispatcher-verb refusal refuses a leak at the front or end of ~260 KB (where the retired pipe shape misses it), passes clean output silently, refuses a failed search by name, and both check-pack-install cells return through it"
}

# #130 — the pi-durable carrier proved on ACTUAL npm consumers of the candidate tarball.
# $1 tarball  $2 the gate's npm sandbox  $3 an existing Entwurf-only npm consumer root inside it.
# Cells: L1s (Entwurf alone, $3), L1 (project-local beside an aligned host pi-coding-agent at the
# pinned SDK version), L2 (an isolated `npm -g --prefix`), each through (a) the INSTALLED verifier
# (exit 0, prints its own carrier-resolver) and (b) an independent consumer oracle; then the L3
# NEGATIVE (an override binds pi-durable's pi-codemode edge to an older published version: the installed verifier must
# refuse it by name, while a bare import still succeeds); then (c) the public launch on L1s.
# The oracle observes RESOLUTIONS (a resolve hook), not every filesystem read; it asserts each
# resolved product file lies inside THIS consumer's node_modules — a sandbox ancestor is not the
# boundary (#130 P1a review, Defect B) — and proves that predicate on a control: the installed
# package of a NEIGHBOUR consumer in the same sandbox, which must be judged outside.
# Same-version sharing within the consumer is an ordinary layout; copies are recorded, not refused.
pack_install_durable_cells() {
  local tgz="$1" box="$2" l1s="$3" pin_ver pd_images_pin oracle_dir cell root control pkg out rc
  local host_specs=() host_old_specs=() spec
  pin_ver=$(cd "$REPO_DIR" && node -p "require('./pi/pi-durable/overlay/upstream-pin.json').sdk.members['@earendil-works/pi-coding-agent']")
  # The HOST fixture needs a coherent generation too: a coding-agent root alone has
  # caret SDK edges, which can float to a newer generation (CI37694671506, measured at
  # coding-agent@1.0.4 with ^1.0.4 edges resolving 1.1.0: pi-ai tar 404).
  # These are fixture roots from the owning pin, not product overrides or fallback.
  out=$(cd "$REPO_DIR" && node -e 'const p = require("./pi/pi-durable/overlay/upstream-pin.json"); console.log(Object.entries(p.sdk.members).map(([n,v]) => `${n}@${v}`).join("\n"));') || return 1
  mapfile -t host_specs <<<"$out"
  oracle_dir="$box/pd-oracle"; mkdir -p "$oracle_dir"
  cat > "$oracle_dir/oracle.mjs" <<'ORACLE'
// node --import <pkg>/pi/pi-durable/carrier-resolver.mjs oracle.mjs <pkg> <consumer node_modules> <control file> <receipt>
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const [pkg, consumerRoot, control, receiptPath] = process.argv.slice(2);
const seen = [];
registerHooks({ resolve(specifier, context, next) { const r = next(specifier, context); seen.push({ specifier, parent: context.parentURL ?? null, url: r.url }); return r; } });
const root = fs.realpathSync(consumerRoot);
const inside = (file) => fs.realpathSync(file).startsWith(root + path.sep);
const pin = JSON.parse(fs.readFileSync(path.join(pkg, "pi/pi-durable/overlay/upstream-pin.json"), "utf8"));
const members = pin.sdk.members, direct = pin.sdk.direct;
const carrier = path.join(pkg, "pi/pi-durable/carrier");
const exportsOk = (await import(pathToFileURL(path.join(carrier, "runtime.js")).href)).openDurable instanceof Function
  && (await import(pathToFileURL(path.join(carrier, "tui.js")).href)).runDurableTui instanceof Function;
const files = [...new Set(seen.filter((s) => s.url.startsWith("file:")).map((s) => fileURLToPath(s.url)))];
const outside = files.filter((f) => !inside(f));
const owner = (file) => { for (let d = path.dirname(fs.realpathSync(file)); d !== path.dirname(d); d = path.dirname(d)) { const m = path.join(d, "package.json"); if (fs.existsSync(m)) { const j = JSON.parse(fs.readFileSync(m, "utf8")); if (typeof j.name === "string") return { name: j.name, version: j.version, root: d }; } } return null; };
const copies = {};
for (const f of files) { const o = owner(f); if (o?.name.startsWith("@earendil-works/")) (copies[o.name] ??= new Set()).add(`${o.version}@${path.relative(root, o.root)}`); }
const relocated = seen.filter((s) => s.specifier.startsWith("entwurf-pi-dist:"));
const codingAgentRoots = new Set(relocated.map((s) => owner(fileURLToPath(s.url))?.root));
// Independent of the product's resolver: the package directory a bare import from `fromFile` binds is the
// nearest ancestor `node_modules/<name>` of the file's REAL directory, walked here by hand.
const lookup = (name, fromFile) => { for (let d = fs.realpathSync(path.dirname(fromFile)); ; d = path.dirname(d)) { const m = path.join(d, "node_modules", name, "package.json"); if (fs.existsSync(m)) return m; if (d === path.dirname(d)) return null; } };
const edge = (from, to, want, fromFile) => { const m = lookup(to, fromFile); if (!m) return { from, to, want, got: null, name: null }; const j = JSON.parse(fs.readFileSync(m, "utf8")); return { from, to, want, got: j.version, name: j.name, at: path.relative(root, fs.realpathSync(path.dirname(m))) }; };
const base = path.join(carrier, "runtime.js");
const edges = Object.entries({ ...members, ...direct }).map(([n, v]) => edge("carrier", n, v, base));
// Every reachable member copy, at any depth, once per real directory.
const queue = edges.filter((e) => e.to in members && e.at).map((e) => e.at), seenCopies = new Set();
while (queue.length > 0) { const at = queue.shift(); if (seenCopies.has(at)) continue; seenCopies.add(at); const m = path.join(root, at, "package.json"); const j = JSON.parse(fs.readFileSync(m, "utf8")); for (const dep of Object.keys(j.dependencies ?? {}).filter((x) => x in members)) { const e = edge(j.name, dep, members[dep], m); edges.push(e); if (e.at) queue.push(e.at); } }
const verdict = {
  exportsOk,
  resolvedFiles: files.length,
  outsideConsumer: outside,
  controlRejected: fs.existsSync(control) && !inside(control),
  loadedVersionsOk: Object.entries(copies).every(([n, set]) => [...set].every((c) => c.startsWith(`${members[n]}@`))),
  relocations: relocated.length,
  relocationOneDistInside: codingAgentRoots.size === 1 && relocated.every((s) => inside(fileURLToPath(s.url))),
  memberEdges: edges.filter((e) => e.from !== "carrier").length,
  memberCopiesWalked: seenCopies.size,
  edgeMismatches: edges.filter((e) => e.got !== e.want || e.name !== e.to),
};
fs.writeFileSync(receiptPath, JSON.stringify({ consumerRoot: root, verdict, copies: Object.fromEntries(Object.entries(copies).map(([n, s]) => [n, [...s]])), edges, resolutions: seen }, null, 1));
const ok = verdict.exportsOk && verdict.outsideConsumer.length === 0 && verdict.controlRejected && verdict.loadedVersionsOk
  && verdict.relocations > 0 && verdict.relocationOneDistInside && verdict.memberEdges > 0 && verdict.edgeMismatches.length === 0;
console.log(JSON.stringify({ ok, ...verdict, outsideConsumer: verdict.outsideConsumer.length, edgeMismatches: verdict.edgeMismatches.length }));
process.exit(ok ? 0 : 1);
ORACLE

  mkdir -p "$box/pd-aligned" "$box/pd-global" "$box/pd-mismatch"
  out=$(pack_install_consumer_npm_install "$box" "$box/pd-aligned" fresh "$tgz" "${host_specs[@]}" 2>&1) || {
    fail "[check-pack-install] pi-durable L1 (aligned host) install failed:"; echo "$out" | tail -10 | sed 's/^/    /' >&2; return 1; }
  out=$(cd "$box" && npm install -g --prefix "$box/pd-global" "$tgz" --ignore-scripts --no-audit --no-fund 2>&1) || {
    fail "[check-pack-install] pi-durable L2 (isolated global) install failed:"; echo "$out" | tail -10 | sed 's/^/    /' >&2; return 1; }

  for cell in L1s L1 L2; do
    case "$cell" in
      L1s) root="$l1s/node_modules" control="$box/pd-aligned/node_modules/@junghanacs/entwurf/package.json" ;;
      L1) root="$box/pd-aligned/node_modules" control="$box/pd-global/lib/node_modules/@junghanacs/entwurf/package.json" ;;
      L2) root="$box/pd-global/lib/node_modules" control="$l1s/node_modules/@junghanacs/entwurf/package.json" ;;
    esac
    pkg="$root/@junghanacs/entwurf"
    rc=0; out=$(cd "$box" && node "$pkg/mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-runtime.js" resolve 2>&1) || rc=$?
    if [ "$rc" -ne 0 ] || [ "$(realpath "$out" 2>/dev/null)" != "$(realpath "$pkg/pi/pi-durable/carrier-resolver.mjs")" ]; then
      fail "[check-pack-install] pi-durable $cell: the INSTALLED verifier did not verify its own carrier (rc=$rc): $out"
      return 1
    fi
    rc=0; out=$(cd "$box" && node --import "$out" "$oracle_dir/oracle.mjs" "$pkg" "$root" "$control" "$box/pd-oracle/$cell.json" 2>&1) || rc=$?
    if [ "$rc" -ne 0 ]; then
      fail "[QK:PACK-INSTALL-DURABLE-CONSUMER] [check-pack-install] pi-durable $cell: the carrier is not a coherent, consumer-contained load (receipt $box/pd-oracle/$cell.json): $out"
      return 1
    fi
    echo "[check-pack-install] pi-durable $cell: installed verifier PASS; consumer oracle $out"
  done

  # The wrong edge must still IMPORT, or the control proves a crash rather than a refusal. `[측정 2026-10-22]`
  # SDK 1.4 pi-durable imports pi-ai's new `utils/identity`, absent from the older pi-ai control versions
  # checked here (1.0.3 and 1.3.0 both fail to load); pi-telemetry 1.0.3/1.3.0 and chord 1.3.0 lack exports
  # it imports. pi-codemode 1.3.0 loads, and depends on no SDK member, so this tree carries exactly one
  # depth-2 mismatch (L4 keeps depth 3). `[측정 2026-11-03]` SDK 1.5.0 pi-durable still loads beside
  # pi-codemode 1.3.0 (registry tarball, integrity-matched) and 1.4.0 (#155 import probe; its codemode
  # imports are the root, /portable, /source and /declarations entries), so the control version held then.
  # `[측정 2026-12-13]` SDK 1.10.0 pi-durable imports pi-codemode's new `./names` entry (dist/harness/tool.js),
  # which no earlier pi-codemode exports (1.5.2 to 1.9.1 measured), so a pi-codemode control now crashes at import
  # (exact-SHA CI 49072721824). pi-schema/pi-telemetry controls import, but the pi-durable-scoped override also
  # rewrites the chord and pi-ai copies beneath it (three mismatches, chord named first). pi-images 0.1.0 depends on
  # nothing, only pi-durable declares it in this subtree, and the tree imports: exactly one depth-2 mismatch again.
  pd_images_pin=$(cd "$REPO_DIR" && node -p "require('./pi/pi-durable/overlay/upstream-pin.json').sdk.members['@earendil-works/pi-images']")
  printf '%s\n' "{\"name\":\"pd-mismatch\",\"version\":\"1.0.0\",\"private\":true,\"overrides\":{\"@earendil-works/pi-durable\":{\"@earendil-works/pi-images\":\"0.1.0\"}}}" > "$box/pd-mismatch/package.json"
  out=$(pack_install_consumer_npm_install "$box" "$box/pd-mismatch" keep:pd-mismatch "$tgz" 2>&1) || {
    fail "[check-pack-install] pi-durable L3 (mismatch control) install failed:"; echo "$out" | tail -10 | sed 's/^/    /' >&2; return 1; }
  pkg="$box/pd-mismatch/node_modules/@junghanacs/entwurf"
  rc=0; out=$(cd "$box" && node "$pkg/mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-runtime.js" resolve 2>&1) || rc=$?
  if [ "$rc" -ne 3 ] || ! grep -q "pi-durable-sdk-mismatch: @earendil-works/pi-durable → @earendil-works/pi-images wants $pd_images_pin, binds 0.1.0" <<<"$out"; then
    fail "[QK:PACK-INSTALL-DURABLE-MISMATCH-REFUSED] [check-pack-install] pi-durable L3: an installed tree whose pi-durable binds pi-images 0.1.0 must be refused by name as pi-durable-sdk-mismatch (rc=$rc): $out"
    return 1
  fi
  rc=0; out=$(cd "$box" && node --input-type=module -e "import { pathToFileURL } from 'node:url'; await import('$pkg/pi/pi-durable/carrier-resolver.mjs'); const m = await import(pathToFileURL('$pkg/pi/pi-durable/carrier/runtime.js').href); console.log(typeof m.openDurable);" 2>&1) || rc=$?
  if [ "$rc" -ne 0 ] || [ "$out" != "function" ]; then
    fail "[check-pack-install] pi-durable L3: the control premise failed — the mixed tree was expected to still IMPORT (rc=$rc): $out"
    return 1
  fi
  echo "[check-pack-install] pi-durable L3: the mixed tree still imports, and the installed verifier refuses it as pi-durable-sdk-mismatch"

  # L4 — a THIRD-depth mismatch control on the same coherence axis. `[측정 2026-10-07]` npm 11 does not
  # produce this layout from an override (nested strategy included, it dedupes pi-durable's pi-ai to the
  # shared copy and overrides that), so it is CONSTRUCTED from real package bytes inside the already
  # proved L2 consumer: pi-durable gets its own same-version copy of the installed pi-ai, whose
  # pi-telemetry is the real published 1.0.3. Both the installed verifier and the independent oracle
  # must name the depth-3 edge; a walk that stopped at the carrier's own members would pass it.
  local l4_root="$box/pd-global/lib/node_modules" l4_tel="$box/pd-tel-103" l4_tel_ver="1.0.3"
  pkg="$l4_root/@junghanacs/entwurf"
  mkdir -p "$l4_tel" "$pkg/node_modules/@earendil-works/pi-durable/node_modules/@earendil-works"
  out=$(cd "$l4_tel" && npm pack "@earendil-works/pi-telemetry@$l4_tel_ver" --silent 2>&1 && tar -xzf ./*.tgz 2>&1) || {
    fail "[check-pack-install] could not fetch the real pi-telemetry 1.0.3 for the L4 control:"; echo "$out" | tail -5 | sed 's/^/    /' >&2; return 1; }
  local l4_ai="$pkg/node_modules/@earendil-works/pi-durable/node_modules/@earendil-works/pi-ai"
  cp -a "$(realpath "$pkg/node_modules/@earendil-works/pi-ai")" "$l4_ai"
  mkdir -p "$l4_ai/node_modules/@earendil-works"
  cp -a "$l4_tel/package" "$l4_ai/node_modules/@earendil-works/pi-telemetry"
  rc=0; out=$(cd "$box" && node "$pkg/mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-runtime.js" resolve 2>&1) || rc=$?
  if [ "$rc" -ne 3 ] || ! grep -q "pi-durable-sdk-mismatch: @earendil-works/pi-ai → @earendil-works/pi-telemetry wants $pin_ver, binds 1.0.3 at $(realpath "$l4_ai")/node_modules/@earendil-works/pi-telemetry" <<<"$out"; then
    fail "[QK:PACK-INSTALL-DURABLE-DEPTH3-REFUSED] [check-pack-install] pi-durable L4: a depth-3 pi-telemetry 1.0.3 under pi-durable's own pi-ai copy must be refused by name (rc=$rc): $out"
    return 1
  fi
  rc=0; out=$(cd "$box" && node --import "$pkg/pi/pi-durable/carrier-resolver.mjs" "$oracle_dir/oracle.mjs" "$pkg" "$l4_root" "$l1s/node_modules/@junghanacs/entwurf/package.json" "$box/pd-oracle/L4.json" 2>&1) || rc=$?
  if [ "$rc" -eq 0 ] || ! grep -q '"edgeMismatches":1' <<<"$out"; then
    fail "[check-pack-install] pi-durable L4: the independent oracle did not see exactly the one depth-3 mismatch (rc=$rc): $out"
    return 1
  fi
  echo "[check-pack-install] pi-durable L4: a constructed depth-3 pi-telemetry 1.0.3 is refused by the installed verifier and seen by the independent oracle"

  # (c) The public launch on L1s, through the installed bin: verifier → resolver → bootstrap → TUI
  # module → the carrier's real openDurable on the pinned SDK, whose own model resolution
  # (`findInitialAgentModel`) refuses a provider no catalog registers — `[측정 2026-10-07]` the
  # upstream message, before the overlay's exact-model check is reached. Offline (PI_OFFLINE),
  # sandbox HOME/agent dir, no credential; the contact's bridge
  # is spawned only at the birth, which this refusal precedes, so no citizen may exist after it.
  local launch_home="$box/pd-launch-home" launch_cwd="$box/pd-launch-cwd" launch_env=()
  mkdir -p "$launch_home/.pi/agent" "$launch_cwd"
  mapfile -t launch_env < <(pack_install_consumer_env "$launch_home")
  rc=0; out=$(cd "$launch_cwd" && env "${launch_env[@]}" PI_OFFLINE=1 "$l1s/node_modules/.bin/entwurf" pi-durable --provider entwurf-pack-probe --model no-such-model --width task-wide 2>&1 </dev/null) || rc=$?
  if [ "$rc" -eq 0 ] || ! grep -q 'Could not resolve model: Unknown provider "entwurf-pack-probe"' <<<"$out" || ! grep -q "at openDurable (file://.*/pi/pi-durable/carrier/runtime.js" <<<"$out" || grep -qE "pi-durable-(package-incomplete|carrier-drift|sdk-absent|sdk-mismatch)|ERR_MODULE_NOT_FOUND|ERR_UNSUPPORTED_ESM_URL_SCHEME" <<<"$out"; then
    fail "[QK:PACK-INSTALL-DURABLE-PUBLIC-LAUNCH] [check-pack-install] the installed 'entwurf pi-durable' did not reach the carrier openDurable's own model refusal on the pinned SDK (rc=$rc):"
    echo "$out" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  if ls "$launch_home/.pi/agent/meta-sessions" 2>/dev/null | grep -q .; then
    fail "[check-pack-install] the refused durable launch minted a meta record — a refusal before birth must leave no citizen"
    return 1
  fi
  echo "[check-pack-install] pi-durable public launch: the installed verb ran the carrier's openDurable on the pinned SDK, whose own model resolution refused the unregistered provider, before any birth"

  # (c2) #130 P2: ONE explicit operator module on the INSTALLED package. The synthetic fixture is
  # copied from this checkout into the sandbox — it never ships (test/ is outside the package files).
  # Its initialization appends `init` to the receipt this cell names; the same public launch must then
  # reach the same carrier model refusal, so the installed bootstrap loaded the module before the
  # runtime and the native registry installed its extension (carrier/runtime.js 159) before that
  # refusal (runtime.js 175). A module claiming an extension name the app installs itself is refused by
  # name before anything opens: no durable session directory, no citizen, in a fresh sandbox home.
  # Native SDK file opens here are ordinary (the module runs in the native process); none is judged.
  local mod_dir="$box/pd-module" mod_home="$box/pd-module-home" mod_env=()
  mkdir -p "$mod_dir" "$mod_home/.pi/agent"
  cp "$REPO_DIR/test/fixtures/pi-durable-native-module/mock.mjs" "$mod_dir/mock.mjs"
  printf 'export default { name: "subagent" };\n' > "$mod_dir/reserved.mjs"
  rc=0; out=$(cd "$launch_cwd" && env "${launch_env[@]}" PI_OFFLINE=1 MOCK_NATIVE_RECEIPT="$mod_dir/receipt.log" "$l1s/node_modules/.bin/entwurf" pi-durable --provider entwurf-pack-probe --model no-such-model --width task-wide --native-module "$mod_dir/mock.mjs" 2>&1 </dev/null) || rc=$?
  if [ "$rc" -eq 0 ] || [ "$(cat "$mod_dir/receipt.log" 2>/dev/null)" != "init" ] || ! grep -q 'Could not resolve model: Unknown provider "entwurf-pack-probe"' <<<"$out" || ! grep -q "at openDurable (file://.*/pi/pi-durable/carrier/runtime.js" <<<"$out" || grep -q "native-module-" <<<"$out"; then
    fail "[QK:PACK-INSTALL-DURABLE-NATIVE-MODULE] [check-pack-install] the installed 'entwurf pi-durable --native-module' did not initialize the module once and then reach the carrier openDurable's own model refusal (rc=$rc, receipt $(cat "$mod_dir/receipt.log" 2>/dev/null | tr '\n' ' ')):"
    echo "$out" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  mapfile -t mod_env < <(pack_install_consumer_env "$mod_home")
  rc=0; out=$(cd "$launch_cwd" && env "${mod_env[@]}" PI_OFFLINE=1 "$l1s/node_modules/.bin/entwurf" pi-durable --provider entwurf-pack-probe --model no-such-model --width task-wide --native-module "$mod_dir/reserved.mjs" 2>&1 </dev/null) || rc=$?
  if [ "$rc" -eq 0 ] || ! grep -q "native-module-name-reserved: .*subagent" <<<"$out" || grep -q "Unknown provider" <<<"$out" || [ -e "$mod_home/.pi/agent/experimental" ] || [ -e "$mod_home/.pi/agent/meta-sessions" ]; then
    fail "[QK:PACK-INSTALL-DURABLE-NATIVE-MODULE] [check-pack-install] the installed launch did not refuse a reserved-name module by name before anything opened (rc=$rc):"
    echo "$out" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] pi-durable native module: the installed bootstrap initialized one explicit module before the carrier's runtime (then the same model refusal), and refused a reserved extension name before anything opened"

  # (c3) #134: the paired --native-module-dir on the INSTALLED package. One named directory holding the
  # same synthetic module under a matching name beside a helper and a dotfile that would throw if
  # opened: the installed bootstrap must read only the top-level *.extension.mjs, initialize it once
  # (one `init` receipt) and reach the same carrier model refusal. A directory without a matching
  # module is refused by name before anything opens: no durable session directory, no citizen.
  local dir_mods="$box/pd-module-dir" dir_empty="$box/pd-module-dir-empty" dir_home="$box/pd-module-dir-home" dir_env=()
  mkdir -p "$dir_mods" "$dir_empty" "$dir_home/.pi/agent"
  cp "$REPO_DIR/test/fixtures/pi-durable-native-module/mock.mjs" "$dir_mods/10-mock.extension.mjs"
  printf 'throw new Error("pack-install: helper opened");\n' > "$dir_mods/helper.mjs"
  printf 'throw new Error("pack-install: dotfile opened");\n' > "$dir_mods/.hidden.extension.mjs"
  cp "$dir_mods/helper.mjs" "$dir_empty/index.mjs"
  rc=0; out=$(cd "$launch_cwd" && env "${launch_env[@]}" PI_OFFLINE=1 MOCK_NATIVE_RECEIPT="$dir_mods/receipt.log" "$l1s/node_modules/.bin/entwurf" pi-durable --provider entwurf-pack-probe --model no-such-model --width task-wide --native-module-dir "$dir_mods" 2>&1 </dev/null) || rc=$?
  if [ "$rc" -eq 0 ] || [ "$(cat "$dir_mods/receipt.log" 2>/dev/null)" != "init" ] || ! grep -q 'Could not resolve model: Unknown provider "entwurf-pack-probe"' <<<"$out" || ! grep -q "at openDurable (file://.*/pi/pi-durable/carrier/runtime.js" <<<"$out" || grep -q -e "native-module-" -e "pack-install: .* opened" <<<"$out"; then
    fail "[QK:PACK-INSTALL-DURABLE-NATIVE-MODULE-DIR] [check-pack-install] the installed 'entwurf pi-durable --native-module-dir' did not initialize exactly its one top-level *.extension.mjs and then reach the carrier openDurable's own model refusal (rc=$rc, receipt $(cat "$dir_mods/receipt.log" 2>/dev/null | tr '\n' ' ')):"
    echo "$out" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  mapfile -t dir_env < <(pack_install_consumer_env "$dir_home")
  rc=0; out=$(cd "$launch_cwd" && env "${dir_env[@]}" PI_OFFLINE=1 "$l1s/node_modules/.bin/entwurf" pi-durable --provider entwurf-pack-probe --model no-such-model --width task-wide --native-module-dir "$dir_empty" 2>&1 </dev/null) || rc=$?
  if [ "$rc" -eq 0 ] || ! grep -q "native-module-dir-empty: " <<<"$out" || grep -q -e "Unknown provider" -e "pack-install: .* opened" <<<"$out" || [ -e "$dir_home/.pi/agent/experimental" ] || [ -e "$dir_home/.pi/agent/meta-sessions" ]; then
    fail "[QK:PACK-INSTALL-DURABLE-NATIVE-MODULE-DIR] [check-pack-install] the installed launch did not refuse a directory without a module by name before anything opened (rc=$rc):"
    echo "$out" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] pi-durable module directory: the installed bootstrap initialized only the named directory's one top-level *.extension.mjs before the carrier's runtime (then the same model refusal), and refused a directory without a module before anything opened"

  # (c4) recall is built in: the INSTALLED bootstrap refuses a module that takes its extension or tool name before
  # anything opens, reading both names from the packaged file. The launches above already opened with it.
  printf 'export default { name: "entwurf-recall" };\n' > "$mod_dir/recall-name.mjs"
  printf 'export default { name: "own", tools: [{ name: "entwurf_recall" }] };\n' > "$mod_dir/recall-tool.mjs"
  local recall_case
  for recall_case in recall-name:entwurf-recall recall-tool:entwurf_recall; do
    rc=0; out=$(cd "$launch_cwd" && env "${mod_env[@]}" PI_OFFLINE=1 "$l1s/node_modules/.bin/entwurf" pi-durable --provider entwurf-pack-probe --model no-such-model --width task-wide --native-module "$mod_dir/${recall_case%%:*}.mjs" 2>&1 </dev/null) || rc=$?
    if [ "$rc" -eq 0 ] || ! grep -q "native-module-name-reserved: .*${recall_case#*:}" <<<"$out" || grep -q "Unknown provider" <<<"$out" || [ -e "$mod_home/.pi/agent/experimental" ]; then
      fail "[QK:PACK-INSTALL-DURABLE-RECALL] [check-pack-install] the installed launch did not refuse a module that takes the built-in ${recall_case#*:} name (rc=$rc):"
      echo "$out" | tail -15 | sed 's/^/    /' >&2
      return 1
    fi
  done
  echo "[check-pack-install] pi-durable recall: the installed bootstrap holds the built-in extension and tool names, and refused a module that takes either before anything opened"

  # (d) Host vs native are two subjects. The installed package's native SDK set is the pin (above);
  # the ordinary Pi HOST on PATH is judged by its OWN real `pi --version` against the derived range.
  # Real host binaries, no forged version: a sandbox install of the previous pi generation must make the
  # installed setup's pi row a named FAIL with ZERO Pi wiring while pi-durable still PASSes, and the
  # aligned host binary (the pinned version, installed above for L1) must be inside the range.
  # The previous host version is a variable, not a quoted `@pkg@x.y.z` spec: check-dep-versions reads
  # those specs as this repo's install pins, and this one is deliberately off the floor.
  local host_home host_proj host_old="$box/pd-host-old" host_env=() host_old_ver="1.2.0"
  # The range ceiling is the next minor of the pin, derived here rather than retyped at each bump.
  local pin_minor="${pin_ver#*.}"; pin_minor="${pin_minor%%.*}"
  local pin_ceiling="${pin_ver%%.*}.$((pin_minor + 1))"
  mkdir -p "$host_old"
  # The old-host fixture installs the members its own generation had. `[측정 2026-11-03]` pi-schema's
  # registry versions are 0.0.0-stage, 0.0.0 and 1.5.0 (#155: born with the 1.5 SDK), so it has no
  # release at the fixed old version. `[측정 2026-12-04]` pi-images is versioned on its own (0.1.1, born
  # with the 1.8 SDK, declared by pi-durable alone) and has no release there either (CI run 47367366172:
  # ETARGET pi-images@1.2.0). Those two are the members skipped here; the pinned/aligned cells keep them all.
  for spec in "${host_specs[@]}"; do
    [ "${spec%@*}" = '@earendil-works/pi-schema' ] && continue
    [ "${spec%@*}" = '@earendil-works/pi-images' ] && continue
    host_old_specs+=("${spec%@*}@$host_old_ver")
  done
  out=$(pack_install_consumer_npm_install "$box" "$host_old" fresh "${host_old_specs[@]}" 2>&1) || {
    fail "[check-pack-install] could not install the previous-host pi fixture ($host_old_ver):"; echo "$out" | tail -10 | sed 's/^/    /' >&2; return 1; }
  for cell in old aligned; do
    host_home="$box/pd-host-$cell-home"; host_proj="$box/pd-host-$cell-proj"
    mkdir -p "$host_home/.pi/agent" "$host_proj"
    mapfile -t host_env < <(pack_install_consumer_env "$host_home")
    local host_bin="$host_old/node_modules/.bin/pi"
    [ "$cell" = aligned ] && host_bin="$box/pd-aligned/node_modules/.bin/pi"
    rc=0; out=$(cd "$box" && env "${host_env[@]}" PI_BIN="$host_bin" CLAUDE_BIN="$box/definitely-absent" AGY_BIN="$box/definitely-absent" \
      COPILOT_BIN="$box/definitely-absent" CODEX_BIN="$box/definitely-absent" \
      "$l1s/node_modules/.bin/entwurf" setup "$host_proj" 2>&1) || rc=$?
    if ! grep -q "pi-durable: PASS" <<<"$out"; then
      fail "[check-pack-install] host $cell: the native pi-durable row must stay PASS whatever the PATH host is:"; echo "$out" | tail -20 | sed 's/^/    /' >&2; return 1
    fi
    if [ "$cell" = old ]; then
      if [ "$rc" -eq 0 ] || ! grep -q "pi: FAIL — detected pi $host_old_ver is outside the supported range >=$pin_ver <$pin_ceiling" <<<"$out" || [ -e "$host_proj/.pi" ] || [ -e "$host_home/.pi/agent/settings.json" ]; then
        fail "[QK:PACK-INSTALL-HOST-RANGE-SEPARATE] [check-pack-install] a real pi $host_old_ver host beside the $pin_ver native set must be a named pi FAIL with zero Pi wiring and a non-green setup (rc=$rc):"
        echo "$out" | tail -20 | sed 's/^/    /' >&2
        return 1
      fi
    elif grep -q "outside the supported range" <<<"$out"; then
      fail "[check-pack-install] host aligned: the pinned-version host binary was judged outside the range:"; echo "$out" | tail -20 | sed 's/^/    /' >&2; return 1
    fi
  done
  echo "[check-pack-install] host vs native: a real pi $host_old_ver host is a named pi FAIL with no wiring while pi-durable PASSes; the $pin_ver host binary is inside the range"
}

# The writable roots of ONE consumer sandbox, shared by every consumer subcall of
# check-pack-install that drives an installed `run.sh` writer. The writers resolve their agent
# dir as `${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}` (`resolve`/`install` below), so swapping HOME
# alone let an INHERITED PI_CODING_AGENT_DIR win and the consumer's user-scope registration land
# outside the sandbox (#125, measured 2026-10-01: an inherited agent dir received the npm
# consumer's settings.json while the gate looked under the temp HOME). Every root is named here,
# none is left to the caller's environment. One NAME=value per line; read with mapfile.
# #153 — the operator entrance on the actual npm consumer. The pnpm self-delete cell calls the
# deactivate script by absolute node path; this one goes the operator's way: the INSTALLED runtime's
# own bin exposes one `entwurf` into a bin dir first on PATH, that bare name answers help and
# withdraw, and the bare deactivate takes the link back with the runtime and the ledger. Journal,
# ledger and roots are seeded fixture history: no Pi wiring is made or measured, component teardown
# stays the source HAC gate's evidence, and no cache is seeded, so nothing here measures cache removal.
# Every call — the seeding and fact-reading node included — runs under env -i with the six consumer
# roots, a sandbox cwd and PATH = that bin dir then ten named tools (what run.sh, start.sh and the
# bridge's test.sh call), so no identity carrier, NODE_OPTIONS/NODE_PATH or host `entwurf` can answer
# instead. The whole helper runs under `||`, where errexit is off, so every write and read below
# fails by name. Step files under $o/steps last only until the parent's RETURN trap cleans up; a
# failing step prints its raw files, uncut, to the gate log before returning.
pack_install_operator_run() {  # dynamic scope: o B T s A R L J opl_env of pack_install_operator_cells
  (cd "$o/cwd" && env -i "PATH=$B:$T" "${opl_env[@]}" "$@")
}

pack_install_operator_facts() {
  pack_install_operator_run "$T/node" -e '
    const fs = require("fs");
    const [link, R, L, J, root] = process.argv.slice(1);
    const st = (p) => fs.lstatSync(p, { throwIfNoEntry: false });
    const read = (p) => (st(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null);
    const r = read(R), l = read(L), k = st(link);
    console.log([
      "link=" + (k ? (k.isSymbolicLink() ? fs.readlinkSync(link) : "not-a-symlink") : "absent"),
      "receipt=" + (r ? [Object.keys(r).sort().join(","), r.schemaVersion, r.phase, r.binDir, r.linkPath, r.target, r.runtimeRoot].join("|") : "absent"),
      "ledger=" + (l ? [l.schemaVersion, l.phase, l.components.map((c) => c.backend + ":" + c.state).join(",")].join("|") : "absent"),
      "journal=" + (st(J) ? "present" : "absent"),
      "runtime=" + (st(root) ? "present" : "absent"),
    ].join("\n"));' "$B/entwurf" "$R" "$L" "$J" "${A%/active}"
}

pack_install_operator_dump() {  # $1=step
  local f
  for f in "$s/$1".{want,rc,out,err,facts}; do
    [ -e "$f" ] || continue
    echo "    --- ${f##*/}"
    cat "$f"
  done >&2
}

pack_install_operator_step() {  # $1=step, rest=argv; the argv's own rc is data, recording it is not
  local name="$1" rc=0
  shift
  if ! { : >"$s/$name.out" && : >"$s/$name.err"; }; then
    fail "[check-pack-install] #153 operator entrance step $name: cannot open its stream files"
    return 1
  fi
  pack_install_operator_run "$@" >"$s/$name.out" 2>"$s/$name.err" || rc=$?
  if ! { echo "$rc" >"$s/$name.rc" && pack_install_operator_facts >"$s/$name.facts"; }; then
    fail "[check-pack-install] #153 operator entrance step $name: recording its rc or facts failed (rc=$rc)"
    pack_install_operator_dump "$name"
    return 1
  fi
}

pack_install_operator_expect() {  # $1=step $2=rc $3=facts [$4=stdout lines, else $s/$1.want]; rc 0 wants empty stderr
  if [ $# -ge 4 ] && ! printf '%s\n' "$4" >"$s/$1.want"; then
    fail "[check-pack-install] #153 operator entrance step $1: cannot write its expected stdout"
    pack_install_operator_dump "$1"
    return 1
  fi
  if [ "$(cat "$s/$1.rc")" = "$2" ] && cmp -s "$s/$1.want" "$s/$1.out" && [ "$(cat "$s/$1.facts")" = "$3" ] \
    && { [ "$2" != 0 ] || [ ! -s "$s/$1.err" ]; }; then
    return 0
  fi
  fail "[check-pack-install] #153 operator entrance step $1 — want rc=$2, stdout = $1.want, and facts:"
  sed 's/^/      /' <<<"$3" >&2
  pack_install_operator_dump "$1"
  return 1
}

pack_install_operator_cells() {
  local npm_tmp="$1" npmroot="$2" help_dir="$3"
  local o="$npm_tmp/operator" B T s A R L J linked receipt facts_linked facts_gone before after
  T="$o/tools" s="$o/steps"
  A="$o/.local/share/entwurf/herdr-plugin/runtime/active" J="$o/.local/share/entwurf/herdr-plugin/journal.json"
  R="$o/.local/state/entwurf/herdr-plugin/operator-link.json" L="$o/.local/state/entwurf/herdr-plugin/activation.json"
  local opl_env=()
  mapfile -t opl_env < <(pack_install_consumer_env "$o")
  if ! { [ "${#opl_env[@]}" -eq 6 ] && mkdir -p "$o/bin" "$T" "$s" "$o/cwd" "$A" "${L%/*}" && B=$(cd -P "$o/bin" && pwd) \
    && (for tool in bash node dirname readlink mktemp env grep tail python3 rm; do
      p=$(command -v "$tool") && ln -s "$p" "$T/$tool" || exit 1
    done) \
    && cp -R "$npmroot/node_modules" "$A/node_modules" \
    && pack_install_operator_run "$T/node" -e 'const fs=require("fs"),path=require("path");const [home,active,journal,ledger]=process.argv.slice(1);const version=JSON.parse(fs.readFileSync(path.join(active,"node_modules","@junghanacs","entwurf","package.json"),"utf8")).version;const artifactIdentity={kind:"herdr-checkout",repository:"junghan0611/entwurf",commit:"c".repeat(40),packageName:"@junghanacs/entwurf",packageVersion:version,observedDigest:"sha256-"+"a".repeat(64)};fs.writeFileSync(journal,JSON.stringify({schemaVersion:2,phase:"runtime-ready",runtimeRoot:active,artifactIdentity,previousRuntime:null}));fs.writeFileSync(ledger,JSON.stringify({schemaVersion:2,phase:"active",runtimeRoot:active,artifactIdentity,piAgentDir:{path:path.join(home,".pi","agent"),source:"PI_CODING_AGENT_DIR"},claudeConfigDir:{path:path.join(home,".claude"),source:"default"},claudeUserConfig:{path:path.join(home,".claude.json"),source:"HOME"},activatedBackends:["pi"],components:[{backend:"pi",state:"active"}]}));' "$o" "$A" "$J" "$L"; }; then
    fail "[check-pack-install] #153 operator entrance setup (sandbox, ten tools, runtime copy, seeded history) failed"
    return 1
  fi

  linked="$A/node_modules/.bin/entwurf"
  receipt="binDir,linkPath,phase,runtimeRoot,schemaVersion,target|1|linked|$B|$B/entwurf|$linked|$A"
  facts_linked=$(printf 'link=%s\nreceipt=%s\nledger=3|active|pi:active\njournal=present\nruntime=present' "$linked" "$receipt")
  facts_gone=$'link=absent\nreceipt=absent\nledger=3|active|pi:active\njournal=present\nruntime=present'

  pack_install_operator_step 01-expose "$linked" herdr-plugin-expose-operator --bin-dir "$B" || return 1
  pack_install_operator_expect 01-expose 0 "$facts_linked" "[herdr-operator-link] linked $B/entwurf -> $linked" || return 1
  pack_install_operator_step 02-help entwurf --help || return 1
  if ! cp "$help_dir/checkout.out" "$s/02-help.want"; then
    fail "[check-pack-install] #153 operator entrance step 02-help: cannot copy the checkout's help bytes"
    pack_install_operator_dump 02-help
    return 1
  fi
  pack_install_operator_expect 02-help 0 "$facts_linked" || return 1
  pack_install_operator_step 03-checkout-command-help bash "$REPO_DIR/run.sh" help herdr-plugin-expose-operator || return 1
  if [ "$(cat "$s/03-checkout-command-help.rc")" != 0 ] || [ ! -s "$s/03-checkout-command-help.out" ]; then
    fail "[check-pack-install] #153 checkout \`run.sh help herdr-plugin-expose-operator\` gave no reference bytes"
    pack_install_operator_dump 03-checkout-command-help
    return 1
  fi
  pack_install_operator_step 03-command-help entwurf help herdr-plugin-expose-operator || return 1
  if ! cp "$s/03-checkout-command-help.out" "$s/03-command-help.want"; then
    fail "[check-pack-install] #153 operator entrance step 03-command-help: cannot copy the checkout's command help"
    pack_install_operator_dump 03-command-help
    return 1
  fi
  pack_install_operator_expect 03-command-help 0 "$facts_linked" || return 1
  pack_install_operator_step 04-withdraw entwurf herdr-plugin-withdraw-operator || return 1
  pack_install_operator_expect 04-withdraw 0 "$facts_gone" "[herdr-operator-link] withdrew $B/entwurf" || return 1
  pack_install_operator_step 05-expose-again "$linked" herdr-plugin-expose-operator --bin-dir "$B" || return 1
  pack_install_operator_expect 05-expose-again 0 "$facts_linked" "[herdr-operator-link] linked $B/entwurf -> $linked" || return 1

  # Fixture transition: the components are recorded removed, as a finished component teardown leaves them.
  if ! pack_install_operator_run "$T/node" -e 'const fs=require("fs");const p=process.argv[1];const l=JSON.parse(fs.readFileSync(p,"utf8"));l.phase="deactivating";l.components=[{backend:"pi",state:"removed"}];fs.writeFileSync(p,JSON.stringify(l));' "$L"; then
    fail "[check-pack-install] #153 operator entrance: the fixture transition to deactivating/pi:removed failed"
    return 1
  fi
  pack_install_operator_step 06-deactivate entwurf herdr-plugin-deactivate || return 1
  pack_install_operator_expect 06-deactivate 0 $'link=absent\nreceipt=absent\nledger=absent\njournal=absent\nruntime=absent' \
    $'[herdr-plugin-deactivate] preflight-all ok (nothing left to undo)\n[herdr-plugin-deactivate] done: operator-link -> runtime -> ledger' || return 1

  # No ledger: a certified receipt and its (now dangling) link are named leftovers, by the SURVIVING
  # original install — the bin that exposed them deleted itself above — and nothing is removed.
  if ! { mkdir -p "${R%/*}" \
    && printf '{"schemaVersion":1,"phase":"linked","binDir":"%s","linkPath":"%s/entwurf","target":"%s","runtimeRoot":"%s"}\n' "$B" "$B" "$linked" "$A" >"$R" \
    && ln -s "$linked" "$B/entwurf" \
    && before=$(pack_install_operator_facts && sha256sum "$R" && ls -A "$B" "${R%/*}"); }; then
    fail "[check-pack-install] #153 operator entrance: seeding the no-ledger receipt/link or its before-snapshot failed"
    return 1
  fi
  pack_install_operator_step 07-orphan "$npmroot/node_modules/.bin/entwurf" herdr-plugin-deactivate || return 1
  if ! after=$(pack_install_operator_facts && sha256sum "$R" && ls -A "$B" "${R%/*}"); then
    fail "[check-pack-install] #153 operator entrance: the no-ledger after-snapshot failed"
    pack_install_operator_dump 07-orphan
    return 1
  fi
  if [ "$(cat "$s/07-orphan.rc")" != 1 ] || [ "$before" != "$after" ] \
    || ! grep -qF "deactivate-unattributed-leftovers" "$s/07-orphan.err" || ! grep -qF "operator-link-receipt ($R)" "$s/07-orphan.err" \
    || ! grep -qF "operator-link ($B/entwurf)" "$s/07-orphan.err"; then
    fail "[check-pack-install] #153 no-ledger operator leftovers were not a named exit 1 with nothing removed:"
    { echo "    --- before"; echo "$before"; echo "    --- after"; echo "$after"; } >&2
    pack_install_operator_dump 07-orphan
    return 1
  fi
  echo "[check-pack-install] #153 operator entrance on the npm consumer: installed expose -> bare help/withdraw -> expose -> bare deactivate took link, runtime and ledger back; no-ledger leftovers named by the surviving install"
}

pack_install_consumer_env() {
  local h="$1"
  printf '%s\n' \
    "HOME=$h" \
    "XDG_CONFIG_HOME=$h/.config" \
    "XDG_DATA_HOME=$h/.local/share" \
    "XDG_STATE_HOME=$h/.local/state" \
    "XDG_CACHE_HOME=$h/.cache" \
    "PI_CODING_AGENT_DIR=$h/.pi/agent"
}

# Self-test of the consumer roots, snapshot-safe like the pin matcher: under a POISONED inherited
# environment every root a consumer subcall sees must sit inside the consumer home. Runs first
# inside check-pack-install too, so the heavy gate cannot proceed on a leaking root set.
# A LOCAL npm install into a consumer root this gate owns — the one way the five real consumer cells
# below install the candidate. `[측정 2026-12-03, #180]` a stray `/tmp/package.json` on the operator
# host made a bare `npm install <tgz>` in a fixture under /tmp climb to that ancestor manifest and
# install THERE: the fixture stayed empty (the gate went red as "consumer did not receive"), the
# ancestor's package.json, lock and node_modules were rewritten. So, before anything is written:
#   - the fixture and the root both exist already (the caller creates the root; nothing is created
#     here before the checks), both resolve, the root is a canonical strict descendant of the
#     fixture and no component of its path is a symlink (realpath == path as given);
#   - the root carries no `.npmrc`, and no symlink at `package.json`, `package-lock.json` or
#     `node_modules` (a dangling link counts) — a link there would carry the write out of the root;
#   - the root carries its OWN manifest: `fresh` writes a private one and refuses a pre-existing
#     entry; `keep:<name>` requires the caller's regular, owner-owned package.json whose `name` is
#     exactly <name> (the pd-mismatch cell plants its overrides itself and names them);
#   - npm runs under a MINIMAL environment (`env -i`: PATH, a private HOME and TMPDIR, no ambient
#     npm_config_* or NODE_OPTIONS), with an exclusively created 0700 private dir inside the fixture
#     holding its user config, its global config and its cache, a fixed cwd, `--prefix <root>` and
#     `--workspaces=false`;
#   - `npm prefix` under exactly that environment must answer the root itself — asked first,
#     read-only.
# Afterwards the installed package dir, where one is expected, must be a real directory under the
# root (`pack_install_consumer_installed_dir_ok`). Not a general npm wrapper: exactly the
# arguments the five local-install cells and the canary need, nothing configurable beyond them.
pack_install_consumer_npm_install() {
  local fixture="$1" root="$2" manifest="$3"; shift 3
  local fixture_real root_real priv prefix_seen entry keep_name seen_name
  [ -d "$fixture" ] && [ ! -L "$fixture" ] || { fail "[consumer-install] fixture $fixture is not an existing directory"; return 1; }
  fixture_real=$(realpath -e -- "$fixture" 2>/dev/null) || { fail "[consumer-install] fixture $fixture does not resolve"; return 1; }
  [ -d "$root" ] && [ ! -L "$root" ] || { fail "[consumer-install] consumer root $root must exist as a real directory before the install (the caller creates it)"; return 1; }
  root_real=$(realpath -e -- "$root" 2>/dev/null) || { fail "[consumer-install] consumer root $root does not resolve"; return 1; }
  case "$root_real" in
    "$fixture_real"/?*) ;;
    *) fail "[consumer-install] consumer root $root_real is not a strict descendant of the fixture $fixture_real"; return 1 ;;
  esac
  if [ "$root_real" != "$root" ]; then
    fail "[consumer-install] consumer root path $root carries a symlink (resolves to $root_real); refusing to write through it"
    return 1
  fi
  if [ ! -O "$root_real" ]; then
    fail "[consumer-install] consumer root $root_real is not owned by this user"
    return 1
  fi
  for entry in .npmrc package.json package-lock.json node_modules; do
    if [ -L "$root_real/$entry" ]; then
      fail "[consumer-install] consumer root carries a symlink at $entry (dangling or not); refusing"
      return 1
    fi
  done
  if [ -e "$root_real/.npmrc" ]; then
    fail "[consumer-install] consumer root carries a project .npmrc; this install takes no project config"
    return 1
  fi
  case "$manifest" in
    fresh)
      if [ -e "$root_real/package.json" ]; then
        fail "[consumer-install] fresh consumer root $root_real already carries a package.json"
        return 1
      fi
      printf '%s\n' '{ "name": "entwurf-consumer-fixture", "version": "0.0.0", "private": true }' > "$root_real/package.json"
      ;;
    keep:?*)
      keep_name="${manifest#keep:}"
      if [ ! -f "$root_real/package.json" ] || [ ! -O "$root_real/package.json" ]; then
        fail "[consumer-install] keep: consumer root $root_real has no regular, owner-owned package.json of its own"
        return 1
      fi
      seen_name=$(node -p "JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).name" "$root_real/package.json" 2>/dev/null)
      if [ "$seen_name" != "$keep_name" ]; then
        fail "[consumer-install] keep: the consumer root's manifest names ${seen_name:-nothing}, expected $keep_name"
        return 1
      fi
      ;;
    *) fail "[consumer-install] manifest mode must be fresh or keep:<name>, got $manifest"; return 1 ;;
  esac
  # Exclusively created, 0700, inside the fixture: user config, global config (two distinct empty
  # files — npm refuses one path loaded as both), cache, and a HOME/TMPDIR for npm itself.
  priv=$(umask 077 && mktemp -d "$fixture_real/.npm-consumer.XXXXXX") || { fail "[consumer-install] cannot create the private npm dir"; return 1; }
  chmod 700 "$priv" && mkdir -m 700 "$priv/cache" "$priv/home" "$priv/tmp" && (umask 077 && : > "$priv/rc-user" && : > "$priv/rc-global") || {
    fail "[consumer-install] cannot populate the private npm dir $priv"; return 1; }
  local -a npm_env=(env -i PATH="$PATH" HOME="$priv/home" TMPDIR="$priv/tmp" NO_COLOR=1 \
    npm_config_cache="$priv/cache" npm_config_userconfig="$priv/rc-user" npm_config_globalconfig="$priv/rc-global" npm_config_update_notifier=false)
  prefix_seen=$(cd "$root_real" && "${npm_env[@]}" npm prefix 2>&1) || {
    fail "[consumer-install] npm prefix failed in $root_real: $prefix_seen"; return 1; }
  if [ "$prefix_seen" != "$root_real" ]; then
    fail "[consumer-install] npm would install into $prefix_seen, not the consumer root $root_real (an ancestor manifest or node_modules would receive the write); nothing was installed"
    return 1
  fi
  (cd "$root_real" && "${npm_env[@]}" npm install --prefix "$root_real" --workspaces=false --ignore-scripts --no-audit --no-fund "$@")
}

# The installed package dir a local consumer install produced must be a real directory strictly
# under its root — the second half of the containment, read after the write.
pack_install_consumer_installed_dir_ok() {
  local root="$1" pkg="$2" root_real pkg_real
  root_real=$(realpath -e -- "$root" 2>/dev/null) || return 1
  [ -d "$pkg" ] && [ ! -L "$pkg" ] || return 1
  pkg_real=$(realpath -e -- "$pkg" 2>/dev/null) || return 1
  case "$pkg_real" in "$root_real"/?*) return 0 ;; *) return 1 ;; esac
}

check_pack_consumer_roots() {
  local h="/pack-consumer-home" roots=() seen line
  mapfile -t roots < <(pack_install_consumer_env "$h")
  seen=$(env HOME=/poisoned/home XDG_CONFIG_HOME=/poisoned/config XDG_DATA_HOME=/poisoned/data \
    XDG_STATE_HOME=/poisoned/state XDG_CACHE_HOME=/poisoned/cache PI_CODING_AGENT_DIR=/poisoned/agent \
    "${roots[@]}" sh -c 'printf "%s\n" "$HOME" "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$XDG_STATE_HOME" "$XDG_CACHE_HOME" "$PI_CODING_AGENT_DIR"')
  while IFS= read -r line; do
    case "$line" in
      "$h" | "$h"/*) ;;
      *)
        fail "[QK:PACK-INSTALL-CONSUMER-ROOTS-CONTAINED] every writable root of a consumer subcall must be inside its own consumer home ($h) whatever the caller inherited — got: $(printf '%s' "$seen" | tr '\n' ' ')"
        return 1
        ;;
    esac
  done <<<"$seen"
  # Synthetic, offline canary for the local-install helper above (#180, the stray /tmp manifest).
  # A parent carrying a manifest, a lock and a node_modules — the shape an ancestor project root
  # has — with a child consumer root under it: the helper must install a dependency-free synthetic
  # tarball INTO the child (its private manifest and a lock written there, the package dir real and
  # under the child) while EVERYTHING under the parent except the child subtree keeps its inventory
  # — every path, its type and, for regular files, its sha256. `--offline`, so no registry is
  # consulted and the cell cannot pass by fetching anything. The synthetic `npm pack` runs under the
  # same minimal private environment the helper uses.
  local canary parent child pkg_src canary_tgz canary_priv before after out why=""
  canary=$(umask 077 && mktemp -d -t entwurf-consumer-canary.XXXXXX) || { fail "[check-pack-consumer-roots] canary: no fixture dir"; return 1; }
  parent="$canary/parent"; child="$parent/child"; pkg_src="$canary/pkg"; canary_priv="$canary/.npm-pack"
  mkdir -p "$parent/node_modules" "$child" "$pkg_src" && mkdir -m 700 "$canary_priv" "$canary_priv/cache" "$canary_priv/home" "$canary_priv/tmp" && (umask 077 && : > "$canary_priv/rc-user" && : > "$canary_priv/rc-global") || {
    fail "[check-pack-consumer-roots] canary: cannot build the fixture"; rm -rf "$canary"; return 1; }
  printf '%s\n' '{ "name": "ancestor-project", "version": "9.9.9", "private": true, "dependencies": {} }' > "$parent/package.json"
  printf '%s\n' '{ "name": "ancestor-project", "version": "9.9.9", "lockfileVersion": 3, "packages": {} }' > "$parent/package-lock.json"
  printf '%s\n' '{ "name": "ancestor-project", "lockfileVersion": 3, "packages": {} }' > "$parent/node_modules/.package-lock.json"
  printf '%s\n' '{ "name": "entwurf-consumer-canary", "version": "0.0.1", "private": false }' > "$pkg_src/package.json"
  # Inventory of the parent with the child subtree excluded: path, type, sha256 of regular files.
  pack_install_canary_inventory() {
    (cd "$1" && find . -path ./child -prune -o -print0 | sort -z | while IFS= read -r -d '' e; do
      if [ -L "$e" ]; then printf 'L %s\n' "$e"; elif [ -d "$e" ]; then printf 'D %s\n' "$e"; elif [ -f "$e" ]; then printf 'F %s %s\n' "$(sha256sum <"$e" | cut -d" " -f1)" "$e"; else printf 'O %s\n' "$e"; fi
    done)
  }
  if ! canary_tgz=$(cd "$pkg_src" && env -i PATH="$PATH" HOME="$canary_priv/home" TMPDIR="$canary_priv/tmp" NO_COLOR=1 npm_config_cache="$canary_priv/cache" npm_config_userconfig="$canary_priv/rc-user" npm_config_globalconfig="$canary_priv/rc-global" npm_config_update_notifier=false npm pack --silent --ignore-scripts 2>/dev/null | tail -1) || [ ! -f "$pkg_src/$canary_tgz" ]; then
    why="could not pack the synthetic package under the minimal private environment"
  else
    before=$(pack_install_canary_inventory "$parent")
    if ! out=$(pack_install_consumer_npm_install "$canary" "$child" fresh --offline "$pkg_src/$canary_tgz" 2>&1); then
      why="the bounded consumer install refused or failed under a parent that carries a manifest:"$'\n'"$(printf '%s\n' "$out" | tail -6 | sed 's/^/    /')"
    else
      after=$(pack_install_canary_inventory "$parent")
      if [ "$before" != "$after" ]; then
        why="the PARENT changed (child-excluded inventory of path/type/sha256 differs):"$'\n'"$(diff <(printf '%s\n' "$before") <(printf '%s\n' "$after") | head -8 | sed 's/^/    /')"
      elif [ "$(node -p "JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).name" "$child/package.json" 2>/dev/null)" != "entwurf-consumer-fixture" ] ||
          [ ! -f "$child/package-lock.json" ] || [ -L "$child/package-lock.json" ]; then
        why="the CHILD lacks its own private manifest or its lock after the install"
      elif ! pack_install_consumer_installed_dir_ok "$child" "$child/node_modules/entwurf-consumer-canary" ||
          [ "$(node -p "JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).version" "$child/node_modules/entwurf-consumer-canary/package.json" 2>/dev/null)" != "0.0.1" ]; then
        why="the CHILD did not receive the package as a real directory under its own root"
      fi
    fi
  fi
  unset -f pack_install_canary_inventory
  rm -rf "$canary"
  if [ -n "$why" ]; then
    fail "[QK:PACK-INSTALL-CONSUMER-NPM-CONTAINED] canary: $why"
    return 1
  fi
  echo "[check-pack-consumer-roots] ok — a bounded local install under a parent that carries a manifest, lock and node_modules landed in the child only (offline synthetic package under a minimal private npm environment; the parent's child-excluded inventory unchanged)"
  echo "[check-pack-consumer-roots] ok — HOME, the four XDG roots and PI_CODING_AGENT_DIR of a consumer subcall all resolve inside the consumer home under a poisoned inherited environment"
}

# Hand-built oracle for the REAL consumer run: check-pack-install exports a sentinel agent dir for
# its whole body, standing in for whatever a caller inherits; a subcall that falls back to it
# writes there, and this names the stage that did.
pack_install_sentinel_untouched() {
  local sentinel="$1" stage="$2" found
  found=$(find "$sentinel" -mindepth 1 2>/dev/null | head -5)
  if [ -n "$found" ]; then
    fail "[QK:PACK-INSTALL-INHERITED-AGENTDIR-UNTOUCHED] $stage wrote into the inherited PI_CODING_AGENT_DIR instead of its own consumer sandbox:"
    printf '%s\n' "$found" | sed 's/^/    /' >&2
    return 1
  fi
}

_check_pack_install_impl() {
  check_pack_pin_matcher || return 1
  check_pack_argv_matcher || return 1
  check_pack_consumer_roots || return 1

  # Heavy publish gate. Runs the remaining three checks in #13's
  # publish checklist that check_pack (dry-run only) does not cover:
  #
  #   2. actual `npm pack` — produces the real tarball
  #   3. `tar -tf` — cross-checks contents against dry-run invariants
  #   4. fresh-temp project local install smoke — pnpm add the tarball
  #      with required peers, then import('@junghanacs/entwurf/package.json')
  #      to confirm the installed shape resolves end-to-end.
  #
  # Excluded from the default `pnpm check` because the install smoke
  # spends 5-15s on dependency resolution. Wired into prepublishOnly
  # so `npm publish` cannot succeed if the actual install path is
  # broken even when dry-run invariants look fine.
  #
  # Force --dry-run=false because `npm publish --dry-run` exports
  # npm_config_dry_run=true into lifecycle scripts. Without the explicit
  # override, this nested actual-pack smoke prints the tarball name but
  # does not write the .tgz file, causing prepublishOnly to fail before
  # a real publish can be exercised.
  section "publish install smoke (actual pack + tar + fresh install)"

  local version tgz_name tgz_path
  version=$(node -p "require('${REPO_DIR}/package.json').version")
  # Scoped npm packages produce a tarball named "<scope>-<name>-<version>.tgz"
  # where the `@` is stripped and `/` becomes `-`. For `@junghanacs/entwurf`
  # that lands as `junghanacs-entwurf-<version>.tgz`. Hardcoded against
  # the scope above so a name change cannot silently slide past this gate.
  tgz_name="junghanacs-entwurf-${version}.tgz"
  # Pack into a UNIQUE per-run dir, never the repo root. Writing/removing a fixed
  # ${REPO_DIR}/<tgz> pollutes the working tree (a crash leaves a stray tarball) AND
  # lets two concurrent packs corrupt/delete each other's artifact ("tarball data
  # seems corrupted" / ENOENT; a half-installed package then fails the later
  # install-meta-bridge check downstream). A per-run pack dir makes the tarball
  # instance-private end-to-end — every consumer below + the trap follow $pack_tmp.
  local pack_tmp
  pack_tmp=$(mktemp -d -t entwurf-pack.XXXXXX)
  tgz_path="${pack_tmp}/${tgz_name}"
  # Stand-in for an inherited agent dir, scoped to this function: no consumer subcall may fall
  # back to it (pack_install_sentinel_untouched). It also keeps the caller's own one out of reach.
  local agentdir_sentinel="${pack_tmp}/inherited-agent-dir"
  mkdir -p "$agentdir_sentinel"
  local -x PI_CODING_AGENT_DIR="$agentdir_sentinel"

  # 0.12.1 C — stale-dist guard. `tsc` emit does NOT prune orphaned files from
  # outDir, and `files: ["mcp/"]` would carry any leftover dist file into the
  # tarball. build-bridge therefore `rm -rf`s dist before emit. Prove it: plant a
  # sentinel in dist, then assert the pack's prepack (build-bridge) wiped it so it
  # never reaches the tarball. Without the clean step this sentinel ships.
  local stale_probe="${REPO_DIR}/mcp/entwurf-bridge/dist/__stale_probe__.js"
  mkdir -p "$(dirname "$stale_probe")"
  printf 'module.exports = "stale";\n' > "$stale_probe"

  echo "[check-pack-install] npm pack -> ${tgz_name}"
  # with-dist-lock: same whole-pack serialization as check-pack — this heavy gate
  # and a background check-pack (via `pnpm run check:full`) both pack, and unserialized they
  # race the shared dist dir. The stale-dist sentinel planted just above still
  # proves build-bridge's own `rm -rf dist` clean step under the lock.
  (cd "$REPO_DIR" && bash scripts/with-dist-lock.sh npm pack --dry-run=false --pack-destination "$pack_tmp" 2>&1 | tail -1) || {
    fail "[check-pack-install] npm pack failed"
    return 1
  }

  if [ ! -f "$tgz_path" ]; then
    fail "[check-pack-install] tarball not produced: $tgz_path"
    return 1
  fi

  # tar -tf invariants — cross-check against dry-run shape. Same
  # required/forbidden axes as check_pack; if they disagree, the
  # dry-run resolver and the actual tarball diverged (npm bug or
  # files allowlist drift) and publish must not proceed.
  local tar_files pass=1 f pat
  tar_files=$(tar -tf "$tgz_path" | sed 's|^package/||' | grep -v '/$' || true)

  # 0.12.1 C — the planted stale sentinel must NOT have survived into the tarball.
  # If it did, build-bridge's `rm -rf dist` clean step regressed and stale/orphan
  # emit can ship. (See the plant just before npm pack above.)
  if grep -qxF "mcp/entwurf-bridge/dist/__stale_probe__.js" <<<"$tar_files"; then
    rm -rf "$pack_tmp"
    fail "[check-pack-install] stale dist file shipped — build-bridge did not clean dist before emit (orphan-emit publish risk)"
    return 1
  fi

  # Required tarball contents. The old 0.11.0 ACP root files (index.ts,
  # acp-bridge.ts, event-mapper.ts, engraving.ts, pi-context-augment.ts,
  # pi-extensions/entwurf.ts) were removed on v2-only and are GONE — keeping them
  # here made this heavy gate silently RED (publish-blocking) while the deterministic floor
  # (check:full runs only check-pack, not check-pack-install) stayed green. The ACP
  # plugin re-enters on v2 as the provider entry + lib/acp/* modules below.
  local tar_required=(
    "package.json" "README.md" "LICENSE" "CHANGELOG.md"
    "protocol.js" "run.sh"
    "ENTWURF-CLI.json" "scripts/cli-help.mjs"
    "team.json.example" "docs/setup-clean-host.md"
    "pi-extensions/acp-provider.ts"
    "pi-extensions/lib/acp/models.ts" "pi-extensions/lib/acp/model-ids.js" "pi-extensions/lib/acp/backend.ts"
    "pi-extensions/lib/acp/overlay.ts" "pi-extensions/lib/acp/tool-surface.ts"
    "pi-extensions/lib/acp/event-mapper.ts" "pi-extensions/lib/acp/context.ts"
    "pi-extensions/lib/acp/agy-acp-hook.mjs"
    "pi-extensions/entwurf-control.ts"
    "pi-extensions/model-lock.ts" "pi-extensions/lib/entwurf-core.ts"
    "mcp/entwurf-bridge/src/index.ts"
    # 0.12.1 C — prepack-built node_modules-safe boot artifact (see check-pack).
    "mcp/entwurf-bridge/dist/mcp/entwurf-bridge/src/index.js"
    # 0.12.4 — prebuilt node_modules-safe store-scan artifact for the doctor
    # (see check-pack). The installed-scan smoke below runs exactly this file.
    "mcp/entwurf-bridge/dist/scripts/meta-bridge-store-doctor.js"
    # 0.12.7 — node_modules-safe agy PreInvocation hook. The installed bin smoke
    # below executes this exact compiled leaf from under node_modules.
    "mcp/entwurf-bridge/dist/scripts/agy-imprint.js"
    # 0.12.7 — the three operator commands (see check-pack). The installed-command
    # regression below drives each one through the real `entwurf` bin.
    "mcp/entwurf-bridge/dist/scripts/doctor-pi-provider.js"
    "mcp/entwurf-bridge/dist/scripts/new-session-id.js"
    "mcp/entwurf-bridge/dist/scripts/meta-bridge-prune.js"
    # #81 — the boot probe the installed doctor imports (see check-pack).
    "mcp/entwurf-bridge/dist/scripts/probe-bridge-command.js"
    # The generation verb (see check-pack). The installed-command regression below
    # opens a fresh generation on a 0-record sandbox through the real bin.
    "mcp/entwurf-bridge/dist/scripts/meta-bridge-fresh-cut.js"
    # #65 — the owner-normalized store projection (see check-pack).
    "mcp/entwurf-bridge/dist/scripts/meta-facts.js"
    # #116 M2-a — the owner-normalized peer projection (see check-pack).
    "mcp/entwurf-bridge/dist/scripts/peer-facts.js"
    # #173 — `entwurf resume` and the two libs it adds (see check-pack). The installed-command
    # regression below drives it through the real bin.
    "mcp/entwurf-bridge/dist/scripts/resume.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/resume-cli.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/visible-resume-launch.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/resume-picker.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/resume-picker-rows.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/resume-picker-production.js"
    # #107 — the receiving host's entry the sender's ssh runs (run_ts twin), plus the three
    # remote-pair libs the bridge's entwurf_v2 handler and that entry import.
    "mcp/entwurf-bridge/dist/scripts/remote-pair-receive.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/remote-pair-receive.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/remote-pair-send.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/remote-pair-transport.js"
    # #160 — the OpenClaw send, read-only address and birth entries (run_ts twins),
    # plus their leaf libs and the OpenClaw libs the native-push adapter imports.
    "mcp/entwurf-bridge/dist/scripts/openclaw-send.js"
    "mcp/entwurf-bridge/dist/scripts/openclaw-address.js"
    "mcp/entwurf-bridge/dist/scripts/openclaw-birth.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-send.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-address.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-birth.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-citizens.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/native-push/openclaw-gateway.js"
    # 0.12.5 — node_modules-safe plugin hook + lib (see check-pack). The installed
    # hook regression below runs exactly this compiled JS from under node_modules.
    "mcp/entwurf-bridge/dist/pi-extensions/meta-bridge-hook.js"
    # #82 — the Copilot birth entry's compiled closure, for the same node_modules
    # strip-types refusal that forces the Claude one.
    "mcp/entwurf-bridge/dist/pi-extensions/meta-bridge-hook-copilot.js"
    # The `{v,task}` bootstrap payload leaf: pi/pi-durable/bootstrap.mjs imports this compiled
    # path by name, so it is pinned by name rather than left to the emit graph.
    "mcp/entwurf-bridge/dist/pi-extensions/lib/bootstrap-payload.js"
    "mcp/entwurf-bridge/dist/pi-extensions/meta-bridge-pi-durable.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-runtime.js"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-fresh-preflight.js"
    "pi/pi-durable/bootstrap.mjs"
    "pi/pi-durable/overlay/upstream-pin.json"
    "pi/pi-durable/carrier-resolver.mjs"
    "pi/pi-durable/carrier-relocation.mjs"
    "pi/pi-durable/extensions/entwurf-recall.mjs"
    "pi/pi-durable/carrier/runtime.js"
    "pi/pi-durable/carrier/tui.js"
    "pi/pi-durable/carrier/harness-setup.js"
    "pi/pi-durable/carrier/prompt.js"
    "pi/pi-durable/carrier/sessions.js"
    "pi/pi-durable/carrier/session-name.js"
    "pi/pi-durable/carrier/program-status.js"
    "pi/pi-durable/carrier/subagent.js"
    "pi/pi-durable/carrier/LICENSE"
    "mcp/entwurf-bridge/dist/pi-extensions/lib/meta-session.js"
    "scripts/postinstall-chmod.cjs"
    "pi/entwurf-capabilities.json"
    "pi/meta-bridge/.claude-plugin/marketplace.json"
    "pi/meta-bridge/entwurf-meta-receive/.claude-plugin/plugin.json"
    "pi/meta-bridge/entwurf-meta-receive/hooks/hooks.json"
    "pi/meta-bridge/entwurf-meta-receive/scripts/doorbell.sh"
    # 0.12.8 (#51) — see check-pack: the exec form's executable and the floor helper
    # both callers source. The install smoke below asserts the ASSEMBLED launcher is
    # executable; this asserts the artifact it is assembled FROM actually shipped.
    "pi/meta-bridge/entwurf-meta-receive/scripts/hook-launch.sh"
    # #82 — the Copilot BIRTH unit. It is a SECOND marketplace root, not a second
    # plugin inside the Claude one: the Claude installer assembles one root and copies
    # one plugin out of it, so a shared marketplace.json would publish a `source` the
    # assembly does not contain. Same per-FILE listing discipline as the Claude unit.
    "pi/meta-bridge-copilot/.claude-plugin/marketplace.json"
    "pi/meta-bridge-copilot/entwurf-meta-receive-copilot/.claude-plugin/plugin.json"
    "pi/meta-bridge-copilot/entwurf-meta-receive-copilot/hooks/hooks.json"
    "pi/meta-bridge-copilot/entwurf-meta-receive-copilot/scripts/copilot-hook-launch.sh"
    "pi-extensions/meta-bridge-hook-copilot.ts"
    "scripts/copilot-bridge-install.sh"
    "scripts/copilot-bridge-uninstall.sh"
    "scripts/copilot-bridge-oracle.sh"
    "scripts/copilot-bridge-doctor.sh"
    # #82 RAIL 5 — the Copilot RECEIVER. A vendor EXTENSION (forked child, stdio
    # JSON-RPC), not a plugin, so it ships as its own unit and installs into the user
    # extensions dir. `extension.mjs` is the vendor's required entry NAME: a rename in
    # the tarball is not a degraded path, it is a unit Copilot never discovers.
    "pi/copilot-receive/entwurf-receive/extension.mjs"
    "scripts/copilot-receive-bridge.sh"
    "pi-extensions/meta-bridge-hook.ts"
    "pi-extensions/lib/meta-session.ts"
    "pi-extensions/lib/session-id.js"
    "scripts/meta-bridge-install.sh"
    "scripts/meta-bridge-claude-floor.sh"
    "scripts/meta-bridge-state.py"
  )
  for f in "${tar_required[@]}"; do
    if ! grep -qxF "$f" <<<"$tar_files"; then
      fail "[check-pack-install] tar missing required: $f"
      pass=0
    fi
  done

  local tar_forbidden=(
    'pi-session-.*\.html$' '\.log$' '\.cast$'
    '^bench\.sh$' '^biome\.json$' '^tsconfig\.json$'
    '^pnpm-(lock\.yaml|workspace\.yaml)$' '^NEXT\.md$'
    '^node_modules/' '\.test\.[cm]?[jt]s$'
    '\.tmp-verify/' '\.agent-(reports|shell)/'
    'pi/meta-bridge/\.assembled/'
    # Python bytecode residue (see check-pack forbidden note): scripts/ ships
    # whole, so generated pyc bypasses ignore files — this cross-checks the actual
    # tarball, not just the dry-run resolver.
    '__pycache__' '\.pyc$'
  )
  for pat in "${tar_forbidden[@]}"; do
    local hit
    hit=$(grep -E "$pat" <<<"$tar_files" || true)
    if [ -n "$hit" ]; then
      fail "[check-pack-install] tar contains forbidden pattern $pat:"
      echo "$hit" | sed 's/^/    /' >&2
      pass=0
    fi
  done

  if [ "$pass" != "1" ]; then
    rm -rf "$pack_tmp"
    fail "[check-pack-install] tar -tf invariants violated"
    return 1
  fi
  require_pack_openclaw_plugin_files "$tar_files" || return 1
  echo "[check-pack-install] tar -tf invariants pass ($(printf '%s\n' "$tar_files" | wc -l | tr -d ' ') files)"

  # Fresh-temp install smoke. Uses pnpm because that is what this
  # repo packages with; --ignore-workspace stops it from re-attaching
  # to our pnpm-workspace.yaml; --ignore-scripts blocks
  # prepare (and any future install scripts) from running inside
  # the consumer project. The pi SDK is pinned to the CURRENT pi release
  # baseline (the package.json exact production dependency — the pins below
  # are what check-dep-versions binds to it) so the smoke matches the same
  # shape an external pi user would have after `pi install`.
  local tmp npm_tmp
  tmp=$(mktemp -d -t entwurf-install-smoke.XXXXXX)
  # Separate tree for the npm-managed regression below: npm install must NOT be
  # nested under $tmp, whose pnpm-add node_modules/package.json would make npm
  # climb the parent and choke ("Cannot read properties of null").
  npm_tmp=$(mktemp -d -t entwurf-npm-managed.XXXXXX)
  trap 'rm -rf "$tmp" "$npm_tmp" "$pack_tmp"' RETURN

  printf '%s\n' '{ "name": "entwurf-install-smoke", "version": "0.0.0", "private": true }' > "$tmp/package.json"

  # pi-agent-core is pinned for TWO reasons now. Directly: `test/pi-queue.oracle.test.ts` imports
  # it to drive a real `Agent` (#120 P2), so its version is part of what the receipt's claims are
  # true OF. And transitively, which is why it was pinned here first: pi-coding-agent depends
  # on it by CARET (`^0.86.x`), so with no lockfile in this fresh temp project it
  # floats to whatever pi published last — and that newer core then drags a NESTED
  # pi-ai of its own. Measured 2026-07-21: pinning only the three we import left
  # pi-agent-core@0.80.10 + pi-ai@0.80.10 in the tree while the gate still announced
  # "pinned pi 0.80.7". The gate would then be verifying an UNVERIFIED runtime — the
  # exact class this cut exists to close. Pin every @earendil-works package that
  # constitutes the pi runtime, not just the ones whose types we touch.
  #
  # The constellation is re-measured at each pi bump, never carried forward. At
  # 0.84.0 it GREW: pi-coding-agent's @earendil-works caret set went from
  # {pi-agent-core, pi-ai, pi-tui} at 0.83.0 to {pi-agent-core, pi-ai, pi-client,
  # pi-protocol, pi-tui}, so pi-client and pi-protocol are pinned here for the
  # first time. Unpinned they would float exactly like pi-agent-core did in the
  # 2026-07-21 incident above. pi-telemetry joined the explicit pin list on
  # 2026-08-31: it arrives transitively (pi-agent-core and pi-ai both carry
  # `^0.84.x` carets on it), and upstream's 0.84.4 patch publish (2026-08-28
  # 22:04Z) floated that caret in this lockfile-less temp install, turning CI
  # red through the leak assertion below. That explicit pin is what held the
  # line until the bump lane ran; the pin moved WITH each verified floor rather
  # than being retired.
  #
  # At 0.85.1 the constellation GREW AGAIN, and this time outside the `pi-`
  # naming: `@earendil-works/chord` is new in 0.85.0 and is a runtime
  # `dependencies` entry of pi-coding-agent, pi-agent-core, pi-client and
  # pi-protocol (`[측정 2026-09-06]` `npm view <pkg>@0.85.1 dependencies`), so an
  # unpinned `^0.85.x` caret on it floats exactly like pi-agent-core did in 2026-07-21.
  # It is pinned here for the first time. The leak assertion below covers every
  # other @earendil-works package too — but only because the matcher's prefix was
  # widened from `pi-` to the org in the same change; before that it was blind to
  # precisely this class of new member.
  #
  # `[측정 2026-09-20]` at 0.86.0 the constellation SHRANK for the first time:
  # `npm view @earendil-works/pi-coding-agent@0.86.0 dependencies` lists only
  # {chord, pi-ai, pi-tui, pi-agent-core} — pi-client and pi-protocol are no
  # longer reachable from the three packages we import (pi-client still carries
  # {chord, pi-protocol}, pi-protocol still carries {chord}, both published at
  # 0.86.0). Their explicit pins stay: a pin that is momentarily redundant costs
  # two frozen rows in a temp tree, while retiring one is how a caret re-enters
  # the closure unwatched on the next minor — the same shape as the 2026-07-21
  # pi-agent-core incident. The list moves WITH the floor and is re-measured at
  # each bump, never pruned on a single quiet minor.
  # The verified floor is 0.86.0 as of 2026-09-20.
  # `[측정 2026-09-30]` at 0.99.1 the constellation GREW: pi-coding-agent now declares
  # @earendil-works/pi-codemode and @earendil-works/pi-mcp as runtime dependencies (the built-in
  # codemode and MCP extensions), so both are pinned beside the eight. pi-client and pi-protocol are
  # still published at 0.99.1 and keep their pins under the rule above.
  # `[측정 2026-10-05]` at 1.0.2 the constellation is unchanged: `npm view <pkg>@1.0.2 dependencies`
  # gives pi-coding-agent {chord, pi-agent-core, pi-ai, pi-codemode, pi-mcp, pi-tui}, pi-ai
  # {pi-telemetry}, pi-client {chord, pi-protocol}, pi-protocol {chord}, all ten published at 1.0.2.
  # `[측정 2026-10-07]` at 1.0.4 the same edges hold, and #130 adds @earendil-works/pi-durable: the
  # library the pi-durable carrier imports, a production dependency of this package since 0.32 (its
  # own deps: chord, pi-ai). All eleven are published at 1.0.4. The tarball now DECLARES the nine-member
  # SDK set itself, so these pins are an aligned host install beside it, not peers it lacks.
  # `[측정 2026-10-08]` at 1.1.0 the constellation is unchanged: the nine registry manifests
  # (.tmp-verify/033-prep/registry-sdk-manifests.json) give pi-coding-agent {chord, pi-agent-core,
  # pi-ai, pi-codemode, pi-mcp, pi-tui}, pi-ai {pi-telemetry}, pi-agent-core {pi-ai}, pi-durable
  # {chord, pi-ai}, and `npm view` gives pi-client {chord, pi-protocol}, pi-protocol {chord}. All
  # eleven are published at 1.1.0.
  # `[측정 2026-10-13]` at 1.2.0 the constellation SHRINKS to the nine-member SDK set: upstream
  # removed pi-client and pi-protocol (7472cda0d), and `npm view <pkg>@1.2.0` answers E404 for both,
  # so their pins cannot move with the floor and leave instead of staying redundant. The 1.2.0
  # registry manifests give pi-coding-agent {pi-agent-core, pi-ai, pi-codemode, pi-mcp, pi-tui}
  # (chord dropped), pi-ai {pi-telemetry}, pi-agent-core {pi-ai}, pi-durable {chord, pi-ai,
  # pi-codemode}; all nine are published at 1.2.0
  # (.tmp-verify/141-kickoff/s1a/map-receipts/01-tarballs.txt).
  # `[측정 2026-10-16]` at 1.3.0 the constellation is unchanged: the installed manifests give the
  # same member edges as at 1.2.0, now every one exact 1.3.0 (upstream #10865), and the consumer
  # oracle walked 10 member edges with 0 mismatches (.tmp-verify/145-stage1/08-pack-install.log).
  # `[측정 2026-10-22]` at 1.4.0 the nine members are again exact 1.4.0 edges (registry manifests; #148 S0),
  # and pi-tui 1.4.0 adds one third-party dependency (marked-cjk-friendly 0.1.2) outside the closure.
  # `[측정 2026-11-03]` at 1.5.0 the set grows to ten: pi-schema 1.5.0 is new and declared by chord,
  # pi-agent-core, pi-ai and pi-durable; every member edge is exact 1.5.0 (registry manifests; #155).
  # `[측정 2026-12-04]` at 1.8.0 the installed manifests give pi-durable {chord, pi-ai, pi-codemode,
  # pi-images, pi-schema, pi-telemetry}, pi-coding-agent {pi-agent-core, pi-ai, pi-codemode, pi-mcp,
  # pi-schema, pi-tui}, chord and pi-ai {pi-schema, pi-telemetry}, pi-agent-core {pi-ai, pi-schema},
  # pi-mcp {pi-schema}: every generation edge exact 1.8.0, and pi-images 0.1.1 the one exact edge off
  # it (P2 sandbox lock; the registry tarballs' SRIs are in the lock, not re-read here).
  echo "[check-pack-install] pnpm add into $tmp (with the aligned 1.8.x SDK + chord + codemode + mcp + durable + schema + images 0.1.1)"
  local install_log
  install_log=$(cd "$tmp" && pnpm add \
    "$tgz_path" \
    "@earendil-works/pi-ai@1.12.0" \
    "@earendil-works/pi-coding-agent@1.12.0" \
    "@earendil-works/pi-tui@1.12.0" \
    "@earendil-works/pi-agent-core@1.12.0" \
    "@earendil-works/pi-telemetry@1.12.0" \
    "@earendil-works/chord@1.12.0" \
    "@earendil-works/pi-codemode@1.12.0" \
    "@earendil-works/pi-mcp@1.12.0" \
    "@earendil-works/pi-durable@1.12.0" \
    "@earendil-works/pi-schema@1.12.0" \
    "@earendil-works/pi-images@0.1.1" \
    --ignore-workspace --ignore-scripts 2>&1) || {
    fail "[check-pack-install] pnpm add failed:"
    echo "$install_log" | tail -10 | sed 's/^/    /' >&2
    return 1
  }

  # A pin is a wish until the resolved tree is read back. Assert it: EVERY
  # @earendil-works package present — direct or transitive, top level or nested,
  # chord included — must be the pinned 1.12.0, pi-images its own 0.1.1. Anything else means an unpinned caret
  # floated and the rest of this gate would be exercising a runtime nobody verified,
  # while still printing a pinned runtime. Fail loud instead of proving the wrong floor.
  local leaked_pi
  leaked_pi=$(ls "$tmp/node_modules/.pnpm" 2>/dev/null | pack_install_leaked_pi)
  if [ -n "$leaked_pi" ]; then
    fail "[check-pack-install] UNVERIFIED pi runtime resolved into the install tree (expected only 1.12.0, and pi-images 0.1.1):"
    printf '%s\n' "$leaked_pi" | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] pi runtime tree pin verified: every @earendil-works package is 1.12.0 (chord, pi-durable and pi-schema included) and pi-images is 0.1.1"

  # Resolve the installed package.json and confirm pi.extensions
  # arrived intact. If pi.extensions is empty or missing, the
  # consumer pi runtime would fail to register any extension.
  local probe
  probe=$(cd "$tmp" && node --input-type=module -e "
    const m = await import('@junghanacs/entwurf/package.json', { with: { type: 'json' } });
    const pkg = m.default;
    const exts = Array.isArray(pkg.pi?.extensions) ? pkg.pi.extensions.length : 0;
    if (exts === 0) { console.error('pi.extensions missing or empty'); process.exit(1); }
    console.log(pkg.version + ' (' + exts + ' extensions)');
  " 2>&1) || {
    fail "[check-pack-install] installed package probe failed:"
    echo "$probe" | sed 's/^/    /' >&2
    return 1
  }
  echo "[check-pack-install] installed: $probe"

  # #129 — the packaged durable bootstrap, imported FROM the installed tree. The tarball listing
  # above proves the file ships, not that its static imports reach the shipped compiled closure
  # under node_modules (where a checkout .ts import would be refused by the strip-types fence), nor
  # that the bridge entry it hands the adapter is this package's own dist. Import only: main() runs
  # solely when the file is the process entry, and the runtime/TUI are dynamic imports inside it, so
  # no runtime, TUI, birth or bridge starts here.
  local durable_proof
  durable_proof=$(cd "$tmp" && node --input-type=module -e "
    const { realpathSync } = await import('node:fs');
    const pkg = realpathSync(process.cwd() + '/node_modules/@junghanacs/entwurf');
    const m = await import(pkg + '/pi/pi-durable/bootstrap.mjs');
    for (const name of ['main', 'openDurableCitizen']) {
      if (typeof m[name] !== 'function') { console.error(name + ' is not an exported function'); process.exit(1); }
    }
    const want = pkg + '/mcp/entwurf-bridge/dist/mcp/entwurf-bridge/src/index.js';
    const entry = m.PACKAGED_BRIDGE_ENTRY;
    if (typeof entry !== 'string' || realpathSync(entry) !== want) {
      console.error('PACKAGED_BRIDGE_ENTRY ' + entry + ' is not the dist entry of the installed package (' + want + ')');
      process.exit(1);
    }
    console.log('exports main/openDurableCitizen; PACKAGED_BRIDGE_ENTRY is the installed dist entry');
  " 2>&1) || {
    fail "[check-pack-install] installed durable bootstrap import failed:"
    echo "$durable_proof" | sed 's/^/    /' >&2
    return 1
  }
  echo "[check-pack-install] installed durable bootstrap: $durable_proof"

  # #168 ① — the agy ACP child's PreToolUse hook, run FROM the installed tree. The agy adapter
  # writes the seat command as node + the hook beside its own module (agyAcpHookPath, a sibling of
  # backend-adapter.ts; [QK:ACP-AGY-HOOK-PATH-RESOLVES]), so the installed package must carry the
  # hook in that same directory, and the installed copy must decide on its own: a hidden-turn tool
  # denied, an ordinary tool allowed, and a seat naming no policy denied rather than allowing by
  # silence (an exit 0 with an empty stdout is an allow to agy). No agy, no credential, no seat write.
  local agy_hook_proof
  agy_hook_proof=$(cd "$tmp" && node --input-type=module -e "
    const { realpathSync, existsSync } = await import('node:fs');
    const { spawnSync } = await import('node:child_process');
    const pkg = realpathSync(process.cwd() + '/node_modules/@junghanacs/entwurf');
    const dir = pkg + '/pi-extensions/lib/acp';
    for (const f of ['backend-adapter.ts', 'agy-acp-hook.mjs']) {
      if (!existsSync(dir + '/' + f)) { console.error(f + ' is not in the installed ' + dir); process.exit(1); }
    }
    const hook = dir + '/agy-acp-hook.mjs';
    const run = (args, tool) => {
      const r = spawnSync(process.execPath, [hook, ...args], { input: JSON.stringify({ toolCall: { name: tool } }), encoding: 'utf8' });
      const lines = r.stdout.trim().split('\n').filter(Boolean);
      return { status: r.status, decision: lines.length === 1 ? JSON.parse(lines[0]).decision : '<' + lines.length + ' lines>' };
    };
    const cells = [
      [['v1:hidden-turns'], 'invoke_subagent', 'deny'],
      [['v1:hidden-turns'], 'run_command', 'allow'],
      [[], 'run_command', 'deny'],
    ];
    for (const [args, tool, want] of cells) {
      const got = run(args, tool);
      if (got.status !== 0 || got.decision !== want) {
        console.error('installed hook ' + JSON.stringify(args) + ' ' + tool + ': exit ' + got.status + ', decision ' + got.decision + ' (expected exit 0, ' + want + ')');
        process.exit(1);
      }
    }
    console.log('beside the installed backend-adapter.ts; v1:hidden-turns denies invoke_subagent and allows run_command; no policy denies');
  " 2>&1) || {
    fail "[check-pack-install] installed agy ACP hook failed:"
    echo "$agy_hook_proof" | sed 's/^/    /' >&2
    return 1
  }
  echo "[check-pack-install] installed agy ACP hook: $agy_hook_proof"

  # #116 M3-b1/b2 — THE ACTUAL-PACKAGE RUNTIME PROOF, THROUGH THE SHIPPED OWNER.
  # The Herdr plugin's runtime verifier decides whether a tree npm placed is a runtime the scoped
  # wiring may name: exact name@version, the compiled entry, all three required bins present AND
  # executable, and a real `entwurf check-bridge`. Its own focused gate drives that verifier against
  # a FIXTURE package, which proves the transaction but not this package — so the real artifact is
  # verified HERE, against the tarball this gate already packed and installed. No second pack, no
  # network.
  #
  # It imports from the INSTALLED tree's own scripts/herdr-runtime.mjs, not from the checkout. That
  # is the point: Herdr's `plugin uninstall` deletes the plugin checkout and calls no cleanup hook,
  # so the code that retires a runtime has to be IN the package. Reaching into $REPO_DIR here would
  # prove the checkout works and say nothing about what a clean host receives.
  local runtime_proof
  runtime_proof=$(cd "$tmp" && node --input-type=module -e "
    const pkg = process.cwd() + '/node_modules/@junghanacs/entwurf';
    const { verifyInstalledRuntime, readCheckoutPackageSpec, REQUIRED_BINS } =
      await import(pkg + '/scripts/herdr-runtime.mjs');
    const spec = readCheckoutPackageSpec(pkg);
    const seen = verifyInstalledRuntime(process.cwd(), spec);
    console.log(seen.name + '@' + seen.version + ' verified through the SHIPPED owner (' + REQUIRED_BINS.join(', ') + ')');
  " 2>&1) || {
    fail "[check-pack-install] #116 runtime verifier REFUSED the actual installed package (or does not ship):"
    echo "$runtime_proof" | sed 's/^/    /' >&2
    return 1
  }
  echo "[check-pack-install] herdr-plugin runtime verifier: $runtime_proof"

  # #116 M3-b2 — THE DEACTIVATE VERB MUST ACTUALLY TEAR DOWN, WITH NO CHECKOUT. Herdr's `plugin
  # uninstall` deletes the plugin checkout and calls no cleanup hook, so the teardown entry has to
  # be IN the package AND has to survive deleting the runtime it is executing from. So this does not
  # settle for the "nothing to undo" verdict: it stages the real shape — the installed package
  # sitting AT the stable active root, a certified runtime journal, and a certified activation
  # ledger whose components are already removed — then runs THAT copy's own entry with a throwaway
  # HOME/XDG and no reference to this repo. What it proves is the self-delete: the process removes
  # the tree it is executing from and still finishes retiring the ledger.
  local deact_home deact_active deact_pkg deact_proof deact_rc runtime_left ledger_left
  deact_home=$(mktemp -d -t entwurf-deact.XXXXXX)
  deact_active="$deact_home/.data/entwurf/herdr-plugin/runtime/active"
  mkdir -p "$deact_active" "$deact_home/.state/entwurf/herdr-plugin"
  cp -R "$tmp/node_modules" "$deact_active/node_modules"
  deact_pkg="$deact_active/node_modules/@junghanacs/entwurf"
  node -e 'const fs=require("fs"),path=require("path");const [home,active]=process.argv.slice(1);const pkg=path.join(active,"node_modules","@junghanacs","entwurf");const version=JSON.parse(fs.readFileSync(path.join(pkg,"package.json"),"utf8")).version;fs.writeFileSync(path.join(home,".data","entwurf","herdr-plugin","journal.json"),JSON.stringify({schemaVersion:2,phase:"runtime-ready",runtimeRoot:active,artifactIdentity:{kind:"herdr-checkout",repository:"junghan0611/entwurf",commit:"c".repeat(40),packageName:"@junghanacs/entwurf",packageVersion:version,observedDigest:"sha256-"+"a".repeat(64)},previousRuntime:null}));fs.writeFileSync(path.join(home,".state","entwurf","herdr-plugin","activation.json"),JSON.stringify({schemaVersion:2,phase:"deactivating",runtimeRoot:active,artifactIdentity:{kind:"herdr-checkout",repository:"junghan0611/entwurf",commit:"c".repeat(40),packageName:"@junghanacs/entwurf",packageVersion:version,observedDigest:"sha256-"+"a".repeat(64)},piAgentDir:{path:path.join(home,".pi","agent"),source:"default"},claudeConfigDir:{path:path.join(home,".claude"),source:"default"},claudeUserConfig:{path:path.join(home,".claude.json"),source:"HOME"},activatedBackends:["pi"],components:[{backend:"pi",state:"removed"}]}));' "$deact_home" "$deact_active"
  deact_proof=$(env -i PATH="$PATH" HOME="$deact_home" XDG_DATA_HOME="$deact_home/.data" XDG_STATE_HOME="$deact_home/.state" XDG_CACHE_HOME="$deact_home/.cache" node "$deact_pkg/scripts/herdr-plugin-deactivate.mjs" 2>&1)
  deact_rc=$?
  runtime_left=$([ -e "$deact_home/.data/entwurf/herdr-plugin/runtime" ] && echo yes || echo no)
  ledger_left=$([ -e "$deact_home/.state/entwurf/herdr-plugin/activation.json" ] && echo yes || echo no)
  rm -rf "$deact_home"
  if [ "$deact_rc" -ne 0 ] || [ "$runtime_left" != "no" ] || [ "$ledger_left" != "no" ]; then
    fail "[check-pack-install] #116 M3-b2 installed herdr-plugin-deactivate did not complete the self-delete (rc=$deact_rc runtime-left=$runtime_left ledger-left=$ledger_left):"
    echo "$deact_proof" | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] installed herdr-plugin-deactivate removed its OWN runtime and retired the ledger with no checkout: $deact_proof"

  # Pi package loader smoke — actual `pi` reads the manifest and
  # registers the provider. rc=0 + the curated model list in the
  # output means pi accepted the package as a real extension, not
  # just a well-shaped npm tarball. `--list-models` does not spawn
  # the Claude/Codex/Gemini backends, so this stays credential-free
  # and safe to run in CI. Output goes to stderr; capture both
  # streams with 2>&1.
  #
  # The pi that loads the tarball is the PINNED SDK pi this smoke just installed next to
  # it ($tmp/node_modules/.bin/pi = the floor of the supported host range), NEVER
  # whatever `pi` the host happens to have on PATH. A gate may not READ the operator's
  # global install any more than it may WRITE it: PATH resolution made this gate green
  # on a dev box carrying a newer global pi and RED in CI, which carries no global pi
  # at all — and in neither case was it driving the runtime the repo actually pins.
  #
  # EVERY pi invocation below — including `--version` — runs under the throwaway
  # HOME/XDG/agent-dir defined here once. pi reads settings BEFORE it prints its
  # version (bootstrapSettingsManager precedes the --version branch in pi's main),
  # so an unsandboxed probe would open the operator's real ~/.pi/agent/settings.json:
  # the same read coupling this fix exists to remove. One env array, no second
  # spelling to drift out of step.
  local loader_home="$tmp/loader-home"
  mkdir -p "$loader_home/.pi/agent"
  local -a pi_env=(
    HOME="$loader_home"
    XDG_DATA_HOME="$loader_home/.local/share"
    XDG_STATE_HOME="$loader_home/.local/state"
    XDG_CACHE_HOME="$loader_home/.cache"
    PI_CODING_AGENT_DIR="$loader_home/.pi/agent"
  )

  # Assert the version: a gate that cannot name which pi it proved has proved nothing.
  # The pinned SDK generation is the pin SSOT (package.json's exact production dependency, which
  # check-dep-versions binds to the durable pin and to the install literals above).
  local pi_bin="$tmp/node_modules/.bin/pi" pi_pin pi_ver
  if [ ! -x "$pi_bin" ]; then
    fail "[check-pack-install] pinned pi missing from the install-smoke tree ($pi_bin) — cannot run loader smoke"
    return 1
  fi
  pi_pin=$(cd "$REPO_DIR" && node -p "require('./package.json').dependencies['@earendil-works/pi-coding-agent']")
  pi_ver=$(cd "$tmp" && env "${pi_env[@]}" "$pi_bin" --version 2>&1 | head -1 | tr -d '[:space:]')
  if [ "$pi_ver" != "$pi_pin" ]; then
    fail "[check-pack-install] install-smoke pi is '$pi_ver', expected the pinned '$pi_pin' — the loader smoke would prove the wrong runtime"
    return 1
  fi
  echo "[check-pack-install] loader runtime: pinned pi $pi_ver (not the host's global pi)"

  # The loader smoke must depend ONLY on the -e package path, never on the operator's
  # real ~/.pi/agent/settings.json — otherwise a live-config change could silently
  # pass/fail the gate (the exact "check must not depend on live wiring" impurity
  # this whole lane is about).
  local loader_out
  loader_out=$(cd "$tmp" && env "${pi_env[@]}" "$pi_bin" -e "$tmp/node_modules/@junghanacs/entwurf" --list-models entwurf 2>&1) || {
    fail "[check-pack-install] pi loader smoke failed (exit non-zero):"
    echo "$loader_out" | tail -10 | sed 's/^/    /' >&2
    return 1
  }
  if ! grep -q "entwurf" <<<"$loader_out"; then
    fail "[check-pack-install] pi loader output missing entwurf model surface:"
    echo "$loader_out" | tail -10 | sed 's/^/    /' >&2
    return 1
  fi
  # Verify the EXACT supported surface the installed package registers: three
  # Claude rows and three agy rows (#167), no retired Cortex row. A substring probe cannot prove absence.
  # This gate joins the source admission to pack → install → real Pi loader.
  #
  # Parse rows whose FIRST field is the provider `entwurf` (pi prints a
  # `provider model context …` table; the header row's first field is
  # `provider`, so it drops out) and take the second field as the model id.
  local loader_ids loader_expected
  loader_ids=$(awk '$1 == "entwurf" { print $2 }' <<<"$loader_out" | LC_ALL=C sort)
  loader_expected=$(printf '%s\n' \
    claude-fable-5-2 \
    claude-opus-5-6 \
    claude-sonnet-5-6 \
    agy-gemini-4-hydrogen \
    agy-gemini-4-argon \
    agy-gemini-3.8-flash | LC_ALL=C sort)
  if [ "$loader_ids" != "$loader_expected" ]; then
    fail "[check-pack-install] installed provider model set drifted — expected exactly 3 Claude ids, 3 agy ids and no Cortex ids:"
    echo "  expected:" >&2
    echo "$loader_expected" | sed 's/^/    /' >&2
    echo "  actual (entwurf rows):" >&2
    echo "${loader_ids:-<none>}" | sed 's/^/    /' >&2
    echo "  raw loader output:" >&2
    echo "$loader_out" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  # Name the set on SUCCESS too, not only in the failure branch — same principle as
  # the pinned-pi version assert above: a gate that cannot name what it proved has
  # proved nothing, and a row COUNT without the ids cannot be audited from a CI log.
  echo "[check-pack-install] pi loader smoke pass (entwurf registered; exact curated set: 3 Claude ids, 3 agy ids, no Cortex):"
  echo "$loader_ids" | sed 's/^/    /'

  # npm-managed neutral install regression — the README's PRIMARY install path is
  # now `npm install @junghanacs/entwurf` (NOT `pi install npm:...`). This layout
  # lands the package under node_modules, hoists runtime deps to the sibling
  # node_modules, has no package-local node_modules, and (since #130) carries the
  # pi SDK as a production dependency the bridge must still not import — the
  # pi-free boot below proves that under a deny hook. The old cwd-relative
  # preflight_dep_integrity rejected every hoisted-dep npm install; 0.12.0 then
  # additionally died because start.sh tried strip-types under node_modules.
  # Prove `entwurf`/`entwurf-bridge` bins exist, `run.sh install` writes settings
  # from the hoisted layout, and the installed bridge boots from dist. HOME is
  # redirected to a throwaway dir so the install's user-scope writes (settings.json
  # registration under $HOME/.pi/agent) land in a temp home, never the operator's.
  if ! command -v npm >/dev/null 2>&1; then
    fail "[check-pack-install] npm not on PATH — cannot run npm-managed install regression"
    return 1
  fi
  local npmroot="$npm_tmp/npmroot" npmhome="$npm_tmp/npmhome" npmproj="$npm_tmp/npmproj" npm_log npm_pkg wire_log
  mkdir -p "$npmroot" "$npmhome" "$npmproj"
  npm_log=$(pack_install_consumer_npm_install "$npm_tmp" "$npmroot" fresh "$tgz_path" 2>&1) || {
    fail "[check-pack-install] npm-managed neutral install failed:"
    echo "$npm_log" | tail -10 | sed 's/^/    /' >&2
    return 1
  }
  npm_pkg="$npmroot/node_modules/@junghanacs/entwurf"
  if ! pack_install_consumer_installed_dir_ok "$npmroot" "$npm_pkg"; then
    fail "[check-pack-install] the npm consumer root $npmroot holds no real installed package dir at $npm_pkg (the install went elsewhere, or through a link)"
    return 1
  fi
  # The tar-member oracle above proves the exact file set. Here the installed
  # bytes must equal the authored plugin payload: its dist/*.js is canonical
  # source, not generated output from the Entwurf bridge emitter.
  local openclaw_leaf
  for openclaw_leaf in openclaw.plugin.json package.json dist/index.js dist/core.js; do
    if [ ! -f "$npm_pkg/plugins/openclaw/$openclaw_leaf" ] || [ -L "$npm_pkg/plugins/openclaw/$openclaw_leaf" ] ||
        ! cmp -s "$REPO_DIR/plugins/openclaw/$openclaw_leaf" "$npm_pkg/plugins/openclaw/$openclaw_leaf"; then
      fail "[check-pack-install] the npm consumer did not receive the authored OpenClaw plugin file: $openclaw_leaf"
      return 1
    fi
  done
  echo "[check-pack-install] installed OpenClaw plugin bytes match the authored payload (not a Gateway load receipt)"
  if [ ! -x "$npm_pkg/run.sh" ]; then
    fail "[check-pack-install] npm-managed layout installed with --ignore-scripts: executable run.sh is missing at $npm_pkg"
    return 1
  fi
  if [ ! -x "$npmroot/node_modules/.bin/entwurf" ] || [ ! -x "$npmroot/node_modules/.bin/entwurf-bridge" ] || [ ! -x "$npmroot/node_modules/.bin/entwurf-statusline" ] || [ ! -x "$npmroot/node_modules/.bin/entwurf-agy-statusline" ] || [ ! -x "$npmroot/node_modules/.bin/entwurf-agy-imprint" ]; then
    fail "[check-pack-install] npm-managed neutral install missing package bins (entwurf / entwurf-bridge / entwurf-statusline / entwurf-agy-statusline / entwurf-agy-imprint)"
    ls -l "$npmroot/node_modules/.bin" 2>/dev/null | sed 's/^/    /' >&2 || true
    return 1
  fi
  if [ ! -x "$npmroot/node_modules/.bin/entwurf-copilot-statusline" ]; then
    fail "[check-pack-install] npm-managed neutral install missing package bin entwurf-copilot-statusline"
    ls -l "$npmroot/node_modules/.bin" 2>/dev/null | sed 's/^/    /' >&2 || true
    return 1
  fi
  local consumer_env=()
  mapfile -t consumer_env < <(pack_install_consumer_env "$npmhome")
  wire_log=$(env "${consumer_env[@]}" "$npm_pkg/run.sh" install "$npmproj" 2>&1) || {
    fail "[check-pack-install] npm-managed run.sh install failed (preflight rejected hoisted deps?):"
    echo "$wire_log" | tail -15 | sed 's/^/    /' >&2
    return 1
  }
  pack_install_sentinel_untouched "$agentdir_sentinel" "npm-managed run.sh install" || return 1
  if [ ! -f "$npmproj/.pi/settings.json" ]; then
    fail "[check-pack-install] npm-managed run.sh install did not write settings.json:"
    echo "$wire_log" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  if ! grep -q "node_modules/@junghanacs/entwurf" <<<"$wire_log"; then
    fail "[check-pack-install] npm-managed install did not report the npm package source:"
    echo "$wire_log" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] npm-managed install regression pass (hoisted-dep run.sh install wrote settings)"

  # #153/#157 — the installed bin describes itself from the description data and renderer the
  # tarball carries (cli-help.mjs reads only module-relative bytes). Three separate facts:
  #   1. Byte parity, root/catalog/topics: the consumer's `entwurf --help` (the short root page),
  #      `entwurf help all` (the full catalog) and `entwurf help team` / `help remote-pair` (the two
  #      guide topics) must each be exactly what the checkout renders, on stdout, with an empty
  #      stderr. Streams stay apart and are compared as bytes.
  #   2. Installed-copy negatives, on root `--help` only: a changed installed root title shows up in
  #      the installed help, and a removed installed renderer fails it with nothing on stdout, so the
  #      answer comes from THIS consumer's installed files, not from the checkout still visible on
  #      this host. Both files are restored and compared back before anything is judged.
  #   3. Packaged guide references present: team.json.example (byte-equal to the checkout) and
  #      docs/setup-clean-host.md with its section 2c. The user files a guide describes (a project's
  #      team.json, a host's entwurf-remote-pair.json) are the operator's own; nothing installs them.
  local help_dir="$npm_tmp/cli-help" help_bin="$npmroot/node_modules/.bin/entwurf"
  local help_json="$npm_pkg/ENTWURF-CLI.json" help_mjs="$npm_pkg/scripts/cli-help.mjs"
  local help_rc help_co_rc help_all_rc help_all_co_rc help_title_rc help_gone_rc help_restored=1
  local help_topic help_topic_rc help_topic_co_rc
  mkdir -p "$help_dir"
  if env "${consumer_env[@]}" bash "$REPO_DIR/run.sh" --help >"$help_dir/checkout.out" 2>"$help_dir/checkout.err"; then help_co_rc=0; else help_co_rc=$?; fi
  if (cd "$npmproj" && env "${consumer_env[@]}" "$help_bin" --help) >"$help_dir/installed.out" 2>"$help_dir/installed.err"; then help_rc=0; else help_rc=$?; fi
  if env "${consumer_env[@]}" bash "$REPO_DIR/run.sh" help all >"$help_dir/checkout-all.out" 2>"$help_dir/checkout-all.err"; then help_all_co_rc=0; else help_all_co_rc=$?; fi
  if (cd "$npmproj" && env "${consumer_env[@]}" "$help_bin" help all) >"$help_dir/installed-all.out" 2>"$help_dir/installed-all.err"; then help_all_rc=0; else help_all_rc=$?; fi
  for help_topic in team remote-pair; do
    if env "${consumer_env[@]}" bash "$REPO_DIR/run.sh" help "$help_topic" >"$help_dir/checkout-$help_topic.out" 2>"$help_dir/checkout-$help_topic.err"; then help_topic_co_rc=0; else help_topic_co_rc=$?; fi
    if (cd "$npmproj" && env "${consumer_env[@]}" "$help_bin" help "$help_topic") >"$help_dir/installed-$help_topic.out" 2>"$help_dir/installed-$help_topic.err"; then help_topic_rc=0; else help_topic_rc=$?; fi
    if [ "$help_topic_co_rc" -ne 0 ] || [ -s "$help_dir/checkout-$help_topic.err" ] \
      || [ "$help_topic_rc" -ne 0 ] || [ -s "$help_dir/installed-$help_topic.err" ] \
      || ! cmp -s "$help_dir/installed-$help_topic.out" "$help_dir/checkout-$help_topic.out"; then
      fail "[check-pack-install] installed \`entwurf help $help_topic\` rc=$help_topic_rc (checkout rc=$help_topic_co_rc) is not the checkout's stdout bytes with an empty stderr (stderr: $(head -c 300 "$help_dir/installed-$help_topic.err"))"
      return 1
    fi
  done
  if [ ! -f "$npm_pkg/team.json.example" ] || ! cmp -s "$npm_pkg/team.json.example" "$REPO_DIR/team.json.example" \
    || ! grep -q '^## 2c\. ' "$npm_pkg/docs/setup-clean-host.md"; then
    fail "[check-pack-install] a guide topic points at a file this installed package lacks: team.json.example (byte-equal to the checkout) and docs/setup-clean-host.md with its section 2c"
    return 1
  fi

  cp -p "$help_json" "$help_dir/ENTWURF-CLI.json.orig"
  sed -i 's/^\t\t"title": "entwurf - native harness entrypoints and garden facts",$/\t\t"title": "entwurf (installed copy)",/' "$help_json"
  if (cd "$npmproj" && env "${consumer_env[@]}" "$help_bin" --help) >"$help_dir/title.out" 2>"$help_dir/title.err"; then help_title_rc=0; else help_title_rc=$?; fi
  cp -p "$help_dir/ENTWURF-CLI.json.orig" "$help_json"

  mv "$help_mjs" "$help_dir/cli-help.mjs.orig"
  if (cd "$npmproj" && env "${consumer_env[@]}" "$help_bin" --help) >"$help_dir/gone.out" 2>"$help_dir/gone.err"; then help_gone_rc=0; else help_gone_rc=$?; fi
  mv "$help_dir/cli-help.mjs.orig" "$help_mjs"

  if cmp -s "$help_json" "$REPO_DIR/ENTWURF-CLI.json" && cmp -s "$help_mjs" "$REPO_DIR/scripts/cli-help.mjs"; then help_restored=0; fi
  if [ "$help_restored" -ne 0 ]; then
    fail "[check-pack-install] the installed ENTWURF-CLI.json / scripts/cli-help.mjs did not come back byte-identical after the negatives"
    return 1
  fi
  if [ "$help_co_rc" -ne 0 ] || [ -s "$help_dir/checkout.err" ]; then
    fail "[check-pack-install] checkout \`run.sh --help\` rc=$help_co_rc (stderr: $(head -c 300 "$help_dir/checkout.err"))"
    return 1
  fi
  if [ "$help_rc" -ne 0 ] || [ -s "$help_dir/installed.err" ] || ! cmp -s "$help_dir/installed.out" "$help_dir/checkout.out"; then
    fail "[check-pack-install] installed \`entwurf --help\` rc=$help_rc is not the checkout's stdout bytes with an empty stderr (stderr: $(head -c 300 "$help_dir/installed.err"))"
    return 1
  fi
  if [ "$help_all_co_rc" -ne 0 ] || [ -s "$help_dir/checkout-all.err" ]; then
    fail "[check-pack-install] checkout \`run.sh help all\` rc=$help_all_co_rc (stderr: $(head -c 300 "$help_dir/checkout-all.err"))"
    return 1
  fi
  if [ "$help_all_rc" -ne 0 ] || [ -s "$help_dir/installed-all.err" ] || ! cmp -s "$help_dir/installed-all.out" "$help_dir/checkout-all.out"; then
    fail "[check-pack-install] installed \`entwurf help all\` rc=$help_all_rc is not the checkout's stdout bytes with an empty stderr (stderr: $(head -c 300 "$help_dir/installed-all.err"))"
    return 1
  fi
  if [ "$help_title_rc" -ne 0 ] || [ "$(head -n 1 "$help_dir/title.out")" != "entwurf (installed copy)" ]; then
    fail "[check-pack-install] a changed INSTALLED ENTWURF-CLI.json did not change the installed help (rc=$help_title_rc) — it answered from somewhere else"
    return 1
  fi
  if [ "$help_gone_rc" -eq 0 ] || [ -s "$help_dir/gone.out" ]; then
    fail "[check-pack-install] with the INSTALLED renderer removed, installed \`entwurf --help\` still answered (rc=$help_gone_rc) — it fell back to something else"
    return 1
  fi
  echo "[check-pack-install] installed help from the shipped ENTWURF-CLI.json + scripts/cli-help.mjs: root/catalog/topics byte parity (--help, help all, help team, help remote-pair); installed-copy title/removal negatives on root --help only; packaged guide references present (team.json.example byte-equal, setup-clean-host.md section 2c)"

  # #153 — the operator entrance through this npm consumer's installed bins (helper above).
  pack_install_operator_cells "$npm_tmp" "$npmroot" "$help_dir" || return 1

  # THE 2026-07-03 regression gate: removing `pi install` from setup dropped
  # user-scope citizen registration, so `--entwurf-control` was Unknown in a
  # foreign cwd. Prove the npm consumer path closes it end-to-end: run.sh install
  # (run above under HOME="$npmhome") must have registered the package in the USER
  # settings, and pi must then load the entwurf extension + its flags from a cwd
  # OUTSIDE the project. Fully isolated in the temp HOME — never touches ~/.pi.
  local npm_user_settings="$npmhome/.pi/agent/settings.json"
  if [ ! -f "$npm_user_settings" ]; then
    fail "[check-pack-install] npm-managed install did not register a user-scope citizen at $npm_user_settings"
    return 1
  fi
  if ! python3 -c "
import json,sys
p=json.load(open('$npm_user_settings')).get('packages',[])
srcs=[(x if isinstance(x,str) else x.get('source')) for x in p]
sys.exit(0 if any(isinstance(s,str) and s.endswith('/node_modules/@junghanacs/entwurf') for s in srcs) else 1)
"; then
    fail "[check-pack-install] user-scope settings.json lacks the npm entwurf package in packages[]:"
    sed 's/^/    /' "$npm_user_settings" >&2
    return 1
  fi
  # Foreign cwd ($tmp — NOT the project, no project .pi): --entwurf-control must be
  # a KNOWN flag and the entwurf provider must load, sourced only from user scope.
  # Before the fix this printed "Unknown options: --entwurf-control".
  local foreign_out
  foreign_out=$(cd "$tmp" && env "${consumer_env[@]}" "$pi_bin" --entwurf-control --list-models entwurf 2>&1) || {
    fail "[check-pack-install] foreign-cwd --entwurf-control smoke failed (user-scope citizen not loading?):"
    echo "$foreign_out" | tail -10 | sed 's/^/    /' >&2
    return 1
  }
  if grep -qi "Unknown option" <<<"$foreign_out" || ! grep -q "claude-opus-5-6" <<<"$foreign_out"; then
    fail "[check-pack-install] foreign-cwd --entwurf-control did not load the entwurf extension from user scope:"
    echo "$foreign_out" | tail -10 | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] user-scope citizen regression pass (npm consumer: --entwurf-control loads from a foreign cwd)"

  # #130: the pi-durable carrier on actual npm consumers (L1s = this Entwurf-only root, L1 aligned
  # host, L2 isolated global, L3 mismatch control) and the public launch.
  pack_install_durable_cells "$tgz_path" "$npm_tmp" "$npmroot" || return 1

  # Two-root ownership row (#86 C2, L1b extension): a SECOND npm root under the
  # SAME consumer HOME must not silently steal the user-scope registration the
  # first root owns — normal install refuses (naming takeover-user-scope) and the
  # operator-explicit takeover is what moves the shared entry, old→new reported.
  local npmroot2="$npm_tmp/npmroot2" npmproj2="$npm_tmp/npmproj2" npm2_log two_root_out two_root_rc npm2_pkg
  mkdir -p "$npmroot2" "$npmproj2"
  npm2_log=$(pack_install_consumer_npm_install "$npm_tmp" "$npmroot2" fresh "$tgz_path" 2>&1) || {
    fail "[check-pack-install] second npm root install failed:"
    echo "$npm2_log" | tail -10 | sed 's/^/    /' >&2
    return 1
  }
  npm2_pkg="$npmroot2/node_modules/@junghanacs/entwurf"
  set +e
  two_root_out=$(env "${consumer_env[@]}" "$npm2_pkg/run.sh" install "$npmproj2" 2>&1)
  two_root_rc=$?
  set -e
  if [ "$two_root_rc" -eq 0 ] || ! grep -q "takeover-user-scope" <<<"$two_root_out"; then
    fail "[check-pack-install] a second npm root's normal install must REFUSE the owned user-scope registration and name takeover-user-scope (rc=$two_root_rc):"
    echo "$two_root_out" | tail -10 | sed 's/^/    /' >&2
    return 1
  fi
  if ! python3 -c "
import json,sys
p=json.load(open('$npm_user_settings')).get('packages',[])
srcs=[(x if isinstance(x,str) else x.get('source')) for x in p]
ok_a=any(isinstance(s,str) and s.rstrip('/')== '$npm_pkg' for s in srcs)
bad_b=any(isinstance(s,str) and s.rstrip('/')== '$npm2_pkg' for s in srcs)
sys.exit(0 if ok_a and not bad_b else 1)
"; then
    fail "[check-pack-install] the refused second-root install still altered the user-scope packages[] entry:"
    sed 's/^/    /' "$npm_user_settings" >&2
    return 1
  fi
  set +e
  two_root_out=$(env "${consumer_env[@]}" "$npm2_pkg/run.sh" takeover-user-scope 2>&1)
  two_root_rc=$?
  set -e
  if [ "$two_root_rc" -ne 0 ] || ! grep -q "takeover: user-scope entwurf registration moved" <<<"$two_root_out"; then
    fail "[check-pack-install] explicit takeover-user-scope from the second root failed (rc=$two_root_rc):"
    echo "$two_root_out" | tail -10 | sed 's/^/    /' >&2
    return 1
  fi
  if ! python3 -c "
import json,sys
p=json.load(open('$npm_user_settings')).get('packages',[])
srcs=[(x if isinstance(x,str) else x.get('source')) for x in p]
ok_b=any(isinstance(s,str) and s.rstrip('/')== '$npm2_pkg' for s in srcs)
bad_a=any(isinstance(s,str) and s.rstrip('/')== '$npm_pkg' for s in srcs)
sys.exit(0 if ok_b and not bad_a else 1)
"; then
    fail "[check-pack-install] takeover did not move the user-scope entry old→new:"
    sed 's/^/    /' "$npm_user_settings" >&2
    return 1
  fi
  # #86 C2 amendment: BOTH ownership halves moved — the provider installerRoot must
  # now name the new root, and the OLD root's inverse must refuse (live foreign owner).
  if ! python3 -c "
import json,sys
st=json.load(open('$npmhome/.local/share/entwurf/pi-provider/install-state.json'))
sys.exit(0 if st.get('installerRoot','').rstrip('/')== '$npm2_pkg' else 1)
"; then
    fail "[check-pack-install] takeover did not rebind the provider installerRoot to the new root:"
    sed 's/^/    /' "$npmhome/.local/share/entwurf/pi-provider/install-state.json" >&2
    return 1
  fi
  set +e
  two_root_out=$(env "${consumer_env[@]}" "$npm_pkg/run.sh" remove-user-scope 2>&1)
  two_root_rc=$?
  set -e
  if [ "$two_root_rc" -eq 0 ] || ! python3 -c "
import json,sys
p=json.load(open('$npm_user_settings')).get('packages',[])
srcs=[(x if isinstance(x,str) else x.get('source')) for x in p]
sys.exit(0 if any(isinstance(s,str) and s.rstrip('/')== '$npm2_pkg' for s in srcs) else 1)
"; then
    fail "[check-pack-install] the OLD root's remove-user-scope must refuse after takeover (rc=$two_root_rc) and leave the new owner's entry intact:"
    echo "$two_root_out" | tail -8 | sed 's/^/    /' >&2
    return 1
  fi
  pack_install_sentinel_untouched "$agentdir_sentinel" "two-root ownership row (install / takeover-user-scope / remove-user-scope)" || return 1
  echo "[check-pack-install] two-root ownership row pass (second root: normal install refused naming takeover-user-scope; explicit takeover moved entry + provider installerRoot old->new; old root's inverse refused)"

  # Installed-package aggregate `setup` row (#86 C1, review blocker 2026-08-26):
  # the composed public command itself, driven through the consumer bin from the
  # SAME installed candidate, on a FRESH sandbox home with every harness absent.
  # This is the first living consumer of package-installed `entwurf setup`:
  # mode=installed decided by name before anything else, NO pnpm bootstrap inside
  # node_modules, every harness explicit zero-state SKIP, stable bins PASS as
  # npm-provided, core bridge boundary PASS, computed green, zero
  # harness/auth writes. Harness probes are pinned absent via the FIVE
  # PI_BIN/CLAUDE_BIN/AGY_BIN/COPILOT_BIN/CODEX_BIN seams so the gate host's real
  # harnesses never leak in. The skip probe below requires the same FIVE zero-states, so a
  # harness cannot be admitted to setup while its seam is left behind here.
  local setup_home="$npm_tmp/setuphome" setup_proj="$npm_tmp/setupproj" setup_out setup_rc setup_auth
  mkdir -p "$setup_home/.pi/agent" "$setup_proj"
  setup_auth="$setup_home/.pi/agent/auth.json"
  printf '{\n  "anthropic": {\n    "type": "oauth",\n    "access": "consumer-oauth-token"\n  }\n}\n' > "$setup_auth"
  local setup_auth_before
  setup_auth_before="$(sha256sum "$setup_auth" | cut -d' ' -f1)"
  set +e
  setup_out=$(HOME="$setup_home" XDG_DATA_HOME="$setup_home/.local/share" XDG_STATE_HOME="$setup_home/.local/state" \
    XDG_CACHE_HOME="$setup_home/.cache" XDG_CONFIG_HOME="$setup_home/.config" PI_CODING_AGENT_DIR="$setup_home/.pi/agent" \
    PI_BIN="$npm_tmp/definitely-absent" CLAUDE_BIN="$npm_tmp/definitely-absent" AGY_BIN="$npm_tmp/definitely-absent" \
    COPILOT_BIN="$npm_tmp/definitely-absent" CODEX_BIN="$npm_tmp/definitely-absent" \
    "$npmroot/node_modules/.bin/entwurf" setup "$setup_proj" 2>&1)
  setup_rc=$?
  set -e
  if [ "$setup_rc" -ne 0 ]; then
    fail "[check-pack-install] installed all-absent setup exited $setup_rc — core must stay green with every harness absent, and an installed package must never re-enter the source pnpm bootstrap:"
    echo "$setup_out" | tail -25 | sed 's/^/    /' >&2
    return 1
  fi
  if ! head -n 1 <<<"$setup_out" | grep -q "mode: installed package"; then
    fail "[check-pack-install] installed setup did not name its mode FIRST:"
    echo "$setup_out" | head -5 | sed 's/^/    /' >&2
    return 1
  fi
  if grep -Eqi "pnpm install|Lockfile is up to date|Progress: resolved" <<<"$setup_out"; then
    fail "[check-pack-install] installed setup reached the source pnpm bootstrap inside node_modules:"
    echo "$setup_out" | grep -Ei "pnpm|Lockfile|Progress" | sed 's/^/    /' >&2
    return 1
  fi
  local skip_probe
  for skip_probe in "pi: SKIP" "claude: SKIP" "agy: SKIP" "copilot: SKIP" "codex: SKIP"; do
    if ! grep -q "$skip_probe" <<<"$setup_out"; then
      fail "[QK:CODEX-PACK-SETUP-ZERO-STATE] [check-pack-install] installed all-absent setup missing explicit zero-state '$skip_probe':"
      echo "$setup_out" | tail -25 | sed 's/^/    /' >&2
      return 1
    fi
  done
  # #130: pi-durable is not a detected harness — its carrier and pi SDK set ship IN this package, so
  # the installed row must verify them from node_modules (PASS), never fall back to a zero-state SKIP.
  if ! grep -q "pi-durable: PASS" <<<"$setup_out"; then
    fail "[check-pack-install] installed all-absent setup did not verify the packaged pi-durable carrier and its SDK set (want 'pi-durable: PASS'):"
    echo "$setup_out" | tail -25 | sed 's/^/    /' >&2
    return 1
  fi
  if ! grep -q "bins: PASS — provided by npm bin linking" <<<"$setup_out"; then
    fail "[check-pack-install] installed setup must report stable bins PASS as npm-provided (capability present, not absent):"
    echo "$setup_out" | tail -25 | sed 's/^/    /' >&2
    return 1
  fi
  if ! grep -q "core: PASS" <<<"$setup_out" || ! grep -q "result: green (computed from the component outcomes above)" <<<"$setup_out"; then
    fail "[check-pack-install] installed setup core/computed-green missing:"
    echo "$setup_out" | tail -25 | sed 's/^/    /' >&2
    return 1
  fi
  if [ -e "$setup_proj/.pi" ] || [ -e "$setup_home/.pi/agent/settings.json" ] || [ -e "$setup_home/.gemini" ] || [ -e "$setup_home/.copilot" ] || [ -e "$setup_home/.codex" ]; then
    fail "[check-pack-install] installed all-absent setup wrote harness state (must be zero-write)"
    return 1
  fi
  if [ "$(sha256sum "$setup_auth" | cut -d' ' -f1)" != "$setup_auth_before" ] || [ -e "$setup_auth.bak" ]; then
    fail "[check-pack-install] installed setup touched the credential store (byte drift or .bak)"
    return 1
  fi
  echo "[check-pack-install] installed all-absent setup pass (mode-first, no bootstrap, 6x SKIP, bins npm-provided, core PASS, computed green, zero writes)"

  # Installed copilot-present aggregate `setup` row (#86 C3b): the SAME consumer
  # bin on a fresh sandbox home, with the shared fake vendor
  # (scripts/fake-copilot-vendor.sh) on PATH. The presence-driven composition
  # must run all FOUR Copilot units from the installed package: birth assembles
  # the COMPILED hook (no raw .ts under node_modules) and drives the real
  # marketplace-add→plugin-install sequence, MCP + receiver + footer land their
  # configs/units in the sandbox, each unit keeps its package-owned
  # install-state (its inverse authority), and the verdict is computed green.
  local cop_setup_home="$npm_tmp/copsetuphome" cop_setup_proj="$npm_tmp/copsetupproj" cop_fake="$npm_tmp/fake-copilot-vendor"
  mkdir -p "$cop_setup_home/.pi/agent" "$cop_setup_proj"
  printf '{\n  "anthropic": {\n    "type": "oauth",\n    "access": "consumer-oauth-token"\n  }\n}\n' > "$cop_setup_home/.pi/agent/auth.json"
  local cop_auth_before
  cop_auth_before="$(sha256sum "$cop_setup_home/.pi/agent/auth.json" | cut -d' ' -f1)"
  # EXECUTED, never sourced: this impl holds a `trap … RETURN`, and bash fires a
  # RETURN trap when a sourced script finishes — a `. factory` here deleted the
  # whole npm sandbox mid-gate (measured 2026-08-27, C3b review).
  bash "$REPO_DIR/scripts/fake-copilot-vendor.sh" "$cop_fake" "$npm_pkg/pi/meta-bridge-copilot/entwurf-meta-receive-copilot/.claude-plugin/plugin.json" || {
    fail "[check-pack-install] could not build the fake copilot vendor from the PACKED plugin.json (is pi/meta-bridge-copilot missing from the tarball?)"
    return 1
  }
  set +e
  setup_out=$(HOME="$cop_setup_home" XDG_DATA_HOME="$cop_setup_home/.local/share" XDG_STATE_HOME="$cop_setup_home/.local/state" \
    XDG_CACHE_HOME="$cop_setup_home/.cache" XDG_CONFIG_HOME="$cop_setup_home/.config" PI_CODING_AGENT_DIR="$cop_setup_home/.pi/agent" \
    PI_BIN="$npm_tmp/definitely-absent" CLAUDE_BIN="$npm_tmp/definitely-absent" AGY_BIN="$npm_tmp/definitely-absent" \
    CODEX_BIN="$npm_tmp/definitely-absent" \
    COPILOT_BIN="$cop_fake/copilot" PATH="$cop_fake:$npmroot/node_modules/.bin:$PATH" \
    "$npmroot/node_modules/.bin/entwurf" setup "$cop_setup_proj" 2>&1)
  setup_rc=$?
  set -e
  if [ "$setup_rc" -ne 0 ]; then
    fail "[check-pack-install] installed copilot-present setup exited $setup_rc — the four-unit composition must be green against the fake vendor:"
    echo "$setup_out" | tail -30 | sed 's/^/    /' >&2
    return 1
  fi
  local cop_row
  for cop_row in "copilot-birth: PASS" "copilot-mcp: PASS" "copilot-receive: PASS" "copilot-statusline: PASS"; do
    if ! grep -q "$cop_row" <<<"$setup_out"; then
      fail "[check-pack-install] installed copilot-present setup missing unit verdict '$cop_row':"
      echo "$setup_out" | tail -30 | sed 's/^/    /' >&2
      return 1
    fi
  done
  if ! grep -q "result: green (computed from the component outcomes above)" <<<"$setup_out"; then
    fail "[check-pack-install] installed copilot-present setup did not compute green:"
    echo "$setup_out" | tail -10 | sed 's/^/    /' >&2
    return 1
  fi
  local cop_setup_asm="$cop_setup_home/.local/share/entwurf/meta-bridge-copilot/.assembled/entwurf-meta-receive-copilot"
  if [ ! -f "$cop_setup_asm/meta-bridge-hook-copilot.js" ] || [ -f "$cop_setup_asm/meta-bridge-hook-copilot.ts" ]; then
    fail "[check-pack-install] installed copilot-present setup did not assemble the compiled birth hook (want meta-bridge-hook-copilot.js, no raw .ts) in $cop_setup_asm"
    return 1
  fi
  if ! grep -q "^plugin marketplace add " "$cop_fake/calls.log" || ! grep -q "^plugin install entwurf-meta-receive-copilot@meta-bridge-copilot-local$" "$cop_fake/calls.log"; then
    fail "[check-pack-install] installed copilot-present setup did not drive the vendor sequence (marketplace add + plugin install) — calls:"
    sed 's/^/    /' "$cop_fake/calls.log" >&2
    return 1
  fi
  if [ ! -f "$cop_setup_home/.copilot/extensions/entwurf-receive/extension.mjs" ] || [ ! -f "$cop_setup_home/.copilot/extensions/entwurf-receive/lib/meta-session.js" ]; then
    fail "[check-pack-install] installed copilot-present setup did not deploy the receiver unit from the shipped dist closure"
    return 1
  fi
  if ! grep -q "entwurf-bridge" "$cop_setup_home/.copilot/mcp-config.json" || ! grep -q "entwurf-copilot-statusline" "$cop_setup_home/.copilot/settings.json"; then
    fail "[check-pack-install] installed copilot-present setup did not land the MCP config / footer settings in the sandbox home"
    return 1
  fi
  local cop_state
  for cop_state in copilot-bridge copilot-mcp copilot-receive copilot-statusline; do
    if [ ! -f "$cop_setup_home/.local/share/entwurf/$cop_state/install-state.json" ]; then
      fail "[check-pack-install] installed copilot-present setup left no package-owned install-state for $cop_state (its inverse authority)"
      return 1
    fi
  done
  if [ "$(sha256sum "$cop_setup_home/.pi/agent/auth.json" | cut -d' ' -f1)" != "$cop_auth_before" ] || [ -e "$cop_setup_home/.pi/agent/auth.json.bak" ]; then
    fail "[check-pack-install] installed copilot-present setup touched the credential store (byte drift or .bak)"
    return 1
  fi
  echo "[check-pack-install] installed copilot-present setup pass (four units PASS with install-states, compiled birth hook, vendor sequence driven, computed green, credentials untouched)"

  # Installed meta-bridge ownership regression (0.12.5): package upgrades must not
  # bake versioned pnpm-store paths into Claude settings. MCP already uses the
  # stable `entwurf-bridge` bin; statusLine must now use `entwurf-statusline`, and
  # the plugin marketplace source must be the version-stable operator data dir
  # rather than <node_modules>/pi/meta-bridge/.assembled. Use a fake claude CLI so
  # this stays deterministic/offline while running the REAL installed
  # install-meta-bridge path and meta-bridge-state apply.
  local fake_claude_dir="$npm_tmp/fake-claude-bin" fake_claude_log="$npm_tmp/fake-claude.log"
  mkdir -p "$fake_claude_dir"
  cat > "$fake_claude_dir/claude" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "${FAKE_CLAUDE_LOG:?}"
case "$1${2:+ $2}" in
  "--version") echo "2.1.306 (Claude Code)" ;;
  "plugin validate") : ;;
  "plugin uninstall") : ;;
  "plugin marketplace") : ;;
  "plugin install") : ;;
  "plugin list") printf '%s\n' "entwurf-meta-receive@meta-bridge-local" "  Status: enabled" ;;
  "mcp remove") : ;;
  "mcp add") : ;;
  "mcp get") printf '%s\n' "Scope: User config" "Status: ✔ Connected" ;;
  *) : ;;
esac
exit 0
SH
  chmod +x "$fake_claude_dir/claude"
  local mb_home="$npm_tmp/meta-home" mb_cfg="$npm_tmp/meta-claude" mb_log
  mkdir -p "$mb_home" "$mb_cfg"
  mb_log=$(HOME="$mb_home" XDG_DATA_HOME="$mb_home/.local/share" XDG_STATE_HOME="$mb_home/.local/state" XDG_CACHE_HOME="$mb_home/.cache" CLAUDE_CONFIG_DIR="$mb_cfg" FAKE_CLAUDE_LOG="$fake_claude_log" PATH="$fake_claude_dir:$npmroot/node_modules/.bin:$PATH" "$npm_pkg/run.sh" install-meta-bridge 2>&1) || {
    fail "[check-pack-install] installed install-meta-bridge failed under fake claude:"
    echo "$mb_log" | tail -20 | sed 's/^/    /' >&2
    return 1
  }
  local stable_asm="$mb_home/.local/share/entwurf/meta-bridge/.assembled"
  local installed_hook="$stable_asm/entwurf-meta-receive/meta-bridge-hook.js"
  if [ ! -f "$installed_hook" ]; then
    fail "[check-pack-install] installed meta-bridge did not assemble the compiled hook JS into the stable operator data dir: $installed_hook"
    return 1
  fi
  if [ -f "$stable_asm/entwurf-meta-receive/meta-bridge-hook.ts" ]; then
    fail "[check-pack-install] installed meta-bridge shipped a raw .ts hook — installed packages must run compiled JS (strip-types is refused under node_modules)"
    return 1
  fi
  # The artifact existing is not enough (review BLOCKER 1): Claude runs the hooks.json
  # COMMAND, so assert the baked command actually targets the compiled .js with both
  # placeholders resolved. A bake that mis-targeted .ts (or left a placeholder) would
  # still pass the direct-JS smoke below, then fail live.
  local installed_hooks_json="$stable_asm/entwurf-meta-receive/hooks/hooks.json"
  if ! grep -q 'meta-bridge-hook\.js' "$installed_hooks_json"; then
    fail "[check-pack-install] installed hooks.json does not point at the compiled meta-bridge-hook.js: $installed_hooks_json"
    return 1
  fi
  if grep -qE 'meta-bridge-hook\.ts|__HOOK_ENTRY__|__NODE_BIN__' "$installed_hooks_json"; then
    fail "[check-pack-install] installed hooks.json references a raw .ts entry or an unbaked placeholder (__HOOK_ENTRY__/__NODE_BIN__): $installed_hooks_json"
    return 1
  fi
  # Exec-form launch contract on all three owner hooks: `command` is the shipped
  # launcher and the baked entry travels in `args`. Counting the launcher alone would
  # pass a manifest whose args were emptied, so require the pair on the same leaf.
  if [ "$(grep -c 'scripts/hook-launch\.sh' "$installed_hooks_json" || true)" -ne 4 ]; then
    fail "[check-pack-install] installed hooks.json does not route all 4 hooks (3 owner + FileChanged) through the shipped hook-launch.sh: $installed_hooks_json"
    return 1
  fi
  if [ "$(grep -c 'meta-bridge-hook\.js"' "$installed_hooks_json" || true)" -ne 3 ]; then
    fail "[check-pack-install] installed hooks.json lost the baked hook entry in the exec-form args on one of SessionStart/CwdChanged/UserPromptSubmit: $installed_hooks_json"
    return 1
  fi
  if grep -q 'ENTWURF_META_HOOK_OWNER_PID' "$installed_hooks_json"; then
    fail "[check-pack-install] installed hooks.json still carries the RETIRED shell-\$PPID owner carrier: $installed_hooks_json"
    return 1
  fi
  if [ ! -x "$stable_asm/entwurf-meta-receive/scripts/hook-launch.sh" ]; then
    fail "[check-pack-install] assembled hook-launch.sh is missing or not executable — the exec form names it as the executable, so a lost +x bit is ENOEXEC at session open"
    return 1
  fi
  if [ -e "$npm_pkg/pi/meta-bridge/.assembled/entwurf-meta-receive" ]; then
    fail "[check-pack-install] installed meta-bridge still assembled inside the versioned package store: $npm_pkg/pi/meta-bridge/.assembled"
    return 1
  fi
  # 0.12.5 strip-types-fence regression (GPT safety pin). The compiled hook must run
  # FROM UNDER node_modules with plain node — the exact fence that broke oracle's
  # 0.12.4 raw-.ts hook (ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING). L2 relocates
  # the runtime marketplace source to XDG, but this hardens the ARTIFACT itself so
  # it is safe even if a future cache/marketplace path lands under node_modules.
  local nm_probe="$npmroot/node_modules/@junghanacs/entwurf/pi/meta-bridge/.assembled-packprobe/entwurf-meta-receive"
  mkdir -p "$nm_probe/lib"
  cp "$installed_hook" "$nm_probe/meta-bridge-hook.js"
  cp "$stable_asm/entwurf-meta-receive/lib/meta-session.js" "$nm_probe/lib/meta-session.js"
  # The real installer already supplies this hook import; the node_modules probe must too.
  cp "$stable_asm/entwurf-meta-receive/lib/entwurf-v2-lock.js" "$nm_probe/lib/entwurf-v2-lock.js"
  cp "$stable_asm/entwurf-meta-receive/lib/session-id.js" "$nm_probe/lib/session-id.js"
  cp "$stable_asm/entwurf-meta-receive/entwurf-capabilities.json" "$nm_probe/entwurf-capabilities.json"
  local probe_env='{"session_id":"pack-probe","transcript_path":"/tmp/x.jsonl","cwd":"/tmp","hook_event_name":"SessionStart","model":{"id":"probe"}}'
  local probe_out
  if probe_out="$(printf '%s' "$probe_env" | env PI_CODING_AGENT_DIR="$(mktemp -d)" CLAUDE_PLUGIN_ROOT="$nm_probe" node "$nm_probe/meta-bridge-hook.js" 2>&1)" && printf '%s' "$probe_out" | grep -q hookSpecificOutput; then
    : # compiled hook crosses the node_modules strip-types fence safely
  else
    fail "[check-pack-install] compiled hook failed to run under node_modules with plain node: $(printf '%s' "$probe_out" | tr '\n' ' ' | cut -c1-200)"
    rm -rf "$nm_probe"; return 1
  fi
  # FAIL-reproduction (review BLOCKER 2): a raw .ts at the SAME node_modules location
  # must be refused SPECIFICALLY by the strip-types fence — not by some unrelated
  # failure. A missing lib would also exit nonzero and hollow out the proof, so
  # capture stderr and require the exact ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING.
  cp "$npm_pkg/pi-extensions/meta-bridge-hook.ts" "$nm_probe/meta-bridge-hook.ts"
  local ts_out ts_rc
  ts_out="$(printf '%s' "$probe_env" | env PI_CODING_AGENT_DIR="$(mktemp -d)" CLAUDE_PLUGIN_ROOT="$nm_probe" node "$nm_probe/meta-bridge-hook.ts" 2>&1)" && ts_rc=0 || ts_rc=$?
  if [ "${ts_rc:-0}" -eq 0 ]; then
    fail "[check-pack-install] raw .ts hook UNEXPECTEDLY ran under node_modules — strip-types fence moved; the compiled-hook rationale must be revisited"
    rm -rf "$nm_probe"; return 1
  fi
  if ! printf '%s' "$ts_out" | grep -q 'ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING'; then
    fail "[check-pack-install] raw .ts hook failed under node_modules but NOT via the strip-types fence (expected ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING); got: $(printf '%s' "$ts_out" | tr '\n' ' ' | cut -c1-200) — the regression no longer proves the compiled-hook rationale"
    rm -rf "$nm_probe"; return 1
  fi
  rm -rf "$nm_probe"
  echo "[check-pack-install] installed hook is node_modules-safe compiled JS (hooks.json points at .js; runs under node_modules with plain node; raw .ts refused there by the strip-types fence)"

  # --- #82: the Copilot birth unit's INSTALLED-PACKAGE branch ------------------
  # check-copilot-birth-hook drives the installer from a DEV CLONE, so it only ever
  # exercises the `.ts` branch. The installed-package branch — compiled
  # meta-bridge-hook-copilot.js, its rewritten `./lib/meta-session.js` import, the
  # registry copied to the plugin root — was covered by pack LISTS and by nothing that
  # RUNS it, which is the shape Hard Rule 11 exists to refuse (cross-review, terra +
  # glm independently, 2026-08-21).
  #
  # `--assemble-only` stops before the Copilot CLI, so this needs no Copilot and no fake
  # of one. A fake Copilot CLI would only prove our script calls our fake the way we
  # wrote it — the vendor contract is unmeasured, and the first real execution is the
  # §6 admission itself. This asserts the CITIZEN, not merely that a node process ran.
  local cop_asm="$npm_tmp/copilot-asm" cop_store cop_log
  cop_store="$(mktemp -d)"
  if ! cop_log=$(HOME="$mb_home" XDG_DATA_HOME="$mb_home/.local/share" ENTWURF_COPILOT_ASM="$cop_asm" PATH="$npmroot/node_modules/.bin:$PATH" "$npm_pkg/run.sh" install-copilot-bridge --assemble-only 2>&1); then
    fail "[check-pack-install] installed install-copilot-bridge --assemble-only failed:"
    echo "$cop_log" | tail -20 | sed 's/^/    /' >&2
    return 1
  fi
  local cop_unit="$cop_asm/entwurf-meta-receive-copilot"
  # Branch SELECTION, pinned: an installed package must assemble the compiled entry and
  # no raw .ts. Without this the fire below could pass on a layout that silently chose
  # the dev-clone branch.
  if [ ! -f "$cop_unit/meta-bridge-hook-copilot.js" ] || [ -f "$cop_unit/meta-bridge-hook-copilot.ts" ]; then
    fail "[check-pack-install] installed install-copilot-bridge did not select the compiled branch (want meta-bridge-hook-copilot.js, no raw .ts) in $cop_unit"
    return 1
  fi
  local cop_out
  # Fired the way Copilot fires it: NO ARGV, envelope on stdin.
  if ! cop_out="$(printf '%s' '{"sessionId":"pack-copilot-probe","cwd":"/tmp","source":"new"}' | env PI_CODING_AGENT_DIR="$cop_store" "$cop_unit/scripts/copilot-hook-launch.sh" 2>&1)"; then
    fail "[check-pack-install] the installed Copilot launcher failed: $(printf '%s' "$cop_out" | tr '\n' ' ' | cut -c1-200)"
    return 1
  fi
  local cop_records
  cop_records="$(grep -l '"backend": "copilot"' "$cop_store"/meta-sessions/*.meta.json 2>/dev/null | wc -l | tr -d ' ')"
  if [ "$cop_records" != "1" ]; then
    fail "[check-pack-install] the installed Copilot unit did not mint exactly one copilot citizen (found ${cop_records:-0}); log: $(tail -1 "$cop_store/meta-bridge-hook.log" 2>/dev/null)"
    return 1
  fi
  rm -rf "$cop_store"
  echo "[check-pack-install] installed Copilot birth unit assembles its compiled branch and mints a citizen from a no-argv launch"

  python3 - "$mb_cfg/settings.json" "$mb_home/.claude.json" "$stable_asm" <<'PY'
import json, sys
settings = json.load(open(sys.argv[1]))
root = json.load(open(sys.argv[2]))
stable_asm = sys.argv[3]
market = settings.get("extraKnownMarketplaces", {}).get("meta-bridge-local", {})
assert market == {"source": {"source": "directory", "path": stable_asm}}, market
assert settings.get("statusLine") == {"type": "command", "command": "entwurf-statusline"}, settings.get("statusLine")
mcp = root.get("mcpServers", {}).get("entwurf-bridge", {})
assert mcp.get("command") == "entwurf-bridge" and mcp.get("args") == [], mcp
PY
  if ! grep -q "$stable_asm" "$fake_claude_log"; then
    fail "[check-pack-install] fake claude did not receive the stable marketplace path during install-meta-bridge"
    sed 's/^/    /' "$fake_claude_log" >&2 || true
    return 1
  fi
  echo "[check-pack-install] installed meta-bridge ownership pass (stable statusline bin + stable marketplace dir + stable MCP bin)"

  # 0.12.1 C — installed bridge BOOT regression. This is the test whose absence
  # let the 0.12.0 install bug ship: the README's bridge launcher was
  # `node --experimental-strip-types src/index.ts`, which Node REFUSES under
  # node_modules (ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING). Every gate above
  # wired settings or probed shape but never BOOTED the bridge from its installed
  # node_modules home, so the dead-on-arrival MCP server passed publish. Here we
  # boot the installed start.sh and assert it answers MCP tools/list with the v2
  # surface. Two proofs in one: (1) the prepack dist JS boots under node_modules
  # with plain node — a strip-types fallback would crash with the exact error
  # above, so a parseable tools/list IS proof the dist path was taken; (2) the
  # boot is pi-free. Until #130 that was proved by ABSENCE (the pi peers were optional and the
  # neutral npm path did not install them). Since 0.32 the pi SDK is a production dependency, so
  # it is always installed and absence can no longer be the premise; the proof is now adversarial
  # in the other direction: the bridge boots under a preloaded resolve hook that REFUSES every
  # `@earendil-works/*` specifier, so an eager graph that imported pi would die at boot.
  local installed_start="$npmroot/node_modules/.bin/entwurf-bridge"
  local installed_dist="$npm_pkg/mcp/entwurf-bridge/dist/mcp/entwurf-bridge/src/index.js"
  if [ ! -f "$installed_dist" ]; then
    fail "[check-pack-install] installed bridge missing prebuilt dist (prepack did not emit into the tarball?): $installed_dist"
    return 1
  fi
  if [ ! -d "$npmroot/node_modules/@earendil-works/pi-coding-agent" ]; then
    fail "[check-pack-install] the npm-managed install lacks @earendil-works/pi-coding-agent — the pi-free boot proof below needs pi PRESENT to deny it (#130 production SDK)"
    return 1
  fi
  local deny_pi="$npm_tmp/deny-pi/deny-pi.mjs"
  mkdir -p "$(dirname "$deny_pi")"
  cat > "$deny_pi" <<'DENY'
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@earendil-works/")) throw new Error(`pi-free boot violated: the bridge imported ${specifier}`);
    return next(specifier, context);
  },
});
DENY
  # Control: the hook really refuses an @earendil-works import from this tree (else the proof is vacuous).
  local deny_ctl
  deny_ctl=$(cd "$npmroot" && node --import "$deny_pi" --input-type=module -e "await import('@earendil-works/pi-ai')" 2>&1) && {
    fail "[check-pack-install] the pi-deny hook let @earendil-works/pi-ai load — the pi-free boot proof would be vacuous"
    return 1
  }
  if ! grep -q "pi-free boot violated: the bridge imported @earendil-works/pi-ai" <<<"$deny_ctl"; then
    fail "[check-pack-install] the pi-deny control failed for another reason:"; echo "$deny_ctl" | tail -5 | sed 's/^/    /' >&2; return 1
  fi
  local boot_out
  if ! boot_out=$(START_SH="$installed_start" DENY_PI="$deny_pi" node --input-type=module <<'JS'
import { spawn } from 'node:child_process';
const start = process.env.START_SH;
// Sanitize the child env so the pi-free proof cannot be masked by a leaked
// module-resolution path: if NODE_PATH (or a stray pi env) pointed at a tree
// holding @earendil-works, a statically pi-importing eager graph could resolve
// and boot anyway, turning this gate falsely green. Strip it so "boots with
// every @earendil-works resolution refused" stays an honest adversarial proof.
const env = { ...process.env };
delete env.NODE_PATH;
// #130: pi is installed beside the bridge now; every @earendil-works resolution is refused instead.
env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --import ${process.env.DENY_PI}`.trim();
delete env.DENY_PI;
const child = spawn(start, { stdio: ['pipe', 'pipe', 'pipe'], env });
let stdout = '', stderr = '', done = false;
const timer = setTimeout(() => {
  child.kill('SIGKILL');
  console.error('installed bridge boot timeout');
  if (stderr.trim()) console.error(stderr.trim());
  process.exit(1);
}, 5000);
function finish(trimmed) {
  if (done) return;
  done = true;
  clearTimeout(timer);
  let msg;
  try { msg = JSON.parse(trimmed); }
  catch { console.error('unparseable tools/list:', trimmed.slice(0, 300)); if (stderr.trim()) console.error(stderr.trim()); process.exit(1); }
  const names = (msg?.result?.tools ?? []).map((t) => t?.name).sort();
  // EXACT set, not a floor. The subset form of this assertion named only the five
  // pre-0.14 verbs, so an ARTIFACT whose bridge boots and answers but carries an older
  // emitted surface — no entwurf_fresh_call, no entwurf_resume_call — passed the very
  // gate that exists to catch "green clone, dead consumer". Equality also catches the
  // other direction the narrow-surface rule cares about: an extra or duplicated verb
  // reaching hosts without a decision. Written sorted; `names` is sorted above.
  const EXPECT_TOOLS = ['entwurf_callback', 'entwurf_fresh_call', 'entwurf_inbox_read', 'entwurf_peers', 'entwurf_register_native', 'entwurf_resume_call', 'entwurf_retire_call', 'entwurf_self', 'entwurf_v2'];
  if (names.length !== EXPECT_TOOLS.length || EXPECT_TOOLS.some((n, i) => names[i] !== n)) {
    console.error('installed MCP tool set MISMATCH — want exactly [' + EXPECT_TOOLS.join(',') + '] got [' + names.join(',') + ']');
    process.exit(1);
  }
  console.log(names.join(','));
  child.kill('SIGTERM');
  process.exit(0);
}
child.stdout.on('data', (d) => { stdout += d.toString(); const t = stdout.trim(); if (t) finish(t); });
child.stderr.on('data', (d) => { stderr += d.toString(); });
child.on('error', (e) => { clearTimeout(timer); console.error('installed bridge spawn error:', String(e)); process.exit(1); });
child.on('close', () => { if (done) return; clearTimeout(timer); if (stderr.trim()) console.error(stderr.trim()); console.error('installed bridge closed with empty tools/list'); process.exit(1); });
child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) + '\n');
JS
  ); then
    fail "[check-pack-install] installed bridge boot FAILED — the npm-installed MCP server does not answer tools/list (the 0.12.0 strip-types-under-node_modules regression):"
    echo "$boot_out" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] installed bridge boot pass (dist boots under node_modules, pi-free: $boot_out)"

  # 0.12.8 — installed bridge DELIVERY regression. The boot probe above stops at
  # tools/list, and so did every other artifact gate: `entwurf_v2` had never once been
  # CALLED through a shipped bundle. That blind spot shipped a DEAD send path from the
  # birth of the dist (0.12.1) through 0.12.8-repair.0 — the bundle carried no
  # capability registry, so every real send died `ENOENT entwurf-capabilities.json`
  # while the registry-free verbs (entwurf_self/entwurf_peers) stayed green and hid it.
  # Had this probe existed, that corpse would have been RED at the first pack.
  #
  # Same scene as check-bridge-delivery, different cell: there the subject is the
  # checkout's dist, here it is THIS npm-installed tree — peer-free, hoisted deps, the
  # globally installed consumer world — driven through the installed BIN, so start.sh's node_modules→dist
  # branch is itself under test rather than bypassed. The gate seeds strict sender +
  # receiver citizens from repo source in a separate process and asserts the .msg
  # physically landed under that sender; the env-isolated temp world
  # (PI_CODING_AGENT_DIR + every ENTWURF_META_* root + ENTWURF_DIR, with ambient
  # pi/sender carriers and NODE_PATH stripped) lives inside it. No model, no network.
  # HOME/XDG are the sandbox roots this function already uses, so the drive cannot read
  # the operator's real store (rule 11).
  local delivery_out
  if ! delivery_out=$(HOME="$npmhome" XDG_DATA_HOME="$npmhome/.local/share" XDG_STATE_HOME="$npmhome/.local/state" XDG_CACHE_HOME="$npmhome/.cache" ENTWURF_DELIVERY_SUBJECT="$installed_start" run_ts scripts/check-bridge-delivery.ts 2>&1); then
    fail "[check-pack-install] installed bridge DELIVERY failed — the npm-installed MCP server boots but cannot deliver an entwurf_v2 send (the 0.12.1→0.12.8-repair.0 registry corpse):"
    echo "$delivery_out" | tail -20 | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] installed bridge delivery pass (tools/call entwurf_v2 through the installed bin landed a .msg)"

  # 0.12.7 — installed AGY IMPRINT regression. The npm bin resolves through a
  # node_modules symlink; raw scripts/agy-imprint.ts is therefore forbidden by
  # Node's strip-types fence. Execute the real installed bin with an isolated
  # agent dir and prove the neutral hook response + one record write. This is the
  # exact package bug that a dev-only hook smoke cannot see.
  local installed_agy_imprint="$npmroot/node_modules/.bin/entwurf-agy-imprint"
  local agy_imprint_agent="$npm_tmp/agy-imprint-agent" agy_imprint_out agy_record_count
  mkdir -p "$agy_imprint_agent"
  if ! agy_imprint_out=$(printf '%s\n' '{"conversationId":"pack-install-agy-conversation","workspacePaths":["/tmp/entwurf-pack-install"],"modelName":"probe-model"}' | HOME="$npmhome" XDG_DATA_HOME="$npmhome/.local/share" XDG_STATE_HOME="$npmhome/.local/state" XDG_CACHE_HOME="$npmhome/.cache" PI_CODING_AGENT_DIR="$agy_imprint_agent" "$installed_agy_imprint" 2>&1); then
    fail "[check-pack-install] installed entwurf-agy-imprint FAILED under node_modules (raw-.ts strip-types regression or emitted hook missing):"
    echo "$agy_imprint_out" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  if [ "$agy_imprint_out" != '{"injectSteps":[]}' ]; then
    fail "[check-pack-install] installed entwurf-agy-imprint returned a non-neutral hook response: $agy_imprint_out"
    return 1
  fi
  agy_record_count=$(find "$agy_imprint_agent/meta-sessions" -maxdepth 1 -name '*.meta.json' -type f 2>/dev/null | wc -l | tr -d ' ')
  if [ "$agy_record_count" != "1" ]; then
    fail "[check-pack-install] installed entwurf-agy-imprint did not write exactly one isolated meta-record (got $agy_record_count)"
    return 1
  fi
  echo "[check-pack-install] installed agy imprint pass (compiled JS runs under node_modules; neutral response + record write)"

  # 0.12.7 — installed OPERATOR COMMAND regression. `entwurf <cmd>` dispatches through
  # run.sh, whose REPO_DIR is under node_modules once installed, so a raw-.ts entrypoint
  # dies on the strip-types fence. These three are operator surfaces, not dev gates:
  # doctor-pi-provider is the pi-ownership verdict, new-session-id is the alias that mints
  # a garden citizen (docs/setup-clean-host.md tells operators to run the installed bin),
  # and meta-bridge-prune is the store maintenance verb. All three shipped DEAD through
  # 0.12.6 because the only installed smokes drove bins, never subcommands.
  #
  # Assert MEANING, not just the absence of the fence string: a command that regressed to
  # a stub or an empty exit would still "not crash". So: the id must be well-formed, the
  # doctor must reach its own verdict body, and prune must actually walk a 0-record store.
  local installed_entwurf="$npmroot/node_modules/.bin/entwurf"
  local op_agent="$npm_tmp/op-agent" op_out
  mkdir -p "$op_agent/meta-sessions"

  # Same sandbox root set on every operator-command drive: doctor-pi-provider READS install-state
  # below XDG_DATA_HOME, so an inherited real root would make this gate's verdict depend on the
  # operator's host instead of the sandbox (non-hermetic even when nothing is written).
  local op_xdg_data="$npmhome/.local/share" op_xdg_state="$npmhome/.local/state" op_xdg_cache="$npmhome/.cache"
  if ! op_out=$(HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" "$installed_entwurf" new-session-id 2>&1); then
    fail "[check-pack-install] installed 'entwurf new-session-id' FAILED under node_modules (strip-types fence or missing compiled twin):"
    echo "$op_out" | tail -8 | sed 's/^/    /' >&2
    return 1
  fi
  # Same shape as SESSION_ID_RE (the garden id SSOT): <denote-stamp>-<6 hex>. A stub or a
  # truncated id would still "not crash", so the gate reads the id, not just the exit code.
  if ! printf '%s' "$op_out" | grep -qE '^[0-9]{8}T[0-9]{6}-[0-9a-f]{6}$'; then
    fail "[check-pack-install] installed 'entwurf new-session-id' did not print a well-formed garden session id: $op_out"
    return 1
  fi

  if ! op_out=$(HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" "$installed_entwurf" doctor-pi-provider 2>&1); then
    # A doctor may exit non-zero on an unadopted host — that is a VERDICT, not a crash.
    # The fence, by contrast, kills it before any verdict body is printed.
    if printf '%s' "$op_out" | grep -q ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING; then
      fail "[check-pack-install] installed 'entwurf doctor-pi-provider' hit the node_modules strip-types fence:"
      echo "$op_out" | tail -8 | sed 's/^/    /' >&2
      return 1
    fi
  fi
  if ! printf '%s' "$op_out" | grep -q '\[pi-provider doctor\]' || ! printf '%s' "$op_out" | grep -q 'EFFECTIVE'; then
    fail "[check-pack-install] installed 'entwurf doctor-pi-provider' never reached its verdict body (no scopes/EFFECTIVE report):"
    echo "$op_out" | tail -8 | sed 's/^/    /' >&2
    return 1
  fi

  if ! op_out=$(HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" "$installed_entwurf" meta-bridge-prune "$op_agent/meta-sessions" 2>&1); then
    fail "[check-pack-install] installed 'entwurf meta-bridge-prune' FAILED on a 0-record store:"
    echo "$op_out" | tail -8 | sed 's/^/    /' >&2
    return 1
  fi
  if ! printf '%s' "$op_out" | grep -q 'prune candidates' || ! printf '%s' "$op_out" | grep -q "store: $op_agent/meta-sessions"; then
    fail "[check-pack-install] installed 'entwurf meta-bridge-prune' did not scan the store it was given:"
    echo "$op_out" | tail -8 | sed 's/^/    /' >&2
    return 1
  fi

  # #82 RAIL 7 — the managed launch, from the INSTALLED package. Hard Rule 11: a green
  # clone is not a green tarball. `entwurf copilot` is a bash leaf, so its risk here is
  # not the strip-types fence but PACKAGING — `scripts/copilot-launch.sh` has to be in
  # the tarball and reachable from the installed `run.sh`, and a file-list assertion
  # cannot tell a shipped script from a shipped script that resolves its siblings wrongly
  # once it lives under node_modules. So the cell RUNS it, against a fake vendor on a
  # sandbox PATH and a fake receiver install-state, and reads what the vendor was handed.
  local cop_launch_home="$npm_tmp/cop-launch-home" cop_launch_xdg="$npm_tmp/cop-launch-xdg" cop_launch_bin="$npm_tmp/cop-launch-bin"
  local cop_unit_dir="$cop_launch_home/.copilot/extensions/entwurf-receive"
  local cop_state_dir="$cop_launch_xdg/entwurf/copilot-receive"
  mkdir -p "$cop_unit_dir" "$cop_state_dir" "$cop_launch_bin"
  printf '// fixture\n' > "$cop_unit_dir/extension.mjs"
  printf '{"schemaVersion":1,"unit":"entwurf-receive","path":"%s"}\n' "$cop_unit_dir" > "$cop_state_dir/install-state.json"
  # The stand-in is installed under the REAL name on a sandbox PATH: the launcher resolves
  # `copilot` and nothing else, so there is no env switch here to prove the wrong contract with.
  {
    printf '#!/usr/bin/env bash\n'
    printf 'echo "FLAG=[${COPILOT_CLI_ENABLED_FEATURE_FLAGS-<unset>}]"\n'
    printf 'for a in "$@"; do printf "ARG<%%s>\\n" "$a"; done\n'
  } > "$cop_launch_bin/copilot"
  chmod +x "$cop_launch_bin/copilot"
  # `env -u` for BOTH carriers, not just a reassignment: an operator running this gate with
  # their own COPILOT_CLI_ENABLED_FEATURE_FLAGS exported would otherwise inherit those tokens
  # into the oracle below and read a FALSE RED, and an inherited launch sentinel would trip
  # the recursion fence before the vendor was ever reached. The cell must measure the
  # installed launcher, not the shell that happened to start it.
  if ! op_out=$(env -u COPILOT_CLI_ENABLED_FEATURE_FLAGS -u ENTWURF_COPILOT_LAUNCH_ACTIVE \
      HOME="$cop_launch_home" XDG_DATA_HOME="$cop_launch_xdg" PATH="$cop_launch_bin:$PATH" \
      "$installed_entwurf" copilot -p hi 2>&1); then
    fail "[check-pack-install] installed 'entwurf copilot' FAILED to reach the vendor:"
    echo "$op_out" | tail -8 | sed 's/^/    /' >&2
    return 1
  fi
  # Assert MEANING: the scan flag this whole surface exists to set, the managed defaults,
  # and the operator's own argument, all arriving at the vendor from the installed tree.
  if ! printf '%s' "$op_out" | grep -q 'FLAG=\[EXTENSIONS\]'; then
    fail "[check-pack-install] installed 'entwurf copilot' did not hand the vendor COPILOT_CLI_ENABLED_FEATURE_FLAGS=EXTENSIONS:"
    echo "$op_out" | tail -8 | sed 's/^/    /' >&2
    return 1
  fi
  for want in 'ARG<-p>' 'ARG<hi>' 'ARG<--model>' 'ARG<auto>' 'ARG<--yolo>'; do
    if ! printf '%s' "$op_out" | grep -qF "$want"; then
      fail "[check-pack-install] installed 'entwurf copilot' did not forward the managed argv (missing $want):"
      echo "$op_out" | tail -8 | sed 's/^/    /' >&2
      return 1
    fi
  done
  # A refusal on a match whose search cannot read a SIGPIPE as "no leak"; the verdict is the
  # leaf check-pack-argv-matcher drives.
  pack_install_refuse_argv_leak copilot "$op_out" 'ARG<copilot>' || return 1
  echo "[check-pack-install] installed 'entwurf copilot' reached the vendor with the scan flag and the managed argv"

  # #95 — the managed app-server SPELLING, from the INSTALLED package. Same packaging risk as
  # the copilot cell above and the same reason a file-list assertion cannot stand in for it:
  # `scripts/codex-app-server-launch.sh` has to be in the tarball AND resolve its siblings
  # correctly once it lives under node_modules. What makes this cell worth its seconds is the
  # ADDRESS: this verb exists so a consumer never types that socket path, so the one thing an
  # installed run must prove is that the path it hands the vendor is the one the product's own
  # resolver computes — read here from the INSTALLED tree, never from this checkout.
  local cx_launch_home="$npm_tmp/codex-appserver-home" cx_launch_bin="$npm_tmp/codex-appserver-bin"
  mkdir -p "$cx_launch_home" "$cx_launch_bin"
  {
    printf '#!/usr/bin/env bash\n'
    printf 'for a in "$@"; do printf "ARG<%%s>\\n" "$a"; done\n'
  } > "$cx_launch_bin/codex"
  chmod +x "$cx_launch_bin/codex"
  # The expectation is read from the INSTALLED COMPILED resolver, not from this checkout and
  # not transcribed here: compiled JS is what an installed consumer surface reaches (Hard Rule
  # 11), so this asks the packed tree itself what address it believes in.
  local cx_resolver="$npm_pkg/mcp/entwurf-bridge/dist/pi-extensions/lib/native-push/codex-ws-client.js" cx_want
  if [ ! -f "$cx_resolver" ]; then
    fail "[check-pack-install] the tarball carries no compiled Codex socket resolver at $cx_resolver"
    return 1
  fi
  if ! cx_want=$(CODEX_HOME="$cx_launch_home/.codex" node --input-type=module -e "
import { resolveCodexDefaultSocketPath } from '$cx_resolver';
process.stdout.write(resolveCodexDefaultSocketPath(process.env));
" 2>&1); then
    fail "[check-pack-install] the INSTALLED compiled socket resolver would not load:"
    echo "$cx_want" | tail -4 | sed 's/^/    /' >&2
    return 1
  fi
  if ! op_out=$(env -u ENTWURF_CODEX_APP_SERVER_ACTIVE -u TMUX \
      HOME="$cx_launch_home" CODEX_HOME="$cx_launch_home/.codex" PATH="$cx_launch_bin:$PATH" \
      "$installed_entwurf" codex-app-server --config probe=1 2>&1); then
    fail "[check-pack-install] installed 'entwurf codex-app-server' FAILED to reach the vendor:"
    echo "$op_out" | tail -8 | sed 's/^/    /' >&2
    return 1
  fi
  for want in "ARG<app-server>" "ARG<--listen>" "ARG<unix://$cx_want>" "ARG<--config>" "ARG<probe=1>"; do
    if ! printf '%s' "$op_out" | grep -qF "$want"; then
      fail "[check-pack-install] installed 'entwurf codex-app-server' did not hand the vendor the resolved address and argv (missing $want):"
      echo "$op_out" | tail -8 | sed 's/^/    /' >&2
      return 1
    fi
  done
  pack_install_refuse_argv_leak codex-app-server "$op_out" 'ARG<codex-app-server>' || return 1
  echo "[check-pack-install] installed 'entwurf codex-app-server' reached the vendor at the INSTALLED resolver's address ($cx_want)"

  # The generation verb must reach its verdict from under node_modules. On the
  # sandbox 0-record agent dir it archives nothing and opens a fresh generation.
  # The exit code alone can't tell a verdict from a fence crash, so read the line.
  if ! op_out=$(HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" "$installed_entwurf" meta-bridge-fresh-cut 2>&1); then
    fail "[check-pack-install] installed 'entwurf meta-bridge-fresh-cut' FAILED on a 0-record host:"
    echo "$op_out" | tail -8 | sed 's/^/    /' >&2
    return 1
  fi
  if ! printf '%s' "$op_out" | grep -q 'fresh generation open'; then
    fail "[check-pack-install] installed 'entwurf meta-bridge-fresh-cut' never reached its verdict line: $op_out"
    return 1
  fi
  echo "[check-pack-install] installed operator commands pass (new-session-id id-shaped, doctor-pi-provider reaches its verdict, meta-bridge-prune walks a 0-record store, fresh-cut opens a generation)"

  # #173/#180 — installed `entwurf resume`, through the real bin and its compiled twin. `resume --help`
  # would prove nothing here: the dispatcher's help preflight answers it before the arm. Three
  # drives, none of which can open anything, all without a terminal (this gate's stdin is not one,
  # and </dev/null makes that explicit): (1) no argument is the usage refusal — exit 2, EMPTY stdout,
  # the no-terminal line on stderr, no list; (2) a well-formed id reaches the same-terminal LEAF
  # (#180), whose FIRST question is whether stdin, stdout and stderr are terminals — refused by name
  # as resume-no-tty, exit 4, before any record read, lock or reservation; (3) a malformed id gets
  # the SAME refusal, because the terminal question precedes the grammar question — nothing was
  # read. (2) and (3) prove the twin LOADED the whole leaf graph under node_modules (resume-cli →
  # resume-in-place → visible-resume, meta-session, launch-runtime): the import graph resolves
  # before the first question is asked. Loading is not dispatch, so (4) gives the installed launcher
  # a private PTY (python3 pty.fork: stdin, stdout and stderr are one terminal) and a malformed id:
  # the leaf passes its terminal question and REFUSES the grammar by name — target-invalid, exit 4.
  # Beside that, the consumer's agent/XDG roots show no persistent change (file list + contents
  # hashed before and after). That comparison observes final bytes only: it does not see a
  # transient lock or a short-lived process, so "nothing was locked or spawned" is not read from it
  # — it is sourced from the leaf, where the grammar question precedes the lock and the spawn
  # (pi-extensions/lib/resume-in-place.ts, step 2 before step 3; its beside test RIP-ORDER holds
  # that order). That is the #173 target-invalid coverage on the #180 contract.
  # The #173 cells asked for the tmux context refusal and reached target-invalid behind a syntactic
  # tmux anchor; #180 removed the context question from the CLI, and the leaf asks the terminal
  # question first. A kernel-decided TUI session itself stays with check-resume-in-place-pty.
  local rs_out="$npm_tmp/resume.out" rs_err="$npm_tmp/resume.err" rs_rc
  rs_rc=0
  env -u TMUX -u TMUX_PANE -u HERDR_ENV HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" \
    "$installed_entwurf" resume </dev/null >"$rs_out" 2>"$rs_err" || rs_rc=$?
  if [ "$rs_rc" -ne 2 ] || [ -s "$rs_out" ] || ! grep -q '^entwurf resume: with no garden id it shows a list to choose from, and that needs a terminal' "$rs_err"; then
    fail "[check-pack-install] installed 'entwurf resume' with no argument and no terminal is not the usage refusal (want exit 2, empty stdout, the no-terminal line on stderr, nothing listed): rc=$rs_rc"
    tail -8 "$rs_err" | sed 's/^/    /' >&2
    return 1
  fi
  rs_rc=0
  env -u TMUX -u TMUX_PANE -u HERDR_ENV -u HC_TERMINAL_ID -u HC_TERMINAL_SOCKET -u PI_SESSION_ID -u PI_AGENT_ID -u ENTWURF_DIR -u ENTWURF_META_SESSIONS_DIR -u ENTWURF_META_RECEIVERS_DIR -u ENTWURF_META_SENDERS_DIR -u ENTWURF_META_MAILBOX_DIR \
    HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" \
    "$installed_entwurf" resume 20260101T000000-feed00 </dev/null >"$rs_out" 2>"$rs_err" || rs_rc=$?
  if [ "$rs_rc" -ne 4 ] || [ -s "$rs_out" ] || ! grep -q '^entwurf resume refused: resume-no-tty ' "$rs_err"; then
    fail "[check-pack-install] installed 'entwurf resume <id>' without a terminal is not the leaf's first refusal (want exit 4, empty stdout, resume-no-tty on stderr): rc=$rs_rc"
    tail -8 "$rs_err" | sed 's/^/    /' >&2
    return 1
  fi
  rs_rc=0
  env -u TMUX -u TMUX_PANE -u HERDR_ENV -u HC_TERMINAL_ID -u HC_TERMINAL_SOCKET -u PI_SESSION_ID -u PI_AGENT_ID -u ENTWURF_DIR -u ENTWURF_META_SESSIONS_DIR -u ENTWURF_META_RECEIVERS_DIR -u ENTWURF_META_SENDERS_DIR -u ENTWURF_META_MAILBOX_DIR \
    HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" \
    "$installed_entwurf" resume not-a-garden-id </dev/null >"$rs_out" 2>"$rs_err" || rs_rc=$?
  if [ "$rs_rc" -ne 4 ] || [ -s "$rs_out" ] || ! grep -q '^entwurf resume refused: resume-no-tty ' "$rs_err" || grep -q 'target-invalid' "$rs_err"; then
    fail "[check-pack-install] installed 'entwurf resume <malformed id>' without a terminal did not stop at the terminal question (want exit 4, empty stdout, resume-no-tty and no target-invalid on stderr): rc=$rs_rc"
    tail -8 "$rs_err" | sed 's/^/    /' >&2
    return 1
  fi
  # Every resume drive scrubs the HC, tmux, Herdr and identity carriers and the ENTWURF_META_* /
  # ENTWURF_DIR store roots by name, so an operator shell's values cannot stand in for the sandbox
  # defaults; (4) additionally runs under its own config/runtime roots, so a refusal path that
  # returns early still never saw the operator's.
  local rs_pty="$npm_tmp/resume-pty.log" rs_snap="$npm_tmp/resume-snap.py" rs_before="$npm_tmp/resume-roots-before.txt" rs_after="$npm_tmp/resume-roots-after.txt"
  local op_xdg_config="$npmhome/.config" op_xdg_runtime="$npm_tmp/op-runtime"
  mkdir -p "$op_xdg_config" && mkdir -m 700 -p "$op_xdg_runtime"
  cat >"$rs_snap" <<'PY'
# Regular files only, under the named roots: path, size, sha256. A root that does not exist is
# reported as such (not as "empty"), and an unreadable entry is a SCAN-ERROR line — neither is
# folded into the comparison silently.
import hashlib, os, sys
for root in sys.argv[1:]:
    if not os.path.isdir(root):
        print("MISSING-ROOT " + root)
        continue
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        for name in sorted(filenames):
            path = os.path.join(dirpath, name)
            try:
                st = os.lstat(path)
                if not os.path.isfile(path) or os.path.islink(path):
                    continue
                with open(path, "rb") as f:
                    digest = hashlib.sha256(f.read()).hexdigest()
                print("%s %d %s" % (digest, st.st_size, path))
            except OSError as err:
                print("SCAN-ERROR %s %s" % (path, err.__class__.__name__))
PY
  python3 "$rs_snap" "$op_agent" "$op_xdg_config" "$op_xdg_data" "$op_xdg_state" "$op_xdg_runtime" >"$rs_before"
  rs_rc=0
  env -u TMUX -u TMUX_PANE -u HERDR_ENV -u HERDR_PANE_ID -u HERDR_SOCKET_PATH -u HERDR_BIN_PATH -u HC_TERMINAL_ID -u HC_TERMINAL_SOCKET -u PI_SESSION_ID -u PI_AGENT_ID \
    -u ENTWURF_DIR -u ENTWURF_META_SESSIONS_DIR -u ENTWURF_META_RECEIVERS_DIR -u ENTWURF_META_SENDERS_DIR -u ENTWURF_META_MAILBOX_DIR -u ENTWURF_HC_PLACEMENT_SOCKET \
    HOME="$npmhome" XDG_CONFIG_HOME="$op_xdg_config" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" XDG_RUNTIME_DIR="$op_xdg_runtime" PI_CODING_AGENT_DIR="$op_agent" \
    python3 - "$installed_entwurf" "$rs_pty" <<'PY' || rs_rc=$?
# One private PTY for one direct child. Bounded by a monotonic deadline that covers the drain,
# output capped, the child reaped in every path, the master fd closed in finally. On timeout only
# the child's own process group (pty.fork makes it a session leader) is signalled — nothing ambient.
import os, pty, select, signal, sys, time
exe, logp = sys.argv[1], sys.argv[2]
DEADLINE = time.monotonic() + 60.0
CAP = 256 * 1024
pid, fd = pty.fork()
if pid == 0:
    os.execvp(exe, [exe, "resume", "not-a-garden-id"])
out = bytearray()
status = None
timed_out = False
try:
    while True:
        remaining = DEADLINE - time.monotonic()
        if remaining <= 0:
            timed_out = True
            break
        r, _, _ = select.select([fd], [], [], min(0.1, remaining))
        if fd in r:
            try:
                data = os.read(fd, 65536)
            except OSError:
                data = b""
            if data and len(out) < CAP:
                out += data[: CAP - len(out)]
        wpid, st = os.waitpid(pid, os.WNOHANG)
        if wpid == pid:
            status = st
            break
    if timed_out:
        # status is None here, so the child is not yet reaped and pid cannot have been reused.
        # Signal its process group only when that group IS the child (pty.fork made it a session
        # leader, so pgid == pid); anything else means signal the one child and nothing beside it.
        try:
            own_group = os.getpgid(pid) == pid
        except OSError:
            own_group = False
        if own_group:
            os.killpg(pid, signal.SIGKILL)
        else:
            os.kill(pid, signal.SIGKILL)
        _, status = os.waitpid(pid, 0)
    else:
        # drain what the child wrote before it exited, within the same deadline
        while time.monotonic() < DEADLINE:
            r, _, _ = select.select([fd], [], [], 0.1)
            if fd not in r:
                break
            try:
                data = os.read(fd, 65536)
            except OSError:
                break
            if not data:
                break
            if len(out) < CAP:
                out += data[: CAP - len(out)]
finally:
    os.close(fd)
    with open(logp, "wb") as f:
        f.write(bytes(out))
if timed_out:
    sys.exit(99)
sys.exit(os.waitstatus_to_exitcode(status))
PY
  python3 "$rs_snap" "$op_agent" "$op_xdg_config" "$op_xdg_data" "$op_xdg_state" "$op_xdg_runtime" >"$rs_after"
  # CR-normalized: exactly one refusal line, anchored, naming the grammar; no other refusal, usage or stack line.
  local rs_norm="$npm_tmp/resume-pty.txt" rs_refusals rs_grammar rs_noise
  tr -d '\r' <"$rs_pty" >"$rs_norm"
  rs_refusals=$(grep -c '^entwurf resume refused: ' "$rs_norm" || true)
  rs_grammar=$(grep -c '^entwurf resume refused: target-invalid — "not-a-garden-id" is not a garden id (YYYYMMDDTHHMMSS-xxxxxx)$' "$rs_norm" || true)
  rs_noise=$(grep -cE '^entwurf resume: |resume-no-tty|^\s+at |Error:' "$rs_norm" || true)
  if [ "$rs_rc" -ne 4 ] || [ "$rs_refusals" -ne 1 ] || [ "$rs_grammar" -ne 1 ] || [ "$rs_noise" -ne 0 ] || grep -qE '^(MISSING-ROOT|SCAN-ERROR) ' "$rs_before" "$rs_after" || ! cmp -s "$rs_before" "$rs_after"; then
    fail "[check-pack-install] installed 'entwurf resume <malformed id>' on a private PTY did not reach exactly the leaf's named grammar refusal, or the consumer's roots could not be compared as unchanged (want exit 4, one anchored target-invalid line, no other refusal/usage/stack line, every root present and readable, regular-file snapshot identical): rc=$rs_rc refusals=$rs_refusals grammar=$rs_grammar noise=$rs_noise snapshot-identical=$(cmp -s "$rs_before" "$rs_after" && echo yes || echo no)"
    grep -E '^(MISSING-ROOT|SCAN-ERROR) ' "$rs_before" "$rs_after" | sed 's/^/    /' >&2 || true
    tail -8 "$rs_norm" | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] installed 'entwurf resume' pass (usage exit 2 with empty stdout; well-formed and malformed ids refused resume-no-tty exit 4 without a terminal; on a private PTY the malformed id reached exactly the leaf's target-invalid exit 4 with no persistent change observed in the consumer's agent/XDG roots' regular files; nothing opened)"

  # ── generation lane: the INSTALLED lifecycle on a host that already carries a
  # previous-generation store. Everything above this line meets an empty store,
  # which is the one host state that was never in doubt. This is the state an
  # existing development machine is actually in on upgrade day, driven end to end
  # through the npm-installed bin — not the checkout:
  #
  #     seeded previous-generation store → installed install-meta-bridge REFUSES
  #     (zero Claude calls, persistent regular-file manifest unchanged, refusal
  #     names the installed fresh-cut form) → installed fresh-cut archives the
  #     generation (original bytes intact) + opens an empty one → installed
  #     install-meta-bridge PASSES
  #
  # The store is seeded INLINE (a v2-shaped record the live schema refuses).
  # There is no frozen fixture apparatus anymore: fresh-cut never rewrites a
  # byte — the archive is a rename — so the only byte claim left is
  # `archived == seeded`, checked against a hash taken here before any command
  # runs. HOME is the sandbox root and no store env override is set: the default
  # <pi-agent-dir>/meta-sessions resolution is part of what gets proven.
  local pc_home="$npm_tmp/prevgen-home" pc_cfg="$npm_tmp/prevgen-claude"
  local pc_claude_log="$npm_tmp/prevgen-fake-claude.log"
  local pc_store="$pc_home/.pi/agent/meta-sessions"
  local pc_record="20260305T000000-dddd05.meta.json"
  mkdir -p "$pc_store" "$pc_cfg"
  : > "$pc_claude_log"
  cat > "$pc_store/$pc_record" <<'JSON'
{
  "schemaVersion": 2,
  "gardenId": "20260305T000000-dddd05",
  "backend": "claude-code",
  "nativeSessionId": "prevgen-native-1",
  "cwd": "/tmp/prevgen",
  "model": null,
  "transcriptPath": null,
  "parentGardenId": "20260101T000000-aaaa01",
  "isEntwurf": true,
  "createdAt": "2026-03-05T00:00:00.000Z",
  "recordUpdatedAt": "2026-03-05T00:00:00.000Z"
}
JSON
  local pc_seed_sha
  pc_seed_sha=$(sha256sum "$pc_store/$pc_record" | cut -d' ' -f1)
  # `-u`: the default resolution is only proven if no inherited agent dir can pre-empt it
  # (check-pack-install exports a sentinel one for its whole body).
  local pc_env=(-u PI_CODING_AGENT_DIR HOME="$pc_home" XDG_DATA_HOME="$pc_home/.local/share" XDG_STATE_HOME="$pc_home/.local/state" XDG_CACHE_HOME="$pc_home/.cache" CLAUDE_CONFIG_DIR="$pc_cfg" FAKE_CLAUDE_LOG="$pc_claude_log" PATH="$fake_claude_dir:$npmroot/node_modules/.bin:$PATH")
  local pc_before pc_after pc_out pc_rc
  pc_before=$(cd "$pc_home" && find . -type f -exec sha256sum {} + 2>/dev/null | sort)

  set +e
  pc_out=$(env "${pc_env[@]}" "$npm_pkg/run.sh" install-meta-bridge 2>&1); pc_rc=$?
  set -e
  if [ "$pc_rc" = 0 ]; then
    fail "[check-pack-install] installed install-meta-bridge ACCEPTED a previous-generation store — the store gate is missing from the packaged artifact:"
    echo "$pc_out" | tail -12 | sed 's/^/    /' >&2
    return 1
  fi
  pc_after=$(cd "$pc_home" && find . -type f -exec sha256sum {} + 2>/dev/null | sort)
  if [ "$pc_before" != "$pc_after" ]; then
    fail "[check-pack-install] the refused install-meta-bridge still wrote to the host:"
    diff <(printf '%s\n' "$pc_before") <(printf '%s\n' "$pc_after") | sed 's/^/    /' >&2
    return 1
  fi
  if [ -n "$(find "$pc_cfg" -type f 2>/dev/null)" ]; then
    fail "[check-pack-install] the refused install-meta-bridge created Claude config under $pc_cfg"
    return 1
  fi
  # ZERO claude invocations, not merely zero mutating ones. The installer decides
  # platform, python3, node and the host's own store before it ever touches the
  # external CLI, so a store refusal is provably free of outside contact — and an
  # empty log is an assertion that cannot rot the way an allow-list of "harmless"
  # subcommands would.
  if [ -s "$pc_claude_log" ]; then
    fail "[check-pack-install] the refused install-meta-bridge invoked the claude CLI before refusing (the store gate must decide first):"
    sed 's/^/    /' "$pc_claude_log" >&2
    return 1
  fi
  echo "[check-pack-install] previous-generation host: installed install-meta-bridge REFUSED before any write (host regular-file manifest unchanged, zero Claude invocations)"

  # The refusal has to be actionable from a packaged host, which cannot type ./run.sh.
  if ! printf '%s' "$pc_out" | grep -q 'entwurf meta-bridge-fresh-cut'; then
    fail "[check-pack-install] the installed refusal never named the INSTALLED fresh-cut invocation form:"
    echo "$pc_out" | tail -12 | sed 's/^/    /' >&2
    return 1
  fi

  # The cut, through the real installed bin: archive + empty generation.
  set +e
  pc_out=$(env "${pc_env[@]}" PI_CODING_AGENT_DIR="$pc_home/.pi/agent" "$installed_entwurf" meta-bridge-fresh-cut 2>&1); pc_rc=$?
  set -e
  if [ "$pc_rc" != 0 ]; then
    fail "[check-pack-install] installed fresh-cut FAILED on the seeded previous-generation store:"
    echo "$pc_out" | tail -20 | sed 's/^/    /' >&2
    return 1
  fi
  local pc_archive pc_got
  pc_archive=$(find "$pc_home/.pi/agent" -maxdepth 1 -type d -name 'meta-sessions.archive-*' | head -1)
  if [ -z "$pc_archive" ]; then
    fail "[check-pack-install] installed fresh-cut opened a generation without archiving the previous one"
    return 1
  fi
  # The archive must hold the ORIGINAL bytes — compared against the hash taken
  # at seed time, never against a re-serialization by the code under test.
  pc_got=$(sha256sum "$pc_archive/$pc_record" 2>/dev/null | cut -d' ' -f1)
  if [ -z "$pc_got" ] || [ "$pc_seed_sha" != "$pc_got" ]; then
    fail "[check-pack-install] the fresh-cut archive does not hold the original seeded bytes (seeded $pc_seed_sha, archive $pc_got)"
    return 1
  fi
  if [ -n "$(find "$pc_store" -name '*.meta.json' 2>/dev/null)" ]; then
    fail "[check-pack-install] the fresh generation is not empty — fresh-cut left records in the live store"
    return 1
  fi

  set +e
  pc_out=$(env "${pc_env[@]}" "$npm_pkg/run.sh" install-meta-bridge 2>&1); pc_rc=$?
  set -e
  if [ "$pc_rc" != 0 ]; then
    fail "[check-pack-install] installed install-meta-bridge STILL failed after the prescribed fresh-cut — the documented upgrade path does not land:"
    echo "$pc_out" | tail -20 | sed 's/^/    /' >&2
    return 1
  fi
  if ! grep -q 'plugin install' "$pc_claude_log"; then
    fail "[check-pack-install] the post-cut install never reached the plugin install step (it exited 0 without doing the work)"
    return 1
  fi
  echo "[check-pack-install] previous-generation host lifecycle pass (REFUSE → installed fresh-cut with original bytes in the archive → empty generation → install-meta-bridge PASSES)"

  # A dev-only gate has NO compiled twin by design. Under an installed package run_ts must
  # REFUSE it with a legible message — never fall back to raw .ts (that just re-raises the
  # fence error) and never exit 0 (a silent no-op would let CI "pass" a gate it never ran).
  local devgate_out devgate_rc=0
  devgate_out=$(HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" "$installed_entwurf" check-meta-session 2>&1) || devgate_rc=$?
  if [ "$devgate_rc" -eq 0 ]; then
    fail "[check-pack-install] a dev-only gate (check-meta-session) exited 0 from an installed package — it cannot have run; run_ts must refuse it"
    return 1
  fi
  if printf '%s' "$devgate_out" | grep -q ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING; then
    fail "[check-pack-install] a dev-only gate leaked the raw strip-types fence error instead of run_ts's refusal:"
    echo "$devgate_out" | tail -6 | sed 's/^/    /' >&2
    return 1
  fi
  if ! printf '%s' "$devgate_out" | grep -q 'dev-clone-only surface'; then
    fail "[check-pack-install] a dev-only gate under an installed package did not produce run_ts's refusal message:"
    echo "$devgate_out" | tail -6 | sed 's/^/    /' >&2
    return 1
  fi
  # The migrated fresh-call gate takes a third path: run_vitest. Drive that exact
  # installed branch and require both the nonzero refusal and its intended cause;
  # an incidental missing file or raw strip-types crash is not consumer evidence.
  local vitestgate_out vitestgate_rc=0
  vitestgate_out=$(HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" "$installed_entwurf" check-mux-fresh-call 2>&1) || vitestgate_rc=$?
  if [ "$vitestgate_rc" -eq 0 ]; then
    fail "[check-pack-install] the Vitest-backed check-mux-fresh-call exited 0 from an installed package — the devDependency runner is absent"
    return 1
  fi
  if ! printf '%s' "$vitestgate_out" | grep -q 'dev-clone-only surface' || ! printf '%s' "$vitestgate_out" | grep -q 'vitest is a devDependency'; then
    fail "[check-pack-install] installed check-mux-fresh-call did not refuse for run_vitest's intended devDependency/dev-clone-only reason:"
    echo "$vitestgate_out" | tail -6 | sed 's/^/    /' >&2
    return 1
  fi

  # Same rule, different mechanism. check-fresh-cut-gate is a SHELL gate, so run_ts
  # never sees it — `scripts/` ships whole and the dispatch would happily run it
  # from under node_modules, where the dev sandbox it builds has no business
  # existing. Without the script's own guard it would fail on some incidental path
  # instead of saying it is dev-clone-only, which is hard rule 10 failing quietly.
  local shgate_out shgate_rc=0
  shgate_out=$(HOME="$npmhome" XDG_DATA_HOME="$op_xdg_data" XDG_STATE_HOME="$op_xdg_state" XDG_CACHE_HOME="$op_xdg_cache" PI_CODING_AGENT_DIR="$op_agent" "$installed_entwurf" check-fresh-cut-gate 2>&1) || shgate_rc=$?
  if [ "$shgate_rc" -eq 0 ]; then
    fail "[check-pack-install] the shell-side dev-only gate (check-fresh-cut-gate) exited 0 from an installed package — it cannot have run"
    return 1
  fi
  if ! printf '%s' "$shgate_out" | grep -q 'dev-clone-only surface'; then
    fail "[check-pack-install] check-fresh-cut-gate under an installed package did not REFUSE as dev-clone-only (it failed some other way):"
    echo "$shgate_out" | tail -6 | sed 's/^/    /' >&2
    return 1
  fi
  echo "[check-pack-install] dev-only gate refusal pass (installed package refuses run_ts and run_vitest checks for their exact causes; shell-side check-fresh-cut-gate refuses on its own guard; no silent exit 0)"

  # 0.12.4 — installed STORE-DOCTOR regression. meta-bridge-doctor.sh's full store
  # scan runs the prebuilt dist JS when it lives under node_modules (strip-types
  # refuses the .ts there — the same class as the bridge boot above). Before the dist
  # split the doctor ran the raw .ts and reported a FALSE "corrupt records" FAIL on
  # EVERY installed host. Prove the shipped dist JS scans a fixture store with PLAIN
  # node (a strip-types fallback would crash with the exact
  # ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING) AND that its rewritten import of the
  # emitted meta-session.js resolves — a real record exercises parseMetaIdentity.
  local installed_store_doctor="$npm_pkg/mcp/entwurf-bridge/dist/scripts/meta-bridge-store-doctor.js"
  if [ ! -f "$installed_store_doctor" ]; then
    fail "[check-pack-install] installed store-doctor missing prebuilt dist (prepack did not emit it into the tarball?): $installed_store_doctor"
    return 1
  fi
  local sd_fixture="$npm_tmp/store-fixture"
  mkdir -p "$sd_fixture"
  # One valid v3 record (#50 hard cut keyset — no parentGardenId/isEntwurf):
  # filename == "${gardenId}.meta.json" (no drift), unique nativeSessionId (no
  # dupe). gardenId must match YYYYMMDDTHHMMSS-[0-9a-f]{6}.
  printf '%s\n' '{"schemaVersion":3,"gardenId":"20990101T000000-abcdef","backend":"claude-code","nativeSessionId":"native-store-doctor-fixture","cwd":"/tmp/entwurf-fixture","model":null,"transcriptPath":null,"createdAt":"2099-01-01T00:00:00.000Z","recordUpdatedAt":"2099-01-01T00:00:00.000Z"}' \
    > "$sd_fixture/20990101T000000-abcdef.meta.json"
  local sd_out
  if ! sd_out=$(node "$installed_store_doctor" "$sd_fixture" 2>&1); then
    fail "[check-pack-install] installed store-doctor FAILED to scan under node_modules (strip-types-under-node_modules regression, or the emitted meta-session import broke):"
    echo "$sd_out" | tail -15 | sed 's/^/    /' >&2
    return 1
  fi
  # Anchored on the doctor's own count line: this cell exists to prove the emitted
  # dist actually PARSED the fixture (not that it merely ran), so the number is the
  # claim. If the doctor's wording changes, change it here in the same commit —
  # a silent anchor miss would make this cell pass on a doctor that saw nothing.
  if ! grep -q "1 record(s) certified" <<<"$sd_out"; then
    fail "[check-pack-install] installed store-doctor ran but did not report certifying the fixture record (certifyActiveStore path not exercised, or its count line was reworded without updating this anchor): $sd_out"
    return 1
  fi
  echo "[check-pack-install] installed store-doctor scan pass (dist JS scans under node_modules with plain node: $sd_out)"

  # 0.12.4 — installed DOCTOR DISPATCH lock. The artifact above proves the store-scan
  # target runs under node_modules; this proves the doctor SCRIPT actually routes to
  # it (store scan → dist JS) and defers the strip-types-only source-shape gate
  # (v2-surface) when installed, instead of running raw .ts and false-failing.
  local installed_doctor="$npm_pkg/scripts/meta-bridge-doctor.sh"
  if ! grep -q 'dist/scripts/meta-bridge-store-doctor.js' "$installed_doctor"; then
    fail "[check-pack-install] installed doctor does not dispatch the store scan to the dist JS under node_modules: $installed_doctor"
    return 1
  fi
  if ! grep -q 'shipped surface source present' "$installed_doctor"; then
    fail "[check-pack-install] installed doctor does not defer the v2-surface source-shape gate on installed hosts: $installed_doctor"
    return 1
  fi
  echo "[check-pack-install] installed doctor dispatch lock pass (store-scan → dist JS, v2-surface deferred)"

  pack_install_sentinel_untouched "$agentdir_sentinel" "a later installed-consumer cell" || return 1
  ok "[check-pack-install] publish install smoke pass"
  return 0
}

check_pack_install() {
  # SELF-FENCE wrapper (rule 11). Keep this OUTSIDE the implementation so every exit path —
  # including an early failure before the implementation's cleanup trap is installed — returns
  # through the comparison. The DATA tree is byte-fenced. STATE cannot be byte-fenced because a
  # live native session may append legitimate lines concurrently, so fence the gate's unique fake
  # conversation marker instead; any increase proves that agy-imprint escaped its sandbox.
  trap - RETURN
  local real_data_root="${XDG_DATA_HOME:-$HOME/.local/share}/entwurf"
  local real_imprint_log="${XDG_STATE_HOME:-$HOME/.local/state}/entwurf/agy-imprint.log"
  local data_before data_after fake_before fake_after rc=0
  data_before="$( (find "$real_data_root" -type f -print0 2>/dev/null | sort -z | xargs -0r sha256sum) 2>/dev/null || true)"
  fake_before="$(grep -Fc 'conversationId=pack-install-agy-conversation' "$real_imprint_log" 2>/dev/null || true)"

  _check_pack_install_impl "$@" || rc=$?
  # _check_pack_install_impl installs a RETURN cleanup trap after allocating its temp roots.
  # It has fired now; clear it before this wrapper returns so it cannot leak into its caller.
  trap - RETURN

  data_after="$( (find "$real_data_root" -type f -print0 2>/dev/null | sort -z | xargs -0r sha256sum) 2>/dev/null || true)"
  fake_after="$(grep -Fc 'conversationId=pack-install-agy-conversation' "$real_imprint_log" 2>/dev/null || true)"
  if [ "$data_before" != "$data_after" ]; then
    fail "[check-pack-install] SELF-FENCE: this gate changed the operator's REAL install-state tree ($real_data_root) — a sandbox drive is leaking through an inherited XDG root:"
    diff <(printf '%s\n' "$data_before") <(printf '%s\n' "$data_after") | sed 's/^/    /' >&2 || true
    rc=1
  fi
  if [ "$fake_before" != "$fake_after" ]; then
    fail "[check-pack-install] SELF-FENCE: this gate appended its fake agy birth marker to the operator's REAL state log ($real_imprint_log): before=$fake_before after=$fake_after"
    rc=1
  fi
  if [ "$rc" -eq 0 ]; then
    echo "[check-pack-install] self-fence pass (real DATA tree byte-identical; fake STATE marker count unchanged)"
  fi
  return "$rc"
}


# --- v2 install/runtime verification gates ---
#
# These validators complement the local deterministic check_* gates by exercising
# the runtime surfaces an installed v2 package depends on. On v2-only, setup must
# NOT run the legacy ACP/v1 Axis 1 interview gates (session-messaging/sentinel):
# those call removed surfaces and survive only as fail-loud reference subcommands
# until rewritten onto entwurf_v2. The release-gate owns the heavier live v2
# substrate proof (matrix-live).

validate_entwurf_bridge() {
  local bridge_dir="$REPO_DIR/mcp/entwurf-bridge"
  local raw

  if [ ! -x "$bridge_dir/start.sh" ]; then
    fail "entwurf-bridge: launcher missing at $bridge_dir/start.sh"
    return 1
  fi

  # The launcher picks its own mode by LOCATION (dev clone → strip-types source; under
  # node_modules → prebuilt dist), and this subcommand ships, so an operator running
  # `entwurf check-bridge` from an npm install reads this line too. Naming only the dev
  # branch here told that operator the installed bytes were never the subject.
  log "entwurf-bridge: direct MCP smoke (start.sh as it ships — source under a clone, prebuilt dist under node_modules)"

  if ! raw=$(cd "$bridge_dir" && node --input-type=module <<'JS'
import { spawn } from 'node:child_process';

const child = spawn('./start.sh');
let stdout = '';
let stderr = '';
let done = false;

function finishOk(trimmed) {
  if (done) return;
  done = true;
  clearTimeout(timer);
  if (stderr.trim()) console.error(stderr.trim());
  const msg = JSON.parse(trimmed);
  const tools = msg?.result?.tools;
  if (!Array.isArray(tools)) {
    console.error('tools/list response missing result.tools');
    process.exit(1);
  }
  const names = tools.map((t) => t?.name).sort();
  // EXACT set, not a floor. This is the assertion behind the operator-facing claim that
  // `entwurf check-bridge` proves the installed bytes list the nine garden tools — and
  // under an installed package this launcher IS the dist branch of start.sh, so a subset
  // check here let an artifact missing entwurf_fresh_call / entwurf_resume_call read as a
  // green bridge. Equality also refuses an undecided extra verb. Written sorted; `names`
  // is sorted above.
  const expected = ['entwurf_callback', 'entwurf_fresh_call', 'entwurf_inbox_read', 'entwurf_peers', 'entwurf_register_native', 'entwurf_resume_call', 'entwurf_retire_call', 'entwurf_self', 'entwurf_v2'];
  if (names.length !== expected.length || expected.some((n, i) => names[i] !== n)) {
    console.error(`MCP tool set MISMATCH — want exactly [${expected.join(',')}] got [${names.join(',')}]`);
    process.exit(1);
  }
  console.log(names.join(','));
  child.kill('SIGTERM');
  process.exit(0);
}

child.stdout.on('data', (d) => {
  stdout += d.toString();
  const trimmed = stdout.trim();
  if (trimmed) finishOk(trimmed);
});
child.stderr.on('data', (d) => { stderr += d.toString(); });
child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) + '\n');

const timer = setTimeout(() => {
  child.kill('SIGKILL');
  console.error('entwurf-bridge direct smoke timeout');
  process.exit(1);
}, 3000);

child.on('error', (err) => {
  if (done) return;
  clearTimeout(timer);
  console.error(String(err));
  process.exit(1);
});

child.on('close', () => {
  if (done) return;
  clearTimeout(timer);
  const trimmed = stdout.trim();
  if (!trimmed) {
    if (stderr.trim()) console.error(stderr.trim());
    console.error('empty tools/list response');
    process.exit(1);
  }
  finishOk(trimmed);
});
JS
  ); then
    fail "entwurf-bridge: direct MCP smoke failed"
    return 1
  fi
  ok "entwurf-bridge direct MCP smoke ($raw)"

  if ! (cd "$bridge_dir" && ./test.sh >/dev/null); then
    fail "entwurf-bridge: protocol/negative-path tests failed"
    return 1
  fi
  ok "entwurf-bridge test.sh"

  # check-bridge deliberately stops at the objective MCP boundary. Live v2
  # substrate/orchestration is covered by the v2 live smokes, whose assertions
  # parse operational artifacts instead of asking a model to self-report which
  # tool schema it sees. This split keeps check-bridge credential-free and avoids
  # model self-recognition variance blocking setup.
}

check_bridge() {
  section "entwurf-bridge (direct MCP protocol)"
  validate_entwurf_bridge
}


# ── setup verdict engine (#86 C1) ────────────────────────────────────────────
# setup composes harnesses the operator ALREADY installed. Per component the
# verdict is PASS (detected + completed), SKIP (truly absent — zero state
# written), or FAIL (detected but incomplete/below-floor/refused). The final
# summary and exit status are COMPUTED from these outcomes: core survival never
# relabels a detected harness failure as green, and a FAIL owns a nonzero setup
# result while every valid earlier write stays installed (re-running setup is
# the documented repair action).
SETUP_RESULTS=()
setup_result() {  # $1=component $2=PASS|SKIP|FAIL $3=detail
  SETUP_RESULTS+=("$1|$2|$3")
  case "$2" in
    PASS) ok "$1: PASS — $3" ;;
    SKIP) log "$1: SKIP — $3" ;;
    *)    fail "$1: FAIL — $3" ;;
  esac
}

# ── platform rail certification (#78 D1) ─────────────────────────────────────
# ONE place answers "are entwurf's HARNESS RAILS certified on this platform?".
# Every detected-harness branch in setup_all asks it through setup_harness_result
# below instead of re-deciding it per backend — a verdict that is honest for one
# harness and cosmetic for the next is its own defect, not half a fix.
#
# Today the answer is Linux and nothing else, and that is an EVIDENCE fact, not a
# taste: every shipped rail proves live ownership by reading the per-process
# ENVIRONMENT of live harness children, no portable Darwin equivalent has been
# MEASURED, and BASELINE.md/README record each rail as `NOT CERTIFIED — pending
# physical host`. The harness doctors own that axis and refuse on Darwin.
#
# What moves this line: a physical-host receipt — a real harness doctor exiting 0
# on that platform, recorded in BASELINE.md. A green INSTALLER never moves it;
# installation portability and rail/runtime support are separate evidence axes
# (Hard Rule 17). Do not widen this to make a CI job green.
harness_rail_certified_platform() {
  [ "$(uname -s)" = "Linux" ]
}

# setup_harness_result — the verdict for a detected harness unit whose INSTALL
# COMPLETED. It exists because "the wiring was written" and "the rail works here"
# are two different facts and setup measures only the first: setup runs no doctor
# (that is the doctor commands' own job). On a platform whose rails carry no
# receipt a completed install is therefore a detected-but-INCOMPLETE integration,
# which Hard Rule 17 names non-green rather than cosmetic success. setup_result
# has exactly three verdicts, so FAIL IS that named non-green — and the detail
# must say so in the operator's own words: nothing failed to install, the rail is
# simply uncertified here. The wording stays deliberately distinct from the
# install-failure FAIL each branch keeps for a real refusal.
setup_harness_result() {  # $1=component $2=what got wired $3=doctor owning the rail axis
  if harness_rail_certified_platform; then
    setup_result "$1" PASS "$2 — verify: $3"
    return 0
  fi
  setup_result "$1" FAIL "$2 — the wiring WAS written and nothing failed to install, but this harness rail is NOT CERTIFIED — pending physical host on $(uname -s). setup runs no doctor; the rail axis is owned by '$3', which refuses on this platform. Tracking: #78."
}

# Installed-vs-source is decided by PACKAGE LOCATION — the same `*/node_modules/*`
# seam run_ts and the bridge launcher already branch on — never by which of
# pnpm/pi happens to be missing (an accidental failure is not a mode gate).
setup_mode() {
  case "$REPO_DIR" in
    */node_modules/*) echo installed ;;
    *) echo source ;;
  esac
}

# Supported HOST pi range, derived at runtime from the pinned SDK generation — package.json's exact
# production dependency on pi-coding-agent, which check-dep-versions binds to the durable pin's SDK
# set: `>=<pin> <<major>.<minor+1>`. Never retyped here as a second literal. This is the ordinary Pi
# on PATH that loads Entwurf's extensions; the carrier's own SDK set is a different subject
# (pi-durable-runtime.ts), and a host inside this range is not required to be the same copy.
pi_supported_range() {
  node -e '
    const pkg = require(process.argv[1]);
    const pin = pkg.dependencies?.["@earendil-works/pi-coding-agent"];
    if (!/^\d+\.\d+\.\d+$/.test(pin ?? "")) { console.error(`unparseable pi pin: ${pin}`); process.exit(1); }
    const [maj, min] = pin.split(".").map(Number);
    console.log(`>=${pin} <${maj}.${min + 1}`);
  ' "$REPO_DIR/package.json"
}

pi_version_in_range() {  # $1=detected version  $2=range ">=a.b.c <x.y"; exit 0 in-range
  node -e '
    const [ver, range] = process.argv.slice(1);
    const m = range.match(/^>=(\d+)\.(\d+)\.(\d+) <(\d+)\.(\d+)$/);
    const v = ver.match(/^(\d+)\.(\d+)\.(\d+)$/);
    if (!m || !v) process.exit(2);
    const [maj, min, pat] = v.slice(1).map(Number);
    const lo = m.slice(1, 4).map(Number);
    const hi = m.slice(4, 6).map(Number);
    const geFloor = maj > lo[0] || (maj === lo[0] && (min > lo[1] || (min === lo[1] && pat >= lo[2])));
    const ltCeil = maj < hi[0] || (maj === hi[0] && min < hi[1]);
    process.exit(geFloor && ltCeil ? 0 : 1);
  ' "$1" "$2"
}

# setup_all — one-command presence-driven composition (#86).
#
# Entwurf installs itself only: this command completes the integration of each
# harness the operator already installed and NEVER installs a harness binary,
# subscription, credential or login — `pi` has no privileged exception. It
# verifies the installed bridge boundary; ACP/v1 backend interview gates are
# deliberately not part of setup on v2-only (the heavier live v2 substrate
# proof is release-gate's job). Copilot's four native units (birth / MCP /
# receiver / visible footer) compose presence-driven since the birth inverse
# landed (#86 C3a→C3b); the explicit install-copilot-* / uninstall-copilot-*
# surfaces remain the operator-selected repair and inverse path.
#
# An external harness that consumes entwurf (e.g. agent-config as a
# pi package + skills set) may still have its own install/setup for its
# own concerns; those are outside the scope of this script.
setup_all() {
  # MODE FIRST (#86 C1): the installed-vs-source branch is a NAMED decision
  # ahead of every prerequisite check and write, so an installed consumer is
  # never mode-gated by an accidental missing `pnpm`/`pi`.
  local mode
  mode=$(setup_mode)
  case "$mode" in
    installed)
      echo "[setup] mode: installed package — composition only (no source bootstrap; setup never runs npm/pnpm inside node_modules)" ;;
    *)
      echo "[setup] mode: source checkout — repo dev bootstrap, then the same composition semantics" ;;
  esac

  # Named interpreter prerequisite, decided BEFORE any write (#86 C1/E5):
  # setup's project-path normalization and every pi/agy wiring writer are
  # python3-backed today. `entwurf --help` / `entwurf check-bridge` stay
  # python3-free; only the commands that invoke those writers declare it.
  command -v python3 >/dev/null 2>&1 || {
    echo "[setup] entwurf setup requires python3 on PATH (project-path normalization + wiring writers)." >&2
    echo "[setup] Install python3, or use python3-free surfaces (--help, check-bridge)." >&2
    exit 1
  }
  require_cmd node

  local project_dir
  project_dir=$(normalize_project_dir "$1")

  if [ "$mode" = "source" ]; then
    # Source-only dev fixtures: the pinned repo dependencies are build/test
    # fixtures, never a product promise that consumers receive them (#86 A4).
    require_cmd pnpm
  fi

  # Node 24+ is the SINGLE supported axis (GLG, 2026-07-21). The floor is not
  # derived from a feature gate: type-stripping alone would only demand 23.6.
  # It is derived from what is actually verified — this repo designs and proves
  # BOTH boundaries (dev-clone native-TS/ESM, installed compiled-JS) on Node 24,
  # and no 22 lane is maintained or tested. A floor nobody exercises is a
  # declaration, not a contract; #51 exists because this repo shipped several.
  # DO NOT reintroduce a "24 recommended / 22 minimum" dual declaration.
  # check-node-floor-coherence binds every spelling of this floor.
  if ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)'; then
    echo "[setup] entwurf requires Node >= 24 (got $(node -v))" >&2
    echo "[setup] Node 24+ is the only supported runtime axis; there is no Node 22 lane." >&2
    exit 1
  fi

  echo "[setup] repo:    $REPO_DIR"
  echo "[setup] project: $project_dir"
  echo "[setup] scope:   entwurf v2 package + detected native-harness bridges + pi adapter"
  echo "[setup] verification: v2 install smoke (entwurf-bridge; LIVE substrate = release-gate)"

  # Store gate FIRST — ahead of the source bootstrap and every settings writer
  # below. On an existing development host this is the only step standing
  # between a `git pull` and a V3-only activation over a store the live schema
  # cannot read; putting it inside install_local_package would already be one
  # write too late. The store-doctor imports repo-local libs and node builtins
  # only, so it runs before dependencies exist.
  preflight_v3_store setup

  SETUP_RESULTS=()

  if [ "$mode" = "source" ]; then
    # Source bootstrap is the ONLY install-mode difference (#86): the pinned
    # repo dev dependencies are fixtures this checkout builds/tests with. A
    # broken bootstrap is a broken checkout — crash, don't degrade.
    (cd "$REPO_DIR" && pnpm install --frozen-lockfile)
  fi

  # ── pi (presence + floor, #86 C1/C9) ── pi is OPTIONAL-BY-PRESENCE: absent is
  # an explicit zero-state SKIP (setup never installs pi and writes no Pi
  # wiring), below-floor/unreadable is detected-incomplete FAIL — never a SKIP,
  # so a stale pi is told the truth instead of being silently skipped. PI_BIN
  # pins the probe for the hermetic smoke (same seam as AGY_BIN); production
  # leaves it unset.
  local pi_bin="${PI_BIN:-pi}" pi_range pi_ver
  if ! command -v "$pi_bin" >/dev/null 2>&1; then
    setup_result pi SKIP "pi not on PATH — zero Pi wiring written (the operator installs pi; setup never does)"
  else
    pi_range=$(pi_supported_range)
    # Bounded capture: a resolvable pi whose --version crashes or prints garbage
    # must land in the computed FAIL verdict below, never abort setup via set -e
    # before the summary (review defect, 2026-08-26).
    pi_ver="$("$pi_bin" --version 2>/dev/null | head -n 1 | tr -d '[:space:]')" || pi_ver=""
    if ! pi_version_in_range "${pi_ver:-0}" "$pi_range"; then
      setup_result pi FAIL "detected pi ${pi_ver:-<unreadable version>} is outside the supported range $pi_range — Pi wiring not written; align pi, then re-run setup"
    elif (install_local_package "$project_dir"); then
      setup_harness_result pi "project + user-scope wiring complete (pi $pi_ver in $pi_range)" "./run.sh doctor-pi-provider"
    else
      setup_result pi FAIL "pi wiring did not complete (see above) — repair, then re-run setup"
    fi
  fi

  # ── claude (meta-bridge) ── single confident install command (GLG 2026-06-23):
  # setup ALSO wires the native-harness meta-bridge so a relocate/clone needs ONE
  # command. Detection-gated ("있으면 설정, 없으면 담아준다");
  # meta-bridge-install.sh is idempotent and enforces the Claude floor + its own
  # named prerequisites itself, so a below-floor host lands here as a detected
  # FAIL. It no longer REFUSES ON PLATFORM NAME (0.20.0 opened Darwin: the
  # installer's own mechanism is portable), so the other half of that old
  # guarantee — "never a cosmetic green" — is now carried by setup_harness_result:
  # an install that completes where the RAIL has no receipt is the named
  # non-green, never a PASS pointing at a doctor that would refuse. CLAUDE_BIN
  # pins the probe for the hermetic smoke; production leaves it unset.
  local claude_bin="${CLAUDE_BIN:-claude}"
  if ! command -v "$claude_bin" >/dev/null 2>&1; then
    setup_result claude SKIP "claude not on PATH — zero meta-bridge wiring written"
  else
    section "meta-bridge install (native harness detected: Claude Code)"
    if (cd "$REPO_DIR" && bash scripts/meta-bridge-install.sh); then
      setup_harness_result claude "meta-bridge wired" "./run.sh doctor-meta-bridge"
    else
      setup_result claude FAIL "detected Claude Code, but the meta-bridge integration did not complete (see above) — repair, then re-run setup"
    fi
  fi

  # ── stable command exposure ── source mode exposes entwurf's STABLE bins on
  # PATH for this DEV checkout (막힘 ②) BEFORE wiring agy: the operator command
  # `entwurf` that Copilot fresh resolves as its managed runtime, plus the bare
  # bridge/statusline/imprint names native-harness configs record. An installed
  # consumer already has the same commands from npm bin linking — nothing to
  # expose there. The core operator stays fail-loud; helper units are attempted
  # independently and a refused helper is a named FAIL, not a cosmetic green.
  local bins_rc
  if [ "$mode" = "installed" ]; then
    # PASS, not SKIP (review, 2026-08-26): the capability IS present — npm bin
    # linking provides the same stable commands the source lane must expose.
    # SKIP stays reserved for a truly absent capability with zero state.
    setup_result bins PASS "provided by npm bin linking (installed package needs no source exposure)"
  else
    bins_rc=0; expose_dev_bin || bins_rc=$?
    if [ "$bins_rc" -eq 0 ]; then
      setup_result bins PASS "source operator + helper bins exposed and certified; no other root in this PATH or the npm/pnpm global bin dir (other shells not covered)"
    elif [ "$bins_rc" -eq 5 ]; then
      setup_result bins FAIL "another entwurf root is still selectable (named above; nothing removed) — remove it, then re-run setup"
    elif [ "$bins_rc" -eq 6 ]; then
      setup_result bins FAIL "the package manifest or a package manager's global bin dir could not be inspected (named above) — refused, not read as clean"
    elif [ "$bins_rc" -eq 3 ]; then
      setup_result bins FAIL "foreign helper bin(s) refused (named above; every unit was attempted) — repair them, then re-run setup"
    else
      setup_result bins FAIL "source operator command not certified (see above) — repair PATH/link, then re-run setup"
    fi
  fi

  # ── agy (Antigravity) ── detection-gated (막힘 ①, GLG 2026-07-04: install
  # ownership moves to entwurf); AGY_BIN pins the probe for the hermetic smoke.
  # agy absent is one zero-state SKIP. agy PRESENT runs all three leaves
  # (bridge / statusLine / PreInvocation imprint) independently; a refused or
  # corrupt config is a named component FAIL that keeps the rest of setup alive
  # but owns a nonzero final result — the old WARN-then-green posture is retired
  # (#86 C6/C7). Hard per-leaf verdicts stay with the doctor commands.
  local agy_rc
  if ! command -v "${AGY_BIN:-agy}" >/dev/null 2>&1; then
    setup_result agy SKIP "agy not on PATH — zero agy wiring written"
  else
    agy_rc=0; wire_agy_bridge || agy_rc=$?
    if [ "$agy_rc" -eq 0 ]; then
      setup_harness_result agy-bridge "MCP bridge wired" "./run.sh doctor-agy-bridge"
    else
      setup_result agy-bridge FAIL "detected agy, but the MCP bridge integration did not complete (reason above) — repair, then re-run setup"
    fi
    agy_rc=0; wire_agy_statusline || agy_rc=$?
    if [ "$agy_rc" -eq 0 ]; then
      setup_harness_result agy-statusline "statusLine wired" "./run.sh doctor-agy-statusline"
    else
      setup_result agy-statusline FAIL "detected agy, but the statusLine integration did not complete (reason above) — repair, then re-run setup"
    fi
    agy_rc=0; wire_agy_hooks || agy_rc=$?
    if [ "$agy_rc" -eq 0 ]; then
      setup_harness_result agy-hooks "birth imprint wired" "./run.sh doctor-agy-hooks"
    else
      setup_result agy-hooks FAIL "detected agy, but the birth-imprint integration did not complete (reason above) — repair, then re-run setup"
    fi
  fi

  # ── copilot (GitHub Copilot CLI) ── presence-driven composition (#86 C3b):
  # the operator's copilot on PATH is the ONLY trigger; absent is one zero-state
  # SKIP (setup never installs a harness). Present runs all FOUR units the
  # fresh-call preflight requires — birth → MCP → receiver → visible footer —
  # INDEPENDENTLY: a failed unit is a named component FAIL that keeps the other
  # units and the rest of setup alive but owns a nonzero final result. Every
  # unit is an operator-selectable install with a package-owned inverse (#86
  # C3a closed the birth inverse), so setup composes only lifecycles it can
  # also undo. COPILOT_BIN pins the PROBE for the hermetic gates (same seam
  # spirit as PI_BIN/CLAUDE_BIN/AGY_BIN); the unit scripts address the vendor
  # as `copilot` on PATH, so production leaves it unset and the two agree.
  local copilot_rc
  if ! command -v "${COPILOT_BIN:-copilot}" >/dev/null 2>&1; then
    setup_result copilot SKIP "copilot not on PATH — zero Copilot wiring written"
  else
    section "copilot units (native harness detected: GitHub Copilot CLI)"
    copilot_rc=0; (cd "$REPO_DIR" && bash scripts/copilot-bridge-install.sh) || copilot_rc=$?
    if [ "$copilot_rc" -eq 0 ]; then
      setup_harness_result copilot-birth "birth plugin installed" "./run.sh doctor-copilot-bridge"
    else
      setup_result copilot-birth FAIL "detected copilot, but the birth plugin install did not complete (see above) — repair, then re-run setup"
    fi
    copilot_rc=0; (cd "$REPO_DIR" && bash scripts/copilot-mcp-bridge.sh install) || copilot_rc=$?
    if [ "$copilot_rc" -eq 0 ]; then
      setup_harness_result copilot-mcp "MCP server registered" "./run.sh doctor-copilot-mcp"
    else
      setup_result copilot-mcp FAIL "detected copilot, but the MCP registration did not complete (see above) — repair, then re-run setup"
    fi
    # The receiver deploys the COMPILED dist closure on every install shape
    # (Copilot's extension runtime cannot strip-types). The tarball ships dist;
    # a source checkout may not have built it yet, and those bytes are
    # entwurf's OWN artifact (Hard Rule 17: the source bootstrap supplies
    # entwurf's own bytes), so the source lane builds it here once when absent.
    copilot_rc=0
    if [ "$mode" = "source" ] && [ ! -f "$REPO_DIR/mcp/entwurf-bridge/dist/pi-extensions/lib/meta-session.js" ]; then
      (cd "$REPO_DIR" && pnpm run build-bridge) || copilot_rc=$?
    fi
    if [ "$copilot_rc" -ne 0 ]; then
      setup_result copilot-receive FAIL "detected copilot, but the receiver's compiled dist closure failed to build (see above) — repair, then re-run setup"
    else
      copilot_rc=0; (cd "$REPO_DIR" && bash scripts/copilot-receive-bridge.sh install) || copilot_rc=$?
      if [ "$copilot_rc" -eq 0 ]; then
        setup_harness_result copilot-receive "receiver extension installed" "./run.sh doctor-copilot-receive"
      else
        setup_result copilot-receive FAIL "detected copilot, but the receiver extension install did not complete (see above) — repair, then re-run setup"
      fi
    fi
    copilot_rc=0; (cd "$REPO_DIR" && bash scripts/copilot-statusline-bridge.sh install) || copilot_rc=$?
    if [ "$copilot_rc" -eq 0 ]; then
      setup_harness_result copilot-statusline "visible footer wired" "./run.sh doctor-copilot-statusline"
    else
      setup_result copilot-statusline FAIL "detected copilot, but the visible-footer integration did not complete (see above) — repair, then re-run setup"
    fi
  fi


  # ── codex ── Entwurf owns three configuration atoms, never the harness, its app-server, or
  # the operator's trust decision. The birth unit is now setup's to install: its paths are the
  # operator's own, so nothing here needs root — but the VENDOR still has to agree to run the
  # hook, and only the operator can answer that, once, in their own visible Codex. So a first
  # setup on a Codex host writes the bytes and is honestly NON-GREEN until that answer exists.
  # It never writes `[hooks.state]`: forging the receipt in a file we already own would turn a
  # security prompt into a silent install.
  local codex_rc
  if ! command -v "${CODEX_BIN:-codex}" >/dev/null 2>&1; then
    setup_result codex SKIP "codex not on PATH — zero Codex wiring written"
  else
    section "codex units (native harness detected: OpenAI Codex CLI)"
    codex_rc=0; (cd "$REPO_DIR" && bash scripts/codex-birth-install.sh) || codex_rc=$?
    if [ "$codex_rc" -ne 0 ]; then
      setup_result codex-birth FAIL "detected codex, but publishing the SessionStart birth unit did not complete (see above)"
    else
      codex_rc=0; (cd "$REPO_DIR" && bash scripts/codex-birth-doctor.sh) >/dev/null || codex_rc=$?
      if [ "$codex_rc" -eq 0 ]; then
        setup_harness_result codex-birth "SessionStart birth unit published and trusted by the vendor" "./run.sh doctor-codex-birth"
      else
        setup_result codex-birth FAIL "the birth unit is published, but the vendor has recorded no trust receipt for it yet, so the hook is declared and never runs. Open a visible plain Codex, answer its prompt with 'Trust all and continue', send one first turn, then re-run setup (or './run.sh doctor-codex-birth')"
      fi
    fi
    codex_rc=0; codex_mcp install || codex_rc=$?
    if [ "$codex_rc" -eq 0 ]; then
      setup_harness_result codex-mcp "MCP server registered" "./run.sh doctor-codex-mcp"
    else
      setup_result codex-mcp FAIL "detected codex, but the MCP registration did not complete (see above)"
    fi
    codex_rc=0; codex_statusline install || codex_rc=$?
    if [ "$codex_rc" -eq 0 ]; then
      setup_harness_result codex-statusline "thread-title visible identity enabled" "./run.sh doctor-codex-statusline"
    else
      setup_result codex-statusline FAIL "detected codex, but the visible-identity setting did not complete (see above)"
    fi
    codex_rc=0; codex_terminal_title install || codex_rc=$?
    if [ "$codex_rc" -eq 0 ]; then
      setup_harness_result codex-terminal-title "thread-id terminal title enabled (caller-seat placement input)" "./run.sh doctor-codex-terminal-title"
    else
      setup_result codex-terminal-title FAIL "detected codex, but the terminal-title setting did not complete (see above)"
    fi
  fi
  # ── pi-durable ── #129, #130: the durable app is this package's own carrier and its pi SDK set
  # is a production dependency, so there is nothing to detect and setup writes NOTHING for it —
  # the row reports whether the installed carrier can run. There is no SKIP: a missing piece is an
  # incomplete installation, a named FAIL repaired by reinstalling Entwurf. The verdict is the
  # same leaf the managed launch and the fresh preflight ask — 0 verified, anything else refused.
  local pd_rc pd_out
  pd_rc=0; pd_out=$(run_ts pi-extensions/lib/pi-durable-runtime.ts resolve 2>&1) || pd_rc=$?
  if [ "$pd_rc" -eq 0 ]; then
    setup_result pi-durable PASS "carrier and its pi SDK set verify — launch with 'entwurf pi-durable --provider <p> --model <id> --width task-wide'"
  else
    setup_result pi-durable FAIL "the installed pi-durable carrier is refused — ${pd_out##*$'\n'}"
  fi

  # ── core bridge boundary ── deterministic preflight lives in `pnpm run
  # check:full`; live substrate acceptance lives in `LIVE=1 ./run.sh
  # release-gate <scratch> --cut`. Setup is the install path, so it verifies the
  # installed MCP bridge boundary only and does NOT run the legacy ACP/v1
  # session-messaging/sentinel gates.
  section "v2 install smoke: entwurf-bridge (direct MCP protocol)"
  if (validate_entwurf_bridge); then
    setup_result core PASS "installed bridge boots and lists the exact v2 tool set"
  else
    setup_result core FAIL "installed bridge boundary did not validate (see above)"
  fi

  # ── computed summary (#86 C7/C8) ── the final verdict is DERIVED from the
  # component outcomes above, never printed independently of them. A detected
  # integration FAIL owns a nonzero exit while valid components stay installed;
  # re-running the same setup is the documented repair action (idempotent).
  section "setup summary (computed from component outcomes)"
  local entry rest s_name s_verdict s_fails=""
  for entry in "${SETUP_RESULTS[@]}"; do
    s_name="${entry%%|*}"; rest="${entry#*|}"; s_verdict="${rest%%|*}"
    printf '  %-18s %-4s %s\n' "$s_name" "$s_verdict" "${rest#*|}"
    if [ "$s_verdict" = "FAIL" ]; then s_fails="$s_fails $s_name"; fi
  done
  echo ""
  if [ -n "$s_fails" ]; then
    echo "DONE: entwurf setup — result: NON-GREEN (FAIL:$s_fails). Valid components above remain installed; repair the named ones and re-run setup."
    return 1
  fi
  echo "DONE: entwurf setup — result: green (computed from the component outcomes above)."
  echo "Run 'LIVE=1 ./run.sh release-gate <scratch> --cut' for live substrate acceptance (--cut refuses any MUST SKIP)."
}

# wire_agy_bridge — detection-gated agy (Antigravity) MCP bridge wiring, folded into
# setup so a relocate/clone needs ONE idempotent command (막힘 ①). Mirrors the meta-bridge
# block: agy on PATH → idempotent install-agy-bridge; no agy → honest skip, NO state ("있으면
# 설정, 없으면 담아준다"). A refused/corrupt agy config still never bricks the rest of setup —
# later components are attempted — but it RETURNS 1 so the aggregate verdict records a named
# component FAIL and setup exits non-green (#86 C6/C7: the old WARN-then-exit-0 posture was the
# false-success shape). The hard per-leaf gate stays doctor-agy-bridge (issue #45). WARNs are
# reason-specific so a transitional symlink (someone else's SSOT) and a corrupt config
# (invalid JSON) are never conflated.
wire_agy_bridge() {
  # Detection = the agy binary on PATH. AGY_BIN pins the target (default `agy`) so the
  # hermetic smoke can point at a fake agy or a definitely-absent path without depending on
  # whatever agy the CI/dev host happens to have — production leaves it unset (= `command -v
  # agy`, no regression). Same override spirit as agy-bridge.sh's AGY_MCP_CONFIG/AGY_BRIDGE_COMMAND.
  if ! command -v "${AGY_BIN:-agy}" >/dev/null 2>&1; then
    echo "[setup] no agy on PATH — skipping agy bridge wiring (no state; this host runs no Antigravity)"
    return 0
  fi
  section "agy bridge install (native harness detected: Antigravity)"
  local out rc
  set +e
  out="$(bash "$REPO_DIR/scripts/agy-bridge.sh" install 2>&1)"
  rc=$?
  set -e
  printf '%s\n' "$out"
  if [ "$rc" -eq 0 ]; then
    echo "[setup] agy bridge wired (idempotent). Verify with: ./run.sh doctor-agy-bridge"
    return 0
  fi
  # Keep setup alive for the remaining components, surface the reason honestly, and return 1
  # so the aggregate verdict records this component as FAIL (never a silent pass).
  # ORDER MATTERS: the permission failures carry the same words as the mcp_config ones ("refused
  # (symlink)", "invalid JSON") and MUST be matched first — otherwise a settings.json problem gets
  # reported as an mcp_config problem and sends the operator to repair the wrong file.
  case "$out" in
    *"permission refused (symlink)"*|*"permission invalid JSON"*|*"permission could not be granted"*)
      # The MCP server IS registered — only the allow rules failed. agy defaults every mcp action to
      # Ask, so the bridge works but stops for a y/n on EVERY entwurf tool call. Half-wired, and said
      # so: the explicit installer fails loud on this; setup only degrades it, never hides it.
      echo "[setup] WARN: agy settings.json could not take our permission rules — bridge REGISTERED but NOT GRANTED." >&2
      echo "[setup]       agy will prompt on every entwurf tool call until our narrow rules" >&2
      echo "[setup]       ($(python3 "$REPO_DIR/scripts/agy-bridge-config.py" permission-rules 2>/dev/null || echo 'mcp(entwurf-bridge/<tool>)'))" >&2
      echo "[setup]       are in its permissions.allow (see the line above for why). setup continues." >&2
      ;;
    *"refused (symlink)"*)
      echo "[setup] WARN: agy mcp_config is a symlink — someone else's SSOT (transitional)." >&2
      echo "[setup]       Bridge NOT wired; expected until install ownership moves to entwurf." >&2
      echo "[setup]       Re-run setup once the symlink is dropped. setup continues." >&2
      ;;
    *"invalid JSON"*)
      echo "[setup] WARN: your agy mcp_config is CORRUPT (invalid JSON) — bridge NOT wired." >&2
      echo "[setup]       doctor-agy-bridge will KEEP FAILING until you repair that file." >&2
      echo "[setup]       (Not a silent skip — fix the config, then re-run setup.) setup continues." >&2
      ;;
    *)
      echo "[setup] WARN: agy bridge install did not complete (rc=$rc; see the line above)." >&2
      echo "[setup]       Bridge NOT wired; verify with ./run.sh doctor-agy-bridge. setup continues." >&2
      ;;
  esac
  return 1
}

# wire_agy_statusline — detection-gated agy statusLine wiring, folded into setup (#46
# Task 1). Mirrors wire_agy_bridge: agy on PATH → idempotent install-agy-statusline; no agy →
# honest skip, NO state; a refused/corrupt settings keeps the rest of setup alive but returns 1
# for a named component FAIL (#86 C6/C7). The hard gate is doctor-agy-statusline. The renderer
# is the stable bin entwurf-agy-statusline, exposed by expose_dev_bin above.
wire_agy_statusline() {
  if ! command -v "${AGY_BIN:-agy}" >/dev/null 2>&1; then
    echo "[setup] no agy on PATH — skipping agy statusLine wiring (no state; this host runs no Antigravity)"
    return 0
  fi
  section "agy statusLine install (native harness detected: Antigravity)"
  local out rc
  set +e
  out="$(bash "$REPO_DIR/scripts/agy-statusline-bridge.sh" install 2>&1)"
  rc=$?
  set -e
  printf '%s\n' "$out"
  if [ "$rc" -eq 0 ]; then
    echo "[setup] agy statusLine wired (idempotent). Verify with: ./run.sh doctor-agy-statusline"
    return 0
  fi
  case "$out" in
    *"refused (symlink)"*)
      echo "[setup] WARN: agy settings.json is a symlink — someone else's SSOT (transitional)." >&2
      echo "[setup]       statusLine NOT wired; expected until install ownership moves to entwurf." >&2
      echo "[setup]       Re-run setup once the symlink is dropped. setup continues." >&2
      ;;
    *"invalid JSON"*)
      echo "[setup] WARN: your agy settings.json is CORRUPT (invalid JSON) — statusLine NOT wired." >&2
      echo "[setup]       doctor-agy-statusline will KEEP FAILING until you repair that file." >&2
      echo "[setup]       (Not a silent skip — fix the config, then re-run setup.) setup continues." >&2
      ;;
    *)
      echo "[setup] WARN: agy statusLine install did not complete (rc=$rc; see the line above)." >&2
      echo "[setup]       statusLine NOT wired; verify with ./run.sh doctor-agy-statusline. setup continues." >&2
      ;;
  esac
  return 1
}

# wire_agy_hooks — detection-gated agy PreInvocation imprint wiring. Same setup posture
# as the MCP/statusLine adapters (skip on absence, named FAIL on detected incompleteness), but
# this one is the birth writer that turns statusLine '?' into a garden id after the first
# invocation.
wire_agy_hooks() {
  if ! command -v "${AGY_BIN:-agy}" >/dev/null 2>&1; then
    echo "[setup] no agy on PATH — skipping agy hooks wiring (no state; this host runs no Antigravity)"
    return 0
  fi
  section "agy hooks install (native harness detected: Antigravity)"
  local out rc
  set +e
  out="$(bash "$REPO_DIR/scripts/agy-hooks-bridge.sh" install 2>&1)"
  rc=$?
  set -e
  printf '%s\n' "$out"
  if [ "$rc" -eq 0 ]; then
    echo "[setup] agy hooks wired (idempotent). Verify with: ./run.sh doctor-agy-hooks"
    return 0
  fi
  case "$out" in
    *"refused (symlink)"*)
      echo "[setup] WARN: agy hooks.json is a symlink — someone else's SSOT (transitional)." >&2
      echo "[setup]       birth imprint NOT wired; re-run setup once the symlink is dropped. setup continues." >&2
      ;;
    *"invalid JSON"*)
      echo "[setup] WARN: your agy hooks.json is CORRUPT (invalid JSON) — birth imprint NOT wired." >&2
      echo "[setup]       doctor-agy-hooks will KEEP FAILING until you repair that file. setup continues." >&2
      ;;
    *)
      echo "[setup] WARN: agy hooks install did not complete (rc=$rc; see the line above)." >&2
      echo "[setup]       Birth imprint NOT wired; verify with ./run.sh doctor-agy-hooks. setup continues." >&2
      ;;
  esac
  return 1
}

# expose_dev_bin — make the package's stable commands resolve for a DEV checkout (막힘 ②).
# setup IS the dev install command (consumers get these names from npm bin-linking), so setup owns
# managed ~/.local/bin symlinks into this checkout via scripts/dev-bin.sh, each recorded for an
# honest inverse. The set starts with `entwurf` → run.sh: Copilot fresh deliberately launches the
# managed `entwurf copilot`, never the raw vendor. That operator command is CORE and is certified
# after exposure by dev-bin.sh's own target authority: our symlink, our target, and the exact PATH
# winner. A foreign/off-PATH/shadowed operator therefore fails setup (return 1). Helper units are
# attempted INDEPENDENTLY by dev-bin.sh (#86 C10) and any refusal propagates as return 3 — the
# aggregate verdict records it as a named FAIL instead of the old WARN-then-green; the refused
# names are already printed truthfully by dev-bin's attempted/ok/refused summary.
expose_dev_bin() {
  section "dev bins: expose stable package commands on PATH (dev checkout)"
  local rc
  set +e
  bash "$REPO_DIR/scripts/dev-bin.sh" expose
  rc=$?
  set -e
  # 4 = dev-bin refused because this is an installed package (#153): nothing was exposed, so there
  # is nothing to certify — no verify, no exclusive, no package-manager query.
  [ "$rc" -eq 4 ] && return 4

  if ! bash "$REPO_DIR/scripts/dev-bin.sh" verify entwurf; then
    return 1
  fi

  # A certified winner is not yet a developer install: a later PATH entry or a package manager's
  # global bin dir may still hold another root under the same names, which a shell with another
  # PATH order (non-interactive SSH) selects. exclusive names it (5) or refuses an uninspectable
  # package manifest or package manager (6); nothing is removed.
  local ex_rc=0
  bash "$REPO_DIR/scripts/dev-bin.sh" exclusive || ex_rc=$?
  [ "$rc" -eq 0 ] && return "$ex_rc"
  if [ "$rc" -eq 3 ]; then
    echo "[setup] dev-bin: foreign helper bin path(s) refused, never clobbered — the refused names are in the summary above." >&2
    echo "[setup]       Every unit was attempted independently; the source operator itself is certified." >&2
  else
    echo "[setup] dev-bin: helper exposure did not complete (rc=$rc; see above)." >&2
  fi
  return "$rc"
}

# release-gate — the single command that, when GREEN, is sufficient to cut
# release cuts. Runs the full static floor (`pnpm run check:full`) followed by the
# v2-native live gates, then emits one PASS/FAIL/SKIP summary. Everything is
# invoked through run.sh subcommands — never a script in scripts/ directly.
#
# Design invariants (NEXT Step 1e + GPT-5.5 reviews):
#   - v2-native live floor: the MUST tier is the v2 dispatch substrate
#     (smoke-entwurf-v2-matrix-live, opt-in
#     LIVE), the MCP bridge (check-bridge), and the resident citizen guard
#     (smoke-resident-garden-guard).
#   - ACP plugin acceptance floor (S0~S2g): the 11 ACP LIVE smokes
#     (socket-citizen/raw-turn/overlay/provider/session-reuse/carrier-augment/
#     memory-containment/rgg + S2g mcp/skill config passthrough + S2g axis-3 bundled-mcp resident/RPC
#     + S2g axis-4 v2-send: an ACP model SENDS via entwurf_v2 and lands as itself)
#     are MUST, not BEHAVIOR — they prove programmatic transport/provider/backend
#     invariants of the ACP plugin on the v2 core, so a failure is a release
#     defect, not an advisory model-in-loop signal. Each is LIVE-gated honest-SKIP.
#   - v1 entwurf verbs are gone (v2 core): the old xt-tool-surface / session-messaging
#     / sentinel floor gates do not exist on this tree. --allow-skip-gemini is
#     accepted-but-ignored (back-compat).
#   - Final release authorization is GLG's, not this script's: a green
#     run is necessary, and the operator closes the decision.
release_gate() {
  entwurf_require_step_outcome
  local -a positional=()
  local a
  # --cut is the EXECUTABLE half of "a CUT needs LIVE=1, SKIP=0" (P1). Without it
  # this stays the unattended diagnostic it has always been: SKIPs are reported
  # and the run still exits 0. With it, any MUST SKIP is red — including the
  # LIVE!=1 case, which needs no separate assertion because every LIVE-gated step
  # then skips on its own and the skip counter blocks.
  local cut_mode=0
  for a in "$@"; do
    case "$a" in
      --cut) cut_mode=1 ;;
      --allow-skip-gemini) ;;  # accepted-but-ignored: gemini removed from the claude-only floor (back-compat for existing scripts)
      *) positional+=("$a") ;;
    esac
  done
  local project_dir
  project_dir=$(normalize_project_dir "${positional[0]:-$PROJECT_DIR_DEFAULT}")

  # Absolute path to this script — survives the `cd "$project_dir"` below. The
  # live gates derive their pi session dir from $PWD (tmux `-c "$PWD"`,
  # PROJECT_DIR_DEFAULT, and the bare `pi -p` invocations that don't `cd`
  # themselves). Some gates (e.g. check-bridge and the garden guard) take no
  # project arg, so if release-gate runs from the repo their sessions could land
  # in the repo's own session dir — polluting the very
  # tree we ship and breaking the "scratch full gate" evidence claim. Running
  # EVERY live gate with PWD=project_dir makes a single
  # `./run.sh release-gate <scratch>` invocation route all sessions to scratch
  # regardless of the operator's cwd. `-e "$REPO_DIR/..."` (extension load) and
  # every other path the gates touch are absolute, so the cd is safe.
  #
  # The identity gate (smoke-resident-garden-guard) also takes no project arg
  # but is exempt from the repo-pollution concern by construction: it is wired
  # here as the NEGATIVE path only — a 0-token fail-fast that writes no session
  # file at all.
  #
  # smoke-acp-bundled-mcp-live is a DELIBERATE exception to the PWD=project_dir
  # routing: it runs its resident with cwd=os.tmpdir() and relies on the
  # operator's INSTALLED bundled bridge (global ~/.pi/agent/settings.json
  # entwurfProvider.mcpServers.entwurf-bridge) — that IS the operator circuit
  # this axis restores, not a scratch-isolated probe (that is smoke-acp-mcp-live's
  # job). It writes only a tmpdir-cwd session (no repo pollution) and fails loud if
  # the operator has not wired the bundled bridge.
  local self="$REPO_DIR/run.sh"
  gate() { ( cd "$project_dir" && "$@" ); }

  local pass=0 failc=0 skip=0
  local -a results=()

  run_step() {
    local name="$1"; shift
    section "release-gate step: $name"
    if "$@"; then
      ok "$name: PASS"
      results+=("PASS  $name"); pass=$((pass + 1))
    else
      fail "$name: FAIL"
      results+=("FAIL  $name"); failc=$((failc + 1))
    fi
  }

  # LIVE-gated MUST step: a release-blocking gate that needs a real backend turn
  # (auth/model/credit). It is ALWAYS INVOKED and the step itself reports whether
  # it could run — that is the whole point of P1. The old shape asked `LIVE=1?`
  # here and skipped without calling, which meant the summary asserted a skip it
  # had never confirmed, while a step that WAS called could still exit 0 on a
  # missing prerequisite (Cortex without a connection) and be counted PASS.
  # Now one protocol decides: exit 0 = PASS, $ENTWURF_STEP_SKIP_EXIT = SKIP,
  # anything else = FAIL. A SKIP is never rounded up, and `--cut` refuses any.
  #
  # `LIVE` is NOT forced here — it rides the operator's environment into the
  # child, so `LIVE=1 ./run.sh release-gate` runs the step for real and a bare
  # invocation gets the step's own honest skip.
  run_live_step() {
    local name="$1"; shift
    section "release-gate step: $name"
    local rc=0
    "$@" || rc=$?
    case "$(entwurf_step_outcome "$rc")" in
      PASS)
        ok "$name: PASS"
        results+=("PASS  $name"); pass=$((pass + 1))
        ;;
      SKIP)
        warn "$name: SKIP — the step declined a prerequisite it does not have (see its [entwurf:skip] line above). NOT a live acceptance."
        results+=("SKIP  $name"); skip=$((skip + 1))
        ;;
      *)
        fail "$name: FAIL (exit $rc)"
        results+=("FAIL  $name"); failc=$((failc + 1))
        ;;
    esac
  }

  # BEHAVIOR lane (0.11.0, GLG+GPT+Opus): a SEPARATE advisory counter for
  # model-in-loop gates that probe whether the *model* autonomously selects the
  # MCP entwurf surface (vs. bypassing via Bash/Terminal/pi-CLI). Scope note
  # (2026-07-24): a gate that TELLS the model which tool to call does NOT belong
  # here. That was tried for smoke-acp-v2-send-live on a PASS/PASS/FAIL sample
  # read as instruction-following flake, and the reading was wrong — in both
  # failures the tool was simply ABSENT from the session's schema (one model called
  # it and the RUNTIME answered "No such tool available"; the other read the schema,
  # saw no such tool, and declined to invent a result). An MCP readiness defect of
  # ours, either way. Advisory is for what the model chooses, never for what our
  # wiring fails to deliver. These gates
  # are flaky by the model's nature (Claude Sonnet's MCP-vs-Bash choice is
  # non-deterministic on 0.79.4), so a single flake must NOT block the cut. They
  # are NEVER folded into `failc`/`pass` — exit authority below is `failc` only.
  # Honesty rails: (1) "non-blocking" is NOT "pass" — a BEHAVIOR-FAIL is surfaced
  # loudly in the summary with its artifact path, never buried; (2) a Bash-bypass
  # of the entwurf surface stays a hard FAIL *inside* this lane — a bypass is
  # never relabelled a pass; (3) the entwurf_v2 surface itself is proven by the
  # deterministic/programmatic must-pass gates above (check-entwurf-v2-*,
  # check-bridge) — this lane is autonomous-tool-selection *behavior*, not
  # *function*. Residual bypass → 0.11.x usability lane.
  # The lane speaks the same STEP OUTCOME protocol (P1) so a missing prerequisite
  # here is a BEHAVIOR-SKIP, not a fabricated BEHAVIOR-PASS or a misread
  # BEHAVIOR-FAIL. Advisory semantics are untouched: none of these counters ever
  # reaches `failc`, and `--cut` reads the MUST skip counter only.
  local behavior_pass=0 behavior_failc=0 behavior_skip=0
  local -a behavior_results=()

  run_behavior_step() {
    local name="$1"; shift
    section "release-gate BEHAVIOR step (advisory, non-blocking): $name"
    local rc=0
    "$@" || rc=$?
    case "$(entwurf_step_outcome "$rc")" in
      PASS)
        ok "$name: BEHAVIOR-PASS"
        behavior_results+=("BEHAVIOR-PASS  $name"); behavior_pass=$((behavior_pass + 1))
        ;;
      SKIP)
        warn "$name: BEHAVIOR-SKIP — prerequisite absent (advisory lane; not a signal either way)"
        behavior_results+=("BEHAVIOR-SKIP  $name"); behavior_skip=$((behavior_skip + 1))
        ;;
      *)
        warn "$name: BEHAVIOR-FAIL (advisory — model-in-loop signal; S7=Bash-bypass stays hard-fail here; NOT a cut blocker)"
        behavior_results+=("BEHAVIOR-FAIL  $name"); behavior_failc=$((behavior_failc + 1))
        ;;
    esac
  }

  # 1. Static floor (deterministic; the FULL tier — core plus hermetic/package —
  #    never the ≤60s everyday core alone).
  section "release-gate step: static (pnpm run check:full)"
  if (cd "$REPO_DIR" && pnpm run check:full); then
    ok "static (pnpm run check:full): PASS"
    results+=("PASS  static (pnpm run check:full)"); pass=$((pass + 1))
  else
    fail "static (pnpm run check:full): FAIL"
    results+=("FAIL  static (pnpm run check:full)"); failc=$((failc + 1))
  fi

  # 1b. Discriminating power is NOT re-proven here (#132 / #133), and since #144 not by the
  # release at all: the whole qualification body is a schedule/dispatch drift diagnostic that
  # no cut waits for, and the release oracle (verify-exact-ci.sh) reads only the push run's
  # four required jobs. Its head still rides check:full as check-gate-manifests.

  # 2. (gemini-availability step removed — claude-only floor; gemini CLI is
  #    deprecated, so the gate no longer asserts a three-backend claim.)

  # 3. Live per-invariant gates (each is a run.sh subcommand). Every one runs
  #    with PWD=project_dir (via gate()) so cwd-derived pi session dirs land in
  #    the scratch project, never the repo — see the note above.
  #
  #    The foundational identity gate runs first: the resident --entwurf-control
  #    citizen discipline (#50 C2: a raw resident becomes a record-backed citizen
  #    on a record-keyed socket, and a re-open attaches to the same address). If
  #    the identity foundation is broken, every Entwurf live gate below is
  #    meaningless, so fail fast here. (The old smoke-session-id-name substrate
  #    proof is gone with the substrate itself — #50 C3; smoke-pi-attach carries
  #    the deterministic half inside pnpm run check:full.)
  # RGG split: the 0-token half (BIRTH: record + record-keyed socket / ATTACH:
  # re-open keeps the address / REPLACEMENT: in-process /new is pi's again) is
  # release-blocking and stays here as a must-pass with SMOKE_RGG_POSITIVE=0. The
  # model-in-loop half (one turn completing transcriptPath + model on the record)
  # is gated behind SMOKE_RGG_POSITIVE=1 in the BEHAVIOR lane below.
  run_step "smoke-resident-garden-guard (3c citizen: record birth / record-keyed socket / attach-on-reopen, 0-token)" gate env SMOKE_RGG_POSITIVE=0 bash "$self" smoke-resident-garden-guard
  run_step "check-bridge"                   gate bash "$self" check-bridge
  # check-bridge booted the launcher THIS CHECKOUT ships; this boots the invocation the operator's
  # pi provider actually EXECS. Two different strings, and only the second one reaches a live ACP
  # session. 2026-08-19 measured the gap at full price: `~/.local/bin/entwurf-bridge` had been
  # relocated onto a pnpm cmd-shim (basedir derived from $0, so not relocatable), it exited 127, the
  # bundled bridge never booted, and the model had no `mcp__entwurf-bridge__*` tool — while
  # `command -v` answered yes throughout. #81's probe already settles that in under a second and
  # doctor-pi-provider consumes it; it was simply never a step, so the verdict first surfaced at
  # smoke-acp-bundled-mcp-live, sixteen LIVE steps and ~20 minutes of real model spend later.
  # `run_step`, not `run_live_step`: this doctor is not LIVE-gated and never emits 97, so it has no
  # prerequisite to decline. It exits 1 for a configured invocation that will not boot and for
  # state-owned drift; a host that never installed the circuit keeps its existing exit 0 note, and
  # the bundled smokes below still fail loud there. So this tightens nothing — it only moves an
  # existing red earlier. cwd is REPO_DIR regardless of `gate` (run_ts cds there), so the scope
  # judged is this checkout's `.pi/settings.json` shadowing the operator's global: deterministic,
  # but not in principle the smokes' global-only subject if the two ever diverge.
  # Position and classifier arm are pinned by [QK:PI-DOCTOR-IS-RELEASE-MUST].
  run_step "doctor-pi-provider (#81: the operator's CONFIGURED bridge invocation actually boots)" gate bash "$self" doctor-pi-provider
  # D4-c: the v2 dispatch substrate sentinel (5d-5). A SINGLE run (NOT backend-looped — it proves
  # production runEntwurfV2 deps + real pi control-socket RPC + real mailbox enqueue + v2 lock, not
  # per-backend model behavior). Placed right after check-bridge: the MCP/protocol substrate must be
  # green first so a matrix-live failure reads as "v2 transport/lock/enqueue", not bridge basics.
  # Opt-in LIVE: it spawns a real `pi --entwurf-control` (needs auth/model), so a missing
  # prerequisite is an HONEST SKIP (not a PASS) — an unattended release-gate stays runnable without
  # faking coverage. Independent of --allow-skip-gemini (now a no-op back-compat flag on the
  # claude-only floor; this gates substrate auth). It used to carry its own inline copy of the
  # PASS/FAIL/SKIP branch; P1 folded it onto `run_live_step` so there is exactly ONE classifier —
  # a second copy is how a lane silently keeps counting a skip as a pass.
  run_live_step "smoke-entwurf-v2-matrix-live (D4-c: v2 dispatch substrate sentinel)" gate bash "$self" smoke-entwurf-v2-matrix-live
  # The spawn-bg resident-lifecycle acceptance that used to sit here left with the transport in the
  # visible-first cut. A same-id resume lane will need its own acceptance step; it does not inherit
  # this one, because what that step proved was a HIDDEN child standing its socket up.

  # 3b. ACP plugin acceptance floor (S0~S2f live). These prove the ACP plugin's
  #     programmatic transport/provider/backend invariants on the v2 core — NOT
  #     model-in-loop autonomous tool-selection — so they belong in the MUST tier,
  #     not BEHAVIOR. Their deterministic counterparts (check-acp-*, check-auth-
  #     boundary, check-acp-overlay/tool-surface/event-mapper/prompt-builder/
  #     session-store/session-reuse/carrier-augment) already run inside `pnpm
  #     check` above; these are the LIVE acceptance halves. Ordered from the
  #     cheapest, most foundational invariant outward: turn-free citizenship →
  #     pinned ACP pipe/auth → overlay/tool meta → real pi provider path (+
  #     progress visibility / L3 marker) → process-scoped reuse + semantic recall
  #     → first-user augment delivery + empty-carrier billing-clean (핀1) →
  #     ACP-target garden guard (deterministic half). Opt-in LIVE: LIVE!=1 is an
  #     HONEST SKIP via run_live_step (see its note) — a CUT needs LIVE=1, SKIP=0.
  # The mux lifecycle runs before the ACP tier (0.37.1): its pi-native callback is the step
  # that went red in the last two cuts, so a red answer must come before the ACP tier spends its turns.
  run_live_step "smoke-mux-lifecycle-live (mux public-harness lifecycle: fresh -> send -> dormant -> same-id visible resume -> recall)" gate bash "$self" smoke-mux-lifecycle-live
  run_live_step "smoke-acp-socket-citizen-live (S1: turn-free socket citizenship)"        gate bash "$self" smoke-acp-socket-citizen-live
  run_live_step "smoke-acp-raw-turn-live (S2a: pinned ACP pipe + local auth)"             gate bash "$self" smoke-acp-raw-turn-live
  run_live_step "smoke-acp-overlay-live (S2b: config overlay + hooks:{} + tool meta)"     gate bash "$self" smoke-acp-overlay-live
  run_live_step "smoke-acp-provider-live (S2c/S2f: real pi provider path + progress/L3)"  gate bash "$self" smoke-acp-provider-live
  run_live_step "smoke-acp-session-reuse-live (S2d: process-scoped reuse + recall)"       gate bash "$self" smoke-acp-session-reuse-live
  run_live_step "smoke-acp-carrier-augment-live (S2e-1: augment delivery + 핀1 billing)"  gate bash "$self" smoke-acp-carrier-augment-live
  run_live_step "smoke-acp-memory-containment-live (Gate D: no overlay memory leak)"      gate bash "$self" smoke-acp-memory-containment-live
  run_live_step "smoke-acp-rgg-live (S2e-2: ACP-target garden guard, deterministic half)" gate bash "$self" smoke-acp-rgg-live
  run_live_step "smoke-acp-mcp-live (S2g: operator mcpServers reach the live ACP session)"  gate bash "$self" smoke-acp-mcp-live
  run_live_step "smoke-acp-skill-live (S2g: operator skillPlugins reach the live ACP session)" gate bash "$self" smoke-acp-skill-live
  run_live_step "smoke-acp-bundled-mcp-live (S2g axis 3: bundled entwurf-bridge via 0.11.0 resident/RPC circuit)" gate bash "$self" smoke-acp-bundled-mcp-live
  run_live_step "smoke-acp-v2-send-live (S2g axis 4: an ACP model SENDS via entwurf_v2, landing as itself)" gate bash "$self" smoke-acp-v2-send-live

  # 3c. The axes the aggregate used to leave out with no stated reason (P2,
  #     2026-07-31). Three LIVE smokes existed and were simply never wired, so a
  #     green cut said nothing about them. Under the P1 outcome protocol wiring
  #     them costs nothing on a host that cannot run them — they SKIP honestly and
  #     `--cut` names the missing prerequisite — while a host that CAN run them now
  #     must. Cortex ACP is disabled; its former direct smoke now refuses without
  #     starting a probe. The excluded `smoke-acp-long-turn-live`,
  #     `smoke-agy-native-push-live` and `smoke-acp-ordering-probe-live`: >12min by
  #     construction, no aggregate-owned agy conversation id, and an opt-in instrument
  #     rather than acceptance. check-release-gate-outcomes pins that every LIVE smoke
  #     is either wired here or excluded by a reason the docs still carry.
  run_live_step "smoke-claude-native-resume-live (native Claude Code resume + meta-bridge neutrality)" gate bash "$self" smoke-claude-native-resume-live
  run_live_step "smoke-entwurf-chain-live (P3: Claude Code -> pi GPT -> pi ACP Sonnet -> mailbox, identity + receipt)" gate bash "$self" smoke-entwurf-chain-live
  # #95 first-admission LIVE acceptance. Unlike the older on-demand loaded-thread smoke,
  # this gate owns all three windows it opens and therefore needs no pre-existing TUI/thread id.
  # It still does not own the app-server: ENTWURF_CODEX_APP_SERVER_PID explicitly names the
  # operator-started process, whose /proc TMUX/TMUX_PANE is the only seat authority.
  # A real initial Pi opens Codex, correlates its callback and addresses it through native-push;
  # Codex then opens the outbound Pi and correlates that callback. Actor coordinates travel,
  # and fresh Codex == app-server/MCP inherited session == outbound Pi is a hard check.
  run_live_step "smoke-codex-fresh-live (#95: visible Pi -> visible Codex/callback/addressed v2 -> visible Pi/callback)" gate bash "$self" smoke-codex-fresh-live
  # #129 first-admission: step 9 clause 7 + the two cross-harness receipts for pi-durable.
  run_live_step "smoke-pi-durable-fresh-live (#129: visible Pi -> visible pi-durable/callback/addressed v2 -> Pi relay)" gate bash "$self" smoke-pi-durable-fresh-live
  # #160 S6 landlord-home first admission: no visible fresh; one candidate-attributed receipt of the
  # replacement-behaviour oracles, judged for THIS head (absent → SKIP the cut refuses).
  run_live_step "check-openclaw-home-receipt (#160 S6: landlord-home first admission, candidate-attributed oracle receipt)" gate bash "$self" check-openclaw-home-receipt

  # 4. BEHAVIOR lane (advisory, non-blocking). Model-in-loop gates that probe
  #     whether the model AUTONOMOUSLY drives the MCP entwurf surface. These never
  #     touch `failc`; the cut is decided by the MUST tier above.
  #
  #     Only genuinely flaky model-in-loop signals live here. Programmatic ACP
  #     plugin invariants are MUST (section 3b above), not BEHAVIOR — a failed
  #     transport/provider/backend smoke is a release defect, not advisory. The old
  #     v1 floor gates (session-messaging / xt-tool-surface / sentinel) do not exist
  #     on the v2 core — the v1 entwurf verbs they exercised are gone.
  # SMOKE_RGG_POSITIVE=1 re-runs the FULL guard with its positive enabled (not a
  # positive-only mode) — the 0-token cells run again here too, but the one
  # model-in-loop turn (turn_end completing the record's transcriptPath + model) is
  # the reason this run is advisory; the 0-token half is already release-blocking
  # via the POSITIVE=0 must-pass step above.
  run_behavior_step "smoke-resident-garden-guard (positive enabled: one turn completes the record's transcriptPath + model)" gate env SMOKE_RGG_POSITIVE=1 bash "$self" smoke-resident-garden-guard

  # 5. Summary — two tiers. MUST is release-blocking and owns the exit code; the
  #    word "green" is reserved for the MUST tier. BEHAVIOR is advisory and is
  #    surfaced (with per-step artifact paths above) but never blocks the cut.
  section "release-gate summary"
  echo "  MUST (release-blocking):"
  printf '    %s\n' "${results[@]}"
  echo "    MUST: PASS=$pass  FAIL=$failc  SKIP=$skip"
  echo ""
  echo "  BEHAVIOR (advisory, non-blocking — model-in-loop autonomous MCP tool-selection):"
  if [ "${#behavior_results[@]}" -gt 0 ]; then
    printf '    %s\n' "${behavior_results[@]}"
  fi
  echo "    BEHAVIOR: PASS=$behavior_pass  FAIL=$behavior_failc  SKIP=$behavior_skip"
  echo "  (per-step artifact paths are printed in each step's output above)"
  if [ "$behavior_failc" -gt 0 ]; then
    echo ""
    warn "BEHAVIOR FAIL present ($behavior_failc) — advisory model-in-loop signal (e.g. S7 Bash-bypass / entwurf_self not autonomously called). Tracked, NOT a cut blocker; see the 0.11.x usability lane."
  fi
  echo ""
  if [ "$cut_mode" = "1" ]; then
    echo "  mode: --cut (a MUST SKIP is a BLOCKER — this run is being read as release acceptance)"
  else
    echo "  mode: diagnostic (MUST SKIPs are reported, not blocking — re-run with --cut to read this as acceptance)"
  fi
  # The verdict as one greppable token, so release evidence can distinguish a
  # step that RAN AND BROKE from one that NEVER RAN without reading prose. The
  # counters above stay literal — a policy block is `FAIL=0 SKIP=n` plus
  # `BLOCKED (MUST SKIP)`, never a synthesized failure.
  echo "  $(entwurf_release_verdict "$failc" "$skip" "$cut_mode")"

  # Exit authority — MUST tier only, BEHAVIOR never blocks. The releasable
  # decision lives in scripts/lib/step-outcome.sh so it is one testable function
  # rather than a branch re-derived here (and re-derived wrong: the pre-P1 branch
  # read `failc` alone, so a run with 14 SKIPs still printed "all green").
  if ! entwurf_release_releasable "$failc" "$skip" "$cut_mode"; then
    echo ""
    if [ "$failc" -gt 0 ]; then
      fail "release-gate MUST NOT green — $failc release-blocking step(s) failed. Current release is NOT releasable."
    else
      fail "release-gate --cut REFUSED — $skip release-blocking step(s) SKIPPED, so this run does not prove they were called."
      echo "  A skipped step is not acceptance. Supply each missing prerequisite (usually LIVE=1 plus the"
      echo "  per-step env the [entwurf:skip] lines above name) and re-run, or drop --cut to keep this a diagnostic."
    fi
    echo "  A green MUST gate is necessary but not sufficient; GLG closes the call."
    return 1
  fi
  if [ "$skip" -gt 0 ]; then
    warn "release-gate MUST has no failures, but $skip step(s) SKIPPED — this is a DIAGNOSTIC run, not live acceptance. A cut needs \`LIVE=1 ./run.sh release-gate <scratch> --cut\` with SKIP=0."
  elif [ "$behavior_failc" -gt 0 ]; then
    ok "release-gate MUST PASS (all release-blocking steps ran and are green); BEHAVIOR FAIL present (advisory). Necessary condition met — GLG authorizes the cut."
  else
    ok "release-gate MUST PASS + BEHAVIOR PASS — all green. Necessary condition met — GLG authorizes the cut."
  fi
  return 0
}

cmd=${1:-}
# A request to READ a command's description is answered here, before the dispatch below can run
# anything: `entwurf help <command>`, or `<command> -h|--help` with nothing after it, prints that
# command's entry from ENTWURF-CLI.json (or refuses, exit 2, when it has none) and exits — no arm
# is entered, so a command that ignores its argv can no longer be started by asking about it. A
# help form with more argv after it is refused the same way rather than guessed at, and so is
# `--help <command>`. The five launchers below hand every argv to a vendor binary that owns its
# own --help, so they pass through untouched. Only these exact shapes are help: a flag in another
# position, or after `--`, reaches the dispatch as before. `entwurf help all` — exactly those two
# words — prints the full catalog, every described command, which the short root page leaves out.
# `entwurf help <name>` alone may also print a guide topic (team, remote-pair): static text the
# same file holds, never a command, so `<topic> --help` stays the refusal of an undescribed name.
# The bare root forms fall through to the unchanged case below.
if [ "$cmd" = help ] && [ "$#" -eq 2 ] && [ "$2" = all ]; then
  exec node "$REPO_DIR/scripts/cli-help.mjs" --all
elif [ "$cmd" = help ] && [ "$#" -ge 2 ]; then
  if [ "$#" -gt 2 ]; then
    echo 'entwurf: `entwurf help` takes one command or topic name' >&2
    exit 2
  fi
  exec node "$REPO_DIR/scripts/cli-help.mjs" --name "$2"
elif { [ "$cmd" = -h ] || [ "$cmd" = --help ]; } && [ "$#" -ge 2 ]; then
  echo 'entwurf: -h/--help takes nothing after it; for one command use `entwurf help <command>`' >&2
  exit 2
elif [ "$#" -ge 2 ] && { [ "$2" = -h ] || [ "$2" = --help ]; } \
  && [ "$cmd" != pi ] && [ "$cmd" != pi-durable ] && [ "$cmd" != claude ] && [ "$cmd" != copilot ] && [ "$cmd" != codex-app-server ]; then
  if [ "$#" -gt 2 ]; then
    echo 'entwurf: a help request takes nothing after -h/--help; nothing was run' >&2
    exit 2
  fi
  exec node "$REPO_DIR/scripts/cli-help.mjs" --command "$cmd"
fi
case "$cmd" in
  menu)
    shift
    developer_menu "$@"
    ;;
  setup)
    setup_all "$TARGET_PROJECT_DIR"
    ;;
  release-gate)
    shift || true
    release_gate "$@"
    ;;
  check-install-surface)
    # structural half of the node_modules strip-types fence: run_ts is the only crossing,
    # every operator subcommand has a compiled twin, bin wrappers branch, dev gates stay out
    # of the tarball, offline smokes carry no OBVIOUS write to the real $HOME (a static
    # tripwire, never a sandbox proof), and S7 pins the candidate .pi/settings.json — the
    # shared release skill, the stable bridge bin, and NO packages key (#110).
    # check-pack-install owns the dynamic half (it drives the installed commands).
    run_ts scripts/check-install-surface.ts
    ;;
  check-pi-durable-contact)
    # #129 L-identity G-contact, checkout-only. Spawning gate (VERIFY: a vitest lane cannot hold
    # it): the real overlay durable app as a child host, the branch-emitted bridge as ITS child,
    # /proc as the PPID oracle. Both runtime inputs are operator-provisioned; absent → SKIP 97,
    # never pass. Installed: run_ts refuses it (no compiled twin) before any input is read.
    run_ts scripts/check-pi-durable-contact.ts
    ;;
  check-pi-durable-send)
    # #129 L-send first cell, checkout-only spawning gate: one native durable turn against a
    # gate-owned scripted endpoint (S) through the native ToolTask (H) to a seeded target. No
    # vendor turn (V). Inputs as check-pi-durable-contact; absent → SKIP 97.
    run_ts scripts/check-pi-durable-send.ts
    ;;
  check-pi-durable-receive)
    # #129 L-receive first cell, checkout-only spawning gate: no controller input; a gate-owned
    # sending bridge enqueues, the host's doorbell admits to the root, the scripted endpoint (S)
    # holds request #1 until the enqueue is captured, the native turn (H) drains it. No vendor (V).
    # Inputs as check-pi-durable-contact; absent → SKIP 97.
    run_ts scripts/check-pi-durable-receive.ts
    ;;
  smoke-entwurf-chain-live)
    # P3 — the cross-harness delivery CHAIN on real authenticated rails:
    # native Claude Code -> pi GPT -> pi ACP Claude Sonnet -> mailbox terminus,
    # with sender identity at every hop and a read receipt at the end. Needs
    # `claude` on PATH plus pi credentials for both pi backends; each missing
    # prerequisite is an honest protocol SKIP, never a pass.
    #   LIVE=1 ./run.sh smoke-entwurf-chain-live
    run_ts scripts/smoke-entwurf-chain-live.ts
    ;;
  smoke-herdr-raw-install-live)
    # #118 홉 1: the FIRST USER PATH. Every other herdr gate proves the plugin against a
    # source we control — a stub, or the product remote redirected by git insteadOf to a
    # local bare clone asserting identity.kind === "herdr-checkout". None has watched the
    # plugin acquire its runtime from npm on a machine that has never seen this repo, which
    # is the one axis VERIFY.md:61 leaves open while the production lock says npm. Clean
    # container, public remote, no mounts, no insteadOf. Its first question is whether
    # `plugin install --yes` completes with no herdr server; a "no" is #118 investigation
    # output, not a completion. on-demand LIVE, never an aggregate MUST.
    # shift is load-bearing: this dispatcher keeps the verb in "$@" and each branch that
    # forwards arguments drops it for itself. Without it `--ref` arrives behind the gate name.
    shift
    (cd "$REPO_DIR" && bash scripts/smoke-herdr-raw-install-live.sh "$@")
    ;;
  new-session-id)
    # Print one fresh garden sessionId (SSOT: generateSessionId). #50 C2 retired
    # the operator-launcher --session-id injection; the record layer is the
    # consumer that mints garden addresses. Stdout = the id only.
    run_ts scripts/new-session-id.ts
    ;;
  smoke-resident-garden-guard)
    # LIVE negative (0 tokens) + opt-in positive gate for the resident
    # --entwurf-control garden-native enforcement. NEGATIVE: raw uuid session
    # must blow up before any turn. POSITIVE (SMOKE_RGG_POSITIVE=1): garden id
    # passes + control-tagged name.
    (cd "$REPO_DIR" && bash scripts/smoke-resident-garden-guard.sh)
    ;;
  smoke-meta-async-drift)
    # 1.0.0 meta-bridge step 1 (#30): drift sentinel + capability gate. DEFAULT is
    # deterministic/offline — version pins (Claude/codex/agy) + Claude-binary
    # undocumented-behavior marker cross-validation; SCREAMS on drift. LIVE=1 adds
    # the plugin SessionStart watch-arm probe (spawns one metered claude -p).
    (cd "$REPO_DIR" && bash scripts/smoke-meta-async-drift.sh)
    ;;
  smoke-meta-honesty)
    # 1.0.0 meta-bridge HONESTY regression gate (#30 bbot release blockers): the
    # doorbell must count EVERY queued message honestly (blocker #1), and the
    # runtime hook must log a silent registration miss as ` ERROR ` for the doctor
    # to catch while staying best-effort (blocker #2). Offline + deterministic (no
    # claude binary; deps bash+node+python3), so unlike the drift sentinel it is
    # CI/pnpm-check safe.
    (cd "$REPO_DIR" && bash scripts/smoke-meta-honesty.sh)
    ;;
  smoke-meta-prune)
    # 1.0.0 meta-bridge Phase 4 regression gate: synthetic store covering every
    # class (keep/orphan/stale/duplicate/corrupt/drift) proves meta-bridge-prune
    # classifies correctly, exits 0, and deletes NOTHING (listing-only invariant).
    # Offline/deterministic (deps: bash+node).
    (cd "$REPO_DIR" && bash scripts/smoke-meta-prune.sh)
    ;;
  smoke-meta-keyset-guard)
    # 0.10.0 meta-bridge regression gate: the PREVENTIVE keyset guard
    # (check-keyset-overlap) + managed-keys SSOT. Synthetic fragments prove a
    # disjoint consumer passes and exact/array/parent-child collisions fail loud.
    # Offline/hermetic (deps: bash+python3).
    (cd "$REPO_DIR" && bash scripts/smoke-meta-keyset-guard.sh)
    ;;
  check-meta-manifest-schema)
    # 0.12.2 meta-bridge: deterministic, CLI-version-INDEPENDENT guard. `claude plugin
    # validate` is a CLOSED schema whose allowed keyset differs by version, so a
    # decorative key (0.12.1's root `description`) passed on the dev box but broke
    # install on the floor Claude. This pins the committed manifests to the minimal
    # validated keyset and asserts desired_mcp()'s installed-vs-clone dual-mode.
    # Offline/hermetic (deps: python3).
    (cd "$REPO_DIR" && python3 scripts/check-meta-manifest-schema.py)
    ;;
  smoke-meta-install-state)
    # 1.0.0 meta-bridge Phase 2 regression gate: state file captures pre-install
    # values, install/uninstall touches only the managed keyset, uninstall refuses
    # to guess without state, and the doctor store scan fails on corrupt/
    # duplicate/drift records. Offline + deterministic (deps bash+node+python3).
    (cd "$REPO_DIR" && bash scripts/smoke-meta-install-state.sh)
    ;;
  check-meta-doctor-oracle)
    # 0.12.8 (#51): detection-power gate for the release ORACLE itself. doctor-meta-bridge
    # decides whether a host is certified, yet its GREEN path had no coverage — the two
    # existing doctor drives both expect exit 1 and neither has a plugin cache, so the
    # installed-form classification and synthetic owner join never ran under any gate.
    # This stands up a healthy fixture (real assembly + planted cache + live owner +
    # fake bridge), proves PASS, then plants 21 defects that must each turn it red WITH
    # THE MESSAGE THAT NAMES THEM. Offline + deterministic (deps bash+node+python3).
    (cd "$REPO_DIR" && bash scripts/check-meta-doctor-oracle.sh)
    ;;
  smoke-agy-install-state)
    # 봉인 8 regression gate for the agy MCP install adapter: install→doctor→uninstall in an
    # ISOLATED HOME+XDG with a fake stable bin + fake pgrep/ss — adopt (preserve unrelated) +
    # state, doctor static-clean/live-SKIP (+live-PASS with a fake agy), honest-inverse
    # uninstall, symlink refuse, dangling FAIL, create-new inverse, and ⓪ checkout impurity 0.
    # Offline + deterministic (deps: bash+python3).
    (cd "$REPO_DIR" && bash scripts/smoke-agy-install-state.sh)
    ;;
  smoke-setup-verdict)
    # #86 C1 aggregate setup verdict fixture — the first automated consumer of
    # `entwurf setup` itself: all-absent SKIP/green, pi below-floor detected FAIL
    # (never SKIP), pi-present wiring PASS, agy detected+corrupt named FAIL with
    # NON-GREEN nonzero exit, installed-mode named branch before the bootstrap,
    # and the credential store byte-identical in every cell. Sandboxed HOME/XDG/
    # agent/dev-bin roots; presence pinned via PI_BIN/CLAUDE_BIN/AGY_BIN.
    # Offline + deterministic (deps: bash+node+python3+pnpm).
    (cd "$REPO_DIR" && bash scripts/smoke-setup-verdict.sh)
    ;;
  check-agy-permission-matrix)
    # The agy permission engine's CONTRACT SPACE as a literal table (55 cells + stated
    # exclusions R2/R4-R7): parser-state × operation × settings × ownership × precedence.
    # Every recent permission defect was an unenumerated cell of this matrix; this gate
    # states the axes and exhausts the meaningful product, with hand-written literal
    # expectations (oracle independence — nothing is read back from the SUT). Sandbox
    # per cell; offline + deterministic (deps: python3).
    (cd "$REPO_DIR" && python3 scripts/check-agy-permission-matrix.py)
    ;;
  check-gate-manifests)
    # The HEAD of check-gate-qualification, exposed on its own so the deterministic
    # floor can pay for it: the runner self-test (classifier truth table + synthetic
    # negatives) plus the REAL manifests — schema, global claim uniqueness, subjects
    # tracked and lstat-regular in the origin index, claim tokens exactly once in their
    # gate sources — plus the declared lane inventory. It executes ZERO committed mutants
    # (the self-test runs only synthetic fixture mutants in tmp fixture repos) and makes NO
    # snapshot of this repo; the body (check-gate-qualification) owns the committed set and
    # is unchanged. Cheap enough for check:hermetic (~20s measured 2026-09-29 on oracle).
    run_ts scripts/check-gate-qualification.ts --manifests-only
    ;;
  check-gate-qualification)
    # Kill-proof qualification — the gate-of-gates. Proves the committed defect mutants
    # (scripts/mutants/*.json) make their gates fail BOUNDED and FOR THE CLAIMED REASON
    # ([QK:<claim>] token on a failure line), inside an isolated snapshot repo under the
    # control→mutant→restore→control state machine; the real checkout is never written
    # (HEAD + work-surface content hash asserted identical before/after). The runner is negative-controlled
    # first: zero-match/multi-match/survived/wrong-reason/hang(+pgroup grandchild kill)/
    # control-red/impurity all must classify red before any real manifest counts.
    # Arguments reach the runner's own parser unchanged (#133): `--group '<argv JSON>'
    # --receipt <abs path>` is the affected PARTIAL a development lane runs, and a malformed,
    # missing or repeated flag is refused there before any body or snapshot. Dropping them
    # turned a requested PARTIAL into the whole body. Bare, it stays the whole body — the CI
    # schedule/dispatch diagnostic (#144). Never retry bare after a refusal.
    shift || true
    run_ts scripts/check-gate-qualification.ts "$@"
    ;;
  check-probe-ordering)
    # §11-7 ordering-probe gate (docs/acp-backend-rail.md §11-7): the raw-client seam is
    # only admissible "bound by a gate asserting it issues the same calls, arguments, and
    # order as the backend's real sequence" — this is that gate. Sameness over a recording
    # fake + backend.ts SOURCE pins (order/clientInfo/timeouts/permission policy), phase
    # attribution (set-model included), the probe-mode fixture's wire instrumentation
    # (real child, raw JSON-RPC, no API), the shared log's contract at its door — envelope
    # (the evidence line's own runId/marker/sort axis cannot be rewritten by a payload) AND
    # payload (every field the classifier judges on is typed there) — and the PURE
    # paired-verdict truth table.
    run_ts scripts/check-probe-ordering.ts
    ;;
  check-probe-cli-shim)
    # §11-7-c producer gate (docs/acp-backend-rail.md §11-7-c condition 5: "Byte-transparency,
    # backpressure, and exit/signal propagation are proved by a fake-CLI deterministic gate").
    # The shim sits on the production spawn path of a paid LIVE turn, so this drives it as a
    # REAL process against fake CLIs and asks what each defect would buy: fabricated absence
    # evidence (a malformed init reported as an empty name set, a boot report that does not
    # name what was actually exec'd), a destroyed turn (mangled bytes, a swallowed signal, a
    # crash reported as exit 0), or leaked operator state (a prefix env scrub, argv/env/prompt
    # body in the shared log). No API, no network, no cost.
    run_ts scripts/check-probe-cli-shim.ts
    ;;
  smoke-acp-ordering-probe-live)
    # §11-7 ordering probe — LIVE paired-run instrument, OUT of pnpm check. Control
    # (delay=0, must be visible AND callable) + interventions D1/D2 against the SAME
    # pins/config/fixture; classifies A/A-withheld/B/C/D-<phase> or P0/I0, preserves
    # the shared NDJSON log + classification under .probe-artifacts/ (gitignored).
    #   LIVE=1 ./run.sh smoke-acp-ordering-probe-live
    run_ts scripts/smoke-acp-ordering-probe-live.ts
    ;;
  smoke-agy-statusline-state)
    # #46 Task 1 regression gate for the agy statusLine install adapter: install→doctor→uninstall
    # in an ISOLATED HOME+XDG with a fake stable bin (entwurf-agy-statusline) + fake pgrep —
    # own the statusLine subtree WHOLE (preserve unrelated keys) + state (stable command, prior
    # subtree as preimage), doctor static-clean/live-SKIP (+live-consistent with a fake agy) /
    # drift-FAIL / dangling-command-FAIL / not-ours note, honest-inverse uninstall, symlink +
    # dangling-symlink refuse, create-new inverse, the truthful wire wrapper (detected refusal
    # → nonzero, #86 C6/C7), and checkout impurity 0. Offline + deterministic (deps: bash+python3).
    (cd "$REPO_DIR" && bash scripts/smoke-agy-statusline-state.sh)
    ;;
  smoke-agy-hooks-state)
    # #46 birth imprint regression gate: hooks.json named hook ownership + direct
    # PreInvocation stdin → upsertMetaSession antigravity record, isolated HOME/XDG/PI agent.
    (cd "$REPO_DIR" && bash scripts/smoke-agy-hooks-state.sh)
    ;;
  smoke-pi-provider-state)
    # #46 Task 2 regression gate for the pi provider install adapter: register-pi-provider.py
    # (ownership-classified install/remove, user+project scopes) + read-only doctor-pi-provider.ts
    # (effective shadow view). ISOLATED HOME+XDG + fake stable bin — user ownership matrix
    # (absent/managed-legacy/managed-current/user-override), state honest-inverse (legacy NOT
    # restored), sibling + legacy prune, project no-state strip, doctor effective/drift/dangling/
    # malformed/project-stale/'?', symlink refuse, and checkout impurity 0. Offline (bash+python3+node).
    (cd "$REPO_DIR" && bash scripts/smoke-pi-provider-state.sh)
    ;;
  smoke-agy-native-push-live)
    # PAUSED (#152): the script exits 2 [entwurf:paused] before it reads LIVE or
    # AGY_CONVERSATION_ID — not a PASS and not a SKIP. The body after that exit is the 봉인 8
    # LIVE acceptance for the native-push (agy) rail and runs only once a separate change lifts
    # the pause: REAL antigravity adapter + register core + runEntwurfV2 (production deps)
    # against a live agy conversation (probe route, register create/attach idempotency,
    # fire→native-push delivered, bogus-conv probe-indeterminate reject), meta-store isolated
    # to a temp dir, honest SKIP when LIVE!=1, doctor-static preflight FAIL before the agy
    # bridge is wired (③).
    run_ts scripts/smoke-agy-native-push-live.ts
    ;;
  smoke-codex-native-push-live)
    # Codex native-push LIVE acceptance. The operator owns both the app-server and visible
    # attached TUI; this command only proves the shipped record/probe/delivery composition.
    run_ts scripts/smoke-codex-native-push-live.ts
    ;;
  smoke-codex-fresh-live)
    # First-admission LIVE acceptance: real visible Pi -> Codex -> Pi, using only the
    # operator-owned app-server explicitly named by ENTWURF_CODEX_APP_SERVER_PID.
    run_ts scripts/smoke-codex-fresh-live.ts
    ;;
  smoke-user-scope-citizen)
    # 0.12.6 install-boundary gate: register-pi-package.py is the shared
    # packages[] SSOT for project/user install and remove; user scope makes
    # --entwurf-control load from any cwd. Idempotent, preserves unrelated
    # packages/keys, remove is symmetric, corrupt settings fail loud; project
    # scope normalizes ITS OWN stale entries while user scope carries the #86 C2
    # explicit ownership contract (other owners refuse; takeover-user-scope moves).
    # The tripwire the 2026-07-03 `pi install` removal lacked.
    (cd "$REPO_DIR" && bash scripts/smoke-user-scope-citizen.sh)
    ;;
  smoke-claude-native-resume-live)
    # LIVE-only Detour A probe: two real Claude Code native turns (fresh +
    # --resume) in a scratch cwd. Verifies native resume works while the
    # meta-bridge only records backend=claude-code/nativeSessionId/transcriptPath
    # once. Not in pnpm check; does not use the ACP provider.
    (cd "$REPO_DIR" && bash scripts/smoke-claude-native-resume-live.sh)
    ;;
  install-meta-bridge)
    # 1.0.0 meta-bridge step 5: operator-grade GLOBAL install of the garden-native
    # receive plugin. Assembles a self-contained, node-path-baked copy under the
    # XDG data dir ($XDG_DATA_HOME/entwurf/meta-bridge/.assembled — dev clone and
    # installed package alike, never the checkout) and runs marketplace add +
    # install --scope user, so every native Claude Code session auto-loads it.
    # Idempotent. Install accepts Linux | Darwin — the fence that remains inside the
    # installer is the toolchain check (python3/node/claude presence), not the platform
    # name. Rail certification stays with doctor-meta-bridge: Darwin is NOT CERTIFIED —
    # pending physical host, reason = per-process environment DISCOVERY. Uninstall
    # permits Darwin so an older macOS install is not stranded without an honest
    # inverse.
    (cd "$REPO_DIR" && bash scripts/meta-bridge-install.sh "$@")
    ;;
  uninstall-meta-bridge)
    # 1.0.0 meta-bridge Phase 2: honest inverse of install-meta-bridge. Uses the
    # install-state file to restore original scalar/map values and remove only the
    # permission-array entries entwurf added; without state it refuses to guess.
    (cd "$REPO_DIR" && bash scripts/meta-bridge-uninstall.sh "$@")
    ;;
  doctor-meta-bridge)
    # 1.0.0 meta-bridge Phase 2: the FAIL-LOUD surface. Proves toolchain (incl.
    # python3), stateful managed config, baked node path (NixOS store-churn guard),
    # global plugin install, USER MCP reach, meta-record store integrity, hook log
    # no-ERROR, and actual SessionStart creation evidence. A plugin present with
    # zero claude-code meta-records is a SILENT MISS -> non-zero exit.
    # #136: the only argument is `--plugin-runtime <root>`; shift the verb so the doctor sees it.
    shift || true
    (cd "$REPO_DIR" && bash scripts/meta-bridge-doctor.sh "$@")
    ;;
  install-copilot-bridge)
    # #82: the Copilot BIRTH install. Deliberately not a mode of install-meta-bridge —
    # it assembles its OWN marketplace root (the Claude assembler copies one plugin out
    # of one root, so a shared marketplace.json would publish a missing `source`), it
    # bakes node+entry into the launcher rather than into the manifest (Copilot's exec
    # form is a single string with no argv beside it), and it wires NO MCP: a drain tool
    # for a mailbox nothing rings would advertise delivery this backend does not have.
    shift || true
    (cd "$REPO_DIR" && bash scripts/copilot-bridge-install.sh "$@")
    ;;
  uninstall-copilot-bridge)
    # #86 C3a: the package-owned inverse of install-copilot-bridge. The ownership state
    # is the sole removal authority (exact qualified id, exact marketplace name+path,
    # recorded assembly only); a failing vendor list is UNKNOWN and refuses; state is
    # deleted LAST so any partial failure keeps a rerun-repair authority. Never touches
    # the stale Claude unit and never uses --force.
    shift || true
    (cd "$REPO_DIR" && bash scripts/copilot-bridge-uninstall.sh "$@")
    ;;
  doctor-copilot-bridge)
    # #82: the fail-loud surface for the Copilot unit. Its red conditions differ from
    # the Claude doctor's on purpose: a Copilot session mints on its FIRST PROMPT, not
    # at session open, so "installed with zero records" is reported as NOT-YET rather
    # than as a silent miss. Red is a hook that RAN and failed.
    shift || true
    (cd "$REPO_DIR" && bash scripts/copilot-bridge-doctor.sh "$@")
    ;;
  install-copilot-statusline)
    (cd "$REPO_DIR" && bash scripts/copilot-statusline-bridge.sh install "$@")
    ;;
  uninstall-copilot-statusline)
    (cd "$REPO_DIR" && bash scripts/copilot-statusline-bridge.sh uninstall "$@")
    ;;
  doctor-copilot-statusline)
    (cd "$REPO_DIR" && bash scripts/copilot-statusline-bridge.sh doctor "$@")
    ;;
  smoke-copilot-statusline-state)
    (cd "$REPO_DIR" && bash scripts/smoke-copilot-statusline-state.sh)
    ;;
  install-copilot-mcp)
    (cd "$REPO_DIR" && bash scripts/copilot-mcp-bridge.sh install "$@")
    ;;
  uninstall-copilot-mcp)
    (cd "$REPO_DIR" && bash scripts/copilot-mcp-bridge.sh uninstall "$@")
    ;;
  doctor-copilot-mcp)
    (cd "$REPO_DIR" && bash scripts/copilot-mcp-bridge.sh doctor "$@")
    ;;
  smoke-copilot-mcp-state)
    (cd "$REPO_DIR" && bash scripts/smoke-copilot-mcp-state.sh)
    ;;
  # The two OMP extension inverses are a ONE-TIME TRANSITION surface. OMP support was removed
  # on 2026-11-29 (no install, doctor, launch or delivery arm remains); these stay only so a
  # host that installed OMP with an earlier release can take the two extension directories
  # Entwurf placed back out of the vendor's agent directory. Each removes exactly what its
  # install-state names and refuses a host whose ownership it cannot establish.
  # check-omp-uninstall-transition is their proof. The mcp.json key and the config.yml line
  # have NO inverse: an edit to a vendor config file could not prove the bytes were still
  # Entwurf's, so they are removed by hand (docs/setup-clean-host.md).
  uninstall-omp-bridge)
    shift || true
    (cd "$REPO_DIR" && bash scripts/omp-bridge-uninstall.sh "$@")
    ;;
  uninstall-omp-receive)
    shift || true
    (cd "$REPO_DIR" && bash scripts/omp-receive-uninstall.sh "$@")
    ;;
  install-codex-birth)
    shift || true
    (cd "$REPO_DIR" && bash scripts/codex-birth-install.sh "$@")
    ;;
  uninstall-codex-birth)
    shift || true
    (cd "$REPO_DIR" && bash scripts/codex-birth-uninstall.sh "$@")
    ;;
  doctor-codex-birth)
    shift || true
    (cd "$REPO_DIR" && bash scripts/codex-birth-doctor.sh "$@")
    ;;
  install-codex-mcp)
    codex_mcp install
    ;;
  uninstall-codex-mcp)
    codex_mcp uninstall
    ;;
  doctor-codex-mcp)
    codex_mcp doctor
    ;;
  install-codex-statusline)
    codex_statusline install
    ;;
  uninstall-codex-statusline)
    codex_statusline uninstall
    ;;
  doctor-codex-statusline)
    codex_statusline doctor
    ;;
  install-codex-terminal-title)
    codex_terminal_title install
    ;;
  uninstall-codex-terminal-title)
    codex_terminal_title uninstall
    ;;
  doctor-codex-terminal-title)
    codex_terminal_title doctor
    ;;
  codex-socket-path)
    # #95 INTERNAL: print the Codex app-server default control-socket path for this
    # environment. It exists because `entwurf codex-app-server` is bash and cannot import
    # `resolveCodexDefaultSocketPath`; re-deriving that path in bash was MEASURED to diverge
    # (BOM-only CODEX_HOME, path normalization), so the launcher asks instead of transcribing.
    # `run_ts` is the crossing (compiled twin when installed, strip-types in a clone), which is
    # the whole reason this sits in the dispatcher rather than inside the leaf.
    shift || true
    run_ts scripts/codex-socket-path.ts "$@"
    ;;
  codex-app-server)
    # #95: the managed app-server SPELLING. Same shape and same reasons as the `copilot`
    # branch below — `exec`, no subshell and no cd, because this operates on the operator's
    # own session rather than on the repo, and the `shift` keeps the dispatcher verb out of
    # the vendor's argv. It is NOT the same KIND of thing: `entwurf copilot` becomes a
    # sibling-bearing CLI, while this becomes the long-lived server those siblings' MCP
    # children hang off. Neither one supervises what it becomes.
    shift || true
    exec bash "$REPO_DIR/scripts/codex-app-server-launch.sh" "$@"
    ;;
  copilot)
    # #82 RAIL 7: the managed launch. `exec` and NO subshell/cd on purpose — the vendor
    # must inherit this terminal exactly: the caller's cwd, this pid, this tty, and its own
    # exit status. The sibling install/doctor verbs wrap themselves in `(cd "$REPO_DIR" && …)`
    # because they operate on the repo; this one operates on the operator's session, and a
    # subshell would make run.sh a parent that outlives nothing and owns nothing.
    #
    # `shift` is load-bearing here, not cosmetic: this dispatcher keeps the verb in "$@"
    # and each branch drops it for itself. The neighbouring install/doctor verbs get away
    # without one because their bridge scripts take a leading subcommand and ignore the
    # trailing noise; this branch forwards straight into the VENDOR's argv, where a stray
    # "copilot" would arrive as a prompt argument.
    shift || true
    exec bash "$REPO_DIR/scripts/copilot-launch.sh" "$@"
    ;;
  pi-durable)
    # #129 W (L3), #130: the MANAGED durable launch. Same shape and reasons as `copilot` above:
    # `exec`, no subshell and no cd — the durable TUI must own this terminal, the caller's cwd, this
    # pid and its exit status — and `shift`, because everything after the verb is the bootstrap's argv.
    #
    # The durable app is this package's CARRIER (pi/pi-durable/carrier/), and it is verified with its
    # declared pi SDK set BEFORE any of it runs: the resolver it prints is the first code this launch
    # loads. An incomplete package, a drifted carrier or an absent/mismatched SDK edge is a named
    # refusal (exit 3) from the same leaf the fresh preflight and setup ask. Nothing outside the
    # package is located, installed or repaired.
    shift || true
    pd_resolver=$(run_ts pi-extensions/lib/pi-durable-runtime.ts resolve) || exit $?
    exec node --import "$pd_resolver" "$REPO_DIR/pi/pi-durable/bootstrap.mjs" "$@"
    ;;
  pi)
    # #118 홉 2: the managed pi launch. Same shape and same reasons as `copilot` above —
    # `exec`, no subshell and no cd, because this operates on the operator's session; and
    # `shift`, because this branch forwards straight into the VENDOR argv where a stray
    # "pi" would arrive as a prompt argument.
    #
    # NO separate launcher script, and no precondition check, because the precondition is
    # ZERO and that was measured rather than assumed: on a host where entwurf's pi extension
    # is not registered, `pi --entwurf-control` already fails as
    # `Error: Unknown option: --entwurf-control` with exit 1. A pre-check here would only
    # duplicate a refusal pi owns and would go stale the day pi renames it.
    #
    # ONE recursion fence, not copilot's two, and the difference is measured. The sentinel
    # closes the only real loop: a PATH executable named `pi` that shells back to
    # `entwurf pi` re-enters this branch, and finds the flag already exported. Copilot's
    # second fence — resolving the binary and refusing our own entrypoints — closes a case
    # that is not a loop here: a PATH `pi` symlinked to run.sh would be exec'd as
    # `run.sh --entwurf-control …`, which is an unknown verb this dispatcher already
    # refuses. `type -P` is what keeps the operator's own shell wrappers out of it
    # entirely: it returns a PATH file only, never a function or alias, so a
    # `pi() { entwurf pi "$@"; }` in a profile can never be re-entered through it.
    #
    # The flag is added, never deduplicated: `pit`/`pius`-style wrappers already pass
    # `--entwurf-control`, and passing it twice was measured to be byte-identical to
    # passing it once. An argv scan would be code earning nothing.
    #
    # Nothing else is injected. `--emacs-agent-socket` and friends are operator taste, and
    # a launcher that decides them stops being a spelling (Hard Rule 9).
    shift || true
    if [ -n "${ENTWURF_PI_LAUNCH_ACTIVE:-}" ]; then
      echo "entwurf: recursive managed launch detected (ENTWURF_PI_LAUNCH_ACTIVE is already set)." >&2
      echo "         Something on PATH named 'pi' resolves back to this launcher. Fix PATH so 'pi'" >&2
      echo "         is the pi coding agent, or run the vendor binary by its full path." >&2
      exit 1
    fi
    entwurf_pi_bin="$(type -P pi 2>/dev/null || true)"
    if [ -z "$entwurf_pi_bin" ]; then
      echo "entwurf: no 'pi' executable found on PATH." >&2
      echo "         'entwurf pi' launches the pi coding agent; it does not install one." >&2
      exit 1
    fi
    if [ ! -f "$entwurf_pi_bin" ] || [ ! -x "$entwurf_pi_bin" ]; then
      echo "entwurf: '$entwurf_pi_bin' is not an executable regular file — refusing to exec it." >&2
      exit 1
    fi
    export ENTWURF_PI_LAUNCH_ACTIVE=1
    exec "$entwurf_pi_bin" --entwurf-control "$@"
    ;;
  claude)
    # #157 stage 4: the Claude Code launch. The same posture as `pi` above — `exec`, no subshell
    # and no cd (Claude Code owns this terminal, the caller's cwd, this pid and its exit status),
    # `shift` so the verb never reaches the vendor argv, `type -P` so only a PATH file is exec'd,
    # never a function or alias — but its precondition and its fence count are its own.
    #
    # NOTHING IS ADDED TO THE ARGV AND NOTHING IS CHECKED FIRST. A Claude Code session becomes a
    # garden citizen through the meta-bridge plugin and hooks `setup` installed in its own user
    # scope, and through nothing this launch could add: on a host without them it is plain Claude
    # Code, exactly as `claude` would be, and the help says so rather than promising a citizen.
    # Checking for them here would be a second doctor (`doctor-meta-bridge` owns that) and a
    # promise this spelling cannot keep. Auth, model, permission and settings stay Claude Code's
    # (Hard Rule 9); `--help` reaches it because the help preflight above lets this verb through.
    #
    # TWO RECURSION FENCES, NOT PI'S ONE, because pi's reason for one does not hold here. pi
    # injects --entwurf-control ahead of the operator argv, so a PATH `pi` symlinked to run.sh
    # re-enters as an unknown verb. This launch injects nothing: a PATH `claude` that resolves to
    # run.sh would re-enter with the OPERATOR's argv as the verb, and `entwurf claude setup` would
    # run setup. So, as `scripts/copilot-launch.sh` does, the exported sentinel closes the
    # wrapper-script loop and the resolved path refuses this run.sh even when the sentinel was
    # stripped. The vendor is exec'd by the path `type -P` returned, not the resolved one, so
    # argv[0] is what a shell would have given it.
    #
    # ONE environment change besides the sentinel, and it is a removal. A complete
    # PI_SESSION_ID/PI_AGENT_ID pair is trusted ahead of a native sender marker, so inherited from
    # a pi citizen's shell it is another citizen's identity; both go, as in copilot-launch.sh and
    # codex-app-server-launch.sh. Nothing is substituted: this session's identity is its own hooks'.
    shift || true
    if [ -n "${ENTWURF_CLAUDE_LAUNCH_ACTIVE:-}" ]; then
      echo "entwurf: recursive managed launch detected (ENTWURF_CLAUDE_LAUNCH_ACTIVE is already set)." >&2
      echo "         Something on PATH named 'claude' resolves back to this launcher. Fix PATH so" >&2
      echo "         'claude' is Claude Code, or run the vendor binary by its full path." >&2
      exit 1
    fi
    entwurf_claude_bin="$(type -P claude 2>/dev/null || true)"
    if [ -z "$entwurf_claude_bin" ]; then
      echo "entwurf: no 'claude' executable found on PATH." >&2
      echo "         'entwurf claude' launches Claude Code; it does not install one." >&2
      exit 1
    fi
    if [ ! -f "$entwurf_claude_bin" ] || [ ! -x "$entwurf_claude_bin" ]; then
      echo "entwurf: '$entwurf_claude_bin' is not an executable regular file — refusing to exec it." >&2
      exit 1
    fi
    entwurf_claude_real="$entwurf_claude_bin"
    while [ -L "$entwurf_claude_real" ]; do
      entwurf_claude_dir="$(cd -P -- "$(dirname -- "$entwurf_claude_real")" && pwd)"
      entwurf_claude_link="$(readlink -- "$entwurf_claude_real")"
      case "$entwurf_claude_link" in
        /*) entwurf_claude_real="$entwurf_claude_link" ;;
        *) entwurf_claude_real="$entwurf_claude_dir/$entwurf_claude_link" ;;
      esac
    done
    entwurf_claude_real="$(cd -P -- "$(dirname -- "$entwurf_claude_real")" && pwd)/$(basename -- "$entwurf_claude_real")"
    if [ "$entwurf_claude_real" = "$REPO_DIR/run.sh" ]; then
      echo "entwurf: 'claude' on PATH resolves to entwurf's own '$entwurf_claude_real' — that is a launch loop, not Claude Code." >&2
      exit 1
    fi
    unset PI_SESSION_ID PI_AGENT_ID
    export ENTWURF_CLAUDE_LAUNCH_ACTIVE=1
    exec "$entwurf_claude_bin" "$@"
    ;;
  install-copilot-receive)
    # #82 RAIL 5: install the RECEIVER extension into the Copilot USER extensions dir.
    # Artifact ownership only — it sets no launch flag (`run.sh copilot` owns one
    # invocation's environment; this owns the unit on disk), and it arms
    # nothing by itself: a session arms after birth, on a CLI launched with
    # COPILOT_CLI_ENABLED_FEATURE_FLAGS=EXTENSIONS.
    (cd "$REPO_DIR" && bash scripts/copilot-receive-bridge.sh install "$@")
    ;;
  uninstall-copilot-receive)
    (cd "$REPO_DIR" && bash scripts/copilot-receive-bridge.sh uninstall "$@")
    ;;
  doctor-copilot-receive)
    (cd "$REPO_DIR" && bash scripts/copilot-receive-bridge.sh doctor "$@")
    ;;
  install-agy-bridge)
    # 봉인 7: the agy (Antigravity) MCP install ADAPTER (SEPARATE from the Claude
    # marketplace install — only runner/reporting is shared). Registers ONE entwurf-bridge
    # server entry in the agy mcp_config: adopt a regular file / create a new one / REFUSE a
    # symlink (someone else's SSOT). Records an install-state under $XDG_DATA_HOME/entwurf/
    # agy-bridge/ for an honest inverse. The command written is a STABLE bin (entwurf-bridge),
    # never a repo/git-hash path (the oracle dangling lesson).
    (cd "$REPO_DIR" && bash scripts/agy-bridge.sh install "$@")
    ;;
  uninstall-agy-bridge)
    # 봉인 7: honest inverse of install-agy-bridge from the install-state (restore the
    # captured preimage / remove our key; remove the file if we created it empty). Refuses if
    # the managed config became a symlink since install; no state → nothing to undo.
    (cd "$REPO_DIR" && bash scripts/agy-bridge.sh uninstall "$@")
    ;;
  doctor-agy-bridge)
    # 봉인 7: 2-tier fail-loud doctor. STATIC proves both candidate configs (global
    # ~/.gemini/config/mcp_config.json — the file live agy actually reads — + legacy
    # ~/.gemini/antigravity-cli which install now cleans) resolve, parse, and carry a
    # RESOLVABLE command (a dangling command FAILS). LIVE proves runtime-effectiveness only
    # when an agy process exists; with no agy it is an honest SKIP (never a PASS in disguise).
    (cd "$REPO_DIR" && bash scripts/agy-bridge.sh doctor "$@")
    ;;
  wire-agy-bridge)
    # 막힘 ①: the detection-gated, truthful setup wrapper around install-agy-bridge (agy on
    # PATH → idempotent install; no agy → honest skip, no state; detected refusal/corrupt →
    # reason-specific WARN + nonzero so the aggregate records a named component FAIL while later
    # components stay attempted, #86 C6/C7). HIDDEN/internal — setup calls this; it is exposed
    # as a subcommand only so smoke-agy-install-state can drive it deterministically. The hard
    # per-leaf gate stays doctor-agy-bridge (issue #45).
    wire_agy_bridge
    ;;
  install-agy-statusline)
    # #46 Task 1: own the WHOLE statusLine subtree of agy settings.json → the stable-bin renderer
    # entwurf-agy-statusline (driver + garden id), the claude meta-bridge statusLine symmetry.
    # Adopt a regular file / create / REFUSE a symlink. install-state under $XDG_DATA_HOME/
    # entwurf/agy-statusline/ for an honest inverse. The command is a BARE stable bin — dev AND
    # installed (the checkout path lives only in the dev-bin symlink state, never in settings).
    (cd "$REPO_DIR" && bash scripts/agy-statusline-bridge.sh install "$@")
    ;;
  uninstall-agy-statusline)
    # #46 Task 1: honest inverse of install-agy-statusline — restore the captured statusLine
    # subtree preimage (remove the key if absent, else set it back; remove the file if we created
    # it empty). Refuses if settings.json became a symlink since install; no state → nothing.
    (cd "$REPO_DIR" && bash scripts/agy-statusline-bridge.sh uninstall "$@")
    ;;
  doctor-agy-statusline)
    # #46 Task 1: fail-loud doctor. STATIC proves the SINGLE settings root agy reads statusLine
    # from (~/.gemini/antigravity-cli/settings.json — Task-1 capture, not the 2-candidate mcp
    # root) parses and carries OUR RESOLVABLE command (dangling FAILs, state drift FAILs). LIVE
    # proves runtime-effectiveness only with an agy process; else an honest SKIP.
    (cd "$REPO_DIR" && bash scripts/agy-statusline-bridge.sh doctor "$@")
    ;;
  install-agy-hooks)
    # #46 birth writer: install the Antigravity PreInvocation named hook that runs
    # entwurf-agy-imprint and returns {"injectSteps":[]}.
    (cd "$REPO_DIR" && bash scripts/agy-hooks-bridge.sh install "$@")
    ;;
  uninstall-agy-hooks)
    # Honest inverse of install-agy-hooks: restore/remove only our named hook.
    (cd "$REPO_DIR" && bash scripts/agy-hooks-bridge.sh uninstall "$@")
    ;;
  doctor-agy-hooks)
    # Fail-loud doctor for agy hooks.json imprint wiring.
    (cd "$REPO_DIR" && bash scripts/agy-hooks-bridge.sh doctor "$@")
    ;;
  check-probe-bridge-command)
    # #81: contract gate for the boot probe both doctors stake their verdict on — the reason
    # taxonomy (each value = a different operator repair) plus the one side effect the probe owns,
    # reaping the child it spawned. Hermetic stubs only; boots no bridge of ours.
    run_ts scripts/check-probe-bridge-command.ts
    ;;
  probe-bridge-command)
    # #81: does a configured bridge command actually BOOT and serve MCP? `command -v` answering
    # yes is not that claim — a relocated launcher can resolve and still exit 127, which is how a
    # host ran with NO bridge in its ACP turns while every doctor printed ok. It waits for the
    # initialize RESPONSE before it sends notifications/initialized + `tools/list` (no tools/call),
    # so it takes no lock, writes no record, and delivers nothing. Both doctors route their boot
    # cell here so one leaf owns the verdict — agy for every configured {command,args,env}, pi for
    # every effective stdio invocation.
    shift || true
    run_ts scripts/probe-bridge-command.ts "$@"
    ;;
  doctor-pi-provider)
    # #46 Task 2 + #81: fail-loud doctor for the pi provider ownership (entwurfProvider.
    # mcpServers.entwurf-bridge). Uses the config.ts SSOT for the EFFECTIVE (project-shadows-user)
    # entry — per-name merge then ONE normalize, exactly as resolveProviderConfig does; never a
    # re-implemented merge. Reports user/project/effective and distinguishes state-owned drift
    # (FAIL) from an unowned user override (honest note).
    # This doctor no longer merely reads files: it BOOTS every effective stdio invocation and
    # requires the entwurf verb set back, because `command -v` succeeding was never evidence that
    # pi gets a bridge. Runtime evidence and ownership are separate: an unowned override is not
    # repaired, but a dead one is still red. It writes no operator state, but it does exec the
    # configured command on this host. No agy/pi process is needed.
    run_ts scripts/doctor-pi-provider.ts "$@"
    ;;
  wire-agy-statusline)
    # #46 Task 1: the detection-gated, truthful setup wrapper around install-agy-statusline
    # (detected refusal/corrupt → WARN + nonzero, named component FAIL in the aggregate, #86
    # C6/C7). HIDDEN/internal — setup calls this; exposed so smoke-agy-statusline-state can
    # drive it deterministically. The hard per-leaf gate stays doctor-agy-statusline.
    wire_agy_statusline
    ;;
  wire-agy-hooks)
    # #46 birth writer setup wrapper around install-agy-hooks.
    wire_agy_hooks
    ;;
  expose-dev-bin)
    # 막힘 ②: expose the stable package commands on PATH for a DEV checkout, including the
    # `entwurf` operator command Copilot fresh resolves. HIDDEN/internal — setup requires the
    # core operator certification and attempts every helper unit independently; a foreign helper
    # propagates rc=3 as a named bins FAIL (#86 C10). Exposed here so the install smoke can
    # drive ownership/refusal.
    # The exposure logic lives in scripts/dev-bin.sh.
    expose_dev_bin
    ;;
  remove-dev-bin)
    # 막힘 ②: honest inverse of expose-dev-bin — remove ONLY our managed links + states (REFUSE if
    # it became foreign). The raw script (no wrapper) so an operator sees a loud failure.
    shift || true
    (cd "$REPO_DIR" && bash scripts/dev-bin.sh remove "$@")
    ;;
  meta-bridge-fresh-cut)
    # The generation verb (operator command only, never hook-automated). Every
    # v3-only rejection surface (parse/birth/peers/self/v2/inbox/store-doctor)
    # names this verb as the fix. Quiesce gate first (a live/uncertain socket or
    # a live-owner marker refuses the cut), then meta-sessions/ + meta-mailbox/
    # move atomically to `<dir>.archive-<ts>` siblings, dead transport residue is
    # cleared, and an empty v3 generation opens. No migration and no restore —
    # the archive is forensic bytes only; transcripts and the andenken memory
    # axes are untouched. Store resolution is env+default only — it targets THE
    # live store.
    shift || true
    run_ts scripts/meta-bridge-fresh-cut.ts "$@"
    ;;
  meta-bridge-prune)
    # 1.0.0 meta-bridge Phase 4: LISTING-ONLY janitor for the meta-session store.
    # doctor reds on corrupt/duplicate/drift but intentionally does NOT fail on
    # transcript-gone records, so a green store can silently bloat with abandoned
    # records. This surface CLASSIFIES (orphan/stale/ambiguous/keep) and prints
    # the exact manual rm commands. It deletes NOTHING — no --apply in 1.0.0;
    # ambiguous (corrupt/duplicate/drift) stays manual-only (operator picks the
    # surviving authority). Default store = defaultMetaSessionsDir(); pass [dir]
    # + [--ttl-days N] to override.
    shift || true
    run_ts scripts/meta-bridge-prune.ts "$@"
    ;;
  renew-recover)
    # #151 C1.4o: the explicit OFFLINE recovery of a /renew whose owner Pi is gone. A human runs it
    # once, in a quiet window: read-only status, --continue the reserved chapter (hand-over, then
    # the same commit; Pi is not opened), or --abort an unreserved attempt (save the body, hand-over,
    # then the same clear). Exit 0/2/4/5/1 — see scripts/renew-recover.ts.
    shift || true
    run_ts scripts/renew-recover.ts "$@"
    ;;
  meta-facts)
    # #65 owner-normalized READ-ONLY projection of the meta-record store: the
    # (gardenId, nativeSessionId, transcriptPath) join as deterministic JSON,
    # emitted by THE listing contract (listAllMetaIdentities) so consumers stop
    # carrying a decaying copy of the certification. Defects ride in-band with
    # exit 0; an unreadable store is exit 3 and never looks empty. No liveness,
    # no socket paths, no transcript contents, no state.
    shift || true
    run_ts scripts/meta-facts.ts "$@"
    ;;
  check-remote-pair-installed)
    # #107 rail 3, CHECKOUT-ONLY install gate: installs a caller-supplied candidate tarball into a
    # sandboxed consumer prefix and drives that install's bridge and entry through the T2 scene,
    # auditing that the subject processes resolve nothing outside the prefix. Never repacks.
    shift || true
    run_ts scripts/check-remote-pair-installed.ts "$@"
    ;;
  remote-pair-receive)
    # #107 rail 1 / #149: the receiving host's entry for its declared remote pairs. The pair
    # check runs before the v2 dispatch, so a claim outside every declared pair mutates nothing;
    # a match reaches the same record/owner/deliverability checks every local send does.
    # Installed, run_ts runs its compiled twin; the sending host's ssh reaches it through the bin.
    shift || true
    run_ts scripts/remote-pair-receive.ts "$@"
    ;;
  openclaw-send)
    # #160: the claim entry an OpenClaw plugin tool runs once per send. Scope check against this
    # host's openclaw-citizens.json, then a join to exactly one `openclaw` record, then the same v2
    # dispatch every local send uses. Exit contract in scripts/openclaw-send.ts (0/4/3/2/1).
    shift || true
    run_ts scripts/openclaw-send.ts "$@"
    ;;
  openclaw-address)
    # Read one exact declared conversation's garden ID; never dispatch or register.
    shift || true
    run_ts scripts/openclaw-address.ts "$@"
    ;;
  openclaw-birth)
    # #160: the ONE writer of `openclaw` records — declared scope, then the receive adapter's own
    # sessions.describe must answer alive, then an idempotent upsert. Explicit --cwd, never inferred.
    shift || true
    run_ts scripts/openclaw-birth.ts "$@"
    ;;
  resume)
    # #173: the operator's terminal entry to the same-id visible resume. `entwurf resume <garden-id>`
    # makes the three calls the MCP verb entwurf_resume_call makes (visibleResume through the shared
    # launcher, then renderVisibleResume) with no caller attribution, and submits no prompt. A live,
    # unsupported or not provably dormant target is the leaf's refusal — never a send or a new
    # session. With no garden id it shows a list to choose one from (C3). run_ts changes directory,
    # so the directory this was typed in is handed over first: it filters that list and locates
    # the bookmark file, never a launch. Exit contract in pi-extensions/lib/resume-cli.ts
    # (0/3/4/5/6/7/2/1).
    shift || true
    run_ts scripts/resume.ts --caller-cwd "$PWD" "$@"
    ;;
  hc-app)
    # #183: connect the Herdr App that shows this Herdr Core's terminals, once per core; choose
    # standalone launches on this core (off); or read what a fresh call from this terminal would do
    # (check). Run inside a Core terminal; nothing is found, started or restarted. Exit contract in
    # pi-extensions/lib/hc-app-cli.ts (0/3/4/2/1).
    shift || true
    run_ts scripts/hc-app.ts "$@"
    ;;
  peer-facts)
    # #116 M2-a READ-ONLY projection of the OBSERVED peer listing: one provider
    # (`listEntwurfFacts`) through one renderer (`renderEntwurfPeers().payload`), so
    # the payload SHAPE is the entwurf_peers payload shape and the join is never
    # re-implemented — the pi half of that join is a measured vendor floor, and a
    # forked copy decays silently. It is NOT the same bytes as an entwurf_peers call:
    # that surface rations observation and returns text, this one is unbounded because
    # a rationed row says `unobserved` and a machine consumer cannot tell that from
    # "nobody could look". `placement` stays the structured tagged union. No socket
    # coordinate is published (#50 C4 retired the legacy listing with the controlDir it
    # exposed; ENTWURF_DIR only selects what is probed) and herdr's own
    # agent_status/screen verdicts are absent (docs/herdr-launch-rail.md §9). No
    # writes, no watcher, no dispatch. Same exit contract as meta-facts.
    shift || true
    run_ts scripts/peer-facts.ts "$@"
    ;;
  meta-bridge-managed-keys)
    # 0.10.0 meta-bridge: emit the SSOT of settings.json/~/.claude.json keys that
    # entwurf's install OWNS. Consumers (agent-config fragment, future
    # harnesses) read this to set only their OWN keys — the keyset-owner invariant.
    (cd "$REPO_DIR" && python3 scripts/meta-bridge-state.py managed-keys)
    ;;
  check-keyset-overlap)
    # 0.10.0 meta-bridge: PREVENTIVE half of the keyset guard. Fails loud if a
    # consumer fragment sets a key entwurf owns (exact or ancestor/descendant).
    # Cross-repo + non-hermetic (fragment path is an arg) → NOT in pnpm check;
    # its own logic is regression-tested hermetically by smoke-meta-keyset-guard.
    shift || true
    (cd "$REPO_DIR" && python3 scripts/check-keyset-overlap.py "$@")
    ;;
  check-release-gate-outcomes)
    run_ts scripts/check-release-gate-outcomes.ts
    ;;
  check-fresh-cut-gate)
    # SOURCE cell of the generation-boundary proof: a host whose store the live
    # schema cannot read must be refused BEFORE any write, told the fresh-cut
    # verb in both invocation forms, and then succeed on the retry after the cut.
    # Hermetic (mkdtemp worlds + the store env seam); no model, no network.
    (cd "$REPO_DIR" && bash scripts/check-fresh-cut-gate.sh "$@")
    ;;
  check-codex-sender-identity)
    shift || true
    run_ts scripts/check-codex-sender-identity.ts "$@"
    ;;
  check-codex-bridge-identity)
    shift || true
    run_ts scripts/check-codex-bridge-identity.ts "$@"
    ;;
  check-pi-bridge-sender)
    shift || true
    run_ts scripts/check-pi-bridge-sender.ts "$@"
    ;;
  check-pi-mcp-bridge)
    shift || true
    run_ts scripts/check-pi-mcp-bridge.ts "$@"
    ;;
  check-codex-native-push)
    shift || true
    run_ts scripts/check-codex-native-push.ts "$@"
    ;;
  check-codex-birth-hook)
    shift || true
    run_ts scripts/check-codex-birth-hook.ts "$@"
    ;;
  check-codex-fresh-preflight)
    shift || true
    (cd "$REPO_DIR" && pnpm exec vitest run test/codex-fresh-preflight.test.ts "$@")
    ;;
  smoke-codex-config-state)
    shift || true
    (cd "$REPO_DIR" && bash scripts/smoke-codex-config-state.sh "$@")
    ;;
  smoke-codex-birth)
    shift || true
    (cd "$REPO_DIR" && bash scripts/smoke-codex-birth.sh "$@")
    ;;
  check-install-container)
    # 0.12.8 (#51 gate C): the Linux artifact-CONSUMER lane. check-pack-install is
    # the strongest HOST gate and still only ever proves this machine's shape —
    # checkout present, every tree operator-owned, project-local install. This
    # hands ONE candidate tarball, read-only, to a container that has never seen
    # the repo, installs it globally as a non-root user, freezes the package, and
    # then consumes it. Dev-clone-only (hard rule 10): the script itself REFUSES
    # from under node_modules rather than re-packing the installed copy.
    (cd "$REPO_DIR" && bash scripts/check-install-container.sh "$@")
    ;;
  install)
    install_local_package "$TARGET_PROJECT_DIR"
    ;;
  remove)
    remove_local_package "$TARGET_PROJECT_DIR"
    ;;
  herdr-plugin-activate)
    # #116 M3-b2 public forward verb. Takes a subset of {pi, claude-code} and NOTHING else — the
    # stable runtime root is derived, never supplied. Plain `node` in both modes: shipped .mjs.
    shift
    (cd "$REPO_DIR" && node "$REPO_DIR/scripts/herdr-plugin-activate.mjs" "$@")
    ;;
  herdr-plugin-deactivate)
    # #116 M3-b2 public verb. Plain `node` in BOTH modes on purpose: this is shipped .mjs, not TS,
    # because it has to run from an installed package after Herdr deleted the plugin checkout.
    (cd "$REPO_DIR" && node "$REPO_DIR/scripts/herdr-plugin-deactivate.mjs" "$@")
    ;;
  herdr-plugin-expose-operator)
    # #153: the operator's ONE explicit link to the Herdr runtime's `entwurf`, owned by a receipt
    # beside the activation ledger and undone by herdr-plugin-withdraw-operator or deactivate. No cd:
    # the caller's cwd is part of what its PATH means, and this verb judges that PATH.
    shift
    node "$REPO_DIR/scripts/herdr-operator-link.mjs" expose "$@"
    ;;
  herdr-plugin-withdraw-operator)
    # #153: the opt-out — removes exactly the receipt's link and the receipt; the ledger floor stays.
    shift
    node "$REPO_DIR/scripts/herdr-operator-link.mjs" withdraw "$@"
    ;;
  install-user-scope)
    shift
    install_user_scope "$@"
    ;;
  remove-user-scope)
    remove_user_scope_citizen
    ;;
  takeover-user-scope)
    # #86 C2: operator-explicit ownership move — the ONLY writer allowed to replace
    # another root's user-scope registration (normal install/setup/remove refuse).
    takeover_user_scope
    ;;
  doctor-pi-package)
    # #86 C2: package-side ownership verdict (unregistered/owned/owned-by-other/
    # legacy-no-state/mismatch/missing-owner). Provider runtime stays with
    # doctor-pi-provider — the two doctors are deliberately not mixed.
    doctor_pi_package
    ;;
  -h|--help|help|"")
    usage
    ;;
  *)
    # A dev gate with nothing to say beyond its own name is dispatched by that name: `check-x` runs
    # `check_x`, the convention check_tests_beside_behavior already reads back — so a top-level
    # check_/smoke_ function in this file IS a public dev command. The prefix guard keeps every
    # other function (usage, run_ts, the install writers) from answering as one; the provenance
    # test admits only a function THIS file defined (extdebug reports `<line> <source>`, and an
    # imported BASH_FUNC_* reads `0 environment`), switched on inside the lookup's own subshell.
    # An explicit arm above always wins; anything else stays the Unknown command it always was.
    gate_fn=${cmd//-/_} gate_decl=
    if [[ $cmd =~ ^(check|smoke)-[a-z0-9-]+$ ]] \
      && gate_decl=$(shopt -s extdebug; declare -F "$gate_fn") \
      && [[ ${gate_decl#"$gate_fn "} =~ ^[1-9][0-9]*\ (.*)$ ]] \
      && [ "${BASH_REMATCH[1]}" = "${BASH_SOURCE[0]}" ]; then
      "$gate_fn"
    else
      echo "Unknown command: $cmd" >&2
      usage
      exit 1
    fi
    ;;
esac
