/**
 * resume-cli — the operator's terminal entry to reopening a citizen under its own garden id (#173,
 * #180): `entwurf resume <garden-id>`, and with no argument a list to choose that garden id from.
 *
 * SINCE #180 THE HUMAN COMMAND OPENS THE CITIZEN HERE. A person who types `entwurf resume` wants the
 * TUI on this terminal and their prompt back when it ends — not a window beside them. So this entry
 * hands the id to `resumeInPlace` (`resume-in-place.ts`): the same-terminal mode, which opens a
 * pi, pi-durable or Claude Code citizen as a foreground child with this terminal's stdio, each by the
 * dormancy contract the placement leaf uses for that backend. A citizen of any other backend is that
 * leaf's NAMED refusal (`resume-same-terminal-unsupported-backend`), taken under the lock before
 * anything is reserved or spawned, and this entry never turns a refusal into a placement launch, a
 * send, a focus or a new session: the MCP verb `entwurf_resume_call` keeps the placement leaf
 * (`visibleResume`) and is where a sibling reopens BESIDE a caller. One leaf per entry, no fall-through
 * between them.
 *
 * WHAT THIS MODULE MUST NOT GROW. No second address grammar (the leaf's `target-invalid` is the one
 * answer to a malformed id, so the argv string reaches it untouched), no liveness question, no record
 * read, no launcher, no rail choice and no terminal question of its own beyond the list's: the three
 * TTY facts are read by the entry and judged by the leaf.
 *
 * WHAT THIS MODULE OWNS: the argv shape, the order of the questions, which stream carries the text,
 * and the exit code. The exit code is read from the STRUCTURED result, never from the rendered
 * words, so a change of wording cannot move it.
 *
 * ORDER (the first that applies wins):
 *   1. argv is more than one word, or a dash word          → usage, exit 2
 *   2. no garden id and no terminal to draw a list on      → usage, exit 2
 *   3. no garden id: the list. Cancelled → exit 6; the list itself failed → exit 7
 *   4. the leaf, with the id that was typed or chosen
 * There is no launch-context question any more (#173's step 3) and no workbench question either: the
 * same-terminal mode needs no tmux, herdr or Herdr Core context — the calling terminal is the place —
 * and the list's own line about Enter is decided by the row under the cursor (its backend), so no
 * environment marker is read here at all. Placement facts in the rows stay what they are: a view.
 *
 * THE LIST CHOOSES AN ID AND NOTHING ELSE. Step 3 ends in exactly one string — a garden id — and
 * step 4 hands it to the same `resumeByGardenId` a typed id reaches. So a chosen citizen and a typed
 * one cannot be reopened differently, and a list row grants nothing: a live or unsupported citizen
 * chosen there ends in the leaf's refusal like any other.
 *
 * THE DIRECTORY THE COMMAND WAS TYPED IN is handed in by the entry (the dispatcher changes directory
 * before this code runs). It filters the list and locates the bookmark file. It is never a launch
 * directory: where a citizen reopens comes from its record alone.
 *
 * THE TERMINAL IS THE CHILD'S. While the citizen runs, nothing here writes to stdout or stderr; the
 * receipt below is printed only after the child has ended and the terminal is this process's again.
 *
 * EXIT CONTRACT:
 *   the child's — a child was started here and ended: this process ends with the SAME status (its exit
 *       code, or 128 + the signal's number), and a one-line receipt on stdout says what the bounded
 *       observation saw and, for pi-durable, what the claim said afterwards (adopted and kept; or
 *       ended without adopting and withdrawn — that receipt says the citizen did not open; neither
 *       read says it is not confirmed).
 *   4 — refused: nothing was opened. The text names the leaf's reason: no terminal on one of the three
 *       streams, the backend's runtime (`entwurf`, `pi`, `claude`) not on PATH, a malformed id, a held
 *       lock, a citizen of a backend with no same-id resume, a live or not provably dormant citizen
 *       (pi-durable holder, pi control socket, Claude Code receiver marker and binding), an uncurated
 *       ACP model, a record mid-/renew, or — for pi-durable — an `ENTWURF_RESUME_NATIVE_MODULE` that is not
 *       an absolute regular file (the leaf reads that variable; this entry reads no environment).
 *   5 — failed AT THE LAUNCH STEP: the child could not be started (the exec failed) or the record moved
 *       under the lock. The text says what a reservation became (withdrawn, or not; none for pi and
 *       Claude Code).
 *   2 — usage: argv is not at most one non-option argument, or it is empty where no terminal can
 *       show a list. Nothing ran.
 *   6 — the list was shown and the operator chose nothing (Esc or Ctrl-C). Nothing was opened.
 *   7 — the list could not be shown or read: the store, the bookmark file or the terminal failed.
 *       Nothing was opened. Distinct from 6 (a choice not to) and from 1 (a throw).
 *   1 — the leaf THREW instead of answering: its cause-rich record errors (no record for that id, a
 *       bad record, a reservation written whose release failed) are printed as written; and the one
 *       error the leaf holds back until the child has ended (a lock release that was not `released`,
 *       an observation that threw) is printed then, with the child's status inside it.
 */

