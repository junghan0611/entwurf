# Herdr Core (hc) rail — same-id resume, fresh call and the placement view

Status: #178's first supported Herdr Core rail cut shipped in 0.70.0; workbench symmetry remains incomplete. Measured on one host (`oracle`) with Herdr Core 0.1.20, n=1 per row; not a release acceptance. Herdr Core source was read at tag `v0.1.20` only. The fresh call (#181, §3a) is a contract with deterministic proof, one launch measured on a private core with a stub runtime (§7, `181/live1`), and three real caller → target cells measured once each with the callback and the first task (§7, `181/live2`); the other six pairs are not measured.

This file owns the Herdr Core mechanism only. The direction, and the table of what is proven for each backend on each workbench, live in [workbench-rails.md](./workbench-rails.md); a claim that differs from that page is repaired there.

This rail is narrow on purpose. It reopens an EXISTING dormant citizen in a terminal of the Herdr Core the caller already sits in, opens a NEW sibling in one (#181), and lets a peers listing show where a core runs a citizen. It does not write a record, deliver messages, start a core, or decide anything about addresses: a fresh sibling becomes a citizen through its own birth, and names itself through its own callback.

## 1. What is in and what is out

| | |
|---|---|
| in | `entwurf resume [<garden-id>]` and `entwurf_resume_call` for `pi`, `pi-durable` and `claude-code`, launched from inside a Herdr Core terminal |
| in | a placement view: where the lister's own tmux server and one operator-named core show a Claude Code or pi-durable citizen, or a Pi whose own witness the listing accepted (§5) |
| in | `entwurf_fresh_call` for `pi`, `pi-durable` and `claude-code`, launched from inside a Herdr Core terminal (#181, §3a) |
| out | any other backend (a Codex or Copilot fresh call is refused as `hc-backend-unsupported`), any remote core, any delivery through hc |

Unchanged by this rail: the record is the sole address; `entwurf_v2` and its delivery decisions; each backend's dormancy and owner proof; the lock; the observation step of a resume.

## 2. Which rail a resume or a fresh call takes

One table, read once at the shared dispatch root (`fresh-call-dispatch.ts`: `selectResumeRail` for a resume, the same two predicates in `dispatchFreshCall`). A marker is "present" when it is non-empty.

| `HC_TERMINAL_ID` or `HC_TERMINAL_SOCKET` | `HERDR_ENV=1` | rail |
|---|---|---|
| present | no | hc |
| present | yes | none — refused as `rail-markers-ambiguous` |
| absent | yes | herdr |
| absent | no | tmux |

No rail falls back to another. The hc rail is SELECTED by either variable and USABLE only with both (a local address such as `t7` and an absolute socket path). Half a context is refused as `hc-context-missing`: by `entwurf resume` before anything is read, locked or reserved; by `entwurf_resume_call` at its launch step, as that verb also does for a missing tmux anchor, with nothing created and a pi-durable reservation withdrawn.

Consequence worth knowing: a tmux pane whose shell inherited `HC_*` from a Herdr Core terminal keeps selecting the hc rail, so a fresh call or a resume from it opens on that core and needs that core's terminal to still be live. Unset the two variables in that shell to return it to tmux.

The tmux resume leaf carries its own guard for a direct caller (`hc-resume-unsupported`), the twin of its herdr guard.

## 3. The launch (`pi-extensions/lib/hc-launch.ts`)

- Transport: one unix-socket connection per request to the caller's own `HC_TERMINAL_SOCKET`, line JSON-RPC. Never the `hc` CLI, which can start a core. No retry, no reconnect.
- Two reads before the one write: `hello {generation: 1}` (another generation is refused), then `terminal.get` of the caller's own terminal, which must be live on that socket.
- One write: `terminal.run` with an absolute `argv[0]`, the record's cwd, a fixed environment, a minted name `entwurf-resume-<16 hex>`, `no_parent: true` and `no_notify: true`. A reopened sibling is nobody's child: it outlives the caller's terminal and sends it no notes.
- `argv[0]` is resolved on the CALLER's `PATH` for `pi` and `claude`; for pi-durable it is the package's own `run.sh` with the closed adopt context.
- The fixed environment empties `PI_SESSION_ID`, `PI_AGENT_ID`, `HERDR_ENV`, `HERDR_PANE_ID`, `HERDR_SOCKET_PATH`, `HERDR_BIN_PATH`, `TMUX` and `TMUX_PANE`. The core cannot delete a variable, only set it, so "empty" is the spelling; Entwurf's readers treat empty as absent.
- The receipt names the core (`id`, `name`), the new terminal, the pid the core reports, the runtime path and the requested cwd. All of it is a VIEW. Both come from that core's own `hello` reply on the socket the launch used (`pi-extensions/lib/hc-launch.ts:510`, `:526`; printed at `entwurf-v2-visible-resume.ts:1381`), so the name is the core's label for itself and only the id tells two cores apart: a private test core on the measured host called itself `oracle`, as the operating core does, under a different id (`live16/`).

What a failed launch may claim (`recovery`):

| class | when |
|---|---|
| `none` | the request was certainly not written, or the core declined it with `invalid_params`, `name_taken` or `config` |
| `left-open` | the core created a terminal whose echo does not match what was asked; its address is named |
| `unknown` | everything else, including `unavailable` and `spawn_failed` |

`unavailable` is `unknown` because the core answers it both before a terminal exists and after the program started, when saving its registry timed out. A pi-durable reservation is withdrawn only on `none`.

## 3a. The fresh call (`pi-extensions/lib/hc-fresh-call.ts`, #181)

The transport, the two reads, the one write and the echo are §3's, through one function (`hcRunOnCallerCore`) both verbs call. What a fresh call adds is what it adds on every rail:

- Inputs: the shared contract (`normalizeFreshCallInputs`), in the shared order and words. A `placement` object is refused as `hc-placement-tmux-rejected`: the sibling opens on the caller's own core or not at all.
- Backends: `pi`, `pi-durable` and `claude-code`. Any other is refused as `hc-backend-unsupported` before anything is read.
- Start directory: the requested one; else a record-backed Codex caller's record cwd, refused as `codex-caller-cwd-unavailable` when it has none; else the calling process's own. Always sent, and never replaced: a path that is relative, missing or not a directory is refused by name.
- `argv`: an absolute runtime (`pi` / `claude` from the CALLER's `PATH`, or this package's `run.sh` for pi-durable after the fresh pi-durable preflight), then the backend's shared dialect (`composeBackendArgs`) with the framed first-turn prompt as one argument. `terminal.run` is an exec, so nothing is folded onto one line.
- Environment: §3's fixed empties plus the callback pair (`ENTWURF_CALLBACK_TARGET`, `ENTWURF_CALLBACK_NONCE`).
- Name: `entwurf-fresh-<16 hex>`, random and unrelated to the nonce.
- Receipt: the core, the new terminal, the pid the core reports, the runtime path, the directory and its source, and the nonce. A LAUNCH: not a started runtime, a first turn or a delivered task. The sibling's garden id arrives in its callback's sender envelope. A failure whose recovery is `left-open` or `unknown` also prints the nonce, the only way to recognise a sibling that did start; nothing is retried.

An hc marker together with `HERDR_ENV=1` is refused as `rail-markers-ambiguous` before any other question, as for a resume.

Who can call it: any of the three whose bridge carries this code. Each bridge inherits the terminal's `HC_TERMINAL_*` (Pi's MCP and pi-durable's contact pass their environment on; Claude Code's measured in L11), but Pi and pi-durable load the COMPILED bridge, so they carry #181 only on bytes built from this source: on the measured host the operating `dist` was rebuilt at `24791c3f` on 2026-12-07, and a Pi or pi-durable started before that build keeps its older bytes until it restarts. The caller × target table and its proof levels are [workbench-rails.md Table 1a](./workbench-rails.md#table-1a--181-fresh-call-and-retire-from-a-herdr-core-terminal).

What admits a caller is what admits a resume: the marker pair §2 selects, and a `terminal.get` that finds that terminal live on the core answering that socket. It does not prove that the calling process runs in that terminal, and nothing here tries to: a valid pair inherited into a tmux pane opens on that core (§2). A contradictory, incomplete or dead pair opens nothing and falls back to nothing.

## 4. Observation is the backend's, not the core's

After the launch the existing same-id observation runs unchanged: pi — the control socket answers under the same id; pi-durable — a child adopted this call's reservation; Claude Code — a NEW live process re-armed the receiver marker, and that process is the terminal's own (the pid `terminal.run` reported). A core that reports no pid yields `pane-process-unread`. The core's own status for a terminal is not consulted.

A pi or Claude Code resume that ends `resume-unobserved` closes with the setup note, naming `terminal X` and the requested cwd: [mux-launch-rail.md §12-a](./mux-launch-rail.md#12-a-the-setup-note-178-2026-11-29) owns it.

Keep these apart; one does not imply the next: launch receipt, observation receipt, recall of earlier conversation, a real `entwurf_v2` round trip, and visibility in the Herdr App.

## 5. The placement view

Shown beside the garden id by `entwurf_peers` / `entwurf peer-facts`, and by the `entwurf resume` list: on the line under the list for the row under the cursor (a place, `none` or `ambiguous`; whole, or cut with `~` after a bookmark's name has its five cells), and as a column after the activity time where the terminal is wide enough and a row in the directory scope shown has a real place (a scope of only `none`, `ambiguous` and `unobserved` rows draws no column, a sibling the default view hides adds none, and typing a search moves none). A sibling that is not open has no owner process to join and reads `unobserved` in a peers listing; the list prints nothing for that word, neither ` at ` on the line nor a word in the column, where its cell is blank. A place is shown for a sibling that is open now — which is not a statement about whether it can be reopened. The list reuses the listing it already reads; typing never searches the word, and it never filters, orders or chooses a row (`resume-picker-rows.test.ts` `RESUMEROWS-PLACEMENT-VIEW`, `resume-picker.test.ts` `RESUMEPICK-PLACEMENT-*`). It is computed for each listing and stored nowhere, so an old location cannot be shown as current. It is never an address, a liveness answer or an authority, and no send or launch path imports it (`hc-placement-wiring.test.ts` `HCP-VIEW-NOT-DISPATCH` holds the direct imports).

Three owners can hold a citizen, each read at most once per listing, each only from an explicit source:

| owner | read when | how | key |
|---|---|---|---|
| herdr | `HERDR_ENV=1` and `HERDR_BIN_PATH` | `pane list` | the official `agent_session` report (`docs/mux-launch-rail.md` §7) |
| tmux | `TMUX` is set — the lister's OWN server only | one `tmux list-panes -a`, no `-S`/`-L` | `pane_pid` |
| hc | `ENTWURF_HC_PLACEMENT_SOCKET=<absolute path>` — operator opt-in | one `hello`, one `terminal.list` | terminal `pid`, local live terminals only |

The tmux and hc joins compare that pid with the citizen's ACTIVE receiver owner — the owner the `receiver` column itself calls `active`. For Claude Code and pi-durable, that owner is the citizen's own process (`claude`; the pi-durable host `run.sh` execs into), so it is the very pid the terminal or pane reports. Pi has no receiver marker; its owner is the process named by the witness this listing accepted (next paragraph), and a Pi with no accepted witness is not claimed by these two owners.

**Pi's owner (#178 G3, `pi-owner-pass.ts`).** A Pi's `get_info` carries a witness it reads about itself from the literal `/proc/self`: its pid, its start tick, and its pid and mount namespaces (`proc-witness.ts`; Linux only, omitted when it cannot be read, never read through `ps`). When a tmux pane or a core terminal was read, the listing makes at most one attempt per live Pi it observes, at the socket path of the directory its own scan read, inspected again right before the connect. A renewing Pi is not asked. An owner is accepted only when the reply's garden and native session are this listing's record's, the witness's namespaces equal the lister's own (read through `self`), and the local `/proc/<pid>` has the same start tick and namespaces. One expiry of 500 ms, counted from the pass's entry, covers the pass: nothing connects at or after it, the pass's own wait ends at it, a reply that is already late is not validated, and an owner is published only if the clock still reads before it after the reply was validated and joined. That bounds what is asked for and accepted; it is not a hard bound on wall time, since a synchronous stall of the host is outside any timer. No retry. Every failure is no owner, and these two owners then answer `unobserved` for that Pi; what herdr saw of it is unchanged. Only the ids and the witness are read from the reply, so a listing's `cwd` and `model` still come from the record. The witness is what the answering process says about itself: the join shows that a local process with that pid, start tick and namespaces exists, not which process answered the socket. Gates `PIOWN-*`. Measured n=1 for one seat, a real Pi that is its tmux pane's own process (placed on these bytes, `unobserved` on earlier ones), and for three scripted mismatches; the cells and their limits are in [workbench-rails.md](./workbench-rails.md) G3.

The tmux owner looks once more when that pid misses, for a citizen started by hand at a pane's shell (`owner-foreground.ts`). It claims the pane only for the LEADER of the pane's foreground job: the owner's pid is its process group, and that group is the foreground group of its controlling tty; that tty is the pane's tty, compared as a device (the listing carries `#{pane_tty}`, read with one `stat` per pane); the owner's session is the pane's own process; this process, the owner and the tmux server (`#{pid}`) share one mount and one pid namespace; and the owner's start time equals the receiver marker's key in two reads of `/proc/<pid>/stat` that agree. That says the pane's foreground job is this citizen, not whose bytes are on the screen. A citizen in the background or suspended behind the shell, or a member of the foreground group that does not lead it, reads `unobserved`, as does any failed read; `none` needs both reads to agree, every pane's tty read, and neither the owner's tty nor its session in any pane. An owner with no controlling tty is on no pane's tty: `none` when its session is no pane's either, `unobserved` when its session is a pane's own process. An unread pane forbids `none`, not a place: a citizen whose tty and session both name one pane that was read is placed there. The device compare is held by the gate and by an independent oracle (616 device numbers built with glibc's `makedev`, 231 of them negative as a signed `tty_nr`; lab `oracle-devkey/`, at `c67711e0`); the ttys measured live had minors under 256 only, and that the kernel packs `tty_nr` as glibc does was not read on that host. Linux only: a marker key of another kind reads `unobserved` on a pid miss, a branch the gate has run on Linux alone and never on another system. hc has no such second join.

The column is the fold of the three answers (`placement-compose.ts`):

| value | meaning |
|---|---|
| `tmux <session>:<window>`, `herdr <pane>`, `hc <core>/<terminal>` | exactly one owner saw the citizen there |
| `ambiguous` | an owner reports the key twice, two owners see it in different places, or two citizens are shown in one pid-joined place |
| `none` | herdr, tmux AND hc were all read for this citizen and none has it |
| `unobserved` | anything else: at least one owner did not look |

So `none` still means "read, and not there", and it is rare: a lister that can read only one owner prints `unobserved`. A Claude Code or pi-durable citizen with no active owner, and a Pi with no accepted witness, can no longer read `none` at all, because tmux and hc cannot look for them; a Pi whose witness was accepted can, when all three owners were read and none has it. A herdr sighting still places a citizen whatever these two owners could not look for. Before #178 a herdr-only listing printed `none` for a citizen in none of its panes; it prints `unobserved` now.

The hc opt-in variable:

| `ENTWURF_HC_PLACEMENT_SOCKET` | result |
|---|---|
| unset or empty | hc is not read |
| names a path that does not exist | hc is not read |
| the core does not answer, answers an error, or speaks another generation | hc is not read; no retry, no other endpoint |
| not absolute, or contains NUL | `HcPlacementConfigError: hc-placement-socket-malformed` — that listing stops |
| exists but is not a unix socket (a symlink to one included) | `HcPlacementConfigError: hc-placement-socket-not-a-socket` — that listing stops |

It is a same-host view input only. It is not a launch input, not an address, not liveness, and not part of remote pairing. The launch socket `HC_TERMINAL_SOCKET` is deliberately NOT borrowed: a lister inside a Herdr Core terminal that has not set the variable reads `unobserved` for hc.

## 6. Premises and known limits

- **PATH inside a core-started program.** A program a core starts has the CORE's environment. On the measured host the core's `PATH` (the user manager's) held neither `entwurf` nor `pi` nor `claude`. The resume itself resolves the runtime on the CALLER's `PATH`, so a human shell with a normal `PATH` works; a reopened citizen's own shell may not find `entwurf`. Measured for the CLI (L-9, n=1): in a Herdr Core terminal with the core's `PATH` untouched, `~/.local/bin/entwurf resume <a dormant Claude Code citizen>` exits 4 with `launch-refused … hc-runtime-unresolved` and no terminal is created; the same line after adding the two bin directories to `PATH` reopens it. A resume call made BY a core-started citizen (`entwurf_resume_call` in its bridge) meets the same caller-`PATH` condition and refuses the same way for a Pi and for a Claude Code target (`live18/`, n=1 each: a Claude Code caller the core had started, on GLG's own typed request; `launch-refused`, `hc-runtime-unresolved`, nothing created); the one tool call that launched (`live11-pathB/`) had a pi-durable target, whose runtime resolved on that caller's `PATH`. Measured for a pi-durable target by the CLI (`live16/`, n=1, a private test core): on a `PATH` that held `node` and none of `entwurf`, `pi`, `claude` or `hc`, `entwurf` run by its absolute path, with the operator's `HOME` given to that one program, launched and observed `adopted`; pi-durable's runtime is the package's own `run.sh` by absolute path. A `PATH` without `node` is unmeasured. Entwurf adds no resolver or fallback for this; it is an operating premise (put the bins on the core's start `PATH`).
- **Same host is a documented contract.** Nothing can verify that the named socket belongs to a core on this host. Never name a forwarded remote socket: its local-address rows carry another machine's pids.
- **One pid numbering is a premise too.** The placement view assumes all of the following run on one local host **and share one pid numbering**: the lister; the seat index (the lister's own tmux server, and an operator-named core); every marker owner. Same host alone is not enough. A tmux server or core in another pid namespace reports pane and terminal pids in its own numbering. G3's join compares the witness a Pi gives about itself with the lister's own view of that pid; it does not prove which process answered, and it does not certify the seat server. Not certified by G3: the seat server's numbering; and the Claude Code and pi-durable marker joins, where `readMetaReceiverMarker` checks the marker's pid and key in the lister's view and does not establish the writer's namespace. In an installation that shares marker roots across pid namespaces, that is a real evidence gap: not measured, and outside the supported shared-pid-numbering premise. G3 makes no container claim and does not support a forwarded hc socket.
- **Waiting.** A core that does not answer costs up to 2 s for each of the two reads, and tmux up to 2 s: a listing can wait about 6 s in the worst case. A core with registered machines may spend up to 3 s per machine inside `terminal.list`, so with the 2 s bound it can read `unobserved` every time — the safe side.
- **A mis-set variable stops listings in that shell**, the no-argument `entwurf resume` list included. `entwurf resume <garden-id>` does not list and is unaffected.
- **Two panes of one window print the same `tmux <session>:<window>`.** The pane id is in the `peer-facts` export, not in the column.
- **Environment reach of the opt-in variable** is whatever environment the listing process has. `entwurf peer-facts` from a shell: measured. `entwurf_peers` inside a running MCP bridge: measured for one Claude Code citizen started with the variable in its environment (L-8, n=1 — its listing showed `hc oracle/t1g` and its own `tmux entwurf:9`). A bridge's environment is fixed when its harness starts it, so a citizen started without the variable, or started by a core (the core's environment), does not have it. A pi-durable citizen's compiled bridge, started with the variable: measured (L-10, n=1). Codex and Pi bridges: unverified. In a development checkout Pi and pi-durable citizens run the compiled bridge and Claude Code citizens the source, so the compiled one shows any of this only after `pnpm run build-bridge`.
- **A citizen started by hand from a shell in a Herdr Core terminal does not join**: the terminal's process is the shell, and the core reports no tty to compare. In a tmux pane it joins only as the foreground job's leader (§5); in the background it reads `unobserved`. Measured on a live tmux listing, n=1 (`live14/`): two pi-durable citizens running behind their pane's shell and one hand-started Claude Code placed; the Claude Code `unobserved` while suspended behind a foreground program and placed again after `fg`.
- **Herdr App status is not an Entwurf fact.** The App's Inbox lists what a program self-reports to the core. On the measured host Claude Code and Pi terminals appeared there and pi-durable's did not, while all three terminals were visible; that was before pi-durable reported any status (`live3/`). A private test core has since shown pi-durable's `idle` and its clear on quit (`live12/`); the App's Inbox was not looked at again. Entwurf uses none of that for liveness, delivery or placement.
- **pi-durable's program status is a view, and under-reports.** The pi-durable TUI reports its ROOT conversation's run state to the terminal as an OSC 7501 program status (`pi/pi-durable/src/experimental/durable/program-status.ts`: working, done, idle, error with a reason code, or clear; never a prompt, an answer, an error text or a session name). Nothing in Entwurf reads it as placement, liveness or a delivery input. A run that starts and ends between two values of the root watch puts no `working` on the wire, so a turn wait on that terminal (`hc send --wait`, `terminal.wait`) would not see that turn; Entwurf uses no such wait, and nothing should be built on one. Such a run is reported when it fails, by its failure, and when it answers after a failure, by that failure going away; one that answers with no failure on record before it leaves no trace. `live12/` measured the miss this targets (the screen said `No answer: model_error` while the status stayed `idle`); the same case run again at `95662727` showed `error` with `model_error` beside the same screen (`live14/`, n=1). A continue with nothing to answer reads `idle` there and draws no notice on the screen; the two read one list (`RESTING_REASONS`). A private test core showed `idle` and the clear at quit (`live12/`, n=1), that one `error` (`live14/`), and `working` then `done` for one prompt, with the screen's answer beside `done` (`live15/`, n=1), and `working` then `idle` for a run the user stopped before any output (`live16/`, n=1); the App's view is not measured.
- **pi-durable** may leave a detached helper after a terminal is killed; this rail never kills a terminal.

## 7. Evidence

Local lab receipts on the implementing host — #178's from 2026-11-28 under `~/.local/share/entwurf-lab/178/`, #181's from 2026-12-07 under `181/`; they do not travel with the repository:

| receipt | what it holds |
|---|---|
| `red/` | before: `entwurf resume` in a Herdr Core terminal exits 4 `no-tmux-context` |
| `live1/` | pi-durable, born and reopened in hc by the human CLI; adopted, recall, v2 round trip, survives the caller's terminal |
| `live2/` | Claude Code, same; marker owner pid equals the `terminal.run` pid; Bash and MCP tools work; a resume call asked of an hc citizen over mail was declined by that citizen (the tool needs its operator's own request) |
| `live3/` | citizens born in tmux reopened in hc: Claude Code, pi-durable, Pi; GLG's App observation |
| `live7/` | placement: control, hc opt-in, tmux, both; a citizen born in hc reopened in tmux |
| `live8/` | the no-argument picker typed in a Herdr Core terminal (narrowed to one test citizen, Enter, socket answered); the opt-in variable reaching `entwurf_peers` in a Claude Code citizen's bridge |
| `live9/` | the core's own `PATH`: resume refused `hc-runtime-unresolved`, then reopened with the supplement; pi-durable owner pid equals the `terminal.run` pid and the tmux `pane_pid`; pi-durable rows `tmux entwurf:9` and `hc oracle/t1w` |
| `live10/` | the COMPILED bridge: a pi-durable citizen's `entwurf_peers`, on a dist built from the candidate, shows `hc oracle/t1g` and its own `tmux lab178:2` |
| `live12/` | a private test core, no viewer, no model: Pi and pi-durable each report `idle` and clear on quit; Claude Code sends the support query and no status on its first-run screen; a run that failed at once left pi-durable's status `idle` beside the screen's error |
| `live13/` | at `4d3a0f02`, on the operating core with test terminals only: a stand-in shell reopened Claude Code (`receiver-armed`) and Pi (control socket answered) by the CLI; a Claude Code caller declined a resume request relayed by sibling mail, so the tool-caller cells for Pi and Claude Code stay unmeasured; each of the three reopened citizens asked a peer first, was answered, and returned the reply's code word (pi-durable on an earlier compiled bridge) |
| `live14/` | at `95662727`: from a tmux shell, two pi-durable citizens running behind their pane's shell and a hand-started Claude Code placed in their panes (the owners' `/proc` read ten seconds after the listing); the Claude Code `unobserved` while suspended behind a foreground program; in a private test core, pi-durable's status `error` with `model_error` for a run that failed at once |
| `live15/` | code equal to `4b714565`: in a tmux pane, a Claude Code under a shell with job control off and one that is a foreground member under `sh` both read `unobserved`; in a private test core with no viewer, a logged-in Claude Code reports by itself `idle`, `working` then `done` for one prompt, `working` again after a local `/exit`, and clear; pi-durable reports `idle`, `working`, `done` and clear for one prompt |
| `live16/` | at `4a8024ab`: the resume list in a tmux pane showed placed rows as `tmux <session>:<window>` and nothing for a row that is not open or for two live Pi rows; in a private test core, a pi-durable resume by the CLI under the core's own `PATH` (with `node` on it) launched and was `adopted`, the receipt naming that core `oracle` under its own id; a pi-durable run stopped by the user before any output read `working` then `idle`; a Claude Code started in manual permission mode for that launch ran a Bash command and a file write without asking, read `working` then `done`, and never `blocked` |
| `live17/` | at `4d322951` (the run began at `c67711e0`): a pi-durable that is its tmux pane's own process placed; the same citizen typed behind the pane's shell placed as the foreground job leader and `unobserved` when stopped behind a foreground program, with job control off, and as a member under `sh`; a pi-durable in a private test core `unobserved` with the opt-in unset and `hc-terminal` with it set, from a tmux shell and from a terminal of that core; the MCP view of a Claude Code started on tip source equal to the CLI for its 32 rows |
| `live18/` | on the operating core: `entwurf_resume_call` from a Claude Code the core had started, typed by GLG, refused `hc-runtime-unresolved` for a Pi target and for a Claude Code target; nothing created |
| `live19/` | at `4d322951`: a live Pi that is its tmux pane's own process read `unobserved` (no Pi owner pid source); in a private test core Pi reported `idle`, `working`, `done` and clear for one prompt, the screen's answer beside `done`; a Claude Code in manual permission mode asked for a tool it did not have reached no prompt and no `blocked`; started without the user settings for that launch, it showed no status at a startup dialog, `blocked` with kind `permission` at a Bash permission prompt, and `idle` after the prompt was refused |
| `181/live2/` | #181, 2026-12-07, at `24791c3f` with the operating bridge `dist` rebuilt at that SHA, on a separate test core started with the operator's login environment (plain spawn, private runtime directory; the operating core untouched): the cycle Pi → Claude Code → pi-durable → Pi, each caller's `entwurf_fresh_call` typed by GLG at its terminal. Per cell: the tool call in the caller's transcript, the launch receipt (one `terminal.run`, its nonce in the target's environment), the nonce-matched callback naming the new garden id (Pi: control socket; Claude Code and pi-durable: mailbox) and the first task's code word after it. pi-durable's own tool call was read after a clean close from a byte-identical copy of its session, through the SDK. Not measured: the six other pairs, the operating core's own `PATH`, retire |
| `181/live1/` | #181, 2026-12-07, uncommitted candidate on `01cdd550`, isolated private core (no operator HOME, store or credential): a stand-in caller in terminal t1 called `dispatchFreshCall` for `claude-code` with a fixture caller id passed as a bare argument (no record exists for it; nothing resolved it); exactly one new terminal `entwurf-fresh-<16 hex>`; the core's pid, the echoed argv and cwd matched; a STUB `claude` recorded the framed prompt as one argument with no nonce in it, the callback pair with the receipt's nonce in its env and the identity carriers empty. Not measured: a real runtime's callback and first task, the MCP tool surface, pi and pi-durable |
| `live11-pathB/` | `entwurf_resume_call` made by a Claude Code citizen seated in a Herdr Core terminal, on GLG's own request there, for a pi-durable target: one `terminal.run`, adopted. The caller's bridge was the source it had loaded earlier, not the candidate. App visibility, recall and the v2 round trip are separate, human-observed or relayed |

Not measured: a reopening by `entwurf_resume_call` from an hc-seated citizen for any caller and target other than that one pair (the two other calls measured were refusals, `hc-runtime-unresolved`, for a Pi and a Claude Code target); a human at the App's keyboard driving the picker; a core started from a tmux or herdr seat; two cores on one host; a herdr-seated lister with the hc variable.

Gates: `check-entwurf-v2-visible-resume` (beside tests `hc-launch`, `hc-placement`, `hc-placement-wiring`, `placement-compose`, `owner-foreground`, `resume-cli`), `check-fresh-call-provider` (beside tests `fresh-call-dispatch`, `hc-fresh-call`), `check-fresh-call-dispatch`, `check-mux-resume-call`, `check-herdr-placement`, `check-install-surface`. Mutant manifests: `scripts/mutants/hc-launch.json`, `hc-fresh-call.json`, `hc-placement.json`.
