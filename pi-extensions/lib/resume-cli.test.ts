/**
 * resume-cli — the operator's terminal entry to reopening a citizen here (#173 C2, #180), proven
 * beside the module.
 *
 * The leaf's own contract (three terminals, record authority, lock order, the reservation and its
 * dispositions, the deferred error) is `resume-in-place.test.ts`'s and is not repeated here. What this
 * entry adds is small and is everything this file measures: the argv shape, an unchanged target, the
 * stream, the exit code, and that no question about the terminal's launch context is asked any more.
 * No tmux, no record store and no process is touched: the one seam (`resume`) is a recording fake, and
 * the production wiring is read from source.
 *
 * Each claim is its own test title, because `run_vitest` attributes a mutant kill from the failed
 * TEST TITLE:
 *
 *   RESUMECLI-TARGET-PASSTHROUGH   the argv string reaches the leaf unchanged, exactly once
 *   RESUMECLI-USAGE-RUNS-NOTHING   any argv that is not exactly one non-flag word is exit 2 and
 *                                  never reaches the leaf
 *   RESUMECLI-EXIT-FROM-RESULT     the exit code is read from the structured result: the child's own
 *                                  status when the citizen opened here (code, or 128 + signal), refused 4,
 *                                  failed at the launch step 5
 *   RESUMECLI-REFUSAL-ON-STDERR    a refusal is a diagnostic on stderr with an empty stdout; a
 *                                  receipt is the product on stdout
 *   RESUMECLI-UNADOPTED-NOT-OPENED a pi-durable child that ended without adopting is not reported as opened,
 *                                  and one whose adoption was never read is reported as not confirmed
 *   RESUMECLI-THROW-IS-EXIT-ONE    a leaf throw — the deferred one included — is printed as written and is
 *                                  exit 1, not a refusal
 *   RESUMECLI-SAME-TERMINAL-LEAF   production is the same-terminal leaf over the shared deps and the
 *                                  in-place seams; this module imports no launcher, rail leaf, record
 *                                  store or placement reader, and never the placement leaf's entry
 *   RESUMECLI-NO-CONTEXT-QUESTION  a bare terminal — no tmux, herdr or Herdr Core marker, or all of them —
 *                                  reaches the leaf, typed or listed; no environment is read, ever
 *   RESUMECLI-LIST-SAME-LEAF-ARG   a chosen row reaches the leaf exactly as a typed id does
 *   RESUMECLI-LIST-CANCEL-OPENS-NOTHING  Esc is exit 6, the leaf never called
 *   RESUMECLI-LIST-NEEDS-TERMINAL  no id and no terminal is a usage error; a typed id needs none here
 *   RESUMECLI-LIST-FAILURE-DISTINCT  an unshowable list — store, bookmark, terminal or missing cwd — is
 *                                  exit 7, distinct from a cancel
 *   RESUMECLI-LIST-LEAF-REFUSAL-SHOWN  a chosen citizen the leaf refuses ends in that named refusal
 *   RESUMECLI-LIST-INPUTS          the typed-in directory goes to the bookmark reader and the list
 *                                  model; the picker gets the listing alone
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { PeerFact } from "./entwurf-facts.ts";
import {
	RESUME_CLI_CANCELLED,
	RESUME_CLI_EXIT,
	RESUME_CLI_NO_TERMINAL,
	RESUME_CLI_USAGE,
	type ResumeCliDeps,
	resumeCliExitCode,
	runResumeCli,
} from "./resume-cli.ts";
import { ResumeInPlaceDeferredError, type ResumeInPlaceResult } from "./resume-in-place.ts";
import type { PickerResult } from "./resume-picker.ts";
import type { ResumeListing, ResumePin } from "./resume-picker-rows.ts";

// The label is the contract, so it travels as expect's message.
function ok(label: string, cond: boolean): void {
	expect(cond, label).toBe(true);
}

const GID = "20261124T120000-abc123";
const RESERVATION = { generation: "g1", resource: "/d/N", ownerPid: 4301 };

const OPENED_OK: Extract<ResumeInPlaceResult, { backend: "pi-durable" }> = {
	ok: true,
	backend: "pi-durable",
	targetGardenId: GID,
	cwd: "/project",
	reservation: RESERVATION,
	adoption: { kind: "adopted", waitedMs: 40 },
	afterExit: "kept-adopted",
	detail: "the child adopted the reservation; its claim carries the child's own end",
	exit: { code: 0, signal: null },
	exitCode: 0,
};
const OPENED_CODE_3: ResumeInPlaceResult = {
	...OPENED_OK,
	adoption: { kind: "child-exited", waitedMs: 262 },
	afterExit: "withdrawn-after-child-ended",
	detail: "the child ended without adopting; withdrawn after the child ended",
	exit: { code: 3, signal: null },
	exitCode: 3,
};
const OPENED_SIGINT: ResumeInPlaceResult = {
	...OPENED_OK,
	exit: { code: null, signal: "SIGINT" },
	exitCode: 130,
};
const OPENED_PI: ResumeInPlaceResult = {
	ok: true,
	backend: "pi",
	targetGardenId: GID,
	cwd: "/project",
	sessionFile: "/sessions/s.jsonl",
	observation: { kind: "socket-alive", socketPath: "/sock/x.sock", waitedMs: 1500 },
	detail: "nothing was reserved for it — its own process held the session",
	exit: { code: 0, signal: null },
	exitCode: 0,
};
const OPENED_CLAUDE: ResumeInPlaceResult = {
	ok: true,
	backend: "claude-code",
	targetGardenId: GID,
	cwd: "/project",
	nativeSessionId: "0b0b0b0b-0000-4000-8000-000000000001",
	observation: { kind: "resume-unobserved", waitedMs: 30000 },
	detail: "nothing was reserved for it — its own process held the session",
	exit: { code: 2, signal: null },
	exitCode: 2,
};
const REFUSED_LIVE: ResumeInPlaceResult = {
	ok: false,
	reason: "target-live",
	detail: "the session is held by a live process",
	reservation: "none",
};
const REFUSED_BACKEND: ResumeInPlaceResult = {
	ok: false,
	reason: "resume-same-terminal-unsupported-backend",
	detail: `${GID} is a codex citizen; it has no same-id resume on any surface`,
	reservation: "none",
};
const REFUSED_NO_TTY: ResumeInPlaceResult = {
	ok: false,
	reason: "resume-no-tty",
	detail: "stdout is not a terminal",
	reservation: "none",
};
const LAUNCH_FAILED: ResumeInPlaceResult = {
	ok: false,
	reason: "launch-failed",
	detail: "/bin/entwurf did not start (spawn ENOENT)",
	reservation: "withdrawn-none-created",
};
const LAUNCH_FAILED_KEPT: ResumeInPlaceResult = { ...LAUNCH_FAILED, reservation: "withdraw-failed" };

/** A terminal inside tmux: both variables, a native pane id. */
const IN_TMUX: NodeJS.ProcessEnv = { TMUX: "/tmp/tmux-1000/default,4242,0", TMUX_PANE: "%1" };
/** A terminal with no workbench marker at all. */
const BARE: NodeJS.ProcessEnv = { PATH: "/bin" };