import type { PeerFact } from "./entwurf-facts.ts";
import { makeVisibleResumeDeps } from "./entwurf-v2-visible-resume.ts";
import type { PeerPresentation } from "./peer-presentation.ts";
import { productionInPlaceSeams, type ResumeInPlaceResult, resumeInPlace } from "./resume-in-place.ts";
import type { PickerResult } from "./resume-picker.ts";
import { buildResumeListing, type ResumeListing, type ResumePin } from "./resume-picker-rows.ts";

export const RESUME_CLI_EXIT = {
	crashed: 1,
	usage: 2,
	refused: 4,
	launchFailed: 5,
	cancelled: 6,
	listFailed: 7,
} as const;

export type ResumeCliExitCode = (typeof RESUME_CLI_EXIT)[keyof typeof RESUME_CLI_EXIT] | number;

/** The status this process ends with, read from the structured result alone. */
export function resumeCliExitCode(result: ResumeInPlaceResult): number {
	if (result.ok) return result.exitCode;
	return result.reason === "launch-failed" ? RESUME_CLI_EXIT.launchFailed : RESUME_CLI_EXIT.refused;
}

/**
 * What the receipt may say about opening. `ok` means a child was started, not that the citizen came back: a
 * pi-durable child held the session only if an adoption was read, during the wait or after the child ended.
 * A reservation still unadopted at that last read never opened; with neither read, nothing is claimed.
 */
function openedWords(result: Extract<ResumeInPlaceResult, { ok: true }>): string {
	if (result.backend !== "pi-durable") return "opened here in";
	if (result.afterExit === "withdrawn-after-child-ended" || result.afterExit === "withdraw-failed") {
		return "did not open: its process started here in";
	}
	if (result.adoption.kind === "adopted" || result.afterExit === "kept-adopted") return "opened here in";
	return "is not confirmed to have opened: its process started here in";
}

/** The one-line text of a result. A receipt is the command's product; a refusal or a failure is a diagnostic. */
export function renderResumeInPlace(result: ResumeInPlaceResult): string {
	if (result.ok) {
		const ended = result.exit.signal !== null ? `ended by ${result.exit.signal}` : `exit code ${result.exit.code}`;
		// What the bounded observation under the lock saw, named for the rail it read: an adoption write
		// (pi-durable), the control socket (pi) or the receiver marker (Claude Code).
		const observed =
			result.backend === "pi-durable"
				? `adoption ${result.adoption.kind}`
				: `${result.backend === "pi" ? "control socket" : "receiver"} ${result.observation.kind}`;
		return `entwurf resume: ${result.targetGardenId} ${openedWords(result)} ${result.cwd} and ended (${ended}); ${observed}; ${result.detail}`;
	}
	if (result.reason === "launch-failed") {
		return `entwurf resume failed at the launch step: ${result.detail} [reservation: ${result.reservation}]`;
	}
	return `entwurf resume refused: ${result.reason} — ${result.detail}`;
}

/** What the list needs from the outside. All of it is supplied by the entry: this module reads no
 * store, no bookmark file and no terminal of its own. */
export interface ResumeListDeps {
	/** Can a list be drawn and keys be read here? */
	hasTerminal: boolean;
	/** The directory the operator typed the command in, or null when the entry was not told. */
	callerCwd: string | null;
	/** The bookmarks first, because they decide which citizens the listing observes (#173 P2). */
	readPins: (callerCwd: string) => ResumePin[];
	listFacts: (pins: readonly ResumePin[]) => Promise<{
		facts: readonly PeerFact[];
		presentation: PeerPresentation | null;
	}>;
	pick: (listing: ResumeListing) => Promise<PickerResult>;
}

/** The seams: how a garden id becomes a result (production is the same-terminal leaf), and the list.
 * No environment is read here: nothing this entry decides depends on one. */
export interface ResumeCliDeps {
	resume: (target: string) => Promise<ResumeInPlaceResult>;
	list: ResumeListDeps;
}

/**
 * Production: the same-terminal leaf over the SAME shared deps the placement leaf is given
 * (`makeVisibleResumeDeps`: lock, identity, socket, receiver, reserve, withdraw, observe, clock) plus the seams only this
 * mode owns (`productionInPlaceSeams`: the three TTY facts, PATH, the foreground spawn, the signal
 * shield). The placement launcher is not handed over: this entry has no launch seam to give it to.
 */
