# Clean-host setup

Operator recipe for the **direct installation route** on a POSIX host. Start at
[the product entry](../README.md#install); for the separate Herdr plugin route,
use [Herdr Entwurf](https://github.com/junghan0611/entwurf/blob/main/plugins/herdr/README.md).
Neither route installs a harness, subscription, credential, or login. Entwurf installs
its own bytes; `setup` composes the operator-installed harnesses it finds.

**Linux is the certified axis** — §2–§6 are
written for it and their receipts are Linux receipts. What follows is the macOS
evidence split, and its three states must not collapse into "macOS is supported":

- **CERTIFIED (CI)** — the Entwurf-only install surface on macOS
  (`macos-install-surface`). Weaker than a physical-host doctor green. §1 is
  this surface.
- **NOT CERTIFIED — pending physical host** — **on macOS**, every garden-native
  harness rail in §2–§6 (pi, Claude, Copilot, agy, Codex), marker/request join,
  ACP turn, mux. Wiring may be written; that is not a rail receipt. The remaining
  unmeasured Darwin doctor reason is per-process environment DISCOVERY
  (start-key is portable).
- **UNSUPPORTED** — native Windows `setup` and its harness rails. macOS is never this.
  An experimental native-Windows Pi preview (core 0.39.0) exists outside `setup`; see [BASELINE](../BASELINE.md#release-host-baseline).

## Requirements

This package uses the exact Pi 1.12.0 SDK set, with pi-images at its own 0.1.1, and host Pi `>=1.12.0 <1.13` (from Entwurf 0.82.0; 0.81.0 ships the Pi 1.11.0 SDK set and the Pi 1.11 host line from 1.11.0, 0.80.0 ships the Pi 1.10.0 SDK set and the Pi 1.10 host line from 1.10.0, 0.72.0 through 0.77.0 ship the Pi 1.8.0 SDK set and the Pi 1.8 host line from 1.8.0). The `package.json` `version` and `dependencies` of the package you hold are the authority for the current pairing. The released 0.71.0 (#177, 2026-12-01) carries the Pi 1.7.0 SDK set and the Pi 1.7 host line from 1.7.0. Published 0.64.0 through 0.70.0 shipped the Pi 1.6.1 SDK set (#176), 0.62.0 and 0.63.0 the Pi 1.6.0 set (#172), 0.52.0 through 0.61.0 the Pi 1.5.2 set (#158; 0.53.0 was tagged but never published to npm) and 0.51.0 the 1.5.0 set. The marked 0.70.0 / SDK 1.6.1 examples below describe the last package on that set and remain bound to its own published manifest. Source validation, publication and a running host's loaded bytes are separate evidence; the earlier addon-less validation tarball installed on one operating host is not the published artifact (see the [#158 boundary](#sdk-152-candidate-boundary-158)).

The validation TGZ installed in #155's operating window before the D1 display repair is an earlier, separate artifact, not the published one; see the [SDK 1.5 boundary](#sdk-15-development-boundary-155) below.

The older package, `0.50.0`, ships the Pi 1.4.0 SDK set and requires a Pi 1.4.x host; the setup guide inside that tarball is its contract.

| Component | Requirement | Needed for |
|---|---|---|
| Node | **`>=24.0.0`** | package and bridge runtime |
| npm/pnpm | npm is bundled with Node; pnpm is required for source setup | package or source installation |
| Python 3 | required by `setup`/`install` (project-path normalization + settings writers); `--help`/`check-bridge` stay Python-free | pi/Claude/agy/Copilot/Codex wiring writers |
| entwurf | global/project-local `@junghanacs/entwurf`, or a source checkout | operator command and garden capability |
| pi | optional-by-presence — this package: `>=1.12.0 <1.13`; published 0.81.0 uses the Pi 1.11 host line from 1.11.0; published 0.80.0 uses the Pi 1.10 host line from 1.10.0; published 0.72.0 through 0.77.0 use the Pi 1.8 host line from 1.8.0; published 0.71.0 uses the Pi 1.7 host line from 1.7.0; earlier 0.70.0: <!-- entwurf:published @junghanacs/entwurf@0.70.0 pi 1.6.1 -->`>=1.6.1 <1.7`<!-- /entwurf:published -->. Absent is an explicit setup SKIP, below-floor is a named FAIL | ACP provider, control sockets |
| Native durable (`pi-durable`) | supplied by the Entwurf package (#130): Entwurf's owned app carrier plus its exact pi SDK set (1.12.0 in this package, pi-images 0.1.1 beside it; 1.11.0 in released 0.81.0; 1.10.0 in released 0.80.0; 1.8.0 in released 0.72.0 through 0.77.0; 1.7.0 in released 0.71.0; 1.6.1 in published 0.64.0 through 0.70.0; 1.6.0 in published 0.62.0 and 0.63.0; 1.5.2 in published 0.52.0 through 0.61.0; 1.5.0 in historical 0.51.0) as production dependencies — setup PASS when they verify, a named FAIL otherwise (never SKIP) | the `entwurf pi-durable` contact; native birth/LIVE on this supply surface is a separate release proof (§2b) |
| Claude Code | optional, **`>=2.1.306`** — the exec-form hook floor | Claude ACP auth/runtime and mailbox-backed native citizen |
| GitHub Copilot CLI | optional-by-presence, operator-installed and authenticated — absent is an explicit setup SKIP; detected composes all four units (birth/MCP/receiver/footer) | self-fetch citizen and visible fresh |
| Antigravity `agy` | optional, operator-installed and authenticated | legacy citizen; native push paused (#152) |
| OpenAI Codex CLI | optional-by-presence, operator-installed and authenticated; detected composes all four operator-owned units (birth/MCP/status-line/terminal-title) and stays non-green until the operator trusts the birth declaration once in a visible Codex; visible fresh also requires the operator-owned app-server, started with `entwurf codex-app-server` in a tmux session of the operator's choosing (#95 D1 retired the fixed `codex` home) | native-push and visible fresh, supported in 0.21.0 |

Claude Code >=2.1.306 is required for the managed exec-hook lifecycle and same-id resume. The package
never supplies or proxies backend credentials.

On a physical Darwin host, `python3` may be the CommandLineTools stub (a
dialog instead of an interpreter) — unmeasured. That is a probe cell
(`scripts/raw-macos-measure/probe.sh` M3), not a certification path.

## 1. Install Node and entwurf

This section is the Entwurf-only install surface. On macOS it is
**CERTIFIED (CI)** (`macos-install-surface`): npm pack → clean consumer
install → bins → `--help` → `check-bridge` → harness-absent `setup`. That
is not a harness-rail receipt.

On Darwin, `entwurf setup` is intentionally non-green when it detects a
harness. The wiring is written; the row is FAIL:

> the wiring WAS written and nothing failed to install, but this harness
> rail is NOT CERTIFIED — pending physical host on Darwin. setup runs no
> doctor; the rail axis is owned by '<doctor>', which refuses on this
> platform. Tracking: #78.

That FAIL is honest: setup runs no doctor, and no physical-host rail
receipt exists — it is not an install failure. An Entwurf-only host with no
harness on PATH stays green (six SKIP, `bins: PASS`, `core: PASS`,
`result: green`), which is what CERTIFIED (CI) observes.

A physical Mac can send host facts without installing entwurf or logging
into a harness: `scripts/raw-macos-measure/probe.sh` (`/bin/sh`, ~3.5s,
cells M1–M9, writes nothing). Measurement, not certification — it does
not move CERTIFIED (CI) or close a rail.

Use the host's normal Node 24 installation. With nvm:

```bash
nvm install 24
nvm use 24
node --version
npm --version
```

The two npm forms below install whichever version npm's `latest` dist-tag names, the same as the
[product entry](../README.md#install). Append `@<version>` only when you mean one exact artifact;
the guide inside that tarball is then its contract.

Global install is simplest when native harnesses should find stable bins from every
working directory:

```bash
npm install -g @junghanacs/entwurf
entwurf --help
entwurf setup /path/to/your-project
entwurf check-bridge
```

A project-local installation is also supported:

```bash
mkdir -p ~/entwurf-smoke && cd ~/entwurf-smoke
npm init -y
npm install --save-dev @junghanacs/entwurf
npx entwurf setup .
npx entwurf check-bridge
```

Use `entwurf <command>` for a global install, `npx entwurf <command>` from the
project-local install, or `./run.sh <command>` from a source checkout. Keep that
same scope when upgrading and checking; native process restarts are separate (§7).

`check-bridge` is auth-free. It proves the installed prebuilt MCP server boots and
lists the nine garden tools (0.55.0); it does not prove a backend model turn, native hook or retirement permission.

Neither npm form installs a harness runtime. `pi`, Claude Code, Copilot CLI, Codex CLI, agy,
and their authentication remain operator-owned optional prerequisites for the
integrations that use them; all may be absent on an Entwurf-only host. A source checkout's
pinned Pi development packages are for building and testing this repo, not a transitive product installation promise.

Maintainers using a source checkout do not install a second global entwurf package. Full source
setup currently requires Node 24, pnpm, and Python 3 on PATH; every harness — including pi — is
optional-by-presence (absent → explicit SKIP, detected but below the supported floor → named FAIL
with a nonzero setup result):

```bash
git clone https://github.com/junghan0611/entwurf ~/repos/gh/entwurf
cd ~/repos/gh/entwurf
git checkout "$CANDIDATE_REF"   # set it first to the commit you mean to run; a bare clone gives the default branch
./run.sh setup /path/to/consumer-project
```

Set `CANDIDATE_REF` explicitly to a published branch or tag that carries the commit you mean;
a bare clone selects the default branch, not a promised candidate. A validation branch is not a
release acceptance. A checkout that already holds the intended commit skips the clone and the
`git checkout`.

This owns `~/.local/bin/entwurf` as a symlink to that checkout's `run.sh` and fails if the
link is foreign, outside PATH, or shadowed by another command, or if another root still answers to
a package bin name in PATH or in the global bin dir `pnpm bin -g` / `npm prefix -g` report (it
removes nothing). It detects and wires
pi/Claude/agy/Copilot/Codex by presence and prints a computed per-component
PASS/SKIP/FAIL summary — a detected harness that cannot be completed makes setup exit nonzero.
A detected `copilot` composes all four native units.
A detected Codex install is a supported 0.21.0 path: setup composes its user-scope birth,
MCP, and status-line atoms but never escalates or starts the app-server. It reports independent
component outcomes, preserves exact env forwarding and idempotence, and returns a named
`codex-birth FAIL` until the vendor trust receipt exists.
§4 and §4c keep the explicit per-unit install/doctor/inverse surfaces.

### Stable bins and external MCP hosts

The package exposes six bins: `entwurf` (the operator command), `entwurf-bridge`
(MCP stdio), `entwurf-statusline` (Claude Code), `entwurf-agy-statusline`,
`entwurf-agy-imprint` (the agy birth hook), and `entwurf-copilot-statusline`.
Stable bin names keep native settings independent of versioned package-store paths.

A plain MCP registration exposes tools, but **does not make a garden citizen**:
a trusted lifecycle/identity unit must also birth the record. A plain host has no
authoritative sender and `entwurf_v2` is refused by default. `setup` composes those
units for detected harnesses; the per-harness commands below are repair surfaces.
For explicit manual registration, for example:

```bash
claude mcp add --scope user entwurf-bridge entwurf-bridge
```

A project-local MCP host can point at `node_modules/.bin/entwurf-bridge`.
[External MCP hosts](./external-mcp-host.md) owns each host's config paths,
PATH/env boundary (including GUI-launched servers), anonymous-sender hatch, and
external-versus-garden-native semantics. There is no ambient MCP config scan.

### 1.1 User-scope ownership (one shared registration, one recorded owner)

The GLOBAL pi user-scope registration (`~/.pi/agent/settings.json` `packages[]` plus the
`entwurfProvider.mcpServers.entwurf-bridge` key) is ONE shared entry across every install root, and
it carries a recorded owner: `packageRoot` in `$XDG_DATA_HOME/entwurf/pi-package/install-state.json`
and `installerRoot` in the provider install-state. Normal `install`/`setup` from a different root —
whether the recorded owner is live or missing — refuses with zero settings bytes written; the only
writer that moves the shared entry is the operator-explicit `entwurf takeover-user-scope`
(old→new reported). Every user-scope operation is ATOMIC across the two halves: both ownership
preflights run read-only first, so a refusal on either side leaves the other byte-identical. A
takeover over an operator's own provider override is a SPLIT verdict — the package owner moves,
the override is preserved and stays unowned (its stale ownership state is cleared), never a false
"both owned". A LEGACY provider state (no `installerRoot`) accepts no inverse: run `setup`/`install`
from the owning root first (named adoption), then remove. Both install-states also bind the exact
settings file they manage (`managedSettingsPath`): pointing an operation at a different, symlinked
or unparseable file refuses with zero writes before either half proceeds, and the owned/orphan
inverse removes only the recorded owner's exact `packages[]` entry (0 or 2+ exact entries refuse).
`entwurf doctor-pi-package` names the package-side verdict including the
packageRoot↔installerRoot coupling mismatch and a package/provider managed-path mismatch.

| Root shape | Package root written | Stable commands from | Project write | User write | Takeover trigger | Inverse | Stale/moved verdict |
|---|---|---|---|---|---|---|---|
| source checkout | the checkout dir | `dev-bin` symlinks (`setup`) | `<project>/.pi/settings.json` | shared entry + owner state | `takeover-user-scope` from the new checkout | `remove` (project) / `remove-user-scope` (global, same-owner-only) | `doctor-pi-package` → `missing-owner`; normal install still refuses |
| global npm (`npm i -g`) | the global `node_modules/@junghanacs/entwurf` | npm bin linking | same | same shared entry | same explicit action | same; a LIVE foreign owner always refuses | same |
| project-local npm | that project's `node_modules/@junghanacs/entwurf` | `node_modules/.bin` | same | same shared entry | same explicit action | same | same; a deleted root becomes the aligned `remove-user-scope` orphan cleanup (entry + package state + provider installerRoot must all name that missing root) |
| Herdr plugin | `$XDG_DATA_HOME/entwurf/herdr-plugin/runtime/active/node_modules/@junghanacs/entwurf` | none on PATH — Pi provider and Claude MCP/statusLine record ABSOLUTE commands under that runtime | none | same shared entry, plus the plugin's activation ledger (`$XDG_STATE_HOME/entwurf/herdr-plugin/activation.json`) | none — the plugin never takes a registration over; release it from its owner first | the runtime's own absolute `…/node_modules/.bin/entwurf herdr-plugin-deactivate` | — |

The four installation paths keep separate records: Herdr's plugin registry (changed only by `herdr
plugin install` / `unlink` / `uninstall`), the plugin's runtime journal and activation ledger, the shared Pi
package/provider ownership above, and the Claude meta-bridge install state
(`${CLAUDE_CONFIG_DIR:-~/.claude}/entwurf.install-state.json`). Moving between them is explicit: release the
shared registration from its owner (`remove-user-scope`, plus `uninstall-meta-bridge` for Claude) before
`herdr plugin install` — a foreign Pi owner refuses the plugin build before anything is fetched (#135) — and
run the plugin's `herdr-plugin-deactivate` before going back to `setup`. Do not `takeover-user-scope` a
registration the plugin owns, even though a refused `setup` suggests it: it splits ownership (the plugin's
provider key becomes an unowned override while its ledger still records pi) and the plugin's deactivate
then refuses. Limits that stay as they are: the Claude install state records the LAST installer and is not
root-bound — an install from another root rewrites it rather than refusing; nothing covers roots (XDG,
`PI_CODING_AGENT_DIR`, Claude config) changed between runs or a host that changes between the plugin's
early owner check and its installed recheck, which can still refuse after the download; and the plugin's
deactivate, finding no activation ledger, reports what is left at its addresses and neither reclaims nor
reuses it. The 0.34.0 runtime predates that no-ledger diagnostic; a plugin host runs the runtime its
`runtime-lock.json` pins.

## 2. Optional pi adapter / ACP plugin

This rail is CERTIFIED on Linux; on macOS it is NOT CERTIFIED — pending
physical host. Control sockets, mux, and ACP plugin hosting have no
physical-Darwin receipt. `entwurf install` may write `.pi/settings.json`
on Darwin; that is wiring, not a rail receipt. If `pi` is on PATH,
`setup` names the pi row FAIL with the §1 Darwin wording.

For this package, install its exact host Pi floor and wire the project as shown below.
This package's floor is Pi 1.12.0; released 0.81.0 uses the Pi 1.11.0 floor, released 0.80.0 uses the Pi 1.10.0 floor, released 0.72.0 through 0.77.0 use the Pi 1.8.0 floor, released 0.71.0 uses the Pi 1.7.0 floor (#177), published 0.64.0 through 0.70.0 use the Pi 1.6.1 floor, 0.62.0 and 0.63.0 the Pi 1.6.0 floor, 0.52.0 through 0.61.0 the Pi 1.5.2 floor and 0.51.0 the Pi 1.5.0 floor, each named in its own setup guide:

```bash
npm install -g @earendil-works/pi-coding-agent@1.12.0
pi --version

cd ~/entwurf-smoke
entwurf install .
pi -e "$(npm root -g)/@junghanacs/entwurf" --list-models entwurf
```

The supported host Pi range for this package is `>=1.12.0 <1.13`.
A detected host outside that range is refused for Pi wiring; Entwurf does not upgrade it.
Align the host explicitly, for example with the exact npm command above, before wiring Pi. A host using only the external MCP bridge can skip pi until it needs a
control socket; no delivery rail launches a pi process.

This package requires host Pi `>=1.12.0 <1.13`; `setup` reports a detected older host as FAIL. Prepare host Pi 1.12.0 before wiring, and use the checkout path rather than the global npm package when running a checkout directly. Range eligibility does not replace installation, validation or operating approval. Ordinary Pi 1.5.2 defaults its global `cacheWarming` setting to `idle`, which may send additional provider requests (read at 1.5.2, not read again since); pi-durable does not map that setting. See the [#158 durable boundary](./durable-native-support.md#sdk-152-candidate-boundary-158).

For daily garden-native pi sessions:

```bash
cd ~/entwurf-smoke
entwurf pi
# equivalent when the package is already registered:
pi --entwurf-control
```

A project-local install uses `npx entwurf pi`. `entwurf pi` execs the operator's
pi with the control flag; it does not install pi or inject model/Emacs preferences.
The V3 record births the garden id; do not inject a pi session id manually.
A plain `pi` can load the package without becoming a citizen.

In that session ask for `entwurf_self`, then `entwurf_peers`. Pick an existing
live garden id and ask for `entwurf_v2` with `intent: "fire-and-forget"` and your
message. These are harness tools, not shell subcommands; pi exposes them through
Pi's built-in MCP as `mcp__entwurf_bridge__<verb>`. The bridge has nine tools;
pi hides `entwurf_inbox_read` and `entwurf_register_native`, leaving seven active.
The added `entwurf_retire_call` is only for one target/action explicitly requested by the
human operator, never autonomous cleanup. Where a host provides or is configured with an approval
step, that step applies as well; Pi and pi-durable 1.3.0 have no built-in approval prompt by
default. The configured Claude ACP child is also [set to run without per-call permission prompts](./acp-backend-rail.md#configured-claude-acp-permissions); ACP retirement remains unmeasured.
Tool availability, annotations and caller identity are not a grant.
These counts do not claim that an older installed package or running host has rolled
forward; see [applying new source to a running host](#applying-new-source-to-a-running-host).
Tool-call ingress is MCP; delivery to a pi citizen is still its record-addressed
control address (a Unix socket; a named pipe on the experimental native-Windows Pi
preview). A boot/listing from `check-bridge` is not a model-turn or
native-rail acceptance.
The server key stays `entwurf-bridge`. An operator/trusted-project MCP entry with
that normalized namespace can replace the registration by Pi's own precedence;
`/mcp` shows it, and Entwurf does not scan or fight that choice.
Codemode is harness-internal, not another garden citizen.

To inspect the ACP provider from a project-local package instead of a global one:

```bash
pi -e ./node_modules/@junghanacs/entwurf --list-models entwurf
```

The ACP provider, `entwurf-control`, and `model-lock` extensions ship as one set.
Disable the package as a whole rather than filtering individual entries into a
partially wired state. A pi-less external-only host can skip this section: no
delivery rail launches pi.

### Starting in Herdr by hand

Herdr's ordinary pi start has no control flag. Forward it through Herdr's own argv
passthrough when starting a citizen manually:

```bash
herdr agent start <name> --kind pi --pane <pane-id> -- --entwurf-control
```

An Entwurf-opened pi sibling already carries the flag. Native Claude Code needs
no extra argv: its installed `SessionStart` hook births the record. Where the
citizen is drawn is placement evidence, never its address. The
[Herdr plugin guide](https://github.com/junghan0611/entwurf/blob/main/plugins/herdr/README.md#quick-start)
owns plugin installation, activation, first-use status pane and removal; direct
installation does not prevent context-selected fresh calls inside Herdr.

Pi's own `/new`, `/fork`, `/clone` and RPC replacement retain their native meaning:
`session_start` attaches the replacement to its own record and drops the old
control socket. Pi's native session id is not a garden address.

Using the Herdr App rather than the Herdr TUI? [Connect the App](https://github.com/junghan0611/entwurf/blob/main/plugins/herdr-core/README.md#connect-it-and-check-it),
on this machine or another, and fresh and resume tool calls ask it for the tab right after yours. The command
below is different: it reopens the sibling in the terminal you type it in.

### Reopen a sibling from your terminal

```bash
entwurf resume "$GARDEN_ID"   # exactly that sibling, here in this terminal (put its garden id in GARDEN_ID)
entwurf resume                # choose it from a list
```

Both forms reopen one dormant pi, pi-durable or Claude Code sibling under its own garden id, **here,
in the terminal you typed the command in** (#180): its TUI runs as a foreground child of the command
on this terminal's stdin, stdout and stderr, and your shell prompt comes back when it ends. Nothing
else is given: the record selects the native session, and no prompt is submitted. The MCP tool
`entwurf_resume_call` is the same reopen placed beside a caller instead (a tmux window, a Herdr tab or
a Herdr Core terminal).

- **Any shell works.** Inside tmux, Herdr, a Herdr Core terminal or none of them; it needs a terminal
  on all three streams and the sibling's own runtime on PATH (`pi`, `entwurf` for pi-durable,
  `claude`).
- **Your native module for pi-durable siblings** comes from `ENTWURF_RESUME_NATIVE_MODULE`, not from an
  argument: see [Reopening with a native module](#reopening-with-a-native-module).
- **Only dormant siblings reopen**, each by its own rail's proof: a pi sibling's control socket is
  dead, a pi-durable session can be reserved, a Claude Code sibling's last hook-armed owner is gone.
  One that is live, reserved by another process, of another backend or not provably dormant is
  refused and nothing is opened — never a message or a new session instead.
- **The list** starts with the siblings recorded in the directory you typed the command in; type to
  narrow, arrows to move, `Ctrl-A` for every directory. `Enter` reopens the row under the cursor with
  no confirmation — the screen says it opens here, in this terminal — and `Esc` opens nothing. A row
  is a listing of recorded facts, not a promise that the sibling can be reopened.
- **What the list leaves out:** unless bookmarked, siblings quiet for more than seven days and test rooms (a
  record whose directory is under the OS temp directory) are counted on the screen, not listed. Typing
  only narrows the rows shown. If you know the garden id, press `Esc` and run
  `entwurf resume <garden-id>`; the same dormancy checks apply.

`entwurf help resume` has the exit codes.

### Your own notes: team bookmarks and preferred models

**Team bookmarks.** [`team.json.example`](../team.json.example) is a person's note of the siblings one
project works with, copied to an ignored `team.json`. It is not configuration for identity, routes,
roles, permissions or lifecycle. Two things read it, read-only, taking `garden_id` and `name`: the
command `entwurf resume` (the `team.json` of the directory it was typed in) and the tool
`entwurf_peers` (that of the calling session's directory). Each shows bookmarked siblings first, under
their names, whatever their age. `entwurf help team` has the rest.

**Preferred models.** Start with a backend and model your own signed-in harness already offers. If you
often ask agents to open siblings, it helps to keep your preferred backend/model selectors,
subscription routes and fallbacks in an optional `MODELS.md` linked from your home `AGENTS.md`;
[this `MODELS.md`](https://github.com/junghan0611/agent-config/blob/main/MODELS.md) is one example,
not a list of models or subscriptions Entwurf supplies.

### Emacs frontends

Terminal and Emacs frontends that launch
[pi-coding-agent](https://github.com/dnouri/pi-coding-agent) use the same control
flag. For a dedicated agent socket:

```elisp
(setq pi-coding-agent-extra-args
      '("--entwurf-control" "--emacs-agent-socket" "pi"))
```

The bridge exports that name to ACP children as `PI_EMACS_AGENT_SOCKET`, so skills
can use the operator's socket without hardcoding it:

```bash
emacsclient -s "${PI_EMACS_AGENT_SOCKET:-server}" --eval '(...)'
```

<details>
<summary>Watch entwurf in Doom Emacs (click to expand)</summary>

![entwurf in Doom Emacs](./assets/entwurf-doomemacs.gif)

</details>

## 2b. Optional native durable (`pi-durable`)

**#130 / 0.32 installation contract: installing Entwurf supplies pi-durable.** The
operator clones, patches, builds and copies nothing. 0.31.0 shipped the earlier
source-runtime route (an operator checkout of Pi 1.0.2/source `cd32f77` at a fixed XDG
place); that route is retired, not kept as a fallback, and its runtime directory is never
read. Durable is a separate native harness contact, not an option automatically enabled
by `entwurf pi` or by registering ordinary Pi's adapter.

What the Entwurf package supplies:

1. **The pi SDK set** — this package supplies `@earendil-works/{pi-coding-agent, pi-ai, pi-tui, pi-agent-core,
   pi-durable, chord, pi-mcp, pi-codemode, pi-telemetry, pi-schema}` at exactly `1.12.0`, `@earendil-works/pi-images`
   at exactly `0.1.1` (the version pi-durable 1.12.0 declares), plus `proper-lockfile`, as production dependencies.
   Model data rides `pi-ai@1.12.0`, not a catalog copy. Released 0.81.0 used the 1.11.0 set, 0.80.0 used the 1.10.0 set, 0.72.0 through 0.77.0 used the 1.8.0 set, the released 0.71.0 (#177) the 1.7.0 set.
   Published 0.70.0 used <!-- entwurf:published @junghanacs/entwurf@0.70.0 pi 1.6.1 -->`@earendil-works/pi-ai@1.6.1`<!-- /entwurf:published -->; 0.62.0 and 0.63.0 used the 1.6.0 set, 0.52.0 through 0.61.0 the 1.5.2 set and historical 0.51.0 the 1.5.0 set.
   The [SDK pin](../pi/pi-durable/overlay/upstream-pin.json) and [package manifest](../package.json)
   describe the checkout you hold, not immutable published bytes.
2. **The native app/TUI carrier** — upstream does not publish the experimental durable
   app (`pi-coding-agent` excludes `dist/experimental`; `pi-durable` on npm is the
   library). Entwurf owns the six app files as canonical source (`pi/pi-durable/src`,
   first taken from upstream tag `v1.1.0` `abe508e1b89912adde45528136c3221eb69acdd7`) and ships them type-stripped and relocated in `pi/pi-durable/carrier/`
   with upstream's MIT license. Each file's source blob and emitted digest are in the pin.
   The carrier reaches pi-coding-agent's internals only through its resolver
   (`pi/pi-durable/carrier-resolver.mjs`), which maps them to the published package's
   own `dist/` as installed — never through a source checkout.

The upstream library guide for the published 0.51.0 pairing is [v1.5.0](https://github.com/earendil-works/pi/blob/v1.5.0/packages/durable/README.md); for the set published in 0.52.0 through 0.61.0 it is [v1.5.2](https://github.com/earendil-works/pi/blob/v1.5.2/packages/durable/README.md); for 0.62.0 and 0.63.0 it is [v1.6.0](https://github.com/earendil-works/pi/blob/v1.6.0/packages/durable/README.md); for 0.64.0 through 0.70.0 it is [v1.6.1](https://github.com/earendil-works/pi/blob/v1.6.1/packages/durable/README.md); for 0.71.0 it is [v1.7.0](https://github.com/earendil-works/pi/blob/v1.7.0/packages/durable/README.md); for 0.72.0 through 0.77.0 it is [v1.8.0](https://github.com/earendil-works/pi/blob/v1.8.0/packages/durable/README.md); for 0.80.0 it is [v1.10.0](https://github.com/earendil-works/pi/blob/v1.10.0/packages/durable/README.md); for 0.81.0 it is [v1.11.0](https://github.com/earendil-works/pi/blob/v1.11.0/packages/durable/README.md); for this package's SDK APIs use [v1.12.0](https://github.com/earendil-works/pi/blob/v1.12.0/packages/durable/README.md).
The [experimental app guide](https://github.com/earendil-works/pi/blob/v1.1.0/packages/coding-agent/src/experimental/durable/README.md)
(last published at v1.1.0) records the app's origin: Entwurf's maintained app source, not a newer upstream app, is the current composition authority. Both guides describe what the carrier is. Running the bare upstream app does not attach Entwurf's
garden contact. Entwurf does not rebuild the controller/model/auth/storage system or
proxy a subscription; native execution, models, auth, queues, SQLite and recovery stay
upstream-owned.

### What Entwurf checks

The carrier is runnable only when, read from where Entwurf is installed: every pinned
carrier file, the license, the resolver and its relocation grammar are present
(`pi-durable-package-incomplete`); each carrier file carries its pinned digest
(`pi-durable-carrier-drift`); every declared SDK package resolves from the carrier
(`pi-durable-sdk-absent`); and every reachable physical edge — from the carrier to each package,
and from every package copy it reaches, at any depth, to its own `@earendil-works` dependencies —
lands on a package of the declared name at exactly the pinned version (`pi-durable-sdk-mismatch`). The members' declarations are exact in the published 1.5.0 set and, measured on the registry tarballs, in the 1.5.2 set (#158), the 1.6.0 set (#172), the 1.6.1 set (#176, read from the installed packages) and the 1.7.0 set (#177, read from the registry manifests on 2026-11-30); even so, the physical package each import binds must be checked. Sharing
one copy with an aligned host install of the same version is an ordinary layout. A mixed
tree (for example an override that binds pi-durable's `pi-ai` to an older published version) still
*imports* — which is why the edge check exists — and is refused by name.

- `entwurf setup` reports a `pi-durable` row from that check and writes no durable wiring:
  **PASS** when it verifies, **FAIL** with the named refusal otherwise — never SKIP, because
  nothing is optional to detect: a missing piece is an incomplete installation, repaired by
  reinstalling Entwurf.
- `entwurf pi-durable [args…]` is the managed launch. It verifies first (exit 3 on any
  refusal), then runs the packaged bootstrap `pi/pi-durable/bootstrap.mjs` under the carrier
  resolver, owning this terminal:

  ```bash
  entwurf pi-durable --provider <provider> --model <exact catalog id> --width task-wide
  entwurf pi-durable --continue    # this directory's newest durable session
  entwurf pi-durable --resume      # choose one of this directory's durable sessions
  entwurf pi-durable --session <native id>   # reopen exactly that session of this directory
  ```

  `--continue`, `--resume` and `--session` reopen a session as it was saved: they take no
  `--provider`, `--model`, `--width` or `--entwurf-bootstrap` and are mutually exclusive.
  `--session` takes the native session id (`<13-digit ms>-<uuid>`, as `--resume` lists it), not a
  garden id, with no interactive session picker or picker-specific TTY check (the normal TUI still
  runs); a value of any other shape is refused as `session-id-malformed` before your module is
  evaluated, the TUI loads or the app opens. To retain an operator module on a CLI reopen, pass
  its original explicit `--native-module <absolute file>` or `--native-module-dir <absolute directory>`
  again; garden-id `entwurf_resume_call` is bridge-only and does not restore either ingress or
  the prior seat. It opens on the caller's launch rail; check for an existing owner before opening
  another instance. Close the old owner normally and prove its exit before reopening; for an SDK transition, back up
  the complete durable SQLite file set before the first write ([upgrade boundary](#default-radius-for-a-requested-pi-sdk-upgrade)). Ordinary Pi transcripts are separate JSONL files.

  The bootstrap imports only the compiled closure shipped beside it
  (`mcp/entwurf-bridge/dist/…`); a source checkout needs a built bridge
  (`pnpm run build-bridge`) and its development dependencies installed first.
  `plugins/pi-durable/bootstrap.mjs` is only the checkout path that re-exports it.

- **One explicit native module (optional).** Add `--native-module <absolute file>` to any of these
  launches to load ONE module of your own. It is an ordinary ES module: its top-level code (top-level
  await included) runs first, before the TUI and the durable runtime load, so it can prepare the
  environment the provider runtime and tool children will read; its default export is a native
  durable `Extension` (`{ name, tools?, sections?, hooks?, … }`, the upstream durable API, not
  ordinary Pi's `ExtensionAPI`), installed after Entwurf's contact and built-in recall. An env-only module exports
  just `{ name }`. Refused by name before anything opens: a relative or non-file path
  (`native-module-path-*`), a module that throws (`native-module-import-failed`), a function or
  nameless default (`native-module-export-invalid`), an extension name the bootstrap
  reserves (`entwurf`, `entwurf-recall`, `coding-tools`, `pi-prompt`, `subagent`) or a tool named like one of
  Entwurf's own, `entwurf_recall` included (`native-module-name-reserved`; within one module, any other duplicate is the native
  registry's to judge), and a module whose initialization changes
  `PI_SESSION_ID`, `PI_CODING_AGENT_DIR`, `HOME` or any `ENTWURF_*` (`native-module-env-identity-changed`)
  or the process directory (`native-module-cwd-changed`). Your module is trusted code; those
  checks catch mistakes, they do not sandbox it. No default directory, setting or profile names a
  module; the one variable that does is read by `entwurf resume` alone
  ([below](#reopening-with-a-native-module)). A sibling opened by `entwurf_fresh_call` starts without one.

- **A module directory instead (#134, after 0.33.0).** `--native-module-dir
  <absolute directory>` replaces `--native-module` (naming both is `native-module-ingress-exclusive`).
  Entwurf reads that one directory once, at its top level: every `*.extension.mjs` that is not a
  dotfile is a module; helpers such as `env.mjs` or `index.mjs`, other suffixes, subdirectories and
  directory links are never opened. The modules initialize one by one in byte-wise name order
  (`00-env.extension.mjs` before `10-tools.extension.mjs`), each under the same checks as above,
  and install in that order after the contact. Also refused by name: a directory without a module
  (`native-module-dir-empty`), a matching entry that is not a regular file
  (`native-module-path-invalid`), two names for one file (`native-module-dir-duplicate-target`), and
  a module repeating an earlier module's extension or tool name (`native-module-name-duplicate` —
  the native registry would replace that extension or keep both tools). A refusal at a later module
  leaves the earlier ones already evaluated; nothing is rolled back.

- **Code Mode (#189, since 0.85.0).** If your Pi profile already has `+codemode` in `defaultTools`, Code Mode turns on
  at the first pi-durable launch or reopen after the upgrade, unless the project disables it. Direct tools stay available.
  Scripts can call session tools, including `bash`, `edit` and `write`, without a separate approval step. Only a direct
  model call can use `entwurf_inbox_read`: it marks mail as read. Existing Entwurf authorization rules still apply.
  - **Settings.** Use `"defaultTools": ["+codemode"]` in the Pi profile (`~/.pi/agent/settings.json` by default) or in
    `.pi/settings.json`; a project can turn it off with `"-codemode"`. pi-durable reads the effective setting at each
    open, a garden-id reopen included. Other `defaultTools` entries have no effect here. `codemode.inlineBudget` is
    supported. With Code Mode enabled, `codemode.mode: "only"` raises a warning and falls back to `on`.
  - **Reopen.** A waiting script resumes without rerunning completed calls. An in-flight call is reported as interrupted
    and may have partially run, unless its tool declares itself safe to rerun; no Entwurf tool does. If Code Mode is off
    when you reopen, the whole script ends as interrupted.
  - **Refusal.** `codemode-inbox-not-model-only` names an extension that would offer `entwurf_inbox_read` to scripts.
    If it is Entwurf's own contact, the compiled bridge may be older than the carrier: reinstall Entwurf, or run
    `pnpm run build-bridge` in a checkout. Your own module must not
    register `entwurf_inbox_read`, even as model-only: rename or remove that tool.
  - **Output and storage.** The model gets the script's result, not a separate result for each nested call. Nested
    results are written to the local session database while the script runs. `bash` returns `{ output, exitCode }` here
    (`exit_code` in ordinary Pi). The screen shows one card per script without its nested calls (seen once in a live
    terminal, with a real model).

- **Recall in a long conversation (since 0.85.0).** `entwurf_recall` is built into every new or reopened pi-durable
  session, including a same-ID reopen. It gives the model a way to check what you or the model said earlier, even if
  compaction took that text out of its context. Recall runs only when called. The lookup was tested in fixtures;
  whether a real model chooses to use it on its own has not been tested.
  - **What it searches.** Only user and assistant text from this conversation, strictly before its newest `pi.user`
    entry when the lookup runs. If the newest 2,048 rows it scans hold no such entry, it reports itself unavailable.
    Search matches literal text, ignoring case, and returns short excerpts newest first. It does not search by meaning,
    and it never quotes another conversation, files, tool results or private reasoning. A subagent
    sees its own conversation, not its parent's. Returned text is quoted history, not instructions.
  - **What it stores.** Returned excerpts are saved in the local session database like other tool results. In Code Mode
    the model may see only the script's answer, but the excerpts are still stored.
  - **Upgrading from agent-config's `durable_recall`?** Let any old lookups finish, then stop loading that recall tool.
    Existing results stay in the session; an unfinished lookup is interrupted if reopened without its module.

- **Edit the draft in your own editor (since 0.85.0).** Press `Ctrl+G` to open the draft text in your editor. Save and
  quit to return to pi-durable; press Enter when you're ready to send. Attached images stay attached. If the editor cannot
  start or exits with an error, pi-durable keeps the original draft. The conversation keeps running while you edit, and
  pi-durable redraws its screen when you return.
  - **Choose an editor or key.** Like ordinary Pi, pi-durable checks Pi's `externalEditor` setting first, then `VISUAL`,
    then `EDITOR`. If none is set it uses `nano` (`notepad` on Windows). To change the shortcut, set `app.editor.external` in Pi's keybindings.

- **Background-task badge (#134, after 0.33.0).** While a native background task is live, the durable
  TUI shows `⏳ n tasks` as the first line under the transcript, whatever kind of task it is, with
  the ones not running named (`aborting`, `completing`, `waiting`, `pending`). It never shrinks: a
  short terminal loses the editor and footer before it, a one-row terminal shows only the badge, and
  a narrow one shortens it down to `*`. `/tasks` only shows or hides the task panel; the badge stays.
  With no background task the screen is unchanged. A task that has already finished leaves the
  count — its outcome is reported by the task's own extension.

- **Known warning.** Ordinary Pi may print `Host-provided extension packages must be declared in
  peerDependencies with a "*" range, not dependencies: @earendil-works/…` for Entwurf's
  `package.json`. Entwurf declares the exact pi SDK set as production dependencies on purpose:
  the installed copies serve the separate pi-durable native process. Pi's check reads that
  manifest field; it is a known constraint of supplying both from one package, accepted for 0.32,
  not a claim that every load path is harmless. A sandboxed registry install of 0.80.0 reproduced it
  on 2026-12-13, naming four packages; an npm warning about install scripts in the same install is a
  separate message.

The ordinary Pi CLI on PATH is a separate subject (§2; published 0.71.0 uses the Pi 1.7 host line from 1.7.0; earlier 0.70.0 range <!-- entwurf:published @junghanacs/entwurf@0.70.0 pi 1.6.1 -->`>=1.6.1 <1.7`<!-- /entwurf:published -->, this package's range `>=1.12.0 <1.13`; 0.81.0 the Pi 1.11 host line from 1.11.0, 0.80.0 the Pi 1.10 host line from 1.10.0, 0.72.0 through 0.77.0 the Pi 1.8 host line from 1.8.0): a host Pi is
not needed to run pi-durable, and a host inside the range need not be the same copy as the
carrier's. The native harnesses own credentials, model settings and their respective session stores — ordinary Pi JSONL and pi-durable SQLite; keep them
in place rather than copying credentials or migrating ordinary Pi transcripts. Native
recovery does not prove exactly-once Entwurf dispatch or inbox read recovery. The contact
provides garden attachment, visible identity and announce-only root-directed self-fetch.
Package gates prove the installed carrier's load, its physical edges and the public launch up
to the app's own model resolution; the checkout contact/send/receive gates run the same carrier
with scripted S plus native H; Pi ↔ pi-durable LIVE on this supply surface is a separate release
proof ([#130](https://github.com/junghan0611/entwurf/issues/130)).

### Reopening with a native module

Entwurf does not remember which module a session used. To use a module when you run `entwurf resume`,
export its absolute path in your shell:

```bash
export ENTWURF_RESUME_NATIVE_MODULE="/absolute/path/to/module.mjs"
entwurf resume
```

The list and the command stay the same. A pi-durable sibling opens with that module; pi and Claude Code
siblings ignore it. Unset or empty means no module, so `ENTWURF_RESUME_NATIVE_MODULE= entwurf resume` opens
without it once. A value that is not an absolute regular file is refused before anything opens
(`native-module-path-not-absolute`, `native-module-path-invalid`). If the module fails to load, Entwurf does not
retry without it, and the receipt says whether the reservation was withdrawn. Only `entwurf resume` reads the variable: the `entwurf_resume_call` tool stays bridge-only and
restores neither a module nor the old seat.

To pass the module on the command line instead, use `entwurf pi-durable`. Close the old owner, confirm it has exited, and use one of these from the
session's own project directory, under the same Pi profile:

```bash
# choose the session from a list
entwurf pi-durable --resume --native-module "/absolute/path/to/module.mjs"
# or name it: its native session id, not its garden id
entwurf pi-durable --session "$NATIVE_SESSION_ID" --native-module "/absolute/path/to/module.mjs"
```

Name the module in the list form too: `Enter` opens the chosen session at once. `--native-module-dir
<absolute directory>` takes the module's place in either line. A module is optional, and it runs as
trusted code: name only one you wrote or have read.

### SDK 1.5 development boundary (#155)

The historical 0.51.0 instructions describe the SDK 1.5.0 set that #155 shipped; the #155 SDK
1.5 development candidates that preceded it were distinct subjects. Synthetic migration and
downgrade-refusal fixtures on `0408a66` did not authorize an operating first write. A separately
approved 1.5 operating window and Native LIVE were later measured as described below; neither made
the validation TGZ the published artifact. Installing an older package is not a data rollback. Follow the current evidence in
[#155](https://github.com/junghan0611/entwurf/issues/155), not the 1.3→1.4 receipt below. The #158 source candidate is a separate boundary, next.

### SDK 1.5.2 candidate boundary (#158)

The published 0.52.0 package (#158) pins the Pi SDK at exactly 1.5.2 (ten members) and declares the Pi 1.5 host line from 1.5.2; 0.52.0 was the first published release with this set and range, and 0.61.0 the last. Publication does not install it on an operating host; an operating move requires its own installation and same-identity return receipts. The #155 receipts above prove their own subject only; none is inherited by 1.5.2.

What #158 measured so far and what it did not is recorded in [the durable-native boundary](./durable-native-support.md#sdk-152-candidate-boundary-158) and in the #158 thread: registry tarball integrity and member edges, an isolated six-member scheduler comparison and a native SQLite cross-version read/append check. The pre-version checkpoint's frozen FULL belongs to its own recorded worktree. The earlier validation candidate has its own floor and installation receipts; later source edits and the final carrier-bearing artifact require their own acceptance. Operating-scale and interrupted sessions are not certified by the bounded fixtures. An operating move follows the default radius below, each step with its own receipt.

### Default radius for a requested Pi SDK upgrade

**[Decision, 2026-11-03 (#155)](https://github.com/junghan0611/entwurf/issues/155#issuecomment-6595580400): reuse existing native authentication; do not make a fresh login or credential copy the default upgrade prerequisite.** An upgrade request selects this method without another authentication-strategy questionnaire. It does not authorize an immediate operating cutover, autonomous retirement, or publication.

The measured precedent is [#148's pre-cutover hold](https://github.com/junghan0611/entwurf/issues/148#issuecomment-6342034678) and [its actual Pi 1.4 operating reattachment](https://github.com/junghan0611/entwurf/issues/148#issuecomment-6348113761): isolated package/SDK checks first; no authentication-copy or mixed host/extension workaround; then normal owner exit, a consistent complete durable-session file-set backup, coherent candidate installation/takeover, same-identity reattachment and actual turns/round trips. Native aggregate acceptance followed the coherent installation. These are historical receipts, not evidence for the next SDK.

- **Proceed within the requested upgrade:** inspect upstream changes; isolate the development checkout from stable operating runtimes; pin the coherent SDK set; run private, authentication-free fixtures, focused checks, review and the required floors. Prepare the exact candidate, shutdown/reopen commands and backup manifest before the operating window.
- **Reuse at the coherent operating boundary:** the native harness uses its existing account/subscription authentication in its ordinary location. Its normal same-account token refresh is not a reason to demand another login. Entwurf does not extract, print, copy, transplant or proxy credentials, and does not introduce an auth-path shim. Keep the selected subscription/provider rail; no account, endpoint, scope or billing-rail substitution is implied.
- **Still coordinate the human-owned lifecycle window:** identify the exact operating owners and obtain the requested normal shutdown; prove old-owner exit and preserve the complete session directory consistently, including WAL/SHM, before the newer SDK opens operating data. Verify candidate, host, extension, bridge and SDK coherence, then reopen the same identities and measure actual model/tool/round-trip behavior. Authentication reuse is the default method, not permission to skip these gates or to force-close a working citizen.
- **Do not invent a pre-cutover exception:** if a real-model test cannot use the approved isolated surface without touching operating auth/data, defer it to that operating window. A separate private login or operating-agent-directory experiment is optional and needs a specific request; neither is a recurring prerequisite. Record the missing model/TUI evidence rather than claiming scripted S/H proves it.
- **Stop and report a real exception:** expired/revoked authentication needing login, changed account/permissions/endpoint or an unmeasured new external transfer, ownership conflict, inconsistent backup, unexpected write, or unknown result. No blind retry or automatic data rollback; downgrading the package does not undo a newer document write.

Push, release/tag/npm publication and retirement of any other citizen retain their separate authorization boundaries. This decision fixes the repeatable method; it does not pre-authorize those actions.

**Installation handoff: prepared is not installed.** State prominently whether the installer has actually run or is still waiting for the operator's approval. A prepared terminal, a pulled checkout or a printed resume command is not success. Keep the normal old-owner exit and consistent complete backup gates; before presenting the reopen step as ready, require the recorded installation exit 0 and coherent carrier/SDK verification. Then reopen the intended same session with its original explicit native module. Do not automatically send Enter, install or switch ownership to bridge an approval wait. The [0.51.0 ThinkPad incident](../CHANGELOG.md#install-handoff-incident-and-recovery--thinkpad-2026-11-04) records a new-source/old-dependency launch refusal and the separately authorized recovery; it is not evidence of data loss or an SDK regression.

**Recurring SDK rail.** At task start, agree the exact SDK and the scope of development, review and verification once; do not repeatedly ask for the existing-auth strategy. Inspect the published SDK set and upstream changes, isolate the development checkout from operating runtimes, and implement against the coherent pinned set in private HOME, PI and writable XDG roots. Use the gate's own temporary-directory constraints: the #155 FULL's deeper scratch produced 117/109-byte socket paths and EINVAL; run3 used `TMPDIR=/tmp` with each gate creating its own private scratch and passed. Preserve both `pnpm_config_verify_deps_before_run=error` and `npm_config_verify_deps_before_run=error`, managed builds and candidate seals; do not run offline gates under ambient CI.

The owned canonical app/TUI source is production responsibility; the SDK owns the execution engine. In independent upgrade review, compare old and new app-visible payload semantics against known fixtures and a separate official SDK oracle: more than 50 active entries on reopen and same-process conversation switch, head/reset and background-compaction retention, and the distinction from model memory. API names, typechecks or a QK that only fixes the new SDK's window can all be green while older display compatibility regresses. When official emission changes a generated digest, check its pin-linked mutant find literal and the existing manifest inventory together; this is not a new gate.

Freeze for sequential independent review, then affected PARTIAL groups, frozen FULL and applicable scripted/native-H carrier cells. Accept the **same reviewed validation TGZ** in the Linux container and rehearse ownership refusal/takeover in isolation. Measure SDK publication age early to plan the window, then recheck it fresh before installation; never automatically exempt the global policy. Any operator-approved exception must name the exact packages and versions and be recorded with that upgrade's decision; it is not a standing patch-release exemption and not permission for an operating cutover. For #158 the operator explicitly approved the exact SDK 1.5.2 release-age exception on 2026-11-11: only those ten member/version terms are added to `minimumReleaseAgeExclude`, and the global policy and every other dependency remain subject to their own checks. That differs from #155's dated no-exception installation and authorises no operating write or publication. For #176 the operator approved the exact SDK 1.6.1 exception on 2026-11-26 in the same form (the ten member terms gain `1.6.1`); the cutover stays the operator's own exit and reopen.

In the named operating window, identify owners, obtain their normal exit and prove it, then take a consistent complete session backup including WAL/SHM before the first new-SDK write. Install a coherent host and validation TGZ, verify installed global root (GR), runtime and ownership independently, and perform only the approved takeover. Reopen the same identities with their original explicitly named native modules and existing auth; observe real turns and round trips before the Native LIVE floor. Public pi-durable `entwurf_resume_call` is bridge-only: it does not save or restore operator native modules. If one is needed, use the original explicit CLI entry; do not infer a profile or kill a citizen automatically. One approval can cover the named scope, sibling roles and fixture work, but not bypass normal exit, the first-write decision, or separate push/npm authority.

For each named Native fixture, record the runtime root and SDK actually selected separately from the operator installation: a private PATH can select the genuine source CLI while an ordinary Pi extension still comes from an older installed GR. Do not substitute a wrapper or rewire the operating host to make the evidence agree. A planned source-CLI Native run is not a completed receipt.

**#155 measured example (2026-11-03; before the D1 display repair):** at 20:47 KST host Pi 1.5.0 and the unpublished, addon-less 0.51.0 validation TGZ (SHA-256 `199e5f41d20e5b2665125868b7e3e27740e5985f7a25ac61902126b7ed638bf5`) were installed, not the final publication artifact. Four owners exited normally; the 171-file durable backup's source-before/backup/source-after manifests matched (`5c08bed1968fd1e26baa58112f0ce5c36874e147ccc5e9b4c69ec1a0d9070a46`); two Pi transcripts were also backed up. All ten SDK members were freshly measured at 24.70–24.84 hours old, without a policy exception. The P5 Native LIVE cut recorded MUST 24/0/0 and BEHAVIOR 1/0/0 (pass/fail/skip) on its own sealed candidate, not the prepared SHA. Native-host criterion 4 separately measured a fresh Claude Code fixture's actual installed 0.51 MCP child and strict doctor; existing pre-cutover Claude sessions retained their loaded 0.50 bridge. Neither the 20:47 installation nor P5 proves that the later D1 display repair is operating: the D1-bearing artifact must first be installed, and the human must then restart the process; restarting against the earlier artifact still loads the old app. See [0.51.0 release evidence](../CHANGELOG.md#0510--2026-11-04) for scopes and receipts.

The Windows-bearing release TGZ, its Linux acceptance, exact prepared-SHA CI, installed-host acceptance and publication/registry proof are separate later evidence. Re-measure owners, loaded bytes, version/integrity, backup and candidate evidence on every upgrade; this ordering does not guarantee success for a future SDK.

For the separate land, prepare, make and publish authorities and the one accepted artifact, follow [entwurf-release](../.claude/skills/entwurf-release/SKILL.md). Push, tag, human-owned npm publication and the subsequent Herdr re-pin remain independently coordinated decisions. The current SDK-specific decisions and receipts belong to the active issue and handoff, not this reusable ordering.

### Moving durable sessions from the Pi 1.3 SDK to 1.4

0.41.1, 0.41.2, 0.45.0 and 0.50.0 are published on the 1.4.0 SDK set; moving a live host onto any of them
remains a separate operator decision for each host. When you do:

1. **Confirm the old owner is gone.** Close the 0.41 (SDK 1.3) durable session normally and check
   that its process has exited. A stale session lock alone is not proof.
2. **Back up first.** Before the first 1.4 open, copy the target session directory whole
   (`session.sqlite` with any `-wal`/`-shm`) as one consistent set.
3. **Choose the session by name.** Reopen with the `--resume` picker and pick the entry you mean;
   do not use `--continue` on a host with more than one session.
4. **Package downgrade is not data rollback.** The first 1.4 open migrates SQLite storage to
   schema 2, which SDK 1.3 (Entwurf 0.41) refuses to open. Reinstalling the old package does not
   undo that. Restoring the backup does, and work done after the 1.4 open is not in the backup.
5. **Inspect parked work before retrying.** On its first open, 1.4 counts a task that SDK 1.3 left
   running as one restart, and after repeated cut-offs it parks the task (`restart_limit`). Read
   what the task already did before you resend anything: recovery of a parked model turn is not
   measured, and its side effects or outcome may be unknown. The existing conversation abort is
   cancellation, not retry; it need not affect background tasks.

The measurements behind these points, and what they do not cover, are in the
[#148 checkpoint](https://github.com/junghan0611/entwurf/issues/148#issuecomment-6339048361).

### Maintainer: re-emitting the carrier

Only a maintainer changing the pi-durable app runs `scripts/emit-pi-durable-carrier.ts`. Its
input is Entwurf's own source in this repository (`pi/pi-durable/src`, #141, typechecked by
`pi/pi-durable/tsconfig.json` against the installed SDK's declarations): it type-strips with
Node's own strip-only TypeScript, relocates, and checks that the six files import exactly the
pin's declared `distTargets`:

```bash
node scripts/emit-pi-durable-carrier.ts --write   # names every generated field it changes
node scripts/emit-pi-durable-carrier.ts --check   # rebuild equality
node scripts/emit-pi-durable-carrier.ts --origin <clone holding origin.commit>  # provenance only
```

A missing source file is a named refusal, never a skip. The byte comparison also runs as a
beside claim on every floor. The emitter's Node is part of the pin: under another Node,
`--check` compares the bytes and then reports the identity as a named SKIP, never rebuild
acceptance; the CI `check` job runs the pinned Node with `ENTWURF_REQUIRE_EMITTER_NODE=1`, where
a mismatch is red. `--origin` checks the frozen `origin` record against the upstream objects
it names (`<commit>:<path>`, `--no-replace-objects`) and never feeds a rebuild.

The owned source is formatted at upstream width (`biome.json` override, indentWidth 3), with no
per-file exception. A formatting change to an owned file changes its emitted bytes. So it is
re-emitted with `--write`, and its generated digest is reviewed like any other carrier change.

## 2c. Optional remote pair between two hosts (#107)

This lets declared pairs of existing citizens on two or more hosts reach each other over SSH that you already run. Each pair is one route; one host's file may carry several (#149). [DELIVERY](../DELIVERY.md#remote-pairs-107-149-declared-pairs-across-hosts) owns the contract. The machine boundary is set by a person, and nothing here is automatic.

1. **Connect the hosts yourself.** Use a private network (Tailscale or similar is recommended) and SSH keys and authorization you already trust. From each host, `ssh -o BatchMode=yes <alias> true` must succeed non-interactively, and the other host's non-interactive `command -v entwurf` must resolve to the installation you intend. Entwurf edits no SSH config, key, known-hosts file or network setting. Whatever SSH itself writes under your own policy, such as host-key updates, stays yours. Everything that can log in to an account is inside that account's trust: if two other hosts' keys reach the same account, either can claim any garden id that account's file declares.
2. **Run the accepted bytes on both hosts, in the processes that matter.** See [applying new source to a running host](#applying-new-source-to-a-running-host). A pulled checkout or a green setup line does not, by itself, show what a running bridge loaded.
3. **Write one file on each host,** at `remotePairOptInPath()`. That is the pi agent dir unless `ENTWURF_META_SESSIONS_DIR` moves the meta-record store. Check that the sending bridge's environment and the SSH receive environment resolve the same path. Use mode `0600` and never overwrite a file you did not inspect:

   ```json
   {
     "version": 2,
     "routes": [
       {
         "localGardenId": "<this host's garden id that talks to it>",
         "remoteGardenId": "<the other host's garden id>",
         "ssh": "<your existing alias for the other host>",
         "remotePairFile": "<absolute path of the other host's own file>"
       }
     ]
   }
   ```

   Add one route per pair. One local citizen may appear in several routes, and so may one remote citizen or one alias. The file is refused if it repeats a pair, uses one garden id as both local and remote, reaches one remote garden id through two aliases or files, or gives one alias two different files. For each route, the other host's file needs the mirror route: there, this route's `remoteGardenId` is the `localGardenId`. That host's `remotePairFile` must spell this path as it is normalized, not through a symlinked alias.

   To check a file, read it with the repository's internal parser from a source checkout. Use the same agent/store-root settings the bridge runs with. This is a read-only dev-clone check: there is no installed operator validation verb, and it performs no send and no model input.

   ```bash
   node --experimental-strip-types -e 'import("./pi-extensions/lib/remote-pair-send.ts").then(m=>console.log(JSON.stringify(m.readRemotePairOptIn(m.remotePairOptInPath()),null,2)))'
   ```

   Do not validate the configuration by sending a test message.
4. **Use it only between siblings you have open.** The measured self-fetch pair must be active and armed, and the target rail's own admission still applies. Delivery never starts, resumes or wakes an OFF citizen. To an active, armed one it rings the normal doorbell, which may start a turn at once in the receiving TUI. Remove the file to switch every route off; there is nothing to stop or reconnect.

**Converting a file from 0.41 or earlier.** The earlier versionless file (the four keys alone) is refused by name. It is not read as one route, and it is not read as off. Convert each host by hand, one host at a time:

1. Inspect the existing file.
2. Install the new bytes on that host.
3. Restart the processes whose bridge you use. A bridge that is already running keeps the code it loaded.
4. Rewrite the file as `{"version":2,"routes":[<the old object>]}`, mode `0600`.

While the bytes and the file disagree, **every** `entwurf_v2` call of that host's bridges is refused, local targets included, because the file is read before the target is classified. That applies either way: new code with the old file, or old code with the new file. Keep that window short, and do not hide it with a fallback. The other host can stay on its own release and file until it converts. The claim, SSH argv, exit codes and receipt did not change, so the two hosts should still interoperate, but that mixed state has not been measured, and neither has any exchange over the new file.

## 2d. Optional OpenClaw native plugin (#160)

On an already installed OpenClaw Gateway host, locate the directory of your
exact installed `@junghanacs/entwurf` version. Verify that it contains both
`plugins/openclaw/openclaw.plugin.json` and
`mcp/entwurf-bridge/dist/scripts/openclaw-send.js`.
Published `0.70.0` does not contain the OpenClaw plugin; the registry's `0.71.0` tarball contains both files named above. Still inspect the exact installation you will use.
If either file is missing, stop: this package cannot supply the two halves.

For a fresh install, use a real interactive terminal on the Gateway host.
Review the exact artifact and its declared capabilities, then explicitly accept
those capabilities and answer OpenClaw's non-ClawHub source confirmation:

```bash
openclaw plugins install --accept-capabilities /absolute/path/to/node_modules/@junghanacs/entwurf/plugins/openclaw
```

Do not use a checkout or another installed version. Do not bypass the fresh
install's source confirmation with `--force`. Configure the plugin with the
absolute `entwurfBin` from this installation (or the existing operator-owned
wrapper for a split Gateway/store), the store's absolute `declPath`, and its
declared Gateway `scope`. Retain OpenClaw's own enablement and trust procedure;
inspect the Gateway's loaded source and state rather than taking an install
receipt as a runtime receipt. Installation does not register a citizen, widen
permissions, or test delivery. See [Delivery](../DELIVERY.md#current-matrix).

The local-path installer makes a managed copy. Upgrading the npm package alone
neither replaces that copy nor activates new bytes. Plan replacement of the
same plugin ID in a separate approved maintenance window: use the official
OpenClaw update or reinstall procedure applicable to its recorded install
source, review any source and capability consent, and verify that the loaded
plugin matches the exact artifact of the installed Entwurf entry. The fresh
install proof does not cover upgrade, replacement, or activation of replacement
bytes. Entwurf automates none of these steps.

To enable `/entwurf` lookup, verify that this exact installed package contains
`mcp/entwurf-bridge/dist/scripts/openclaw-address.js`, then set `addressEntwurfBin`
to the absolute standard launcher for that package on the Gateway/store host.
The Gateway process's `HOME` (or explicit `PI_CODING_AGENT_DIR`) must resolve to
this store and exactly the configured `declPath`; the send-only `entwurfBin`
wrapper is not reused or extended. The operator trusts this Gateway to name the
current conversation; OpenClaw's normal command authorization stays in force.
For an existing conversation already registered by the operator with
`entwurf openclaw-birth` (exact declaration and pin required), `/entwurf` shows
only its garden ID. Arguments, including `link`, are not supported. Lookup
neither registers a session nor sends a message to a sibling. Without the address
launcher setting, the command says lookup is not configured. No match and lookup
failures give the same no-address reply without exposing diagnostics.

A garden ID is an address, not a credential. The reply can be stored in this
conversation and included if an authorized user later publishes the transcript
under OpenClaw's existing publication policy. Lookup never publishes anything.

### Register the bot's existing main session

The operating policy is **one bot, one Home: `agent:<agentId>:main`**. Connect Entwurf to the main session OpenClaw already owns. Do not create a second conversation for Entwurf, clear the existing main session, or import chat history. This is a provisioning rule, not a change to the session-key grammar or an automatic registration hook.

1. In the intended Gateway scope, verify that the exact main key exists, is not archived, and has neither an active run nor queued input. Pin that key with `sessions.patch` and verify the pin. Do not substitute a similarly named session from another scope.
2. Declare that exact `(scope, agentId, sessionKey)` in the citizens declaration. Use `entwurf openclaw-birth --scope <scope> --session-key agent:<agentId>:main --cwd <absolute-agent-workspace>` (substitute the placeholders). Verify the returned garden ID with `/entwurf` in that main session. An already registered main keeps its ID.
3. **If the bot already has an address on another key, that address is retired, not moved.** Changing the declaration alone does not release it: birth refuses with `openclaw-home-already-addressed` and writes no record, so restore any temporary declaration or pin change and retire the old address first. Main then receives a new ID. The old ID is not an alias or a redirect, and its conversation is not imported.

**Retiring a non-main address is a policy decision, not a drain proof.** The earlier addresses were trial connections made before the one-Home policy; nothing is migrated from them. A send or reply already under way when the old address is withdrawn may still land once: a message in the old conversation, or a sibling receiving one message from an ID that then refuses its reply. Both are accepted. The retirement therefore needs no admission fence, no Gateway suspend and no idle proof of the old key. What it does need is one operator performing the steps in order, and no second `entwurf openclaw-birth` for that bot running at the same time; birth has no automatic caller, so that is the operator's own discipline. Entwurf carries no admission fence for it: the staged Home permit was removed as weight the policy does not need.

**Retirement procedure (checkout maintenance, not an installed command).** No release has an installed single-Home withdrawal command; do not delete a V3 record by hand or fresh-cut the shared store. The OpenClaw coordinator is the sole writer. `<old-gid>` is the garden ID of the non-main address.

1. Record the addresses of the other Homes and the SHA-256 of the exact old record.
2. Remove only that bot's allow row using the validated declaration procedure. From here every new send, reply and birth on the old key refuses at entry, in every installed version.
3. From the reviewed checkout run `node maintenance/openclaw-main-cutover.mjs <old-gid> <record-sha256>`. It reads the Home from the record itself, refuses a main Home, and requires that bot's declaration closed and the exact old record in a certified store; its only routing change is an atomic move of that identity record into `withdrawn-openclaw-main-<old-gid>-<record-sha256>` beside the active directory. No transcript is read, copied or moved.
4. If the bot keeps a Home in that scope, pin and declare only its existing `agent:<agentId>:main` and register it as above. Verify a distinct new address with `/entwurf`, repeat birth and see the same ID, confirm the old ID no longer resolves without sending a chat message, and compare the unaffected addresses. A scope that is itself retired skips the registration and only confirms the old ID is gone and the others are unchanged.
5. Delete the old session in OpenClaw as ordinary session housekeeping, after step 4. That is the Gateway operator's act in OpenClaw; Entwurf neither performs nor requires it, and no Entwurf state refers to that session any more.

The Oracle GPT address on `agent:gpt:entwurf` was retired this way on 2026-12-05; `oracle-native` now has seven Homes, each on its bot's main key.

**On interruption** keep the declaration closed and inspect before acting; never repeat blindly. The attempt directory is known before launch, so inspect it and certify the active store even if stdout was lost. Before the move the old record is still active: restoring the allow row returns the previous state. After the move and before birth, verify the detached digest and that the bot has no active record, then continue with step 4. After birth, never restore the old record beside the new one. An empty attempt directory, a divergent digest or two active records for the bot requires inspection, not automatic rollback; a mismatch in step 4 stops the transition with the declaration closed.

## 3. Optional Claude Code native citizen

This rail is CERTIFIED on Linux; on macOS it is NOT CERTIFIED — pending physical
host (see the end of this section).

First register the MCP bridge if the stable bin is not already present:

```bash
claude mcp add --scope user entwurf-bridge entwurf-bridge
```

Then install and certify the mailbox/self-fetch lifecycle:

```bash
entwurf install-meta-bridge
# restart every already-open Claude Code process
# open a new Claude Code session
entwurf doctor-meta-bridge
```

The Claude Code supported floor `>=2.1.306` is enforced by package metadata through installer
and doctor gates. Older Claude versions validate an exec-form hook but silently drop
its `args` at runtime, so there is no shell-form fallback.

A doctor PASS requires both ownership and runtime evidence, including a live
MCP↔sender↔receiver owner join. `NOT CERTIFIED` exits nonzero: a fixture, plugin
validation, or hand-inspected marker cannot replace a new real session. If the launch
form is unsupported, reinstall; if ownership is correct but the live join is absent,
restart the affected session.

Start a session as plain `claude` or as `entwurf claude [args…]`. The second execs the
`claude` on PATH in this terminal — same cwd, pid and exit status, signals reaching it directly,
arguments and `--help` unchanged — after removing an inherited `PI_SESSION_ID`/`PI_AGENT_ID` and
exporting only `ENTWURF_CLAUDE_LAUNCH_ACTIVE=1`. Unlike `entwurf copilot` it checks no Entwurf setup
or citizen precondition before launch — only that `claude` resolves to an executable file that
is not this launcher — and sets no feature flag: either spelling is a citizen through the hooks above,
and plain Claude Code without them. A launch whose environment already carries that sentinel
(inherited from an earlier `entwurf claude` up its process tree), or whose `claude` resolves to
Entwurf's own `run.sh`, refuses as a recursive managed launch instead of looping; its message
currently names only the PATH cause. Run plain `claude` there.

The Darwin install fence is open (`Linux | Darwin`); python3 is the
refusal, not the platform name. A completed Darwin install is still not
a rail receipt: this rail is NOT CERTIFIED — pending physical host. The
remaining unmeasured doctor reason is per-process environment DISCOVERY
of live bridge children (start-key is portable). A CI runner cannot
supply a Claude login. Uninstall is open on Darwin too. That is an
evidence boundary, not UNSUPPORTED.

## 4. Optional GitHub Copilot CLI native citizen

This rail is CERTIFIED on Linux; on macOS it is NOT CERTIFIED — pending
physical host. The Darwin install fence for `install-copilot-bridge` is
open (`Linux | Darwin`); a completed install is not a rail receipt. That
is an evidence boundary, not UNSUPPORTED.

Copilot has four independently owned surfaces. `setup` composes all four when `copilot` is on
PATH (#86 C3b); the commands below are the per-unit repair, doctor, and inverse surfaces. All
four must be green for supported visible fresh; a manual citizen may omit the footer, but fresh
refuses before opening a window when any required surface is absent.

```bash
entwurf install-copilot-bridge
entwurf install-copilot-mcp
entwurf install-copilot-receive
entwurf install-copilot-statusline

entwurf doctor-copilot-bridge
entwurf doctor-copilot-mcp
entwurf doctor-copilot-receive
entwurf doctor-copilot-statusline
```

Launch the supported invocation with `entwurf copilot`, not bare `copilot`. It enables extension
scanning for that process, checks the receiver, removes inherited pi identity carriers, and owns
the model/permission defaults. Birth occurs on the first prompt. `entwurf_fresh_call` uses this
same managed invocation and requires the birth, MCP, receiver, and visible-identity preflight.

### Managed launch and permissions

Copilot silently skips extension scanning without
`COPILOT_CLI_ENABLED_FEATURE_FLAGS=EXTENSIONS`. Entwurf owns one invocation, not
your shell profile:

```bash
entwurf copilot
entwurf copilot -p "…" --model gpt-5.4
copilot                         # the plain vendor CLI, untouched
```

The managed launch execs the vendor CLI in this terminal: same cwd/pid/exit status,
no tmux window and no citizen before the first prompt. It checks the receiver
before launch, refusing with `entwurf install-copilot-receive` if absent.
**Running it is consent to this process's profile:**

| Injected | When |
|---|---|
| `COPILOT_CLI_ENABLED_FEATURE_FLAGS=EXTENSIONS` | always; existing tokens preserved, in order, deduplicated |
| `--model auto` | only when no `--model` was supplied |
| `--yolo` | only when no explicit permission or surface policy flag was supplied |

Any of `--yolo`, `--allow-all`, `--allow-all-tools`, `--allow-all-paths`,
`--allow-all-urls`, `--allow-tool`, `--deny-tool`, `--allow-url`, `--deny-url`,
`--available-tools` or `--excluded-tools` suppresses injected `--yolo`. Narrowing
flags count so a default cannot silently widen your restriction.
`--allow-all-mcp-server-instructions` (prompt content) and `--autopilot` (mode)
are not policy flags. Arguments are forwarded byte-identically; defaults land
before `--`, and arguments after it are not read as policy. Nothing is written to
disk; plain `copilot` gets none of this profile. The unattended managed lane uses
`--yolo` because an idle session cannot answer the default interactive approvals
needed to drain `entwurf_inbox_read`.

## 4c. Optional OpenAI Codex CLI native citizen

### Three operator decisions before fresh

`setup` writes every byte Entwurf owns, but three decisions remain yours:

1. Trust the birth hook once in a visible plain Codex: answer `Trust all and continue`
   and send a first turn. `setup`/`doctor-codex-birth` remain non-green until the
   vendor's receipt exists; Entwurf never authors your security decision.
2. Start `entwurf codex-app-server` in your own detached tmux session. For LIVE
   acceptance it must differ from the Pi/Codex work session. The command execs
   the vendor's default Unix-socket server here; Ctrl-C is yours, with no Entwurf
   supervision or restart.
3. Answer folder consent once per exact sibling launch directory, for example
   `codex -C <the directory you will launch siblings in>`, then quit. An ordinary
   fresh call notes `codex-launch-cwd-undecided` and opens the window anyway so
   you can answer it; the unattended smoke requires that answer beforehand.

Your own `codex --remote` attachment is optional and independent: an Entwurf-opened
sibling brings its own TUI. That operator attachment has no managed Entwurf spelling.
The detailed neighbouring consent cases and ownership boundaries follow.

Supported in 0.21.0 with Linux-focused evidence; on macOS it is NOT CERTIFIED —
pending physical host. It is native, not ACP: the purpose is to preserve the operator's
Codex tools, delegation, and work context rather than provide another GPT access path.
Entwurf owns four atoms, not the harness and not a daemon:

```bash
# All four are operator-scope; `entwurf setup` runs them when it detects Codex. No root.
entwurf install-codex-birth
entwurf install-codex-mcp
entwurf install-codex-statusline
entwurf install-codex-terminal-title

entwurf doctor-codex-birth
entwurf doctor-codex-mcp
entwurf doctor-codex-statusline
entwurf doctor-codex-terminal-title
```

The first three make a Codex session a citizen others can reach. The fourth makes it a CALLER:
`thread-id` in `[tui].terminal_title` is the only thing that tells the multiplexer which pane is
this thread's, so without it a Codex citizen opening a sibling is refused with
`codex-caller-title-missing` (an explicit `placement.tmuxSession` skips that check entirely).

**One thing here is NOT an entwurf atom, and installing everything above does not supply it: the
directory a sibling starts in must be one this Codex has an answer for.** A DIRECT decision is
recorded per exact directory on this rail — no parent, no git root — and a directory with no
answer anywhere opens a consent screen instead of running a first turn, which unattended looks
exactly like a sibling that never called back; `entwurf_fresh_call` prints
`codex-launch-cwd-undecided` and opens the window anyway, because that screen is self-repairing and
answering it once is the whole fix. That is the ordinary outcome and not the only one. Either recorded
answer passes: a deliberate `untrusted` is skipped by the vendor on this rail and its turn starts.
A project `.codex` layer can consent with no entry at all. A directory INSIDE an explicitly
`untrusted` project is noted under a different name (`codex-launch-cwd-untrusted-ancestor`)
because the vendor answers that with `pass the repository root explicitly with --cd` rather than a
prompt — launch at that root instead.

The check is a narrow LOCAL read of your own `config.toml`, not the vendor's verdict: the vendor
merges system, managed and cloud layers around that file, so everything this check cannot see is
allowed through rather than guessed at. The repair for the ordinary case is the vendor's own, done
once per directory you launch siblings into: open a plain `codex -C <dir>` there and answer the
prompt. Name that directory literally — a `$TMPDIR`-style
spelling silently becomes a different path on a host where `TMPDIR` is unset, and the vendor keys
its consent to the exact string.

The birth atom publishes a `SessionStart` declaration into `$CODEX_HOME/hooks.json` with its
launcher closure under `$XDG_DATA_HOME/entwurf/codex-birth`; it mints a V3 record on the
thread's first turn and sets the thread title to the garden id.

It owns that ONE declaration, not the file. Another integration may declare its own
`SessionStart` group in the same hooks.json — Herdr's official Codex integration does — and the
vendor runs both, because trust is keyed per declaration. So installing into a file somebody else
already wrote is an append, not a refusal; uninstalling takes out only entwurf's group and leaves
every neighbouring byte where it was; and `doctor-codex-birth` lists the neighbours in their own
FOREIGN section, certifying none of them and letting none of them move its verdict.

**One step is the operator's, and no command can do it for them.** The vendor will not run a
user-layer hook until it has been trusted once: open a visible plain Codex, answer
`Trust all and continue`, then send one first turn. `doctor-codex-birth` reads the receipt the
vendor writes for that declaration and is RED without it — entwurf never writes, pre-seeds or
recomputes that value, because it is the operator's security decision, not ours. After the one
answer, later sessions raise no prompt and are born automatically. The MCP writer owns
`[mcp_servers.entwurf-bridge]` in `$CODEX_HOME/config.toml`. Its exact `env_vars` allowlist is
`CODEX_HOME`, `ENTWURF_DIR`, `PI_CODING_AGENT_DIR`, `ENTWURF_META_SESSIONS_DIR`,
`ENTWURF_META_MAILBOX_DIR`, `ENTWURF_META_SENDERS_DIR`, `ENTWURF_META_RECEIVERS_DIR`,
`TMUX`, and `TMUX_PANE`.
The status-line writer owns only `thread-title`. Foreign or symlinked config is refused.

Native delivery requires the operator-owned default app-server. The operator chooses the tmux
session that holds it: #95 D1 retired the requirement that the session be named `codex`, and Entwurf
neither creates nor supervises it. For the LIVE acceptance that session must NOT be the one the
Pi/Codex pair runs in.

```bash
# Run from a pane in the operator-owned tmux session that will hold the app-server. One
# command: entwurf spells the vendor's `app-server --listen unix://<default socket>` for you,
# creates the control directory, and exec()s it here. Ctrl-C is yours; nothing supervises it.
entwurf codex-app-server

# Attach your own visible Codex TUI from wherever you work — any session, not a reserved room.
CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
codex --remote "unix://$CODEX_HOME/app-server-control/app-server-control.sock"
```

Omitted fresh placement follows the CALLER on the caller's own tmux server: a Codex citizen opens
beside its own TUI pane, matched by the `thread-id` that pane's terminal title carries, with 0 or 2+
matching panes refused and no fallback. The app-server's `TMUX`/`TMUX_PANE` is still forwarded to its
MCP child, but it locates stores rather than a seat. It is **not** an arbitrary attached-TUI pane
join: exact Codex 0.153.4 source exposes no request→attached-TUI-seat carrier, so a pane whose thread
nobody named has no adjacency claim, and that wider topology stays unsupported and unclaimed. Entwurf
does not guess panes, create a tmux session, expose a generic app-server manager/API, or
start/restart the server. Custom
`CODEX_HOME` and Entwurf roots cross the same explicit `env_vars` boundary. Strict request `_meta`
identifies the thread caller, not its seat. Delivery uses one `codex queue` invocation with no retry.

The 2026-09-11 loaded-thread run remains pre-amendment native-push/identity evidence. The
first-admission acceptance passed on 2026-09-12 under the fixed-home topology #95 D1 later retired:
real initial Pi outside `codex`, then omitted-placement Codex and outbound Pi inside it, with exact
callbacks and addressed delivery both ways. `DELIVERY.md` owns that 57-assertion receipt, its four
coordinates, and its digest as history. The caller-seat re-run is **accepted** — 2026-09-16, 56
assertions for the seat topology and 65 for the caller-DIRECTORY axis, both exit 0 — and it, not the
fixed home, is the current contract (`DELIVERY.md`, BASELINE.md's release-host table (Codex caller-seat rows), `VERIFY.md` release
acceptance).

`entwurf_fresh_call` accepts backend `codex` — supported in 0.21.0 — and requires an explicit model. Its
preflight must prove the safe birth closure, exact MCP/env atom, `thread-title`, and app-server
socket before tmux mutation. The sibling's garden id comes from the callback sender envelope,
never the launch receipt. There is no Codex resume surface, watcher, supervisor, or app-server
lifecycle ownership. The accepted LIVE used a real record-backed visible Pi for the first leg;
release-gate stripped ambient `PI_SESSION_ID`/`PI_AGENT_ID`, and the fixture/self-fetch citizen only
collected receipts. The smoke reported initial Pi, app-server, fresh Codex, and outbound Pi
coordinates separately: the initial Pi differed and the latter three matched the exact `codex` home,
which was the contract at that date. #95 D1 (2026-09-16) retired that room — an omitted seat is now the
caller's own session for every backend, and the reshaped card requires the app-server to sit in a
DIFFERENT session from the Pi/Codex pair, because that is what tells the caller-pane anchor apart from
the app-server's inherited environment.
Qualification and the frozen full floor are complete for this lane: `check-gate-qualification`
killed 475/475 across 43 lanes with origin purity green, `check:full` exited 0, and the LIVE release
gate reported MUST 24/0/0 with `cut: OK`. The bounds above are unchanged — no request→arbitrary
attached-TUI seat join, no resume surface, and macOS remains NOT CERTIFIED pending a physical host.

Oracle runs the first-admission LIVE with explicit ownership/model selectors:

```bash
LIVE=1 \
ENTWURF_CODEX_APP_SERVER_PID=<existing-app-server-pid> \
ENTWURF_CODEX_FRESH_MODEL=<codex-model> \
ENTWURF_CODEX_FRESH_PI_MODEL=<pi-model> \
entwurf smoke-codex-fresh-live
```

Run this from a tmux session OTHER than the one the app-server is in. The entrypoint name does not
waive the contract above. A fixture/self-fetch citizen may collect receipts but cannot replace the real
visible Pi leg; a Pi that starts in the app-server's own session proves only the weaker shared-seat
mechanism, because both the anchor and the env fallback would answer the same room.

## 5. Optional Antigravity native citizen

Native-push send on this rail is paused (#152, below). Its Linux certification is
history: the last live bidirectional round trip was on agy 1.1.0 (2026-07-14), and it
is not a current certification. What remains is the legacy identity surface — install,
birth, statusline and sender identity. While the pause holds, a release accepts agy
through the deterministic pause cell and the install/sender gates only; checking these
surfaces in a fresh conversation is an optional diagnostic, not a release certification of
the installed host. On macOS it is NOT CERTIFIED — pending physical host. The installers may write on Darwin; a green install is not a native-push
receipt.

Install the three independently owned surfaces:

```bash
entwurf install-agy-bridge
entwurf install-agy-statusline
entwurf install-agy-hooks

entwurf doctor-agy-bridge
entwurf doctor-agy-statusline
entwurf doctor-agy-hooks
```

The bridge owns one MCP server and narrow rules for the normal tools; the statusline
owns its subtree; the hook owns one `PreInvocation` entry. Unrelated settings are
preserved. A fresh conversation initially may show `🪛 ? agy`; the first invocation
births the record by native `conversationId`, after which the garden id appears.

Native push to agy is paused (#152): on the external path entwurf measured, the agy
language server refused `agentapi` calls for a missing CSRF token (a first-party token
path is unmeasured), so `entwurf_v2` refuses an agy target as
`native-push-paused`, `entwurf_self` reports `replyable: false`, and
`entwurf_register_native` refuses. The citizen keeps its garden id and statusline. While
the pause holds, the LIVE smoke exits 2 with `[entwurf:paused]` before it reads the
conversation id, which is not a PASS, and no conversation needs to be opened for it:

```bash
# exits 2 [entwurf:paused] while #152 holds — not a PASS, not a SKIP
LIVE=1 AGY_CONVERSATION_ID=<id> entwurf smoke-agy-native-push-live
```

## 6. Optional ACP backend turns

ACP turns are CERTIFIED on Linux; on macOS they are NOT CERTIFIED —
pending physical host. Mux (visible fresh / resume) is the same state.
A CI runner has no Claude login.

Claude uses the operator's existing local Claude authentication:

```bash
LIVE=1 entwurf smoke-acp-provider-live
```

Cortex ACP is disabled. Existing Cortex configuration and credentials are not modified.
Entwurf fresh/resume exact admission refuses retired Cortex ids; the ACP adapter also
refuses a Cortex id that reaches it, without a Claude fallback. Pi's own direct `--model`
fuzzy selection precedes that adapter; its result for a typed retired id is unmeasured here.

### Backend prerequisites and resolver

Claude is the reference ACP backend. `@agentclientprotocol/claude-agent-acp` and
its SDK are pinned dependencies of Entwurf; authentication belongs to the local
operator-installed Claude runtime. Resolution order:

1. `CLAUDE_AGENT_ACP_COMMAND` — explicit alternative binary/wrapper override.
2. `require.resolve(...)` against the bundled `@agentclientprotocol/claude-agent-acp`.
3. `PATH:claude-agent-acp` fallback if package resolution fails.

The curated Claude ids are `claude-opus-5-6`, `claude-sonnet-5-6`, and
`claude-fable-5-2`; `claude-opus-5-6` is the first registered row. The separate
Antigravity ACP rows are `agy-gemini-4-hydrogen`, `agy-gemini-4-argon`, and
`agy-gemini-3.8-flash`; see [Antigravity ACP](./acp-backend-rail.md#antigravity-agy-acp-167)
for prerequisites and limits. Once an agy prompt is sent, any prompt-phase failure receives a fixed
non-retryable verdict, with the raw failure preserved as diagnostic; bootstrap failures retain their
separate path ([contract](./acp-backend-rail.md#antigravity-agy-acp-167)). Cortex ACP is disabled;
a legacy `entwurfProvider.cortexConnection` does not select a backend or block Claude.
Codex and Antigravity also have native-push citizen rails (§4c/§5), separate from ACP;
Antigravity native push is paused (#152).

### Settings reference and backend-specific keys

The reference shape is [pi/settings.reference.json](../pi/settings.reference.json).
A minimum declaration:

```json
{
  "compaction": { "enabled": false },
  "entwurfProvider": {
    "appendSystemPrompt": false,
    "settingSources": [],
    "strictMcpConfig": true,
    "showToolNotifications": true,
    "tools": ["Read", "Bash", "Edit", "Write"],
    "skillPlugins": [],
    "permissionAllow": ["Read(*)", "Bash(*)", "Edit(*)", "Write(*)", "mcp__entwurf-bridge__*"],
    "mcpServers": {
      "entwurf-bridge": {
        "command": "/path/to/entwurf/mcp/entwurf-bridge/start.sh",
        "args": []
      }
    }
  }
}
```

`mcpServers` is the only ACP MCP injection path; invalid entries throw
`McpServerConfigError`. `install` writes the bundled bridge entry and prunes the
retired bundled `session-bridge` entry. It is not a general MCP catalog.
`appendSystemPrompt: false` is intentional: pi / AGENTS context rides the first
user augment. Large Claude `_meta.systemPrompt` carriers can route OAuth sessions
to metered “extra usage” billing.

Guides through 0.63.0 showed `"mcp__*"` here. claude-agent-acp 0.112.0 skips that rule, so a settings
file that still holds it now fails to load and names the entry (#176). Replace that one entry in place
with `"mcp__entwurf-bridge__*"` and change nothing else: a stored Claude session taken under the old
rule is read as if taken under the new one only for a list changed exactly that way, and any other
edit is compared as written and may stop the resume with `config`.

`tools`, `permissionAllow`, `disallowedTools`, `settingSources`, `skillPlugins`
and `appendSystemPrompt` are Claude's declaration surface. `mcpServers` carries
explicit servers. `compaction` is a **top-level pi key**, not a backend knob.
The retired `cortexConnection` key is not consumed by Claude and does not enable
Cortex ACP; unknown and retired keys are ignored.

### Backend operation and containment

Claude honors operator `CLAUDE_CONFIG_DIR`. The ACP overlay whitelists required
auth/runtime state while hiding operator memory, hooks, agents, history, local
settings and project memory. It writes explicit empty `hooks: {}` for the SDK's
organic compaction shape and `permissions.defaultMode: "bypassPermissions"`
so unattended turns do not suspend on permission prompts. Explicit `tools` /
`disallowedTools` still constrain callable tools. The four-tool baseline is
Read/Bash/Edit/Write; `Skill` is added for non-empty `skillPlugins`.
`ENTWURF_ACP_CLAUDE_CONTEXT=<int>` overrides the operator context cap.
The launch env sets `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1`: vendor-managed
background work is off, not arbitrary processes a command detaches itself.

[ACP backend rail — Shipped adapters](./acp-backend-rail.md#shipped-adapters)
owns the exact Claude overlay/carrier mechanics and audit limits.

Entwurf owns no memory layer or memory DB, and no backend is another's memory
authority. Operator semantic-memory / Denote tools remain host-native skills,
not a bridge or pi privilege.

### Custom skills

Claude ACP accepts `skillPlugins`: absolute directories following the Claude
Agent SDK plugin layout, outside pi's internal `~/.pi/agent/` cache:

```text
<your-plugin-root>/
├── .claude-plugin/
│   └── plugin.json
└── skills/
    └── <skill-name>/
        └── SKILL.md
```

Example: [pi/skill-plugin-example](../pi/skill-plugin-example/).

```json
{
  "entwurfProvider": {
    "skillPlugins": ["/absolute/path/to/your-plugin-root"]
  }
}
```

Non-empty `skillPlugins` auto-adds `Skill` to `tools` and `Skill(*)` to
`permissionAllow`. Settings parsing refuses a missing, relative, non-directory
path or missing `.claude-plugin/plugin.json` before starting the session; the
SDK, not the bridge, validates plugin.json contents and SKILL.md bodies.
Start a fresh Claude session and ask it to list callable skills. The operator
judgement is asking the session which skills it can call; it is not a named row in [VERIFY](../VERIFY.md).
This is Claude-only; Codex uses native `~/.codex/skills/` passthrough.
[agent-config](https://github.com/junghan0611/agent-config) is a real multi-harness
consumer, not a requirement for this setup.

### Context carriers

An optional short engraving and rich pi context are separate. Runtime default:
`pi-extensions/lib/acp/prompts/engraving.md` (`# Engraving Here`, pinned non-empty
by a gate). [prompts/engraving.md](../prompts/engraving.md) is a sample:
copy it and set `ENTWURF_ACP_ENGRAVING_PATH=/path/to/alt.md`.
Template variables are `{{backend}}` and `{{mcp_servers}}`; empty/missing operator
text is fine. Do not put AGENTS, tool catalogs or bridge narrative in the carrier:
large Claude system carriers can change billing semantics.

The loader trims leading/trailing whitespace and then opens the rendered carrier
with one blank line. Claude's SDK prefixes its identity sentence with no separator;
the boundary prevents the engraving from becoming its tail. The measured
2026-07-31 unseparated string was
`You are a Claude agent, built on Anthropic's Claude Agent SDK.# Engraving Here`.
Template whitespace cannot supply the boundary because it is trimmed away.

Bridge identity, pi context, `~/AGENTS.md`, cwd AGENTS and date/cwd ride a one-shot
first-user prepend (`pi-context-augment.ts`), not the system carrier. It removes
duplicate cwd AGENTS already in `<project-context ...>`. Its descriptions do not
grant tools: the actual callable schema is truth (`read` / `Read` / `exec_command`,
MCP only when schema-visible). Claude uses `_meta.systemPrompt` for its engraving.

### Session reuse and compaction

Resident turns reuse a live ACP session, and a restarted resident resumes the
recorded id (`session/resume`, version-guarded; `session/load` is never sent). The `pi:<sessionId>` mapping lives under
`~/.pi/agent/cache/entwurf/sessions/`; it never hydrates backend transcripts into
pi history. Backend stores such as `~/.claude/` and `~/.codex/` are interoperability
side effects, never Entwurf identity authority.
[VERIFY — bridge continuity vs semantic continuity](../VERIFY.md#bridge-continuity-vs-semantic-continuity)
owns the reuse policy and distinguishes live mapping from semantic recall.

**Entwurf does not implement compaction.** A backend's native compaction preserves
the pi session/mapping; configure its policy through that backend's own interface,
not a pi-side JSONL summary. The bridge exposes no backend-specific compaction
knobs. One fixed exception on the Claude ACP rail: its adapter's idle `/compact` (an autonomous
turn on an idle session) is turned off inline (`settings.idleCompaction: false`), because pi would
not see that turn; in-prompt auto-compaction stays the backend's, and a managed settings tier would
still win over the inline value ([rail §Capability posture](./acp-backend-rail.md#capability-posture)).
Pi's own summaries on a Claude ACP model (`/compact`, the threshold, overflow recovery, `/tree`) are not that backend compaction: each runs as a one-shot tool-less turn on a new child, and the session's retained child is closed after a compaction ([rail §11-10](./acp-backend-rail.md)). Since #175, the first input after a Pi compaction is preceded by one lone `/compact` to the same vendor session, so the vendor compacts its own transcript; Pi's summary is never sent to it ([rail §11-8-b](./acp-backend-rail.md)).
The ACP footer uses `usage_update.used / size` (backend prompt/tools/cache/
session included) with `[entwurf:usage]` diagnostics. Near limit choose a visible
action: clear, open a new session with a different model, or let the backend
compact natively.

## 7. Upgrade and repair

After an npm upgrade, rerun `entwurf setup <project>` in the same installation
scope (`npx entwurf setup .` for project-local), then `check-bridge` in that scope.
Use `@junghanacs/entwurf@latest` when explicitly choosing the registry stable line.
Setup re-composes every detected harness; use a single `install-*` only to repair
one unit, and restart existing native processes. Native plugin caches are not live-reload
safe across launch-contract changes.

An upgrade that moves the Pi SDK set (0.80.0 moves 1.8.0 → 1.10.0, 0.81.0 moves 1.10.0 → 1.11.0, 0.82.0 moves 1.11.0 → 1.12.0) can
write pi-durable session data the older set cannot reopen: close each owner, confirm it has exited, and
copy its session directory whole (`session.sqlite` with any `-wal`/`-shm`) before the first open under
the new set. Downgrading the package does not restore session data; with the owner stopped, restore the
whole copy together with the SDK set it came from ([SDK 1.12.0 boundary](./durable-native-support.md#sdk-1120-boundary-186),
[SDK 1.11.0 boundary](./durable-native-support.md#sdk-1110-boundary-185),
[SDK 1.10.0 boundary](./durable-native-support.md#sdk-1100-boundary-184),
[upgrade radius](#default-radius-for-a-requested-pi-sdk-upgrade)).

On Darwin the previously closed install fences
(`install-meta-bridge`, `install-copilot-bridge`) now accept `Linux | Darwin` and refuse on the
real toolchain (python3 / node / harness presence), not the platform
name. Re-running them writes wiring. `setup` still names every detected
harness unit FAIL with the §1 Darwin wording — upgrade does not mint a
rail receipt. Doctors refuse on Darwin until a physical-host receipt
exists.

If install or doctor reports an active citizen generation it cannot read, first distinguish reader-version skew from a genuinely unreadable generation. Roll a stale reader forward and preserve identities and records; only a genuinely unreadable generation, as the [fresh-cut policy](./fresh-cut-policy.md) prescribes, takes the procedure below. Do not fresh-cut merely because an SDK or checkout changed. For a genuinely unreadable generation, do not edit
records by hand. Close pi, Claude, Copilot, agy, and Codex sessions first, run
`entwurf meta-bridge-fresh-cut`, and read its exit status before any install. Then choose the
installation mode you actually own:

```bash
# npm package consumer
entwurf install ~/entwurf-smoke
entwurf install-meta-bridge
# `entwurf setup` re-composes the four Copilot units when `copilot` is on PATH

# source maintainer — from the checkout
./run.sh setup ~/entwurf-smoke
```

The package-installed `entwurf setup` is the same consumer command in installed mode: it names
that mode first, never runs npm/pnpm inside `node_modules` (the frozen pnpm bootstrap is
source-checkout-only), and composes the detected harnesses with the same per-component
PASS/SKIP/FAIL summary. The complete quiescence, archive, and exit-code contract is
[fresh-cut-policy.md](./fresh-cut-policy.md).

### Source checkout and pi-only repair

`entwurf install <project>` is the narrower pi wiring leaf: it writes the target
`.pi/settings.json` with the installed bridge's absolute launcher path and composes
no native harness. The retired `~/.pi/agent/` target-registry link is not read.
User-scope ownership/refusal/takeover remains §1.1, not an automatic repair.

The development bridge uses Node strip-types directly; the npm artifact runs
prebuilt `mcp/entwurf-bridge/dist/` JS because Node refuses to strip TypeScript
under `node_modules`. Source `./run.sh check-bridge` needs no build. After a pull,
run `pnpm install` when the lockfile changed and `pnpm run build-bridge` before
artifact-consuming checks such as `./run.sh check-bridge-delivery`; ignored dist
may be missing or stale. Installed mode never bootstraps pnpm in `node_modules`.

### Applying new source to a running host

New source on disk is not a fresh runtime. From a checkout, each surface loads different bytes, and each refreshes differently:

| Surface | Loads | Refreshed by |
|---|---|---|
| pi-durable host (contact and bridge) | compiled `mcp/entwurf-bridge/dist/…`, even from a checkout (the bootstrap's `PACKAGED_BRIDGE_ENTRY`) | a build, then a new host process |
| ordinary Pi's built-in MCP bridge | the same compiled `dist` entry (`entwurfBridgeCompiledEntry`); the Pi extension itself loads from the package source | a build, then a new Pi process |
| an MCP host registered through `start.sh` (Claude Code, Codex, Copilot, agy) | the TypeScript source in a checkout (compiled only under `node_modules`) | a new bridge child; no build |
| installed hook/extension copies (Claude Code meta-bridge, Codex birth, Copilot birth and receive) | their own installed copy, neither `dist` nor the checkout source | that unit's owning installer, then a new vendor session |

An already-running process keeps the modules it loaded, whatever is on disk. So, for a host that has to run new bridge code:

1. Build once from the checkout (`pnpm run build-bridge`, or its body `bash scripts/with-dist-lock.sh bash scripts/build-bridge.sh` when no package lifecycle should run).
2. Compare the whole compiled output with the accepted candidate's, as a file-set and hash manifest. A hash of the selected entry alone is not enough: the entry can stay identical while a helper it loads differs. Check the pinned SDK set separately, and that the new process started after the build.
3. Close the visible session and reopen it with its own native same-id resume. Closing a working sibling is an operator decision for that session, not something an agent does because new bytes landed. For a pi-durable session launched with an operator module, reopen the intended native session with its module named again after verifying the installation ([how](#reopening-with-a-native-module)); no resume remembers it, and `entwurf_resume_call` never loads one.
4. Confirm `entwurf_self` names the same garden id, and that the receiver/owner join points at the new process, whose bridge child started after the build.

A per-component setup PASS or a `git pull` does not show which bytes a running bridge loaded. On 2026-10-20 one host of the #107 pair still selected a pre-feature dist after a pull and a green setup. The cause was not traced. A hash check caught it before the first message, and a manual build and visible resume fixed it. Entwurf adds no auto-build, reload or watcher for this.

## 8. Release acceptance versus host acceptance

- `entwurf check-bridge`: installed MCP bytes boot; no backend auth.
- `pnpm check` / `pnpm run check:full`: tiered source deterministic floors (everyday
  core / full candidate floor); maintainer checkout only.
- `check-install-container`: checkout-invisible Linux package-consumer shape using
  fixtures; not a native lifecycle proof.
- `macos-install-surface`: macOS Entwurf-only package-consumer shape, CERTIFIED (CI)
  (`macos-latest` runner, run 34303884286 @ `70eda03`); not a native lifecycle proof.
- `scripts/raw-macos-measure/probe.sh`: physical-Darwin host facts (~3.5s,
  no install, no login). Measurement, not a certification path.
- `doctor-meta-bridge`: one installed real Claude host, only with a new live session.
- `doctor-codex-{birth,mcp,statusline}` plus `LIVE=1 CODEX_LIVE_THREAD_ID=<id> entwurf smoke-codex-native-push-live`: one installed Codex host; the aggregate does not own a loaded thread.
- `LIVE=1 entwurf release-gate /path/to/scratch --cut`: aggregate runtime acceptance (`--cut` makes any MUST SKIP red; without it the run is a diagnostic pass).

Keep these verdicts separate. Current protocol is [VERIFY.md](../VERIFY.md); recorded
host verdicts are [BASELINE.md](../BASELINE.md).

## Uninstall

Darwin uninstall is open for the same surfaces the installers write
(the Claude uninstall fence was already open; the install fences
now match). Running an inverse on Darwin is cleanup, not a rail
certification.

Run only the surfaces this host owns:

```bash
entwurf uninstall-meta-bridge
entwurf uninstall-copilot-statusline
entwurf uninstall-copilot-receive
entwurf uninstall-copilot-mcp
entwurf uninstall-copilot-bridge
entwurf uninstall-agy-hooks
entwurf uninstall-agy-statusline
entwurf uninstall-agy-bridge
entwurf uninstall-codex-statusline
entwurf uninstall-codex-mcp
entwurf uninstall-codex-birth
entwurf remove ~/entwurf-smoke
# only when no other project uses the shared user-scope pi registration:
entwurf remove-user-scope
npm uninstall -g @junghanacs/entwurf
```

The package `uninstall-*`/`remove` surfaces preserve unrelated native-harness configuration.
Copilot birth now has a package-owned inverse: `uninstall-copilot-bridge` removes exactly what
its install-state (`$XDG_DATA_HOME/entwurf/copilot-bridge/install-state.json`) records — the
qualified plugin, the local marketplace registration when it is owned and still at the recorded
path, and the recorded assembly — never with `--force`, never a bare plugin name that could
match somebody else's unit, and never the stale Claude unit. The complete ownership preflight
runs read-only before the first vendor write, so a marketplace under our name at another path,
a registration the state does not own, or a failing vendor list (UNKNOWN, never absence)
refuses the whole inverse with zero writes; the state is deleted last, so a partial failure
keeps a rerun-repair authority.
A legacy no-state installation is adopted by re-running `install-copilot-bridge` first.

## Removing an earlier OMP install

OMP (`omp`) support was removed from Entwurf on 2026-11-29. No release from that one on
installs, diagnoses, launches or delivers to an OMP citizen, `entwurf setup` no longer probes
for `omp`, and `entwurf_fresh_call` no longer accepts it as a backend.

A host that installed OMP with an earlier release (0.16.0 through 0.64.2) still carries up to
four things Entwurf wrote inside the vendor's agent directory: two extension directories, one
`mcp.json` key and possibly one `config.yml` line. Two commands take the extensions back; the
two config edits are removed by hand.

```bash
entwurf uninstall-omp-receive   # <omp agent dir>/extensions/entwurf-receive-omp and its assembly
entwurf uninstall-omp-bridge    # <omp agent dir>/extensions/entwurf-meta-omp and its assembly
```

**Scope.** Each command acts only on what its own install-state under
`$XDG_DATA_HOME/entwurf/omp-{receive,bridge}/` names, and removes that state last. A host with
no install-state is left alone: both commands refuse by name. An install-state that names
another agent directory or assembly path, an extension directory or assembly path that is a
symlink (dangling included), an assembly path that is not a directory, an extension
directory the state does not record as placed by that install (`ownedUnitDir: false`, the
mark of an install that was interrupted before placement), and an inherited
`PI_CODING_AGENT_DIR`, `PI_CONFIG_DIR` or `PI_PROFILE` (which does not say whether it
addresses omp or pi) are refused with nothing written; pass `ENTWURF_OMP_AGENT_DIR` when you
mean a non-default agent directory. Neither command opens `mcp.json` or `config.yml`. Every
other extension, the vendor's own sessions and OMP itself are not touched. Nothing here
uninstalls or downgrades OMP.

**Remove by hand.** Entwurf has no command for the two config edits: an inverse that edits a
vendor config file could not prove the bytes were still the ones Entwurf wrote, so
`uninstall-omp-mcp` and `uninstall-omp-config` left with OMP support.

- **The `entwurf-bridge` key under `mcpServers` in `<omp agent dir>/mcp.json`.** Remove it
  only if it is still the entry Entwurf wrote. The installer wrote one of two shapes,
  depending on where it ran from. Both carry the same `env` label:

  ```json
  "entwurf-bridge": {
    "command": "entwurf-bridge",
    "args": [],
    "env": { "ENTWURF_BRIDGE_EXTERNAL_AGENT_ID": "external-mcp/omp" }
  }
  ```

  from an installed package (the usual case), or, from a development clone:

  ```json
  "entwurf-bridge": {
    "command": "bash",
    "args": ["<clone>/mcp/entwurf-bridge/start.sh"],
    "env": { "ENTWURF_BRIDGE_EXTERNAL_AGENT_ID": "external-mcp/omp" }
  }
  ```

  An install run with `ENTWURF_OMP_MCP_COMMAND` set wrote that command instead of either.

  How to tell whether the entry is still Entwurf's:

  1. **`$XDG_DATA_HOME/entwurf/omp-mcp/install-state.json` exists.** It records the `command`
     and `args` that install wrote. The entry is Entwurf's only when its `command` and `args`
     equal those recorded values and its `env` carries the label above.
  2. **The state file is gone.** The entry is Entwurf's when its `env` carries the label and
     it has one of the two shapes above. An entry with the label and some other command is
     your call: Entwurf cannot tell an overridden install from your own edit.

  A value under that key that fails the test is not Entwurf's: leave it as it is. If it is
  Entwurf's and the state file's `preimage` is not `null`, the key held something before the
  install: put that value back under the key instead of deleting it. Otherwise delete the one
  key (and the file, if nothing else is left in it and you did not have one before). Until
  this is done, OMP starts a bridge on every session that exits at once with
  `omp-backend-retired`.
- **The `xdev: false` line under `tools:` in `<omp agent dir>/config.yml`.** This is OMP's own
  setting and Entwurf no longer reads it, so removing it is optional. The installer only wrote
  it when the file did not already say so.

The default `<omp agent dir>` is `~/.omp/agent`, or `~/.omp/profiles/<name>/agent` under a
named OMP profile. Delete the leftover state directories `$XDG_DATA_HOME/entwurf/omp-mcp/` and
`omp-config/` (one `install-state.json` each) only after the steps above, since the first one
holds the `preimage`.

**What stays.** Records are preserved (AGENTS.md Hard Rule 8). An `omp` garden id stays
readable and listed, as a retired backend: `entwurf_v2` refuses it by name
(`backend-retired`) before any probe, and it is not a sender. If the `mcp.json` entry is left
in place, the bridge it starts exits at once with `omp-backend-retired` and says to remove
the key by hand.

**An OMP that still starts the bridge is unsupported.** OMP imports Claude Code's MCP
configuration, so on a host that also uses Claude Code it can start `entwurf-bridge` from that
import after Entwurf's own `mcp.json` entry has been removed. That child carries Claude
Code's label, not OMP's, so the retired-backend refusal does not see it; under a named OMP
profile it would also inherit OMP's `PI_CODING_AGENT_DIR`. Entwurf makes no promise about
such a child: it is not refused, not diagnosed and not a citizen. Keep the import away from
OMP on the OMP side if you still run it. Evidence state: this path was reasoned from the
vendor's import behaviour as measured for the removed installer (2026-08-27, omp 18.0.0), and
has not been re-measured after the removal.

**An installed OMP extension keeps writing until it is removed.** The birth and receive
extensions of an earlier release run inside OMP, not inside this package, so until the
commands above remove them they can still write `omp` records and markers into the shared
store. Today's readers accept such a record and route nothing to it, and that is the whole
claim: it covers the store as it is at this release, not a later schema those old writers
were never built against. Remove them rather than leaving them installed.

**End condition.** These two commands are a one-time transition surface, proved by
`check-omp-uninstall-transition` against a host captured from the last installers. They ship
in the release that removes OMP support and are removed in the next minor release after it,
so run them before upgrading past it. After that, the same two directories can be removed by
hand from the paths above.