/** What the fake list does. Every part is counted, so "the list was never shown" is a number. */
interface ListScript {
	hasTerminal?: boolean;
	callerCwd?: string | null;
	facts?: PeerFact[] | Error;
	pins?: ResumePin[] | Error;
	pick?: PickerResult | Error;
}

interface Recording {
	deps: ResumeCliDeps;
	/** Garden ids the leaf was asked to reopen. The leaf is where the lock, the reservation and the
	 * spawn live, so zero entries here is zero of each. */
	seen: string[];
	calls: { listFacts: number; readPins: string[]; pick: { listing: ResumeListing }[] };
}

/** A recording fake of every seam, in the given environment. With no list script there is no
 * terminal for a list, which is the direct-id situation. */
function recording(
	result: ResumeInPlaceResult | Error,
	_env: NodeJS.ProcessEnv = IN_TMUX,
	list: ListScript = {},
): Recording {
	const seen: string[] = [];
	const calls: Recording["calls"] = { listFacts: 0, readPins: [], pick: [] };
	return {
		seen,
		calls,
		deps: {
			resume: async (target) => {
				seen.push(target);
				if (result instanceof Error) throw result;
				return result;
			},
			list: {
				hasTerminal: list.hasTerminal ?? false,
				callerCwd: list.callerCwd === undefined ? "/work/project" : list.callerCwd,
				listFacts: async () => {
					calls.listFacts += 1;
					const facts = list.facts ?? [];
					if (facts instanceof Error) throw facts;
					return { facts, presentation: null };
				},
				readPins: (callerCwd) => {
					calls.readPins.push(callerCwd);
					const pins = list.pins ?? [];
					if (pins instanceof Error) throw pins;
					return pins;
				},
				pick: async (listing) => {
					calls.pick.push({ listing });
					const picked = list.pick ?? { kind: "cancelled" };
					if (picked instanceof Error) throw picked;
					return picked;
				},
			},
		},
	};
}

