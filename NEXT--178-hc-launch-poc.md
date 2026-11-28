# NEXT--178-hc-launch-poc — workbench rails (branch lane)

Branch `178-hc-launch-poc`. Delete this file before any merge. The direction and the table of claims are in [docs/workbench-rails.md](./docs/workbench-rails.md); this file holds only who does what, the active stage and the next gap. Checkpoint history is in issue #178 and the lab ledger. The earlier body of this file (Herdr Core start hazards, the v0.1.20 source reading, the test citizens) is at `git show c286382a:NEXT--178-hc-launch-poc.md`.

## Roles (routable garden ids)

- Single branch writer: `20261128T113335-bf156a`. Edits, tests and freezes; does not commit.
- Practical coordinator: `20261126T081804-885314`. Routes reviews, runs PARTIAL and FULL, commits and pushes the branch.
- Ops coordinator: `20261014T212756-68bd94`. Carries GLG's decisions.
- Reviewers, read-only: `20261128T115136-29f14e`, `20261128T121810-b48126`, ASTRA `20261021T184815-46e595`.
- Operating siblings are never test targets and are never retired.

## Active stage

Target 0.70.0; backends Pi, pi-durable and Claude Code only. Checkpoint 12 is `c286382a` (FULL green there, inherited from 885314). Checkpoint 13 is docs only: the direction page and its links. Checkpoint 14 is `95662727`: the tmux foreground join (G4) and the unseen failed run's status, both measured live at that commit (`live14/`, n=1). Checkpoint 15 is `a743de87` (the tty number's range, and `live14/` in the docs); checkpoint 16 is `4b714565` (the qualification self-test counts oracle clones in a root of its own run). Not main, not a release preparation, and no "release ready" call.

## Next executable gap

1. **Placement rows on the branch tip: measured (`live14/`, `live17/`).** A direct-process Claude Code and pi-durable row, the rows behind a pane's shell with their negatives, and a pi-durable in a private test core with and without `ENTWURF_HC_PLACEMENT_SOCKET`, from a tmux shell and from inside that core. Left here: `ambiguous` live; a Claude Code target in a core terminal at the tip; an abort after output has started, which one driver failure left unmeasured (`live17/`: test citizen `9f9443` was ended by signal and reads `receiver: inactive`, with its owner file and an un-checkpointed WAL in its session directory; whether it reopens cleanly was not tried).
2. **Core status handshake, on a test core only.** For pi-durable `idle`, `working`, `done`, `error` and clear are measured, a logged-in Claude Code reports `idle`, `working`, `done` and clear by itself, and Pi's `working` and `done` are measured (`live12/`, `live14/`, `live15/`, `live19/`). Left: Pi's `error` (the dormant Pi test citizen `ea3378` is free to use; a failing model id on the argv would write into its transcript, so another way is needed); `blocked` for Pi, and the kinds `question` and `auth`. Claude Code's `blocked` with kind `permission` is measured on a launch that did not load the user settings (`live19/`). A pi-durable user stop back to `idle` is measured (`live16/`). Any hc call can start a core: follow the Isolation section of `live12/RECEIPT.md` (a private core, every call through the guarded `hc()`, the teardown check), never the operating core. That receipt is a host-local lab file; it is the procedure until a document owns it.

Waiting for GLG, nothing to start meanwhile:
- G1 for an operating lister (restart on current bytes, plus one stale negative); the test-lister half is measured (`live17/`).
- G2: where the opt-in variable is deployed, and whether `HC_TERMINAL_SOCKET` may be borrowed.
- G3 LIVE: the code is in (gate only, `PIOWN-*`). Each cell of `docs/workbench-rails.md` G3 "Next" needs GLG's approval and test-owned citizens and sockets.
- Setup note LIVE: the note is in (gate only, `SETUP-NOTE-*`; `docs/mux-launch-rail.md` §12-a). No run is planned for it: the next approved run that ends `resume-unobserved` should show it, and the person reads the seat and answers nothing through Entwurf.
- Whether pi-durable must report `blocked` and a session name as Pi does.
- What "every sibling appears" means for the MCP view.

## Push windows

2026-11-29 00:00, 03:00 and 06:00 KST. A verified checkpoint only, this branch only.

## Do not touch

Operating citizens, the operating core and its App sessions, the operator's profile, Home Manager, SSH config and keys, `entwurf_v2` delivery, #156, #170. No tag, release or main. Tokens and whole environments are never printed: variable names only.
