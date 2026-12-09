# Herdr Core Entwurf

A guide to using pi and Claude Code sessions started in Herdr App terminals or `hc` terminals as Entwurf citizens. It is not a plugin to install and ships no code or check script.

Herdr App and herdr-core (`hc`) are a separate product line from the Herdr terminal multiplexer (`herdr`, the TUI). The TUI has its own Entwurf plugin and launch rail in [`plugins/herdr/`](../herdr/README.md); nothing there applies here, and nothing here installs it.

The App window arranges terminals and the core runs them, so App terminals and `hc` terminals are the same terminals on the same core (upstream README reading). One guide covers both. Path walked: App tab, measured on one laptop. Core-only `hc` attach: not measured.

## How Core, the App and Entwurf fit

Herdr Core (`hc`) runs the terminals; the Herdr App is one window onto them. The citizen is the pi, pi-durable or Claude Code session inside a terminal, and its address is its garden id. A terminal address such as `t3` and an App tab are views of where it runs, never an address: deliver with `entwurf_v2` to the garden id, never with `hc send`.

From a Core terminal, `entwurf_fresh_call` opens a new sibling as a new terminal on the same core, and `entwurf_resume_call` or `entwurf resume` reopens a dormant one there. This needs no App ([Herdr Core rail](../../docs/hc-launch-rail.md)).

**Opening beside the caller in the App (opt-in, Entwurf 0.76.0 or later).** If you also use the App, set `ENTWURF_HC_APP_SOCKET` to its local control socket. A fresh call from a terminal that App shows then asks the App to put the new terminal in the tab right after the caller's: it moves that tab at most once and reads the App back. The receipt says what the App was seen to show. Only `placed: adjacent` means the new tab was seen right after the caller's; every other outcome is a view too, none of them undoes the launch, and nothing is retried. Unset or empty, the launch is the standalone one, unchanged. A malformed or unreachable socket, or a caller the App does not show in exactly one local tab, is refused before anything is launched, with no fallback.