/** Nothing before the leaf ran: no list, no bookmark read, no picker, no leaf. */
const nothingRan = (r: Recording): boolean =>
	r.seen.length === 0 && r.calls.listFacts === 0 && r.calls.readPins.length === 0 && r.calls.pick.length === 0;

describe("entwurf resume <garden-id>", () => {
	it("[QK:RESUMECLI-TARGET-PASSTHROUGH] the argv string reaches the leaf unchanged and exactly once — a trimmed, lowercased, defaulted or substituted id would reopen a citizen the operator did not name", async () => {
		const odd = " 20261124T120000-ABC123 ";
		const plain = recording(OPENED_OK);
		const untouched = recording(REFUSED_LIVE);
		await runResumeCli([GID], plain.deps);
		await runResumeCli([odd], untouched.deps);
		ok(
			"the id is handed over as typed",
			JSON.stringify(plain.seen) === JSON.stringify([GID]) && JSON.stringify(untouched.seen) === JSON.stringify([odd]),
		);
	});

	it("[QK:RESUMECLI-USAGE-RUNS-NOTHING] an argv of more than one word, or a dash word, is exit 2 with the usage line and reaches nothing — not the list and not the leaf — including the dispatcher's own `--caller-cwd` when a person types it", async () => {
		const shapes: string[][] = [
			[GID, GID],
			["--help"],
			["-x"],
			[GID, "--now"],
			["--", GID],
			["--caller-cwd", "/somewhere"],
			["--caller-cwd"],
		];
		const outcomes = [];
		const leaf = recording(OPENED_OK, IN_TMUX, { hasTerminal: true });
		for (const argv of shapes) outcomes.push(await runResumeCli(argv, leaf.deps));
		ok(
			"every shape is a usage refusal that ran nothing",
			nothingRan(leaf) &&
				outcomes.every(
					(o) => o.exitCode === RESUME_CLI_EXIT.usage && o.stdout === "" && o.stderr === `${RESUME_CLI_USAGE}\n`,
				),
		);
	});

	it("[QK:RESUMECLI-EXIT-FROM-RESULT] the exit code separates the outcomes an operator acts on differently: a citizen that opened here ends this process with the child's own status (its code, or 128 + its signal), a refusal is 4 whatever its reason, and a failure at the launch step is 5 whatever became of the reservation", () => {
		ok("child exit 0", resumeCliExitCode(OPENED_OK) === 0);
		ok("child exit 3", resumeCliExitCode(OPENED_CODE_3) === 3);
		ok("child ended by SIGINT → 130", resumeCliExitCode(OPENED_SIGINT) === 130);
		ok(
			"every refusal is 4",
			[REFUSED_LIVE, REFUSED_BACKEND, REFUSED_NO_TTY].every((r) => resumeCliExitCode(r) === RESUME_CLI_EXIT.refused),
		);
		ok(
			"launch-failed is 5 for a withdrawn and for a kept reservation",
			[LAUNCH_FAILED, LAUNCH_FAILED_KEPT].every((r) => resumeCliExitCode(r) === RESUME_CLI_EXIT.launchFailed),
		);
	});

	it("[QK:RESUMECLI-REFUSAL-ON-STDERR] a refusal and a failed launch are diagnostics on stderr with an EMPTY stdout, and a receipt is the product on stdout with an empty stderr — a script reading stdout never mistakes a refusal for a receipt", async () => {
		const back = await runResumeCli([GID], recording(OPENED_OK).deps);
		const code3 = await runResumeCli([GID], recording(OPENED_CODE_3).deps);
		const refused = await runResumeCli([GID], recording(REFUSED_BACKEND).deps);
		const failed = await runResumeCli([GID], recording(LAUNCH_FAILED).deps);
		ok(
			"receipts on stdout only, after the child ended",
			[back, code3].every(
				(o) => o.stderr === "" && o.stdout.startsWith("entwurf resume: ") && o.stdout.endsWith("\n"),
			) &&
				back.stdout.includes("exit code 0") &&
				back.stdout.includes("kept-adopted") === false &&
				back.stdout.includes("adoption adopted") &&
				code3.stdout.includes("exit code 3") &&
				code3.stdout.includes("adoption child-exited"),
		);
		// A pi and a Claude Code citizen opened here: the receipt names the rail the observation read,
		// and the exit code is the child's own for every backend.
		const pi = await runResumeCli([GID], recording(OPENED_PI).deps);
		const claude = await runResumeCli([GID], recording(OPENED_CLAUDE).deps);
		ok(
			"pi and Claude Code receipts name their own observation and mirror the child",
			pi.exitCode === 0 &&
				pi.stderr === "" &&
				pi.stdout.includes("control socket socket-alive") &&
				!pi.stdout.includes("adoption") &&
				claude.exitCode === 2 &&
				claude.stderr === "" &&
				claude.stdout.includes("receiver resume-unobserved") &&
				claude.stdout.includes("exit code 2"),
		);
		ok(
			"the refusal names its reason on stderr",
			refused.stdout === "" &&
				refused.stderr ===
					`entwurf resume refused: resume-same-terminal-unsupported-backend — ${REFUSED_BACKEND.detail}\n`,
		);
		ok(
			"the launch failure says what the reservation became, on stderr",
			failed.stdout === "" &&
				failed.stderr.startsWith("entwurf resume failed at the launch step: ") &&
				failed.stderr.includes("[reservation: withdrawn-none-created]"),
		);
	});

	it("[QK:RESUMECLI-UNADOPTED-NOT-OPENED] a pi-durable child that ended with its reservation unadopted — a native module that threw, for one — is reported as a citizen that did not open, whatever the withdrawal did; an adopted one opened here; with no adoption read at all it is not confirmed", async () => {
		const text = async (afterExit: typeof OPENED_OK.afterExit): Promise<string> =>
			(await runResumeCli([GID], recording({ ...OPENED_OK, afterExit }).deps)).stdout;
		for (const unadopted of ["withdrawn-after-child-ended", "withdraw-failed"] as const) {
			const out = await text(unadopted);
			ok(`${unadopted}: did not open`, out.includes(`${GID} did not open: `) && !out.includes("opened here"));
		}
		ok("kept-adopted: opened here", (await text("kept-adopted")).includes(`${GID} opened here in /project`));
		// The last read failed or found another claim: an adoption seen during the wait still counts; without one nothing does.
		for (const afterExit of ["kept-unobserved", "kept-lost"] as const) {
			const gone = { ...OPENED_OK, afterExit, adoption: { kind: "child-exited", waitedMs: 262 } as const };
			const unseen = (await runResumeCli([GID], recording(gone).deps)).stdout;
			ok(
				`${afterExit} with no adoption read: not confirmed`,
				unseen.includes(`${GID} is not confirmed to have opened: `) && !unseen.includes("opened here"),
			);
			ok(`${afterExit} after an adoption was read: opened here`, (await text(afterExit)).includes("opened here in"));
		}
	});

	it("[QK:RESUMECLI-THROW-IS-EXIT-ONE] a leaf throw is exit 1 with the leaf's own message on stderr — its cause-rich record errors are not refusals there, and the error it held back until the child ended arrives the same way, with the child's status inside it", async () => {
		const record = recording(new Error("resume-launch-identity: no record for 20261124T120000-abc123"));
		const plain = await runResumeCli([GID], record.deps);
		const deferred = recording(
			new ResumeInPlaceDeferredError(
				GID,
				['releasing the lock returned "not-owned"'],
				{ code: null, signal: "SIGTERM" },
				{ disposition: "kept-adopted", detail: "the child adopted the reservation" },
			),
		);
		const held = await runResumeCli([GID], deferred.deps);
		ok(
			"exit 1 with the message as written",
			plain.exitCode === RESUME_CLI_EXIT.crashed &&
				plain.stdout === "" &&
				plain.stderr === "entwurf resume error: resume-launch-identity: no record for 20261124T120000-abc123\n",
		);
		ok(
			"the deferred error is exit 1 too, and names the child's end and the held cause",
			held.exitCode === RESUME_CLI_EXIT.crashed &&
				held.stdout === "" &&
				held.stderr.includes("ended by SIGTERM") &&
				held.stderr.includes("not-owned") &&
				held.stderr.includes("held back so nothing landed on its terminal"),
		);
	});

	it("[QK:RESUMECLI-SAME-TERMINAL-LEAF] production reaches the same-terminal leaf over the shared deps and the in-place seams, and this module imports no launcher, rail leaf, record store, placement reader or the placement leaf's entry — a second resume path here would be a second place a citizen could open", () => {
		const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "resume-cli.ts"), "utf8");
		const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
		ok(
			"the production deps are the same-terminal leaf with the shared deps and the in-place seams",
			/resumeInPlace\(target, \{[\s\S]*acquireLock: shared\.acquireLock[\s\S]*\.\.\.productionInPlaceSeams\(\)/.test(
				code,
			) && /makeVisibleResumeDeps\(/.test(code),
		);
		ok(
			"no launcher, rail leaf, record store, placement reader or placement leaf entry is imported",
			!/visible-resume-launch|mux-resume-call|mux-launch|mux-placement|hc-launch|herdr-resume-call|meta-session\.ts|visibleResume\b|renderVisibleResume/.test(
				code,
			),
		);
	});

	it("[QK:RESUMECLI-NO-CONTEXT-QUESTION] no environment marker is read by this entry: a bare terminal and one carrying every workbench marker at once reach the leaf alike, with a typed id and through the list — and the module itself touches no process.env and no rail reader", async () => {
		const bare = recording(OPENED_OK, BARE);
		const both = recording(OPENED_OK, { HERDR_ENV: "1", HC_TERMINAL_ID: "t1" });
		const listed = recording(
			OPENED_OK,
			{ HERDR_ENV: "1", HC_TERMINAL_ID: "t1" },
			{ ...TTY, pick: { kind: "selected", gardenId: CHOSEN } },
		);
		const outBare = await runResumeCli([GID], bare.deps);
		const outBoth = await runResumeCli([GID], both.deps);
		const outListed = await runResumeCli([], listed.deps);
		const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "resume-cli.ts"), "utf8");
		const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
		ok(
			"the leaf was called once in each, the outcome is the leaf's, and the module reads no environment",
			JSON.stringify(bare.seen) === JSON.stringify([GID]) &&
				JSON.stringify(both.seen) === JSON.stringify([GID]) &&
				JSON.stringify(listed.seen) === JSON.stringify([CHOSEN]) &&
				outBare.exitCode === 0 &&
				outBoth.exitCode === 0 &&
				outListed.exitCode === 0 &&
				!/process\.env|selectResumeRail|fresh-call-dispatch|readAnchor/.test(code),
		);
	});
});

