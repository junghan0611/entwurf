# entwurf

`entwurf` connects independent agent harnesses as visible siblings. Open a fresh sibling, or reopen,
message or retire an existing one by its **garden id**—retirement only on your explicit request.
Every harness keeps its own runtime, authentication, tools and transcript; Entwurf adds identity,
delivery, receipts and named lifecycle verbs.

![entwurf — a forged screwdriver for visible sibling sessions](docs/assets/entwurf-hero.jpg)

[![npm](https://img.shields.io/npm/v/@junghanacs/entwurf?logo=npm)](https://www.npmjs.com/package/@junghanacs/entwurf) · maintained by [junghanacs.com](https://junghanacs.com/)

**Upgrading with existing pi-durable sessions?** Close each session's owner, confirm it has
exited, and back up its whole session directory before the first open under a new Pi SDK set: [what to back up, and why](#native-durable-pi-durable).

## One sibling, any workbench

**물음 부름 불응 부릉**
*Ask, call a sibling, name the refusal; start only on a separate request.*

Entwurf is the common tool that keeps a conversation going with the same sibling, whichever
workbench it sits on. A workbench is where you see a sibling's terminal: a tmux window, a Herdr TUI tab,
or a Herdr Core terminal (which the Herdr App can display). Entwurf replaces none of them, and no terminal, multiplexer or harness. A sibling keeps one garden id: after a successful same-id reopen
on another workbench, you can address it by the same garden id. Recall and an actual reply are
separate observations.

All three workbenches support opening a new sibling and reopening a dormant one for three backends:
Pi, pi-durable and Claude Code. Herdr Core fresh launch shipped in 0.75.0. On the operating checkout, a separate Core
was used to verify Pi → Claude Code → pi-durable → Pi, once per pair. The other six fresh pairs
were not measured. [Workbench rails](./docs/workbench-rails.md) separates support from measured evidence.

```text
                      garden id: one record, the only address
                                       |
              +------------------------+------------------------+
              |                        |                        |
            tmux                   Herdr TUI               Herdr Core
          a window                   a tab            an hc terminal, Herdr App
       open and reopen          open and reopen          open and reopen

   message (entwurf_v2): the same verb and address on every seat; it starts no process
                     citizens: Pi, pi-durable, Claude Code
```

Four things are kept apart, and none of them proves another:

- **Address.** The garden id. Message, reopen and retire name a sibling by nothing else.
- **Place.** Where a peers listing saw a sibling open: `tmux <session>:<window>`,
  `hc <core>/<terminal>` or a Herdr pane, and `unobserved` when that lister could not look. A view,
  never an address, a liveness fact or an authority.
- **Status.** What a program tells its own terminal about its work (working, done, idle). A core
  may show it. Entwurf reads it for nothing.
- **Delivery.** A receipt tells you what the rail observed: acceptance, refusal, or an unknown
  outcome. It is not a read or a reply.

A refusal names its reason, and one made before a launch opens nothing; a launch that fails later
can leave a visible terminal or tab, and says so. No workbench is a fallback for another.

**In this first cut**

- A dormant Pi, pi-durable or Claude Code sibling reopens under the same garden id in tmux, in a
  Herdr tab, or in a new terminal on the Herdr Core the caller sits in. Into Herdr Core, as
  measured: from a stand-in shell on a core with a supplemented `PATH`, the CLI reopened one target
  of each backend; from a Claude Code caller seated on a core, the one successful tool reopen was a
  pi-durable target, and a Pi and a Claude Code target were tried and refused
  `hc-runtime-unresolved`. The runtime names must resolve on the caller's `PATH`.
- A listing from tmux can place a sibling in its own tmux server, and in a core the operator names
  with `ENTWURF_HC_PLACEMENT_SOCKET`. For Pi, a tmux lister placing its row at
  `hc <core>/<terminal>` through the Pi's own witness is gate-tested, not live-measured.
- The pi-durable TUI reports its root conversation's program status; Pi and a logged-in Claude
  Code report their own. These signals were observed at the core, not established as an App display
  or as proof of a reply.

**Not yet**

- A caller whose `PATH` lacks `pi` or `claude` is refused that target by name
  (`hc-runtime-unresolved`); a program a core starts has the core's `PATH`.
- A tool-call reopening of a Pi or Claude Code target from a core, and a person driving the list
  from the App's keyboard, are unmeasured.
- A lister with no usable `TMUX`, as inside a core, reads no tmux place: a sibling in tmux is still
  listed, with its place `unobserved`. Observation is one-way today.
- A place in a core appears only with that opt-in in the lister's own environment, which
  `npm install` and `setup` do not set, so a core's programs do not have it unless the operator puts
  it in the core's own environment (unmeasured). A lister still running earlier bytes needs a
  restart before it reads these places.
- From a Herdr Core terminal, a fresh call opens Pi, pi-durable or Claude Code on that core; three of
  the nine caller × target pairs were measured once each, the other six are not.
- Orca has an [install path](#orca-workbench) but no column in the table; that is follow-up scope
  ([#179](https://github.com/junghan0611/entwurf/issues/179)), not part of 0.70.0.

## Why

- **Siblings, not workers.** A sibling is a visible session with its own runtime boundary, not a
  disposable worker or a subagent of a new central harness. You and the native harnesses keep
  steering; branches, worktrees, file isolation and internal delegation stay their concern.
- **Native harnesses stay native.** Claude Code keeps its hooks and tools, Codex its own threads and
  delegation, pi its extensions. Entwurf hydrates no native transcript and mediates no credential.
  The one prompt it composes is the ACP plugin's: a new ACP session receives pi's own transcript
  rendered as text ([rail](./docs/acp-backend-rail.md#adapter-contract)).
- **One address.** A garden id names a record-backed citizen. A pane, socket, native session id or
  model is a carrier or an observation, never a second address.
- **The rail follows the caller.** In an ordinary tmux session or inside a Herdr workspace, a
  sibling opens and reopens beside you through the same tools; inside a Herdr Core terminal it opens
  and reopens a terminal on that core. There is no fallback from one to another.

[Short answers: FAQ](./FAQ.md).

## The four verbs

| Verb | Tool | What it does | Harnesses |
|---|---|---|---|
| **Open** | `entwurf_fresh_call` | Opens a new visible sibling beside the caller — a new Herdr tab, a new Herdr Core terminal, or a tmux window — and hands it a first task. The sibling's own callback supplies its garden id | tmux: pi, pi-durable, Claude Code, Copilot, Codex. Herdr: pi, pi-durable, Claude Code. Herdr Core: pi, pi-durable, Claude Code ([proof by caller and target](./docs/workbench-rails.md#table-1a--181-fresh-call-and-retire-from-a-herdr-core-terminal)) |
| **Reopen** | `entwurf_resume_call`; from a terminal, `entwurf resume` | Reopens a dormant sibling under the same garden id, its record selecting the native session. The terminal command opens a pi, pi-durable or Claude Code sibling here, in the calling terminal (#180); the tool opens it beside the caller, in a tmux window, a Herdr tab or a Herdr Core terminal. Submits no prompt | pi, pi-durable, Claude Code. Into Herdr Core the cells differ by caller and by the core's `PATH`: [table](./docs/workbench-rails.md#table-1--reopening-the-same-id) |
| **Message** | `entwurf_v2` | Delivers to an existing sibling over its own rail. Starts no process | pi, pi-durable, Claude Code, Copilot, Codex |
| **Retire** | `entwurf_retire_call` | One guarded attempt on one sibling the human operator explicitly named. The record stays for a later same-id return | pi, Claude Code |

Every verb returns a receipt, not the sibling's turn result. Capabilities differ by rail, so a
shipped citizen is not a promise of every lifecycle operation; [DELIVERY](./DELIVERY.md) owns each
rail's admission. Antigravity is a legacy citizen: it registers an existing conversation, Entwurf
never launches one, and its native push is paused (#152).

Capabilities here describe this source and ref; an installed release can differ — see its
[release notes](https://github.com/junghan0611/entwurf/releases) and
[package-specific setup](./docs/setup-clean-host.md#requirements). This checkout pins the Pi 1.11.0
SDK set (host Pi `>=1.11.0 <1.12`), not yet shipped; 0.80.0 ships the Pi 1.10.0 SDK set and the Pi 1.10 host line from 1.10.0; 0.72.0 through 0.77.0 ship the Pi 1.8.0 SDK set and the Pi 1.8 host line from 1.8.0. The earlier 0.71.0
package uses the Pi 1.7.0 SDK set and supports the Pi 1.7 host line from 1.7.0; see
[the 0.71.0 Pi adapter setup](https://github.com/junghan0611/entwurf/blob/v0.71.0/docs/setup-clean-host.md#2-optional-pi-adapter--acp-plugin).

## Install

Bring your own harnesses, subscriptions and logins. Entwurf installs its own bytes and composes the
harnesses it finds; it needs Node 24 or newer, Python 3 for `setup`, and whichever harnesses you
use, already installed and signed in.

### Direct — ordinary shell or tmux

```bash
npm install -g @junghanacs/entwurf
entwurf setup /path/to/your-project
entwurf check-bridge
```

`setup` composes each harness it finds and reports PASS / SKIP / FAIL. An absent harness is an
explicit SKIP; a detected incomplete or below-floor integration is a named FAIL with a nonzero exit,
not a false green. `check-bridge` proves the installed MCP bytes boot and list their tools without
backend auth; it does **not** certify a model turn or a receive rail.

[Clean-host setup](./docs/setup-clean-host.md) owns the supported harness versions, installing a
chosen package version, project-local and source installs, the per-harness steps (Codex needs
[your own trust decision and app-server](./docs/setup-clean-host.md#three-operator-decisions-before-fresh)),
doctors, upgrade, repair and uninstall. Plain MCP registration alone does not make a garden citizen.
Linux is the certified harness-rail axis; [BASELINE](./BASELINE.md#release-host-baseline) owns the
macOS, WSL2 and native-Windows evidence split, and an npm package without an `os` restriction is not
an all-platform certification.

### Native durable (pi-durable)

```bash
entwurf pi-durable --provider <provider> --model <model-id> --width task-wide
entwurf pi-durable --continue
entwurf pi-durable --resume
entwurf pi-durable --session <native id>
```

The package supplies Entwurf's thin app/TUI carrier, emitted from its own canonical production
source, and the exact pi SDK set it declares; the launch verifies both and refuses incomplete,
drifted or mixed supply by name. No separate runtime checkout,
patch, build or ordinary Pi CLI is needed. The contact adds garden identity and two-way mailbox
communication; execution, models, auth, queues, storage and recovery stay the upstream SDK's
([Hard Rule 17](./AGENTS.md#hard-rules): **supply the missing surface; do not become the harness**).
When you reopen with the direct launcher above (`--continue`, `--resume`, `--session`), name the
original `--native-module <absolute file>` or `--native-module-dir <absolute directory>` again if
needed. The garden-id reopens — the `entwurf resume` command and the `entwurf_resume_call` tool — are
bridge-only: they restore neither those modules nor the old seat. To keep a module, close the old
owner, confirm it has exited, and use one of these from the session's own project directory, under the
same Pi profile:

```bash
# choose the session from a list
entwurf pi-durable --resume --native-module "/absolute/path/to/module.mjs"
# or name it: its native session id, not its garden id
entwurf pi-durable --session "$NATIVE_SESSION_ID" --native-module "/absolute/path/to/module.mjs"
```

Name the module in the list form too: `Enter` opens the chosen session at once. A module is optional,
and it runs as trusted code: name only one you wrote or have read.

**With the 1.8.0 set (from 0.72.0):** the pi-durable TUI's image-paste action attaches a local clipboard
image to the draft for an image-capable model. It uses `@earendil-works/pi-images` 0.1.1, not a
text path substituted for the image. The carrier test observes `image_url` parts alongside any
text at a loopback provider; that is not a real clipboard or vendor-turn measurement.

**Before moving a durable session from Pi SDK 1.10.0 to 1.11.0:** close the owner and back up the
complete SQLite session file set, including any WAL/SHM, before the first 1.11.0 open. 1.11.0 keeps the
SQLite schema and the stored definition versions of 1.10.0, and in the test fixtures 1.10.0 read and
continued a session 1.11.0 had read, aborted or resumed to a held run. Going back after 1.11.0 finished a
new turn was not tested, and reinstalling the older package does not restore session data: with the owner
stopped, restore the whole backup together with the SDK set it came from. Work done since the backup is
not in it. Coming from 1.8.0 or older, the 1.10.0 boundary below applies unchanged. See
[SDK 1.11.0 boundary](./docs/durable-native-support.md#sdk-1110-boundary-185).

**Before moving a durable session from Pi SDK 1.8.0 to 1.10.0 or later:** close the owner and back up the
complete SQLite session file set, including any WAL/SHM, before the first 1.10.0 open. In the test
fixtures, an open that only reads left the file readable by 1.8.0; the first 1.10.0 write (cancelling or resuming work)
stores `pi.live` 4, which 1.8.0 refuses. Reinstalling the older package is not a rollback: restore
the backup. The measured boundary and one operating-host move are in
[SDK 1.10.0 boundary](./docs/durable-native-support.md#sdk-1100-boundary-184).

**Before moving a durable session to 1.8.0:** close the owner and back up the complete SQLite
session file set, including any WAL/SHM, before the first open. Even an open just to read migrates
schema 2 to 3. SDK 1.7.0 refuses schema 3, so reinstalling the older package is not a rollback:
restore the pre-upgrade backup. Verify the exact version and artifact before reopening the same
identity. [Setup §2b](./docs/setup-clean-host.md#2b-optional-native-durable-pi-durable) owns
selectors and refusals; the [SDK upgrade boundary](./docs/setup-clean-host.md#default-radius-for-a-requested-pi-sdk-upgrade)
owns the operating and publication gates.

### Herdr TUI workbench

```bash
herdr plugin install junghan0611/entwurf/plugins/herdr --yes
```

One case of the picture above, recorded: Pi ↔ native Claude Code inside the Herdr TUI, from a
source checkout: callback → task → native Bash → reply.
[Source recipe and original provenance](demo/README.md#whole-herdr-pi--native-claude-code-138)
(the recipe creates a new take; the original private capture is not shipped).

![Pi and native Claude Code collaborating inside Herdr](docs/assets/entwurf-demo.gif)

This separate path activates Herdr-integrated **pi and Claude Code** with its own locked runtime
and an observation pane. By default it puts no Entwurf bins on PATH; a runtime that carries
`herdr-plugin-expose-operator` makes exactly one `entwurf` link, and only when you ask for it.
An Entwurf release does not re-pin that runtime by itself; the
[Herdr guide](./plugins/herdr/README.md#from-a-raw-linux-box-in-nine-steps) says which runtime each
ref installs and owns install, use, evidence and removal. The plugin owns neither delivery nor the
Herdr launch rail.

### Orca workbench

On an Orca server, install Entwurf with `npm install -g @junghanacs/entwurf@<version>` and run `entwurf setup`; Claude Code started by Orca and `entwurf pi` in a terminal then become citizens (measured on one host, Orca v1.4.259, on Entwurf 0.55.0 and not re-measured since; with an Orca Claude account profile, Claude Code may not become one). This is citizenship only: Orca as a workbench rail is follow-up scope, not part of 0.70.0 ([#179](https://github.com/junghan0611/entwurf/issues/179)). See the [Orca guide](./plugins/orca/README.md).

### Herdr App and core terminals

On a host whose Herdr App or `hc` terminals run on herdr-core, start the core outside the Herdr TUI, install Entwurf with `npm install -g @junghanacs/entwurf@<version>` and run `entwurf setup`; `entwurf pi` and the App's Claude button then become citizens (measured on one laptop, App tab only). See the [Herdr core guide](./plugins/herdr-core/README.md). Reopening a dormant sibling on the core, and showing where a core runs one, are the separate [Herdr Core rail](./docs/hc-launch-rail.md), measured on another host. Since 0.77.0 a fresh call from a terminal the App shows can open beside the
caller once that core is connected to its App: run `entwurf hc-app connect --socket <path>` once per
core from a tab of that App, or `entwurf hc-app off` to keep it standalone. Until one of them is
recorded, a fresh call from an App-adopted terminal is refused (`hc-app-not-connected`) before anything
starts; an `ENTWURF_HC_APP_SOCKET` the calling harness carries still decides first
([connect it and check it](./plugins/herdr-core/README.md#connect-it-and-check-it)).

## First steps

Start a citizen in your project:

```bash
cd /path/to/your-project
entwurf pi
```

`entwurf pi` execs your own pi with the control flag (`pi --entwurf-control` is equivalent once the
package is registered); the record mints the garden id, so do not inject a session id.
`entwurf claude [args…]` execs the `claude` on your PATH with its arguments unchanged; a Claude Code
session is a citizen through the hooks `entwurf install-meta-bridge` installed
([setup §3](./docs/setup-clean-host.md#3-optional-claude-code-native-citizen)), however it started.
`entwurf pi-durable` is the durable contact above. `entwurf --help` is the quick overview of the
other entries and `entwurf help all` the full catalog; `entwurf help <command>`, such as
`entwurf help resume`, explains one command. `entwurf help team` and `entwurf help remote-pair` are the
two guides.

On first launch, ordinary Pi may warn that host-provided extension packages must be declared in
`peerDependencies` with a `"*"` range, not `dependencies`, naming `@earendil-works` packages from
Entwurf's `package.json`. That is a [known warning](./docs/setup-clean-host.md#what-entwurf-checks):
Entwurf supplies the exact SDK set for the separate pi-durable process on purpose. It is not Pi's
update notice and not a request to reinstall or edit dependencies.

Start with a backend and model your own signed-in harness already offers. If you often ask agents to
open siblings, it helps to keep your preferred backend/model selectors, subscription routes and
fallbacks in an optional `MODELS.md` linked from your home `AGENTS.md`;
[this `MODELS.md`](https://github.com/junghan0611/agent-config/blob/main/MODELS.md) is one example,
not a list of models or subscriptions Entwurf supplies.

In that harness session, ask the agent to:

1. Call `entwurf_self` to confirm its identity.
2. Call `entwurf_peers` to see existing siblings and their liveness facts.
3. Pick a live garden id and call `entwurf_v2` with a message, for example:

```json
{
  "target": "<garden-id from entwurf_peers>",
  "intent": "fire-and-forget",
  "message": "Hello from a sibling.",
  "wants_reply": true
}
```

These are MCP tools inside a session, not shell commands; pi reaches them as
`mcp__entwurf_bridge__<verb>` through its built-in MCP. A running host offers what its
already-loaded bridge listed:
[applying new source to a running host](./docs/setup-clean-host.md#applying-new-source-to-a-running-host).
Reopening is the one verb that is also a shell command, below.

### Reopen a sibling from your terminal

```bash
entwurf resume <garden-id>   # reopen exactly that sibling, here in this terminal
entwurf resume               # choose it from a list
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
- **Bookmarks:** siblings named in that directory's `team.json` come first, under their names,
  whatever their age.

`entwurf help resume` has the exit codes.

### Renew a Pi chapter (source checkout only)

`/renew` moves a Pi citizen to a new native chapter under the same garden id (#151). It needs a Pi that loads a source checkout's control extension, not the npm package: the conversation skill is not in the npm package, so a packaged install answers `/renew` with `skill-unavailable` (source reading). Start in the citizen's own window with `/renew`, agree on one outline with the agent, then, while Pi is idle, type `/renew confirm` and `/renew confirm <sha8>`. The operating window, the completion signal and offline recovery are in the [renew guide](https://github.com/junghan0611/entwurf/blob/main/docs/renew-memory-outline.md). pi-durable, a sibling's message, an agent tool and remote renew cannot start it.

## How delivery works

### `entwurf_v2` — canonical dispatch verb

```text
pi / pi-durable / Claude Code / Copilot / Antigravity / Codex
  → record-backed garden id
    → entwurf_v2
      → control-socket | self-fetch mailbox | native-push
```

**Delivery starts no process.** The record is the sole address authority, and liveness is read at
dispatch time: a live pi receives over its control address, an armed self-fetch citizen through its
mailbox, a probe-alive native-push citizen in its own conversation. Anything else is refused, never
launched into. The receipt is the receiver's acceptance boundary, a durable mailbox file or an
injection — never the sibling's turn result; `wants_reply` is etiquette, not waiting.
[DELIVERY](./DELIVERY.md#control-socket-acceptance-boundaries-120) owns what each boundary means.

**Lifecycle verbs keep their own receipts.** Open returns a launch receipt, not an address; reopen
separates its launch from its observation; retire reports action, record and lock separately.
**Retirement is never autonomous:** it needs the human operator's explicit target and action, and no
role, caller identity or tool annotation grants it
([DELIVERY](./DELIVERY.md#candidate-lifecycle-commands-are-not-delivery-boundaries-147)).

**Lifecycle launch is separate from `entwurf_v2` delivery.** Open and reopen place a sibling in the
caller's Herdr workspace or tmux session; `placement.tmuxSession` names another existing tmux session and is refused inside Herdr.
Inside a Herdr Core terminal both open a new terminal on that core, for pi, pi-durable and Claude Code; `placement` is refused there too.
With `ENTWURF_HC_APP_SOCKET` naming the local Herdr App's control socket (opt-in, since 0.76.0), a fresh call there also asks that App to show it in the tab right after the caller's; only `placed: adjacent` reports that it was seen there, and no placement result undoes the launch.
Missing or ambiguous context refuses with no fallback:
[tmux launch](./docs/mux-launch-rail.md) · [Herdr launch](./docs/herdr-launch-rail.md) · [Herdr Core resume](./docs/hc-launch-rail.md).
Where this is heading — the same sibling at the same address on any workbench, and what is proven
for each one today — lives in one place: [workbench rails](./docs/workbench-rails.md).

### Remote siblings and team bookmarks

**Remote pairs** are opt-in. Each host declares the pair in its own file, and `entwurf_v2` to the
remote garden id makes one SSH attempt over your own account, checked and dispatched by the host that
holds the record — no discovery, wake or retry. `entwurf help remote-pair`, the steps in
[setup §2c](./docs/setup-clean-host.md#2c-optional-remote-pair-between-two-hosts-107), the
[principles](./docs/remote-sibling-principles.md) and the
[contract](./DELIVERY.md#remote-pairs-107-149-declared-pairs-across-hosts).

**Team bookmarks:** [`team.json.example`](./team.json.example) is a person's note of the siblings one
project works with, copied to an ignored `team.json`. It is not configuration for identity, routes,
roles, permissions or lifecycle. Two things read it, read-only, taking `garden_id` and `name`: the
command `entwurf resume` (the `team.json` of the directory it was typed in) and the tool
`entwurf_peers` (that of the calling session's directory), each to show bookmarked siblings first.
`entwurf help team`.

## Concepts

**Entwurf** (기투, projection-of-self) connects independent visible siblings; a **garden id** names
a record-backed citizen, not its pane or native transcript. The package holds the v2 core, the
native-harness bridges, a pi adapter and an ACP plugin. ACP is one ingress, not the boundary; pi is
one adapter, not the center. Claude is the reference ACP backend; Cortex Code ACP is disabled in
this source. Already-running processes keep their loaded bytes until an operator restarts them.
Codex and Antigravity stay native citizens so they keep their own tools and work context; separately,
a pi citizen can drive Antigravity's own ACP server (`agy acp`) as a backend, with the limits the
[ACP rail](./docs/acp-backend-rail.md) states. The pi adapter registers the compiled bridge
with Pi's built-in MCP after record birth, while pi's own receive stays its record-addressed control
address. [FAQ](./FAQ.md) explains ACP, MCP and context carriers.

Product guidance and CLI help each have one editable source: [ENTWURF.json](./ENTWURF.json) for
the MCP tool descriptions and the hints extracted there, [ENTWURF-CLI.json](./ENTWURF-CLI.json) for
`entwurf --help`. [AGENTS](./AGENTS.md#architecture) lists exactly what each carries.

## How Entwurf approaches ACP

In pi-shell-acp, this package's predecessor, the question was whether an ACP turn could run at all.
The question now is whether an ACP conversation can pick up where it left off, the way a native Pi
conversation does, and stop by name when it cannot. The bar is the continuity of a native Pi
conversation. Carrying an ACP model into a durable Pi host (pi-durable) is where this leads; it
waits until ACP holds up in everyday Pi use.

- **No throwaway vendor sessions.** A resident conversation in `entwurf pi` opens one vendor session
  at its birth and reuses it across turns. After a reopen, an agent exit or a Pi compaction, Entwurf
  resumes the recorded session id; where that session cannot be attached safely, the turn stops with
  a named reason and keeps the record instead of silently starting a new one. A one-shot `pi -p` run
  is the stated exception: it rebuilds from the Pi transcript.
- **One continuity contract for Claude and Antigravity.** Claude's ACP server is the reference, and
  Antigravity (`agy acp`) is held to the same continuity contract; that work is still under way.
  Where the two servers behave differently, or a row is not yet measured, the
  [ACP rail](./docs/acp-backend-rail.md) says so.
- **Start from what Pi needs.** Entwurf does not try to use all of ACP. It starts from the Pi surface
  as Entwurf reads it and uses only the parts of ACP that carry that surface, to the level a Pi user
  expects from a native model. Where a backend cannot provide a required behavior, the limit is made
  visible, as a named stop or a limit recorded in the rail, never emulated.

## Operation guides

- [Settings and backend keys](./docs/setup-clean-host.md#settings-reference-and-backend-specific-keys)
- [External MCP registration](./docs/setup-clean-host.md#stable-bins-and-external-mcp-hosts) · [manual wiring](./docs/external-mcp-host.md)
- [Custom skills](./docs/setup-clean-host.md#custom-skills)
- [Context carriers](./docs/setup-clean-host.md#context-carriers)
- [Reuse and compaction](./docs/setup-clean-host.md#session-reuse-and-compaction) — native harness-owned; no transcript hydration
- [OpenClaw native plugin (optional)](./docs/setup-clean-host.md#2d-optional-openclaw-native-plugin-160) — an OpenClaw Gateway conversation the operator declared exactly and pinned, under the vendor's own auth, becomes a citizen only through a manual `entwurf openclaw-birth`; it then sends as that citizen and reads its garden id with `/entwurf` (read-only; no automatic linking). Included in the 0.71.0 npm package; not in 0.70.0.

## What this repo owns, and does not

Owns: garden identity, live-fact dispatch and receipts, native bridge integrations,
visible lifecycle launch seams, the pi adapter and isolated ACP plugin lifecycle.
Does not: a second harness, memory DB, native-transcript hydration or replay,
credential mediation, subscription bypass, pane-typing delivery or hidden orchestration.
[AGENTS](./AGENTS.md) owns these invariants and exact capability boundaries.

## Verification surfaces

- [VERIFY](./VERIFY.md): evidence strength, deterministic/package gates and LIVE release protocol.
- [BASELINE](./BASELINE.md): operator-driven observations and dated host receipts.
- [DELIVERY](./DELIVERY.md): per-harness async receive capabilities, boundaries and limits.

Installation, a doctor, a fixture and an exact release candidate prove different things;
none is interchangeable with the others or an all-host/long-haul guarantee.
[Releases](https://github.com/junghan0611/entwurf/releases) carry each cut's notes and acceptance
receipts; [CHANGELOG](./CHANGELOG.md) records source history.

## References

- [FAQ](./FAQ.md) · [Clean-host setup](./docs/setup-clean-host.md) · [Release record](./CHANGELOG.md)
- [Current ordering](https://github.com/junghan0611/entwurf/blob/main/NEXT.md)
- [Adding a harness](https://github.com/junghan0611/entwurf/blob/main/docs/adding-a-harness.md)
- [ACP backend contract](./docs/acp-backend-rail.md)
- [xenodium/agent-shell](https://github.com/xenodium/agent-shell) — Emacs ACP client, `resume > load > new` origin
- [claude-agent-acp](https://github.com/agentclientprotocol/claude-agent-acp) — canonical Claude ACP server
- [agent-config](https://github.com/junghan0611/agent-config) — real consumer

## License

MIT