- **Set it where the core passes it on.** The variable reaches the harness only through the core's environment. A core that the App or a command starts on its own reads login exports only, and one started that way from a shell that held the variable did not pass it on. Put it in the login profile, or start the core with `hc server start` from a shell that has it.
- **Leave the tabs alone while it runs.** Placing the tab does a person's tab work for the agent and is not atomic. Do not open or move tabs until the receipt returns.
- **Closing is not switching.** The App owns a tab it shows: closing that tab, its pane or its space ends the sibling, so it is never left running hidden (the App's policy; closing a tab was measured, a pane or a space was not). Switching tabs closes nothing, and quitting the App (`window.close` on Linux) left the siblings running in the test journey. The App turns `keep` on for a terminal it adopts; if the terminal's holder is lost, the core starts a shell in its place, and that shell is not the sibling surviving. Reopen a sibling with `entwurf_resume_call`.

What has been seen, kept apart from release acceptance: on a test-owned App and core, stand-in callers with a stub runtime placed a sibling right after the caller, a placed sibling called again, and closing one tab ended only that sibling. Separately, a real Pi caller in an App tab opened Claude Code this way: the receipt reported `placed: adjacent`, the App read the new tab back right after the caller's, the nonce-matched callback arrived and the requested first answer came from the same garden id, and the operator saw the adjacent tab on screen (n=1, one host, App 0.1.21 and core 0.1.23). Other caller and target pairs, an installed bridge, a remote core, two App windows and detaching are not measured. Details, limits and receipts: [Herdr Core rail §3b](../../docs/hc-launch-rail.md#3b-opt-in-herdr-app-placement-of-a-fresh-call-pi-extensionslibhc-app-placementts-182) and the [workbench table](../../docs/workbench-rails.md).

## 1. Install

Do this on the machine that runs the Herdr App or core, as the user that runs it. This guide does not install Herdr.

Replace `VERSION` with a published version, then run:

```bash
npm install -g @junghanacs/entwurf@VERSION
entwurf setup /path/to/your-project
```

- Requirements: Node 24 or later, Python 3, and an already installed and logged-in pi or Claude Code. For the steps in detail, see [clean-host setup](../../docs/setup-clean-host.md).
- NixOS: install `herdr-desktop` and `herdr-core` from nixpkgs rather than the upstream `curl … /app/install.sh | sh`. In one check the upstream app binary (0.1.16, aarch64) was dynamically linked and needed `libxcb.so.1`, `libfontconfig.so.1` and `libxkbcommon.so.0`, which the default nix-ld library set lacks, so it is likely not to start as is (measured on oracle, aarch64; not run). The nixpkgs package builds from source and puts those libraries in place (nixpkgs `package.nix` reading).
- Versions seen: nixos-unstable had `herdr-desktop` 0.1.13 and `herdr-core` 0.1.18 on 2026-11-17 (measured, `nix eval`); upstream was then app 0.1.16 and core 0.1.21.

## 2. Start and check

Start the core **outside** the Herdr TUI, tmux and agent sessions: from a clean shell, or let the App start it. Then, in a terminal the core runs (App tab or `hc`):

```bash
env | grep -E '^(HERDR|HC|TMUX|CLAUDE)'
command -v entwurf
entwurf check-bridge
```

On the measured App terminal (t3) the first command printed three `HC_*` lines (`HC_SCOPE`, `HC_TERMINAL_ID`, `HC_TERMINAL_SOCKET`) and no `HERDR_*`, `TMUX` or `CLAUDE*` (measured n=1, thinkpad, `herdr-desktop` 0.1.13 + `herdr-core` 0.1.18); other versions and environments are unmeasured. What matters to Entwurf is that no `HERDR_*` line appears. There `command -v entwurf` found `~/.local/bin/entwurf` and `entwurf check-bridge` was green (measured, same run).

Inheritance trap: Entwurf decides it is inside Herdr only from its own environment: fresh call and resume choose the Herdr rail on `HERDR_ENV=1` (`selectFreshCallRail`, `pi-extensions/lib/fresh-call-dispatch.ts`), and `entwurf_peers` reads Herdr placement only when `HERDR_ENV=1` and `HERDR_BIN_PATH` are both set (`pi-extensions/lib/entwurf-peer-observe.ts`). A core keeps the environment of the shell that first started it. A core first started from inside a Herdr TUI pane therefore passes both variables to every later terminal (measured n=1, oracle aarch64, hc 0.1.21, sandbox HOME: a terminal opened with `hc run` from a clean shell still carried both; upstream README says `hc server restart` keeps the starting environment). In such a terminal the core's own marker is present too (`HC_TERMINAL_ID` / `HC_TERMINAL_SOCKET`), so neither call opens a Herdr TUI tab: both are refused as `rail-markers-ambiguous`, a resume since #178 and a fresh call since #181 ([Herdr Core rail](../../docs/hc-launch-rail.md); read from `selectResumeRail` and the fresh dispatch in that file, not run in this setup).

If `HERDR_*` shows:

- Upstream 0.1.21: run `hc server restart --fresh` from outside the TUI (upstream README reading).
- nixpkgs 0.1.18: there is no `--fresh` (measured, laptop). Stop the core and start it again from a clean shell outside the TUI, tmux and agent sessions; stop then start takes the new environment (upstream README reading; the restart itself unmeasured on 0.1.18).

## 3. Working together

Start `entwurf pi` in an App terminal, or press the App's Claude button. Both became citizens and exchanged messages with a sibling outside Herdr by garden id (measured n=1, same laptop run):

- `entwurf pi` replied through `control-socket → queued-follow-up`, and the reply appeared on the pi screen.
- The Claude button path replied through mailbox `enqueued`, and the reply appeared on screen.

Unmeasured: `entwurf claude` typed directly in a terminal, round trips between App tabs, Core-only `hc` attach, and hosts other than the laptop.

Do not use `hc send` as a delivery path: it pastes text plus Enter into a terminal, which is not Entwurf delivery (upstream behavior as described in the issue; unmeasured here). A terminal address such as `t3` is not a garden id.

## 4. What it writes to the server HOME

Not measured for the App or core. Install-time writes to `~/.claude` and `~/.pi` come from `entwurf setup`; see [clean-host setup](../../docs/setup-clean-host.md).

## 5. Scope and unmeasured

One laptop, one run, n=1 each, App tab only; the `HERDR_*` inheritance was measured separately on one oracle sandbox with hc 0.1.21. Evidence: [the #169 inheritance and NixOS notes](https://github.com/junghan0611/entwurf/issues/169) and the laptop round-trip comment on the same issue.

Not done here, and owned elsewhere since #178: from a core terminal, `entwurf resume` and `entwurf_resume_call` reopen a dormant Pi, pi-durable or Claude Code sibling in a new terminal on that core (the contract; by a tool call from a core, the one reopening measured is a pi-durable target, and a Pi and a Claude Code target were refused `hc-runtime-unresolved`), and `entwurf_fresh_call` opens a new Pi, pi-durable or Claude Code sibling in a new terminal on that core (#181: the contract; the cycle Pi → Claude Code → pi-durable → Pi was measured once each through the public tool, with the launch, the callback and the first task received; the other six caller × target pairs are not measured); neither goes to tmux. The contract, its preconditions (the core's `PATH` among them) and its measurements, taken on another host with Herdr Core 0.1.20, are in the [Herdr Core rail](../../docs/hc-launch-rail.md) and the [workbench table](../../docs/workbench-rails.md). They are a separate evidence set from this guide's.

The opt-in App placement of a fresh call (#182) is described above, under [How Core, the App and Entwurf fit](#how-core-the-app-and-entwurf-fit).

Unmeasured:

- Core-only `hc` attach
- Terminal-launched `entwurf claude`
- Hosts and architectures other than the laptop; upstream latest (app 0.1.16, core 0.1.21) on an App terminal
- Behavior of a core first started inside a TUI on nixpkgs 0.1.18 (measured only on 0.1.21)