const CHOSEN = "20261120T101010-0c0ffe";
const ROW_FACT = {
	gardenId: CHOSEN,
	backend: "pi-durable",
	nativeSessionId: "native-chosen",
	cwd: "/work/project",
	model: "provider/model-a",
	createdAt: "2026-11-20T00:00:00.000Z",
	recordUpdatedAt: "2026-11-20T00:00:00.000Z",
	liveness: "dead",
	receiver: "n/a",
	transcript: "exists",
	placement: { kind: "unobserved" },
} as PeerFact;
const TTY: ListScript = { hasTerminal: true, facts: [ROW_FACT] };

describe("entwurf resume (no argument: the list)", () => {
	it("[QK:RESUMECLI-LIST-SAME-LEAF-ARG] a citizen chosen in the list reaches the leaf exactly as a typed id does: one call, with that garden id and nothing else, and the same receipt, stream and exit code — so the two entries cannot reopen a citizen differently", async () => {
		const chosen = recording(OPENED_OK, IN_TMUX, { ...TTY, pick: { kind: "selected", gardenId: CHOSEN } });
		const typed = recording(OPENED_OK);
		const viaList = await runResumeCli([], chosen.deps);
		const direct = await runResumeCli([CHOSEN], typed.deps);
		ok(
			"one leaf call each with the same id, and byte-identical outcomes",
			JSON.stringify(chosen.seen) === JSON.stringify([CHOSEN]) &&
				JSON.stringify(typed.seen) === JSON.stringify([CHOSEN]) &&
				JSON.stringify(viaList) === JSON.stringify(direct) &&
				viaList.exitCode === 0 &&
				nothingRan(typed) === false &&
				typed.calls.listFacts === 0 &&
				typed.calls.pick.length === 0,
		);
	});

	it("[QK:RESUMECLI-LIST-CANCEL-OPENS-NOTHING] Esc in the list ends the command with its own exit code and sentence and the leaf is never called — the list was shown once, and showing it took no lock and made no launch", async () => {
		const r = recording(OPENED_OK, IN_TMUX, { ...TTY, pick: { kind: "cancelled" } });
		const out = await runResumeCli([], r.deps);
		ok(
			"exit 6, the list shown once, the leaf zero times",
			out.exitCode === RESUME_CLI_EXIT.cancelled &&
				out.stdout === "" &&
				out.stderr === `${RESUME_CLI_CANCELLED}\n` &&
				r.calls.listFacts === 1 &&
				r.calls.pick.length === 1 &&
				r.seen.length === 0,
		);
	});

	it("[QK:RESUMECLI-LIST-NEEDS-TERMINAL] with no garden id and no terminal the command is a usage error that lists nothing and opens nothing, whatever the workbench — while a typed id is handed to the leaf, whose own three-terminal question decides", async () => {
		const piped = recording(OPENED_OK, IN_TMUX, { hasTerminal: false, facts: [ROW_FACT] });
		const pipedBare = recording(OPENED_OK, BARE, { hasTerminal: false, facts: [ROW_FACT] });
		const outPiped = await runResumeCli([], piped.deps);
		const outBare = await runResumeCli([], pipedBare.deps);
		const typedNoTty = recording(REFUSED_NO_TTY, IN_TMUX, { hasTerminal: false });
		const outTyped = await runResumeCli([CHOSEN], typedNoTty.deps);
		ok(
			"exit 2 with the no-terminal sentence and nothing run; a typed id still reaches the leaf and gets its answer",
			[outPiped, outBare].every(
				(o) => o.exitCode === RESUME_CLI_EXIT.usage && o.stdout === "" && o.stderr === `${RESUME_CLI_NO_TERMINAL}\n`,
			) &&
				nothingRan(piped) &&
				nothingRan(pipedBare) &&
				outTyped.exitCode === RESUME_CLI_EXIT.refused &&
				outTyped.stderr.startsWith("entwurf resume refused: resume-no-tty — ") &&
				JSON.stringify(typedNoTty.seen) === JSON.stringify([CHOSEN]),
		);
	});

	it("[QK:RESUMECLI-LIST-FAILURE-DISTINCT] a list that cannot be shown — the store unreadable, the bookmark file broken, the terminal failing, the typed-in directory not handed over — is its own exit code and sentence, different from a cancel, and the leaf is never called", async () => {
		const store = recording(OPENED_OK, IN_TMUX, { ...TTY, facts: new Error("EACCES: store") });
		const bookmark = recording(OPENED_OK, IN_TMUX, {
			...TTY,
			pins: new Error("/work/project/team.json is not a readable bookmark file: not JSON"),
		});
		const tty = recording(OPENED_OK, IN_TMUX, { ...TTY, pick: new Error("EIO: write failed") });
		const noCwd = recording(OPENED_OK, IN_TMUX, { ...TTY, callerCwd: null });
		const outs = [
			await runResumeCli([], store.deps),
			await runResumeCli([], bookmark.deps),
			await runResumeCli([], tty.deps),
			await runResumeCli([], noCwd.deps),
		];
		ok(
			"exit 7 each with its cause, no leaf call, and the picker never opened over an unread store or a broken bookmark",
			outs.every(
				(o) =>
					o.exitCode === RESUME_CLI_EXIT.listFailed &&
					o.stdout === "" &&
					o.stderr.startsWith("entwurf resume: the list could not be shown: ") &&
					o.stderr.endsWith(". Nothing was opened.\n") &&
					o.stderr !== `${RESUME_CLI_CANCELLED}\n`,
			) &&
				(outs[0]?.stderr.includes("EACCES: store") ?? false) &&
				(outs[1]?.stderr.includes("team.json is not a readable bookmark file") ?? false) &&
				(outs[2]?.stderr.includes("EIO: write failed") ?? false) &&
				[store, bookmark, tty, noCwd].every((r) => r.seen.length === 0) &&
				store.calls.pick.length === 0 &&
				bookmark.calls.pick.length === 0 &&
				noCwd.calls.listFacts === 0 &&
				tty.calls.pick.length === 1,
		);
	});

	it("[QK:RESUMECLI-LIST-LEAF-REFUSAL-SHOWN] choosing a citizen the leaf refuses — a live one, or one of another backend — ends in that named refusal, shown as written with a non-zero exit: one leaf call, and never a send, a focus, a placement launch or another citizen instead", async () => {
		const live = recording(REFUSED_LIVE, IN_TMUX, { ...TTY, pick: { kind: "selected", gardenId: CHOSEN } });
		const other = recording(REFUSED_BACKEND, IN_TMUX, { ...TTY, pick: { kind: "selected", gardenId: CHOSEN } });
		const outLive = await runResumeCli([], live.deps);
		const outOther = await runResumeCli([], other.deps);
		ok(
			"exit 4, the leaf's reason, exactly one leaf call each",
			outLive.exitCode === RESUME_CLI_EXIT.refused &&
				outLive.stdout === "" &&
				outLive.stderr.includes("target-live") &&
				outOther.exitCode === RESUME_CLI_EXIT.refused &&
				outOther.stderr.includes("resume-same-terminal-unsupported-backend") &&
				JSON.stringify(live.seen) === JSON.stringify([CHOSEN]) &&
				JSON.stringify(other.seen) === JSON.stringify([CHOSEN]) &&
				live.calls.pick.length === 1,
		);
	});

	it("[QK:RESUMECLI-LIST-INPUTS] the directory the command was typed in goes to the bookmark reader and the list model and nowhere else; the picker gets the listing alone — no workbench, no environment — and the leaf's one input stays the garden id", async () => {
		const typedIn = recording(OPENED_OK, IN_TMUX, {
			...TTY,
			callerCwd: "/work/project",
			pins: [{ gardenId: CHOSEN, name: "Pinned" }],
			pick: { kind: "selected", gardenId: CHOSEN },
		});
		await runResumeCli([], typedIn.deps);
		const shown = typedIn.calls.pick[0];
		ok(
			"cwd to the reader and the model, the pin joined, nothing else to the picker, the id alone to the leaf",
			JSON.stringify(typedIn.calls.readPins) === JSON.stringify(["/work/project"]) &&
				shown?.listing.callerCwd === "/work/project" &&
				shown.listing.rows.length === 1 &&
				shown.listing.rows[0]?.pin === "Pinned" &&
				Object.keys(shown).join(",") === "listing" &&
				JSON.stringify(typedIn.seen) === JSON.stringify([CHOSEN]),
		);
	});
});