export function productionResumeCliDeps(list: ResumeListDeps): ResumeCliDeps {
	const shared = makeVisibleResumeDeps(() => {
		throw new Error("entwurf resume: the placement launcher is not reachable from the same-terminal mode");
	});
	return {
		resume: (target) =>
			resumeInPlace(target, {
				acquireLock: shared.acquireLock,
				releaseLock: shared.releaseLock,
				resolveIdentity: shared.resolveIdentity,
				inspectSocket: shared.inspectSocket,
				probeSocket: shared.probeSocket,
				inspectReceiver: shared.inspectReceiver,
				reservePiDurable: shared.reservePiDurable,
				withdrawPiDurable: shared.withdrawPiDurable,
				observePiDurable: shared.observePiDurable,
				sleep: shared.sleep,
				now: shared.now,
				...productionInPlaceSeams(),
			}),
		list,
	};
}

export interface ResumeCliOutcome {
	exitCode: number;
	stdout: string;
	stderr: string;
}

export const RESUME_CLI_USAGE =
	"entwurf resume: takes one garden id, or nothing to choose from a list — see `entwurf help resume` (from a checkout's root: `./run.sh help resume`)";

export const RESUME_CLI_NO_TERMINAL =
	"entwurf resume: with no garden id it shows a list to choose from, and that needs a terminal on stdin and stderr — give a garden id instead. Nothing was listed or opened.";

export const RESUME_CLI_CANCELLED = "entwurf resume: nothing was chosen. Nothing was opened.";

/**
 * Reopen exactly the citizen `target` names, here, and report it once it has ended. The string is
 * handed to the leaf as given: every entry that ends in a resume — the direct id here, and a selection
 * made in a list — goes through this one function, so no entry can reopen a citizen the other would not.
 */
export async function resumeByGardenId(target: string, deps: ResumeCliDeps): Promise<ResumeCliOutcome> {
	const result = await deps.resume(target);
	const exitCode = resumeCliExitCode(result);
	const text = `${renderResumeInPlace(result)}\n`;
	// A receipt is the command's product (stdout); a refusal or a failed launch is a diagnostic.
	return result.ok ? { exitCode, stdout: text, stderr: "" } : { exitCode, stdout: "", stderr: text };
}

/**
 * Show the list and return the garden id the operator chose, or the outcome that ends the command
 * without one. Everything here is before the leaf: no lock, reservation or launch can have happened
 * when this returns an outcome.
 */
async function chooseFromList(
	deps: ResumeCliDeps,
): Promise<{ kind: "chosen"; gardenId: string } | { kind: "ended"; outcome: ResumeCliOutcome }> {
	let picked: PickerResult;
	try {
		const callerCwd = deps.list.callerCwd;
		if (callerCwd === null) {
			throw new Error("the directory the command was typed in was not handed over; run it as `entwurf resume`");
		}
		const pins = deps.list.readPins(callerCwd);
		const { facts, presentation } = await deps.list.listFacts(pins);
		const listing = buildResumeListing(facts, callerCwd, pins, presentation);
		picked = await deps.list.pick(listing);
	} catch (err) {
		return {
			kind: "ended",
			outcome: {
				exitCode: RESUME_CLI_EXIT.listFailed,
				stdout: "",
				stderr: `entwurf resume: the list could not be shown: ${err instanceof Error ? err.message : String(err)}. Nothing was opened.\n`,
			},
		};
	}
	if (picked.kind === "cancelled") {
		return {
			kind: "ended",
			outcome: { exitCode: RESUME_CLI_EXIT.cancelled, stdout: "", stderr: `${RESUME_CLI_CANCELLED}\n` },
		};
	}
	return { kind: "chosen", gardenId: picked.gardenId };
}

/** argv → outcome. `argv` is what follows `resume` on the command line. */
export async function runResumeCli(argv: readonly string[], deps: ResumeCliDeps): Promise<ResumeCliOutcome> {
	const typed = argv[0];
	// At most one non-option argument. A dash word is a flag this command does not have, never a
	// garden id to look up.
	if (argv.length > 1 || typed?.startsWith("-") === true) {
		return { exitCode: RESUME_CLI_EXIT.usage, stdout: "", stderr: `${RESUME_CLI_USAGE}\n` };
	}
	// A list needs a terminal; a typed id is judged by the leaf (which needs all three streams).
	if (typed === undefined && !deps.list.hasTerminal) {
		return { exitCode: RESUME_CLI_EXIT.usage, stdout: "", stderr: `${RESUME_CLI_NO_TERMINAL}\n` };
	}
	let target = typed;
	if (target === undefined) {
		const choice = await chooseFromList(deps);
		if (choice.kind === "ended") return choice.outcome;
		target = choice.gardenId;
	}
	try {
		return await resumeByGardenId(target, deps);
	} catch (err) {
		// The leaf's own message, unclassified and unshortened — including the one it held back until the child ended.
		return {
			exitCode: RESUME_CLI_EXIT.crashed,
			stdout: "",
			stderr: `entwurf resume error: ${err instanceof Error ? err.message : String(err)}\n`,
		};
	}
}
