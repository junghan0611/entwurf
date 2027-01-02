# Herdr Core Entwurf

A guide to using pi and Claude Code sessions started in Herdr App terminals or `hc` terminals as Entwurf citizens. It is not a plugin to install and ships no code or check script.

Herdr App and herdr-core (`hc`) are a separate product line from the Herdr terminal multiplexer (`herdr`, the TUI). The TUI has its own Entwurf plugin and launch rail in [`plugins/herdr/`](../herdr/README.md); nothing there applies here, and nothing here installs it.

The App window arranges terminals and the core runs them, so App terminals and `hc` terminals are the same terminals on the same core (upstream README reading). One guide covers both. Path walked: App tab, measured on one laptop. Core-only `hc` attach: not measured.

## How Core, the App and Entwurf fit

Herdr Core (`hc`) runs the terminals; the Herdr App is one window onto them. The citizen is the pi, pi-durable or Claude Code session inside a terminal, and its address is its garden id. A terminal address such as `t3` and an App tab are views of where it runs, never an address: deliver with `entwurf_v2` to the garden id, never with `hc send`.

From a Core terminal, `entwurf_fresh_call` opens a new sibling as a new terminal on the same core, and `entwurf_resume_call` reopens a dormant one the same way. The command `entwurf resume` reopens it in the very terminal you type it in, not a new one (#180). This needs no App ([Herdr Core rail](../../docs/hc-launch-rail.md)).

**Opening beside the caller in the App (fresh calls since Entwurf 0.76.0; the once-per-core connection since 0.77.0, #183; `entwurf_resume_call` since 0.85.0, #188).** Connect the App to the core once, from a tab of that App: `entwurf hc-app connect`, for an App on this machine or on another ([choose below](#connect-it-and-check-it)). From a tab in the connected App, `entwurf_fresh_call` (#182) and `entwurf_resume_call` (#188) ask the App to put the sibling in the tab immediately after yours. Entwurf requests at most one move and then checks where the App shows the tab. Nothing needs a restart, and an agent runs nothing first. The receipt says what the App was seen to show. Only `placed: adjacent` means the new tab was seen right after the caller's; every other outcome is a view too, none of them undoes the launch, and nothing is retried. A connected App that does not answer, or does not show the caller in exactly one tab for that core, is refused before anything is launched, with no fallback.

- **Connect once per core, or choose standalone.** On a core with nothing connected, a terminal no App adopted launches standalone, as before. A terminal an App adopted is refused before anything starts (`hc-app-not-connected`), and the refusal names `entwurf hc-app connect` and `entwurf hc-app off`, so the tab you expected beside the caller never silently becomes a separate one.
- **Leave the tabs alone while it runs.** Placing the tab does a person's tab work for the agent and is not atomic. Do not open or move tabs until the receipt returns.
- **Closing is not switching.** The App owns a tab it shows: closing that tab, its pane or its space ends the sibling, so it is never left running hidden (the App's policy; closing a tab was measured, a pane or a space was not). Switching tabs closes nothing, and quitting the App (`window.close` on Linux) left the siblings running in the test journey. The App turns `keep` on for a terminal it adopts; if the terminal's holder is lost, the core starts a shell in its place, and that shell is not the sibling surviving. Reopen a sibling with `entwurf_resume_call`.

What has been seen, kept apart from release acceptance: on a test-owned App and core, stand-in callers with a stub runtime placed a sibling right after the caller, a placed sibling called again, and closing one tab ended only that sibling. Separately, a real Pi caller in an App tab opened Claude Code this way: the receipt reported `placed: adjacent`, the App read the new tab back right after the caller's, the nonce-matched callback arrived and the requested first answer came from the same garden id, and the operator saw the adjacent tab on screen (n=1, one host, App 0.1.21 and core 0.1.23). In that fresh-call measurement, other caller and target pairs, an installed bridge, a remote core, two App windows and detaching are not measured. Details, limits and receipts: [Herdr Core rail §3b](../../docs/hc-launch-rail.md#3b-opt-in-herdr-app-placement-of-a-fresh-call-pi-extensionslibhc-app-placementts-182) and the [workbench table](../../docs/workbench-rails.md).

### Connect it and check it

**Already connected? No need to reconnect.** If the core has no App configured and no standalone choice, a fresh call or `entwurf_resume_call` from an App tab stops before opening a terminal. Run `entwurf hc-app connect` or `entwurf hc-app off` once on that core. Terminals outside an App are not affected.

Run these in a Herdr Core terminal. The record belongs to the core that answers on that terminal's own socket, and it is keyed by that core's id, not by the socket path. It is kept on this host under `$XDG_STATE_HOME/entwurf/hc-app/` (else `~/.local/state/entwurf/hc-app/`), never in a dotfile. Entwurf never looks for an App, does not start or restart the App or the core, and edits no environment.

1. **Connect.** *The App on this machine:* in a tab of the App, run `entwurf hc-app connect --socket <absolute path of that App's control socket>`. The App must answer and show this terminal in exactly one tab, by the same check a fresh call makes; only then is the record written. Connect again only when that path or the core changes. The App keeps its socket under its own home: `$HERDR_APP_HOME`, else `$XDG_CONFIG_HOME/herdr-app`, else `~/.config/herdr-app`, as `herdr-app.sock` (Herdr App 0.1.21: [`app_dir`](https://github.com/herdrdev/herdr-app/blob/v0.1.21/src/mods.rs#L64-L68), [`socket`](https://github.com/herdrdev/herdr-app/blob/v0.1.21/src/control.rs#L15-L17)). Entwurf does not read that location for you.

   *The App on another machine:* in a tab of that App that shows this core's terminal, run `entwurf hc-app connect --on <machine> --app <absolute path of the App's executable there>`, for example `--on desk --app /home/me/.local/bin/herdr-app-nixos`. `--app` is the program, not its socket. `<machine>` must be connected in `hc machine ls` on this core; if it is not there, add it first (`hc machine add`). This core runs that program on that machine, only to list its tabs and to move one; the sibling still opens on this core. Between two hosts, a Claude Code caller opened a Pi sibling and later reopened it, and both tabs landed right after the caller's (once each). A bridge started before this version refuses this connection: restart that session or reconnect its MCP server. ([rail §3e](../../docs/hc-launch-rail.md#3e-an-app-on-a-connected-machine-pi-extensionslibhc-app-remotets-170)).
2. **Or choose standalone.** `entwurf hc-app off` records that this core launches standalone, and no App is asked. Use it when you work on that core without the App: the label that marks a terminal as App-adopted stays after the App is closed, so a connected core with the App closed refuses those callers until you open the App or run `off`.
3. **Check, when you want to know.** `entwurf hc-app check` changes no record, terminal or tab and is meant for a person. With an App on another machine it runs that App's `ls` there. It prints the core, this terminal's App seat, `ENTWURF_HC_APP_SOCKET`, the record and what a fresh call from here would do (exit 0 if it would launch, 3 if it would be refused), and where this shell keeps the record. Nobody runs it before a call. A caller reads the record where its own environment puts it (`XDG_STATE_HOME`, else its home); if a refusal names another place than `check` does, the two environments differ.
4. **The variable still decides first.** When the calling harness carries `ENTWURF_HC_APP_SOCKET`, it keeps its 0.76.0 meaning and is used instead of the record ([rail §3b](../../docs/hc-launch-rail.md#3b-opt-in-herdr-app-placement-of-a-fresh-call-pi-extensionslibhc-app-placementts-182)). Setting it is no longer needed.
5. **The receipt says what happened.** A call that asked the App prints a `Herdr App (…)` block with a `placed:` line, and only `placed: adjacent` means the new tab was seen right after the caller's. A receipt without that block was a standalone launch: the App was not asked, and where the App shows that terminal, if at all, is the App's own behaviour, not a promise of the end of the space. A caller that started on an Entwurf from before this change needs one restart to carry it.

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

Not done here, and owned elsewhere since #178: from a core terminal, `entwurf_resume_call` reopens a dormant Pi, pi-durable or Claude Code sibling in a new terminal on that core, and the command `entwurf resume` reopens it in the terminal it was typed in (#180) (the contract; by a tool call from a core, the one reopening measured is a pi-durable target, and a Pi and a Claude Code target were refused `hc-runtime-unresolved`), and `entwurf_fresh_call` opens a new Pi, pi-durable or Claude Code sibling in a new terminal on that core (#181: the contract; the cycle Pi → Claude Code → pi-durable → Pi was measured once each through the public tool, with the launch, the callback and the first task received; the other six caller × target pairs are not measured); neither goes to tmux. The contract, its preconditions (the core's `PATH` among them) and its measurements, taken on another host with Herdr Core 0.1.20, are in the [Herdr Core rail](../../docs/hc-launch-rail.md) and the [workbench table](../../docs/workbench-rails.md). They are a separate evidence set from this guide's.

[App placement](#how-core-the-app-and-entwurf-fit) is shared by fresh calls (#182) and resumes (#188). On a test App and core, one Pi caller reopened a Claude Code, a Pi and a pi-durable sibling this way, once each ([receipts](../../docs/hc-launch-rail.md#3d-herdr-app-placement-on-resume-pi-extensionslibhc-app-launchts-188)).

Unmeasured:

- Core-only `hc` attach
- Terminal-launched `entwurf claude`
- Hosts and architectures other than the laptop; upstream latest (app 0.1.16, core 0.1.21) on an App terminal
- Behavior of a core first started inside a TUI on nixpkgs 0.1.18 (measured only on 0.1.21)
