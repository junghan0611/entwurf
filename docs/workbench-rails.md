# Workbench rails — one sibling, any workbench

Status: direction for #178, first shipment target 0.70.0. This page is the canonical symmetry table. It states claims and the proof each one has today, not a release acceptance. Chronology and raw receipts belong to issue #178 and its lab notes. The mechanism of each rail is in [hc-launch-rail.md](./hc-launch-rail.md), [herdr-launch-rail.md](./herdr-launch-rail.md) and [mux-launch-rail.md](./mux-launch-rail.md).

## Why this page steers Entwurf

The tools are moving toward agent workbenches that carry a multiplexer inside them: Herdr Core with its App, and Rex. Each of them polishes its own mux rail and leaves the agents themselves (Pi, Claude Code and others) as they are. Entwurf does not follow any one of those rails. It keeps the one thing that is the same on all of them: a sibling is asked, called, declines or answers at one address, whichever workbench it sits on. With that held, tmux, Rex, Herdr and Herdr Core are no different from each other. Reading a rail's state, or reopening through a terminal protocol, are things Entwurf may take in or apply; they never replace the address.

The operator is moving off tmux toward multiplexer-aware workbenches, so this is a turning point. It is worth more for reach than adding a protocol such as ACP.

## The workbench can change; the citizen does not

A sibling's garden id is not a tmux pane, a Herdr Core terminal, a Herdr workspace, a restore command or an app's agent label. A named sibling stops through its own lifecycle and reopens on a supported workbench under the same record and the same native session. It keeps being asked and answering at the same address.

The steps below are separate facts, and no one of them proves another:
- the launch receipt
- the owner or adoption observation
- the place shown
- recall of the earlier conversation
- the actual delivery
- the reply

Nothing here moves a live process, invents an address, adds a second harness, or makes a status an authority. A failed or missing observation is not a location.

## Scope

