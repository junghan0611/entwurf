# entwurf

`entwurf` connects independent agent harnesses as visible siblings. Open a fresh sibling, or reopen,
message or retire an existing one by its **garden id**—retirement only on your explicit request.
Every harness keeps its own runtime, authentication, tools and transcript; Entwurf adds identity,
delivery, receipts and named lifecycle verbs.

![entwurf — a forged screwdriver for visible sibling sessions](docs/assets/entwurf-hero.jpg)

[![npm](https://img.shields.io/npm/v/@junghanacs/entwurf?logo=npm)](https://www.npmjs.com/package/@junghanacs/entwurf) · maintained by [junghanacs.com](https://junghanacs.com/)

**Siblings beside you in the Herdr App.** Connect the App once, on this machine or another, and a sibling you
open or reopen asks for the tab right after yours. [Connect the App](#herdr-app-and-core-terminals).

**Upgrading with existing pi-durable sessions?** Close each session's owner, confirm it has
exited, and back up its whole session directory before the first open under a new Pi SDK set: [what to back up, and why](#native-durable-pi-durable).

## One sibling, any workbench

**물음 부름 불응 부릉**
*Ask, call a sibling, name the refusal; start only on a separate request.*

A workbench is where you see a sibling's terminal: a tmux window, a Herdr TUI tab, or a Herdr Core
terminal. The Herdr App is an optional view of a Core terminal, not a requirement. Entwurf replaces
none of them. A sibling keeps one garden id, so after a successful same-id reopen on another
workbench you address it by the same id.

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

The garden id is the only address. Where a sibling is shown and what its program reports about its
work are views, and a delivery receipt is not a read or a reply. A refusal names its reason, and no
workbench is a fallback for another. Not every combination has been measured:
[workbench rails](./docs/workbench-rails.md) says what is supported, measured and still open.

## Why

- **Siblings, not workers.** A sibling is a visible session with its own runtime, not a disposable
  worker or a subagent of a new central harness. Branches, worktrees, file isolation and internal
  delegation stay with you and the native harnesses.
- **Native harnesses stay native.** Claude Code keeps its hooks and tools, Codex its own threads and
  delegation, pi its extensions. Entwurf hydrates no native transcript and mediates no credential.
- **One address.** A garden id names a record-backed citizen. A pane, socket, native session id or
  model is a carrier or an observation, never a second address.

[Short answers: FAQ](./FAQ.md).

## The four verbs

| Verb | Tool | What it does | Harnesses |
|---|---|---|---|
| **Open** | `entwurf_fresh_call` | Opens a new visible sibling beside the caller and hands it a first task. The sibling's own callback supplies its garden id | tmux: pi, pi-durable, Claude Code, Copilot, Codex. Herdr and Herdr Core: pi, pi-durable, Claude Code |
| **Reopen** | `entwurf_resume_call`; from a terminal, `entwurf resume` | Reopens a dormant sibling under the same garden id. The tool opens it beside the caller; the command opens it here, in your terminal. Submits no prompt | pi, pi-durable, Claude Code |
| **Message** | `entwurf_v2` | Delivers to an existing sibling over its own rail. Starts no process | pi, pi-durable, Claude Code, Copilot, Codex |
| **Retire** | `entwurf_retire_call` | One guarded attempt on one sibling the human operator explicitly named. The record stays for a later same-id return | pi, Claude Code |

Every verb returns a receipt, not the sibling's turn result. Capabilities differ by rail, so a
shipped citizen is not a promise of every lifecycle operation; [DELIVERY](./DELIVERY.md) owns each
rail's admission. Antigravity is a legacy citizen: Entwurf never launches one, and its native push
is paused (#152).

This page describes this source and ref; an installed release can differ, see its
[release notes](https://github.com/junghan0611/entwurf/releases).

## Install

Bring your own harnesses, subscriptions and logins. Entwurf installs its own bytes and composes the
harnesses it finds. It needs Node 24 or newer, Python 3 for `setup`, and whichever harnesses you
use, already installed and signed in. Ordinary Pi must be on the `>=1.12.0 <1.13` line;
[Requirements](./docs/setup-clean-host.md#requirements) lists the other versions and what earlier
releases used.

### Direct — ordinary shell or tmux

```bash
npm install -g @junghanacs/entwurf
entwurf setup /path/to/your-project
entwurf check-bridge
```

`setup` composes each harness it finds and reports PASS / SKIP / FAIL: an absent harness is a SKIP,
an incomplete or too-old one a named FAIL. Go on once the harness you want to use says PASS.
`check-bridge` proves the installed MCP bytes boot and list their tools; it does **not** certify a
model turn or a receive rail.

[Clean-host setup](./docs/setup-clean-host.md) owns the per-harness steps (Codex needs
[your own trust decision and app-server](./docs/setup-clean-host.md#three-operator-decisions-before-fresh)),
project-local and source installs, doctors, upgrade, repair and uninstall. Linux is the certified
harness-rail axis; [BASELINE](./BASELINE.md#release-host-baseline) owns the macOS, WSL2 and
native-Windows evidence.

## First steps

**1. Open two siblings.** In two terminals, start one session in each and leave both open:

```bash
cd /path/to/your-project
entwurf pi              # your own pi. For Claude Code, once setup installed its hooks: entwurf claude
```

**2. Get B's address.** In terminal B, ask the agent to call `entwurf_self` and copy its garden id.

**3. Send from A.** In terminal A, ask the agent to call `entwurf_v2` with that id:

```json
{
  "target": "<B's garden id>",
  "intent": "fire-and-forget",
  "message": "Hello from a sibling.",
  "wants_reply": true
}
```

**4. Look for the answer.** The receipt in A says what the rail accepted; it does not say B read it.
See the message in B, or B's reply in A. To find siblings that are already open, ask for
`entwurf_peers`.

**5. Close B and bring it back.** Quit B normally, then in that terminal run `entwurf resume` with
the same garden id, as [below](#reopen-a-sibling-from-your-terminal).

`entwurf_self`, `entwurf_v2` and `entwurf_peers` are MCP tools inside a session, not shell commands;
`entwurf resume` is a shell command. A host that was already running keeps the bridge it loaded until
you restart it
([applying new source](./docs/setup-clean-host.md#applying-new-source-to-a-running-host)).

`entwurf --help` is the quick overview, `entwurf help all` the full catalog, and
`entwurf help <command>` explains one command. On first launch ordinary Pi may print a
`peerDependencies` notice about Entwurf; that is a
[known warning](./docs/setup-clean-host.md#what-entwurf-checks), not a request to reinstall or edit
anything.

### Reopen a sibling from your terminal

```bash
entwurf resume "$GARDEN_ID"   # that sibling, here in this terminal (put its garden id in GARDEN_ID)
entwurf resume                # choose it from a list
```

Both reopen one dormant pi, pi-durable or Claude Code sibling under its own garden id, in the
interactive terminal you typed the command in, with `pi`, `entwurf` (for pi-durable) or `claude` on `PATH`. One that is live or not
provably dormant is refused and nothing is opened. The list starts with this directory's siblings;
`Ctrl-A` shows every directory. For one it leaves out, press `Esc` and run the command with its garden
id: the same dormancy checks apply.
[How the list works, bookmarks and refusals](./docs/setup-clean-host.md#reopen-a-sibling-from-your-terminal).

## More workbenches and runtimes

### Native durable (pi-durable)

```bash
entwurf pi-durable --provider "$PROVIDER" --model "$MODEL_ID" --width task-wide   # a new session
entwurf pi-durable --continue                      # this directory's newest session
entwurf pi-durable --resume                        # choose one from a list
entwurf pi-durable --session "$NATIVE_SESSION_ID"  # exactly that one
```

Every pi-durable session includes `entwurf_recall`. The model can find and quote earlier text from this conversation by matching words or phrases, even after compaction. [What it reads and stores](./docs/setup-clean-host.md#2b-optional-native-durable-pi-durable).

Put your own provider, model and native session id in the variables.

The package supplies a thin app/TUI carrier and the exact Pi SDK set it declares, so no separate
runtime checkout or ordinary Pi CLI is needed. Execution, models, auth, storage and recovery stay the
upstream SDK's ([Hard Rule 17](./AGENTS.md#hard-rules)).

**Before the first open under a new Pi SDK set:** close the owner, confirm it has exited, and copy
the whole session directory (`session.sqlite` with any `-wal`/`-shm`). Reinstalling the older package
does not restore session data: with the owner stopped, restore the whole backup together with the SDK
set it came from. Work done since the backup is not in it. What each move changes, and what was not tested:
[1.11.0 → 1.12.0](./docs/durable-native-support.md#sdk-1120-boundary-186) ·
[1.10.0 → 1.11.0](./docs/durable-native-support.md#sdk-1110-boundary-185) ·
[1.8.0 → 1.10.0](./docs/durable-native-support.md#sdk-1100-boundary-184) ·
[1.7.0 → 1.8.0](./docs/durable-native-support.md#sdk-180-boundary).

**Use your own native module on reopen.** Before running `entwurf resume` for a pi-durable sibling, set
`export ENTWURF_RESUME_NATIVE_MODULE="/absolute/path/to/module.mjs"`. If it is unset or empty, no module of
yours is loaded. The `entwurf_resume_call` tool ignores the variable. See
[reopening with a native module](./docs/setup-clean-host.md#reopening-with-a-native-module).

**Already using `+codemode`?** It takes effect on the first pi-durable launch or reopen after the upgrade
unless the project disables it. Scripts can call `bash`, `edit` and `write` without a separate approval step;
see the [setup guide](./docs/setup-clean-host.md#2b-optional-native-durable-pi-durable).

### Herdr TUI workbench

```bash
herdr plugin install junghan0611/entwurf/plugins/herdr --yes
```

This separate path activates Herdr-integrated **pi and Claude Code** with its own locked runtime and
an observation pane. The [Herdr guide](./plugins/herdr/README.md#from-a-raw-linux-box-in-nine-steps)
says which runtime each ref installs and owns use, evidence and removal.

![Pi and native Claude Code collaborating inside Herdr](docs/assets/entwurf-demo.gif)

Recorded from a source checkout: Pi ↔ native Claude Code, callback → task → native Bash → reply
([recipe and provenance](demo/README.md#whole-herdr-pi--native-claude-code-138)).

### Herdr App and core terminals

Install Entwurf as in the direct route on the host that runs the core. Pi started with `entwurf pi`,
and Claude Code with its installed hooks, become citizens there; the
[Herdr Core guide](./plugins/herdr-core/README.md#5-what-was-measured) says which paths were
measured. To place a new or reopened sibling in the tab
immediately after yours, [connect the App once per core](./plugins/herdr-core/README.md#connect-it-and-check-it),
also when the App runs on another machine.
From an App tab with no App configured and no standalone choice, both `entwurf_fresh_call` and
`entwurf_resume_call` stop before opening anything. For standalone launches, run
`entwurf hc-app off` on that core, and unset `ENTWURF_HC_APP_SOCKET` in the calling harness if you set it.

### Orca workbench

After the direct install, `entwurf pi` in an Orca terminal and Claude Code started by Orca became
citizens on the one host measured; with an Orca Claude account profile Claude Code may not. This is
citizenship only, and opening siblings inside Orca is follow-up scope: [Orca guide](./plugins/orca/README.md).

## How delivery works

### `entwurf_v2` — canonical dispatch verb

```text
pi / pi-durable / Claude Code / Copilot / Antigravity / Codex
  → record-backed garden id
    → entwurf_v2
      → control-socket | self-fetch mailbox | native-push
```

**Delivery starts no process.** The record is the sole address authority, and liveness is read at
dispatch time. A sibling that cannot receive is refused, never launched into. The receipt is the
receiver's acceptance boundary, never the sibling's turn result; `wants_reply` is etiquette, not
waiting. [DELIVERY](./DELIVERY.md#control-socket-acceptance-boundaries-120) owns what each boundary means.

**Opening and reopening are separate from delivery.** The MCP tools place a sibling on the caller's
own workbench (the `entwurf resume` command uses your terminal), and a missing or ambiguous context is
refused with no fallback:
[tmux](./docs/mux-launch-rail.md) · [Herdr](./docs/herdr-launch-rail.md) · [Herdr Core](./docs/hc-launch-rail.md).
**Retirement is never autonomous:** it needs the human operator's explicit target and action
([DELIVERY](./DELIVERY.md#candidate-lifecycle-commands-are-not-delivery-boundaries-147)).

**Remote siblings** are opt-in: two hosts that each declare the pair can message each other's
siblings over your own SSH account ([setup §2c](./docs/setup-clean-host.md#2c-optional-remote-pair-between-two-hosts-107),
`entwurf help remote-pair`).

## Concepts

**Entwurf** (기투, projection-of-self) connects independent visible siblings; a **garden id** names
a record-backed citizen, not its pane or native transcript. The package holds the v2 core, the
native-harness bridges, a pi adapter and an ACP plugin.

ACP is one ingress, not the boundary, and pi is one adapter, not the center. The ACP plugin lets a pi
citizen drive Claude, the reference backend, or Antigravity (`agy acp`) as its model. It aims at the
continuity of a native Pi conversation, and stops by name when it cannot keep it:
[how Entwurf approaches ACP](./docs/acp-backend-rail.md#how-entwurf-approaches-acp).

Entwurf owns garden identity, live-fact dispatch and receipts, the native bridges, visible lifecycle
launch, the pi adapter and the isolated ACP plugin. It is not a second harness, a memory DB, a
credential mediator or a hidden orchestrator. [AGENTS](./AGENTS.md) owns these invariants.

## Read next

| For | Read |
|---|---|
| Short answers | [FAQ](./FAQ.md) |
| Install, settings, upgrade, repair | [Clean-host setup](./docs/setup-clean-host.md) · [settings keys](./docs/setup-clean-host.md#settings-reference-and-backend-specific-keys) · [custom skills](./docs/setup-clean-host.md#custom-skills) · [context carriers](./docs/setup-clean-host.md#context-carriers) · [reuse and compaction](./docs/setup-clean-host.md#session-reuse-and-compaction) |
| External MCP hosts | [Registration](./docs/setup-clean-host.md#stable-bins-and-external-mcp-hosts) · [manual wiring](./docs/external-mcp-host.md) |
| OpenClaw conversation as a citizen (optional) | [setup §2d](./docs/setup-clean-host.md#2d-optional-openclaw-native-plugin-160) |
| Renewing a Pi chapter (source checkout only) | [Renew guide](https://github.com/junghan0611/entwurf/blob/main/docs/renew-memory-outline.md) |
| Support and measured evidence by workbench | [Workbench rails](./docs/workbench-rails.md) |
| Evidence and release protocol | [VERIFY](./VERIFY.md) · [BASELINE](./BASELINE.md) · [CHANGELOG](./CHANGELOG.md) |
| The story behind the releases (Korean) | [Dialogues](https://github.com/junghan0611/entwurf/tree/main/docs/dialogues) |
| ACP contract | [ACP backend rail](./docs/acp-backend-rail.md) |
| Contributing a harness | [Adding a harness](https://github.com/junghan0611/entwurf/blob/main/docs/adding-a-harness.md) · [current ordering](https://github.com/junghan0611/entwurf/blob/main/NEXT.md) |

Installation, a doctor, a fixture and an exact release candidate prove different things; none stands
in for another or for every host.

Related: [xenodium/agent-shell](https://github.com/xenodium/agent-shell) (Emacs ACP client, `resume > load > new` origin) ·
[claude-agent-acp](https://github.com/agentclientprotocol/claude-agent-acp) (canonical Claude ACP server) ·
[agent-config](https://github.com/junghan0611/agent-config) (real consumer)

## License

MIT