- **Backends:** Pi, pi-durable and Claude Code, and no others. Other backends keep their existing contracts and verification; this page does not extend them.
- **Workbenches:**
  - tmux and Herdr Core (with its App) are the active transition;
  - the Herdr TUI rail is carried as an existing regression and comparison rail;
  - Rex and OSC 7577 (#177) are separate integration questions, not rails admitted by analogy.
- **OSC 7501** is a program status view. It is never a placement, identity, liveness or delivery input.
- **Symmetry rule:** what the operator and a sibling see must be the same for all three backends. A transport may differ; behavior that looks the same does not need the same implementation. An asymmetry is a gap to close, never a backend difference to document away.

## Proof levels

Every cell carries one of these:

| level | meaning |
|---|---|
| **M** | measured: the receipt is named, and its candidate, host, caller, target and n are in the evidence key below |
| **R** | read from source (`file:line`); not run |
| **R + gate** | read, and held by a deterministic test on built fixtures; not a live observation |
| **U** | unmeasured |
| **GAP** | a known gap, with its cause and the next evidence |
| **OUT** | deliberately out of scope, with the reason |

A cell is never promoted from an outline, a neighbouring cell, or an earlier candidate's receipt. Every M on this page was taken on an earlier candidate than the branch tip; none is a measurement of the 0.70.0 candidate.

## Evidence key

Lab receipts are host-local (`oracle`, under the #178 lab directory) and do not travel with the repository; each is cited by its name. Herdr Core was 0.1.20 in every `L` row. All rows are 2026-11-28, n=1 per target unless stated.

| key | receipt | candidate | caller or surface → target | what it holds |
|---|---|---|---|---|
| L1 | `live1/RECEIPT.md` | checkpoint 1 working tree | stand-in shell in a Herdr Core terminal, CLI → pi-durable `a05627` born in Herdr Core | adopted; code word recalled (ACK2, ACK3); v2 round trip |
| L3 | `live3/RECEIPT.md` | `f0f251b9` | fresh: one Claude Code citizen `b48126` in tmux, tool → Pi, Claude Code, pi-durable. Resume: a stand-in shell script in a Herdr Core terminal with `PATH` supplemented, `entwurf resume <id>` → each of the three, tmux-born and dormant | three launch receipts; socket answered / `receiver-armed` / `adopted`; three `ACK2` code-word replies to the tmux writer; GLG's App and Idle-list observations |
| L7 | `live7/RECEIPT.md` | checkpoint 4 working tree | tmux shell, CLI → Claude Code `5541ae` born in Herdr Core | reopened in tmux, `receiver-armed`; placement rows with and without the opt-in |
| L8 | `live8/RECEIPT.md` | `99f1f5c8` | (a) the picker typed in a Herdr Core terminal → Pi `ea3378`; (b) `entwurf_peers` in a Claude Code bridge started with the opt-in | (a) reopened, socket answered; (b) rows `hc oracle/t1g` and `tmux entwurf:9` |
| L9 | `live9/RECEIPT.md` | working tree on `99f1f5c8` | (A) CLI under the core's own `PATH` → Claude Code; (B) `peer-facts` from a tmux shell with the opt-in | (A) exit 4 `hc-runtime-unresolved`, then reopened with `PATH` supplemented; (B) pi-durable `tmux entwurf:9` then `hc oracle/t1w`, Claude Code `hc oracle/t1g` and `hc oracle/t1r` |
| L10 | `live10/RECEIPT.md` | dist built from `56ca6f28` | `entwurf_peers` in a compiled pi-durable bridge started with the opt-in | rows `hc oracle/t1g` and its own `tmux lab178:2` |
| L11 | `live11-pathB/RECEIPT.md` | caller bytes loaded 12:53, about `f0f251b9` (TypeScript source, not the shared dist) | Claude Code `d9ecc0` in a Herdr Core terminal, `entwurf_resume_call` on GLG's own request → pi-durable `a05627` | launch receipt and `adopted` from the tool's text; App visibility and recall are GLG's observations; the v2 round trip is relayed by `68bd94` |
| L12 | `live12/RECEIPT.md` | carrier at `c286382a`; Pi 1.6.1; Claude Code 2.1.332 | each program started in a private test core with no viewer attached, no model and no credential; ×2 runs each | the core's `status` events and the raw OSC 7501 bytes each program wrote and was sent |
| L13 | `live13/RECEIPT.md` | `4d3a0f02` at the start; five files of the next checkpoint changed in the tree during the run, none on the resume, delivery or bridge path. Bytes loaded: the CLI ran the checkout; Claude Code `d9ecc0`'s bridge was TypeScript source at `4d3a0f02`; Pi `ea3378`'s was the dist built 22:24:37 (code equal to `4d3a0f02`, relayed by `885314`); pi-durable `a05627`'s was the dist of 18:12, not the tip | the operating core, test terminals and test citizens only. (1) a stand-in shell (`resume.sh`) with `PATH` supplemented → Claude Code `d9ecc0`, then Pi `ea3378`; (2) a request relayed by sibling mail to the Claude Code caller `d9ecc0`; (3) each of the three reopened citizens told, by `b48126` typing through `hc send` and saying so, to ask `b48126` in its tmux seat | (1) `receiver-armed`; the control socket answered; (2) the tool was not called; (3) three asks, three replies, three acknowledgements carrying a code word that existed only in the reply |
| L14 | `live14/RECEIPT.md` | `95662727`, clean at start and end | (1) `peer-facts` once from a tmux shell, opt-in unset; (2) Claude Code `8a42f3` typed by hand in a scratch bash pane, no model turn; (3) pi-durable in a private test core, no viewer, no credential, ×2 runs | (1) two pi-durable rows placed that run behind their pane's shell (who started them was not observed), `/proc` of both owners read ten seconds after the listing; (2) placed, `unobserved` while suspended behind a foreground `sleep`, placed again after `fg`, `unobserved` after exit; (3) `error` with `model_error` after one line, no new status event after a second line, clear on quit |
| L15 | `live15/RECEIPT.md` | code equal to `4b714565` (the tree moved during the run by three docs files only); Claude Code 2.1.332; carrier `program-status.js` 6a03d1a6… | test citizens only. (1, 2) Claude Code `8a42f3` in a scratch tmux pane, no prompt submitted; (3) the same Claude Code, logged in, in a private test core with no viewer, ×2 runs, no model turn; (4) pi-durable `9f9443` reopened in a private test core with no viewer, one prompt; (5) the Claude Code of (3) again, one prompt; (6) `blocked`: not run, because the session ran with permissions bypassed and the setting was not to be changed. In (3), (4) and (5) the operator's login reached the program through its own `HOME` only | (1) a shell with job control off: `unobserved`; (2) a foreground member under `sh`: `unobserved`; (3) the query answered, `idle`, `working` after a local `/exit`, clear; (4) `idle`, `working`, `done`, clear, the screen's answer beside `done`; (5) `idle`, `working`, `done` held 72 s, the screen's answer beside it, then `working` and clear on `/exit` |
| L16 | `live16/RECEIPT.md` | `4a8024ab`, clean at start and end; its code equals `4b714565` (relayed by `885314`) | (1) `entwurf resume` with no argument in a scratch tmux pane 200 columns wide, opt-in unset; nothing chosen; (2) in a private test core with no viewer, a stand-in shell on the core's own `PATH` (it held `node` and none of `entwurf`, `pi`, `claude`, `hc`) ran `entwurf` by its absolute path, with the operator's `HOME` given to that one program → pi-durable `9f9443`; (3) the same pi-durable in a private test core, one prompt, stopped with Esc before any output; (7, 8) Claude Code `8a42f3` in a private test core, started with `--permission-mode default` for that launch only (status line "manual mode on"), one prompt each: a Bash `true`, then a file write outside its cwd and inside the disposable root; case 8 at `6953bff1` | (1) six rows with `tmux <session>:<window>` in the column, `at tmux …` on a placed selected line, nothing for a row that is not open, and nothing for two live Pi rows; (2) exit 0, a new terminal, `adopted`; (3) `working` then `idle`, clear on quit; (7, 8) no permission prompt appeared and the action ran; `working` then `done`, the screen agreeing; no `blocked` in the events or in the bytes |
| L17 | `live17/RECEIPT.md` | `c67711e0` at the start and `4d322951` from 03:08; the difference is docs only (relayed by `885314`) | test citizens only: pi-durable `9f9443`, Claude Code `8a42f3`. (2a) pi-durable reopened by the CLI into a scratch tmux pane; (1) the same pi-durable typed by hand behind that pane's shell, no prompt; (2b) `peer-facts` from a tmux shell, the pi-durable in a private test core; (4) `peer-facts` from a terminal of that same core, by absolute path, with the operator's `HOME` given to that one program; (3) `entwurf_peers` in a Claude Code started on `4d322951` source against `peer-facts` five seconds later; an optional abort after output | (2a) placed, owner equal to the pane's process; (1) placed as the foreground job leader, `unobserved` when stopped behind a foreground `sleep` (stopped with `kill -STOP`: Ctrl-Z did not stop the TUI), placed again after `fg`, `unobserved` with job control off and as a member under `sh`; (2b) `unobserved` with the opt-in unset, `hc-terminal` with it set; (4) no row placed without the opt-in, the target placed with it in that program's environment; (3) the 32 rows the MCP view showed were identical in the CLI; the abort was not measured |
| L18 | `live18/RECEIPT.md` | the caller's bridge was TypeScript source loaded at `4d3a0f02`; the resume code is unchanged from there to `4d322951` (relayed by `885314`) | Claude Code `d9ecc0` in a terminal of the operating core, started by that core; `entwurf_resume_call` typed by GLG, twice → Pi `ea3378`, then Claude Code `5541ae`. Who typed is from GLG's own paste of the caller's screen, recorded by `885314` | both refused `launch-refused`, `hc-runtime-unresolved`; nothing created; no retry |
| L19 | `live19/RECEIPT.md` | `4d322951` with three docs files modified in the tree; Pi 1.6.1 with the operator's agent directory; Claude Code 2.1.332 | test citizens only: Pi `ea3378`, Claude Code `8a42f3`. (3) Pi reopened by the CLI into a scratch tmux pane, opt-in unset; (1) Pi started directly on its recorded session in a private test core with no viewer, the operator's `HOME` given to that one program, one prompt: a status measurement, not a resume; (2) Pi `error`: skipped; (4) the Claude Code in manual permission mode asked to use NotebookEdit | (3) alive and its pane's own process, leading the foreground group: `unobserved`; (1) `idle`, `working`, `done`, clear, the screen's answer beside `done`; (4) the session had no such tool, nothing asked, no `blocked` |
| P1 | `peers-2045/rows.txt` | HEAD not recorded; the working tree held the checkpoint 11 candidate | `peer-facts` from a tmux shell, opt-in unset, 20:32 KST | four Claude Code rows `tmux entwurf:<window>` |
| #157 A-L1, G1a, B3, stage 4 | [baseline-receipts.md](./baseline-receipts.md) | earlier releases' candidates | named in each cell | Herdr TUI rows |

## Table 1 — reopening the same id

A cell is never read as "any caller → any target": the evidence key names both. Fresh birth and same-id reopening are separate rows.

| verb × workbench | Pi | Claude Code | pi-durable |
|---|---|---|---|
| fresh, tmux | M (L3; Claude Code caller only) | M (L3; same) | M (L3; same) |
| fresh, Herdr TUI | R (agent start; [herdr-launch-rail.md](./herdr-launch-rail.md)) | R (agent start) | R (`layout.apply`); M (#157 A-L1: native Pi caller) |
| fresh, Herdr Core | OUT: refused by name (`hc-fresh-unsupported`) unless deliberately admitted | OUT, same | OUT, same |
| resume into tmux | R | R; M (L7: operator CLI from a tmux shell, target born in Herdr Core) | R (#157 B3 did not measure tmux) |
| resume into Herdr TUI | M (#157 G1a: native Pi caller, pre-final) | M ×2 (#157 stage 4: synthetic callers, two earlier surfaces; the second with a blind recall) | M (#157 B3: synthetic caller, pre-final) |
| resume into Herdr Core, operator CLI | M (L3): same-id socket answered; M (L13, at `4d3a0f02`): the same | M (L3): `receiver-armed`; M (L13, at `4d3a0f02`): the same | M (L3): `adopted`; M (L1). Not run in L13 |
| resume into Herdr Core, a human at the App keyboard | U | U | U |
| resume into Herdr Core, sibling tool caller | M n=1 (L18, Claude Code caller started by the core, on GLG's own typed request): refused `launch-refused`, `hc-runtime-unresolved`; nothing was created. The caller was started by the core, so its `PATH` is the core's by the rail's rule (not read). A reopening by a tool caller is U. Next: a tool caller whose `PATH` carries `pi`. Observed (L13, n=1): the same caller declined a request relayed by sibling mail as resume authority and did not call the tool | M n=1 (L18): the same refusal for a Claude Code target; a reopening is U. Next: a tool caller whose `PATH` carries `claude` | M (L11: Claude Code caller only). Launch and adoption are the tool's; visibility, recall and the round trip are three other sources |
| resume into Herdr Core under the core's own `PATH` | GAP: refused `hc-runtime-unresolved` (L18, by a tool caller); by the CLI: U | GAP: refused `hc-runtime-unresolved`, exit 4 (L9, CLI), and the same by a tool caller (L18) | M n=1 (L16, CLI by its absolute path, with the operator's `HOME` given to that one program; private test core, its `PATH` untouched): launched and `adopted`. Its runtime is the package's own `run.sh` by absolute path, not a name looked up on `PATH`; that `PATH` held `node`. A `PATH` without `node`: U |

## Table 2 — where a sibling is

The question is where a sibling is, asked from each lister seat. CLI `peer-facts`, the MCP `entwurf_peers` view and the resume picker are separate surfaces.

**Lister rows: a property of the lister, the same across all three backends**
- **G1, the MCP view equals the CLI for the same rows:** GAP. A bridge that loaded before the placement readers existed shows every row unobserved. A bridge started after them, with the opt-in, showed places: M (L8: Claude Code bridge; L10: compiled pi-durable bridge). M n=1 (L17) for a test lister only: a Claude Code started on tip source showed 32 rows, and the CLI five seconds later gave the same backend, liveness, receiver, transcript and placement word for each of them (8 placed in tmux, 24 unobserved; no `hc` or herdr word in play). The CLI side's placement word was built from its JSON by the measurer, not by the product's renderer. That says nothing about the operating listers' bridges, so the GAP stays for them. A Pi or pi-durable bridge compared row for row is U.
- **The MCP view's cap:** it shows up to 32 rows; unbookmarked test rooms and overflow are counts only. A row omitted by the cap is not a row with an unknown place. This is today's behavior, not a decision on "every sibling".

**Target rows**

| lister seat → target place | Pi | Claude Code | pi-durable |
|---|---|---|---|
| tmux lister, owner is the pane's direct process | GAP G3: no Pi owner pid source. Measured as the gap (L19, n=1): a live Pi that is its tmux pane's own process and leads the foreground group reads `unobserved` | M (P1, CLI); M (L14, at `95662727`: four rows, their panes' processes read as `claude` by a later `ps`) | M (L9 B, CLI); M n=1 (L17, at the tip): reopened by the CLI into a tmux pane, owner equal to the pane's process |
| tmux lister, owner started behind the pane's shell | GAP G3 | M n=1 (L14): placed as the pane's foreground job leader; `unobserved` while suspended behind a foreground program, placed again after `fg`. M n=1 (L15): `unobserved` under a shell with job control off (the owner's group is the shell's), and `unobserved` as a foreground member that does not lead (`sh -c`, the group is `sh`'s). Gate `TMP-FG-*`. `ambiguous`: gate only | M n=1 (L14, `68bd94` and `145c2f`, running behind their pane's shell; who started them was not observed): placed as the pane's foreground job leader; `/proc` read ten seconds after the listing. M n=1 (L17, `9f9443` typed by hand, `/proc` read before and after each listing): placed as the leader; `unobserved` when stopped behind a foreground program (stopped with `kill -STOP`, because Ctrl-Z did not stop the TUI), placed again after `fg`; `unobserved` under a shell with job control off, and as a foreground member under `sh`. Gate `TMP-FG-*`. `ambiguous`: gate only |
| tmux lister, target in a Herdr Core terminal | GAP G3 (L8: a Pi in a core terminal read unobserved) | M with the opt-in set (L9 B, CLI; L8, MCP); deployment GAP G2 | M with the opt-in set (L9 B, CLI); M n=1 (L17, at the tip, a private test core): `unobserved` with it unset, `hc-terminal` with it set, the citizen being the terminal's own process; deployment GAP G2 |
| lister inside Herdr Core, target in Herdr Core (the App's own seat) | GAP G3 | GAP G2: the opt-in is not in the core's program environment | GAP G2, measured (L17, n=1, a private test core): a lister in a core terminal placed no row at all, though its environment held `HC_SOCKET` and `HC_TERMINAL_SOCKET`; with the opt-in set in that one program's environment it placed the target. The mechanism is M; the deployment is the gap |
| lister inside Herdr Core, target in tmux | GAP G5 | GAP G5 | GAP G5 |
| target in Herdr TUI | R: conditional, through the official session-file join | R: conditional, exact session id | GAP: no native join (a layout launch makes no agent report) |

**Resume picker**
- It reads the CLI provider, not the MCP view (`pi-extensions/lib/resume-picker-production.ts:89`), so G1 does not apply; G2 to G5 do, through the environment of the shell that typed `entwurf resume`.
- Proof: R + gate (`RESUMEROWS-PLACEMENT-VIEW`, `RESUMEPICK-PLACEMENT-*`, `RESUMEPICK-SELECTED-*`). M n=1 (L16), 200 columns wide: a placed row showed `tmux <session>:<window>` in its column and `at tmux …` on the selected line; a row that is not open showed nothing in either place, and neither did two live Pi rows (the table above gives G3, no Pi owner pid source, as the reason; why was not measured in that run); the word `unobserved` appeared 0 times; Esc opened nothing. A row whose word is `none` or `ambiguous`, a narrow terminal, and a placed `hc` or herdr row: gate only.
- It draws nothing for an unobserved row and never prints that word (`pi-extensions/lib/resume-picker.ts:623`, `:787`). Every GAP cell above is therefore an empty place in the picker.
- The column appears only on a wide terminal, and only when a row in the directory scope shown has a real place (`:539`, `:585-586`).
- A dormant sibling is unobserved by structure. The picker shows a place only for a sibling that is open now; it does not say where a sibling to resume was, or will reopen.

## Table 3 — what the operator sees, and the conversation itself

| | Pi | Claude Code | pi-durable |
|---|---|---|---|
| program status reporter (OSC 7501) | R: Pi 1.6.1 `ProgramStatusReporter`, interactive mode only; reports `blocked` and the session name. M (L12): query, `idle`, `clear` on the wire. M n=1 (L19): `working` and `done` on the wire; neither `blocked` nor a session name was sent in that run; a local `/quit` was not reported as `working`, unlike Claude Code's `/exit` | M (L12): it sends the support query and, on its first-run screen, no status. M n=1 (L15), logged in: Claude Code itself reports; the query is answered, then `idle` with `app=claude-code`, `working`, `done` and `clear` on the wire. A local `/exit` is reported as `working` too, and the core counts it as a turn. Entwurf adds nothing to it | R + gate (`PI-DURABLE-STATUS-*`); never `blocked`, never a session name. M (L12): the query is answered with no viewer attached; `idle` and `clear` on the wire. M n=1 (L15): `working` and `done` on the wire |
| Core shows the status | M (L12): `idle` with `app=pi` at start, cleared on quit. M n=1 (L19): `working` then `done` for one prompt, `done` held for 62 s without returning to `idle`; the local `/quit` was not counted as a turn. `error`: U (skipped in L19: a model id on the launch's argv would be written into the test citizen's own transcript). `blocked`: U. Observed (L13): `hc send`'s answer on the operating core read `status: done, turn: 1` at the moment of typing; what set it, and when, is not recorded | M (L12), first-run screen only: no status value; one unexplained `reported: true, status: null` event, which is not proof that it reports. M n=1 (L15), logged in: `idle` at start; `working` then `done` for one model turn, `done` held for 72 s without returning to `idle`; `working` after a local `/exit`, then cleared. M n=1 ×2 (L16): a turn that used a tool read `working` then `done`. `blocked` and its kind: U. The test session bypasses permissions (L15), and with `--permission-mode default` for one launch no prompt appeared either, for a Bash command or for a file write (L16, n=1 each), nor in a third attempt that asked for NotebookEdit (L19): no `blocked`. On the measured host the operator's Claude Code user settings allow Bash and Write without asking (read by `885314`; host-local, not quoted), which is why L16's prompts were never due; NotebookEdit was not a tool of that session (L19). Observed (L3): GLG's Idle list held it | M (L12): `idle` with `app=pi-durable` at start, cleared on quit. M n=1 (L14): `error` with `model_error` for a run that failed unseen. M n=1 (L15): `working` then `done` for one prompt, in the events and in the bytes; `done` held for 66 s without returning to `idle`; `done` within 2 s of the prompt; no `hc ls` snapshot caught `working`. M n=1 (L16): a user stop reads `working` then `idle`, in the events and in the bytes, and the core counted a turn; the screen showed no answer and no error line. That stop came before any output; a stop after output had started was tried once and not measured, because the driver failed before it sent the stop (L17). L3 is the control from before the reporter existed |
| App shows the sibling's terminal | M (L3: GLG's observation, "all three visible"; which terminal is not stated) | M (L3, same) | M (L3, same; L11: GLG, labeled `pd`) |
| screen and status agree on a run that ended with no answer | Observed (L12): a prompt refused for a missing API key left the status `idle`. Whether a run started is U, so this is not yet the row's case. M n=1 (L19) for a run that answers: the screen's `OK` beside `done` | U for a run with no answer. M n=1 (L15) for a run that answers: the screen's `OK` beside `done` | Measured disagreement (L12, at `c286382a`): the screen said "No answer: model_error", the status stayed `idle`. Fixed after it (gate `PI-DURABLE-STATUS-UNSEEN-FAILURE`; `PI-DURABLE-STATUS-RESTING-ONE-LIST`). M n=1 (L14, at `95662727`) for that one case: the same screen, the status `error` with `model_error`. M n=1 (L15) for a run that answers: the screen's `OK` beside `done`. Every other reason: gate only. A run that answers unseen after a failure reads `done` by that failure going away: gate only (`PI-DURABLE-STATUS-UNSEEN-ANSWER-CLEARS`). A run started in the same commit as a failure and answered unseen is still told wrong |
| recall after reopening, Herdr Core | M (L3; not blind) | M (L3; not blind) | M (L1, L3; not blind); M (L11, human-read) |
| recall after reopening, Herdr TUI | U | M (#157 stage 4, blind) | U |
| delivery and reply after reopening, Herdr Core: the writer asks first | M (L3; `control-socket → sent`) | M (L3; mailbox) | M (L1, L3); M (L11, relayed) |
| delivery and reply after reopening: the reopened sibling asks first | M n=1 (L13): asked, was answered through the control socket, and returned the reply's code word | M n=1 (L13): the same, answered through its mailbox | M n=1 (L13): the same, answered through its mailbox; its bridge ran the dist of 18:12, not the tip |

Limits of the "asks first" row (L13): the peer each citizen asked was `b48126` in a tmux seat, not a sibling that had reopened it through the tool; the instruction to ask was typed into each terminal by `b48126` through `hc send`, and said so; the code word existed only in the reply, so its return shows that reply was read. It is not recall of the earlier conversation and not App visibility.

Open decision (symmetry): Pi reports `blocked` and its session name; pi-durable reports neither. GLG decides whether this is a gap or an accepted difference.

## Gaps and the next evidence

- **G1, stale loaded bridges.** Each process keeps the bytes it loaded at start. A Claude Code lister runs the TypeScript source; Pi and pi-durable listers run the compiled bridge and see a change only after `pnpm run build-bridge` and their own restart. A restart adds no environment variable.
  - Measured for one test lister on tip source (L17): the 32 rows it showed equal the CLI's. Next: the same comparison for an operating lister on GLG's approval, plus one stale negative.
  - No fleet restart first.
- **G2, Herdr Core lister opt-in.** The mechanism works when `ENTWURF_HC_PLACEMENT_SOCKET` is set (L8, L9, L10; L17 at the tip, from a tmux shell and from inside the core). Deployment is the gap: the variable exists only by an operator's choice, and a core does not hand it to the programs it starts.
  - (a) The operator's own shell profile closes the tmux-lister seat with no code change. It does not close the lister-inside-Core seat.
  - (b) Borrowing `HC_TERMINAL_SOCKET` would close that seat, but reverses a recorded decision and needs GLG's decision. (c) Passing the variable through at the core's launch is the other route.
  - Next: one explicit endpoint on one lister.
- **G3, Pi owner pid.**
  - Candidate: a placement-only, bounded `get_info` for a record-backed, non-renewing live Pi when a tmux or Herdr Core listing is usable. Both ids must match; any mismatch or timeout reads unobserved, with no retry.
  - Its cost, named: it brings back one RPC per live Pi socket per listing, the cost #50 C4 removed. It is narrower than that enrichment, not free of it.
  - `SO_PEERCRED` would name the peer process, not its native chapter, and the current probe has no accessor for it (inherited from the ASTRA review; not re-read here).
  - A hand-started Pi behind a shell needs the G4 join as well.
  - Needs GLG's decision. Compare on one fixture first.
- **G4, hand-started behind a shell.** The pane's process is the shell, so the owner pid never equals it. This covers `claude` typed in a bash pane, not only pi-durable. The tmux owner now looks once more on a pid miss (`pi-extensions/lib/owner-foreground.ts`); the mechanism is in [hc-launch-rail.md](./hc-launch-rail.md) §5.
  - The contract is the foreground JOB LEADER: the owner's pid is its process group and that group is the tty's foreground group, on the pane's own tty and in the pane's own session, with the process checked against the receiver marker's start key in two reads.
  - Its named weaker meaning: "this pane's foreground job is this citizen", not "this citizen draws the screen". A background citizen, a citizen suspended after the shell took the foreground back, and a member of the foreground group that does not lead it, read unobserved; a stopped leader still in the foreground is placed (gate only).
  - tmux only. A citizen started by hand in a Herdr Core terminal stays a GAP, and no tmux proof transfers to it.
  - Closed for tmux, M n=1 (L14): two pi-durable citizens running behind their pane's shell and one hand-started Claude Code were placed, and the Claude Code read unobserved while suspended behind a foreground program. For Claude Code the two other negatives are M n=1 (L15): a shell with job control off, and a foreground member that does not lead, both read unobserved. Limits: in L14 the owners' `/proc` was read ten seconds after the listing, not at the same instant; `ambiguous` is gate only. pi-durable's three negatives are M n=1 too (L17), the suspended one reached with `kill -STOP` because Ctrl-Z did not stop its TUI.
- **G5, a Herdr Core lister seeing tmux.** A program in a core has no `TMUX`. Needed for the two-way listing.
  - Next: an explicit, operator-named tmux endpoint, symmetric to G2. No guessing.
- **Core `PATH`.** A program a core starts has the core's `PATH`. The backends differ here: a Claude Code target was refused (L9), a pi-durable target launched (L16), because pi-durable's runtime is the package's own `run.sh` by absolute path while `claude` and `pi` are names looked up on `PATH`; a Pi target was refused the same way by a tool caller (L18). Entwurf adds no resolver or fallback; the mechanism and the measured refusal are in [hc-launch-rail.md](./hc-launch-rail.md) §6.
- **Claude Code program status.** Claude Code itself reports OSC 7501 when logged in (L15, n=1, version 2.1.332): `idle`, `working` and `done` for a model turn, `working` again for a local `/exit`, and `clear`. Entwurf adds nothing to it and reads nothing from it. `blocked` is U: on the measured host no permission prompt appeared in three attempts, even in manual mode (L16, L19). On the measured host the operator's Claude Code user settings allow Bash and Write without asking (read by `885314`; host-local, not quoted), which is why L16's prompts were never due; NotebookEdit was not a tool of that session (L19). Next: one launch that does not load the user settings (`--setting-sources`), no settings file changed. On its first-run screen it reports no status (L12).
- **Core status.** Measured on a private test core: `idle` and `clear` for all three (L12, L15); for pi-durable also `error` (L14), `working` and `done` (L15); for Claude Code and for Pi `working` and `done` (L15, L19). The App's view of any of them is unmeasured, and so is `blocked` for every backend. Next: Pi's `error`, which needs a way to fail a run that does not write into the test citizen's transcript; `blocked`, in a Claude Code session that asks for permission, which the launch flag alone did not give on this host (L16, L19). On a test core, never the operating one.
- **"Every sibling appears".** GLG has not decided whether this means a full repo-scoped MCP listing, or a correct place on every displayed open row. The lister-inside-Core seat is part of what it must answer. Neither changing the cap nor replacing the MCP surface with the CLI is authorized by this page.

## Ownership

- This page owns the direction and the claims.
- [README.md](../README.md) and [ROADMAP.md](../ROADMAP.md) link here.
- [hc-launch-rail.md](./hc-launch-rail.md) owns the Herdr Core mechanism.
- The branch NEXT holds only the active stage and the next executable gap.
- Issue #178 and the lab receipts hold chronology and raw measurements.
- 0.70.0 is the first shipment target. A 0.70.x patch is a further attempt, not an exemption from acceptance. An unfinished cell stays visible and conditional. The direction is not complete until every in-scope cell has its agreed proof. A release candidate is proposed only with its blockers, measured limits and permitted deferrals spoken plainly.
