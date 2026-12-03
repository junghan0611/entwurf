/**
 * resume-in-place — `entwurf resume` for a pi-durable citizen, opened IN THE CALLING TERMINAL (#180).
 *
 * The visible same-id resume (`entwurf-v2-visible-resume`) opens a citizen BESIDE the caller: a tmux
 * window, a herdr tab, an hc terminal. An operator who types `entwurf resume` wants the TUI here, on
 * the terminal the command was typed in, and their shell prompt back when it ends. This module is that
 * mode, for ONE backend: pi-durable. It is the human CLI's path only; `entwurf_resume_call` (the MCP
 * verb) keeps the placement leaf unchanged.
 *
 * WHY PI-DURABLE FIRST. Its session exclusivity is a claim in the session directory D
 * (`entwurf-owner.json`, `pi-durable-owner-fence.ts`): the parent RESERVES D for one child, the
 * child ADOPTS the reservation and becomes the holder for the session's lifetime. The v2 per-target
 * lock is held only reserve → spawn → one bounded adoption observation, exactly as in the placement
 * leaf; nothing about the session's lifetime hangs on this process, so a foreground child needs no
 * lock handoff. Its send rail is the mailbox, which is lock-free.
 *
 * ORDER (each question once, the first that applies wins):
 *   1. stdin, stdout AND stderr are terminals, else `resume-no-tty` — before any read, lock or write.
 *   2. the id's grammar (`target-invalid`), then the per-gid v2 lock (`target-locked` when held).
 *   3. under the lock, ONE classifying read of the record (the addressable read): a citizen of any
 *      backend but pi-durable is the NAMED refusal `resume-same-terminal-unsupported-backend`, taken
 *      before a transcript is opened, PATH is searched or anything is written. The lock is released
 *      and the answer says the record was read and the lock was held; it points at `entwurf_resume_call`
 *      only for pi and Claude Code, the backends that verb reopens, and at nothing for any other. No
 *      fall-through to a placement rail, ever (Astra D2: PATH and the Pi transcript must not mask this).
 *   4. the runtime `entwurf` resolves on PATH, else `runtime-unresolved` — a launch that cannot start
 *      must not reserve anything.
 *   5. reserve D (the fence's own eligibility: closed and released, or holder proven gone; a live
 *      holder — a reservation awaiting adoption included — refuses by the leaf's own classification).
 *      The reserve re-reads the record and its C4 location inside its own record-arm then S_D holds,
 *      and the launch's cwd comes from THAT pair: the classifying read above is the only other read of
 *      the record this mode makes (no transcript is opened, nothing is materialised twice).
 *   6. spawn `<PATH entwurf> pi-durable --entwurf-adopt <ctx>` with stdio INHERITED, the record's cwd,
 *      and this process's environment minus `PI_SESSION_ID`/`PI_AGENT_ID` plus the fixed five adopt
 *      names — the SAME bytes the tmux rail passes (`buildPiDurableAdoptLaunch`,
 *      `SCRUBBED_INHERITED_ENV`), rebuilt nowhere. The `spawn`, `error` and `exit` listeners are
 *      attached synchronously, inside the spawn seam's return, and the signal shield goes up at once.
 *      Whether a child was CREATED is the `spawn` event (or `error` before it), never a pid guess or a
 *      tick's wait: an exec that failed created nothing, so the reservation is withdrawn as
 *      `withdrawn-none-created`; once `spawn` fired nothing is ever withdrawn as "none created".
 *   7. observe adoption (the placement leaf's own bounded `observePiDurableAdoption`), with the one
 *      difference a foreground child makes possible: the child ENDING ends the wait (`child-exited`),
 *      because no later read can become an adoption. Then RELEASE the lock. The child's lifetime is
 *      waited for OUTSIDE the lock.
 *   8. when the child ends, read the claim ONCE MORE: `adopted` → KEPT (the child was the holder and
 *      wrote its own end); still `not-yet-adopted` at THIS generation → withdraw, reported as
 *      `withdrawn-after-child-ended` (own generation and pid are the fence's own test;
 *      `withdraw-not-own` is reported, never retried); anything else → KEPT, said so. "Exited before
 *      the observation saw it" and "exited before adopting" are different facts: this read tells them
 *      apart.
 *
 * THE LOCK RELEASE IS MEASURED, NEVER ASSUMED. `releaseLock` may return `not-owned`/`absent` or THROW
 * (an unreadable lock file, an unlink that failed); both are turned into one fact and placed where it
 * is safe: a refusal's text says what the release did only AFTER it ran, and once a child exists the
 * fact waits for the child.
 *
 * THE TERMINAL BELONGS TO THE CHILD. From the `spawn` event to `exit` this process writes NOTHING to
 * stdout or stderr and throws NOTHING: an observation error, a lock release that did not return
 * `released` or threw, any defect after creation is DEFERRED — kept, and raised only after the child has ended
 * (with the child's exit status in the message), so no diagnostic and no early prompt lands on a
 * terminal the TUI owns (Astra B2). A refusal or a spawn failure is written only when no child exists.
 * While the child runs, SIGINT and SIGQUIT are ignored HERE — the terminal delivers them to the whole
 * foreground process group, and a parent that died on Ctrl-C would leave the TUI orphaned on a terminal
 * the shell has taken back — so the shield goes up at spawn, before the observation; SIGTSTP is left at
 * its default so Ctrl-Z stops the whole job and `fg` resumes it. The shield is taken down on every path.
 * The exit status mirrors the child's: its code, or 128 + the signal's number (`os.constants.signals`).
 *
 * NOT GUARANTEED (measured, not promised — #180 M1a/M1b/M1c/M2b): what an orphaned child does on the
 * terminal after this process is killed, which of an orphan and a competing resume wins D, and whether
 * a signal's exit status survives every shell. `scripts/check-resume-in-place-pty.ts` measures these
 * with real processes on a private PTY; the beside test proves the order above with fakes; this header
 * claims only that order.
 */

import { spawn as nodeSpawn } from "node:child_process";
import os from "node:os";
import {
	buildPiDurableAdoptLaunch,
	observePiDurableAdoption,
	type PiDurableAdoptEnv,
	type PiDurableAdoptionObservationReceipt,
	piDurableReserveRefusal,
	type VisibleResumeDeps,
} from "./entwurf-v2-visible-resume.ts";
import { readAddressableMetaIdentity } from "./meta-session.ts";
import { LaunchPreconditionError, resolveRuntimeOnPath, SCRUBBED_INHERITED_ENV } from "./mux-launch.ts";
import { RESUME_CALL_PI_DURABLE_RUNTIME } from "./mux-resume-call.ts";
import { PiDurableOwnerFenceError, type PiDurableReservation } from "./pi-durable-owner-fence.ts";
import { isValidSessionId } from "./session-id.js";

export const RESUME_NO_TTY = "resume-no-tty" as const;
/** The backends the placement leaf reopens under the same id beside a caller (`entwurf_resume_call`); the
 * same-terminal refusal points at that verb for these alone. Not an eligibility table: a classification of the hint. */
export const VISIBLE_RESUME_BACKENDS: ReadonlySet<string> = new Set(["pi", "claude-code"]);
export const RESUME_SAME_TERMINAL_UNSUPPORTED_BACKEND = "resume-same-terminal-unsupported-backend" as const;

/** The child as this module needs it: the three events it attaches at spawn, and a pid once started. */
export interface SpawnedChild {
	readonly pid?: number | undefined;
	once(event: "spawn", listener: () => void): unknown;
	once(event: "error", listener: (err: Error) => void): unknown;
	once(event: "exit", listener: (code: number | null, signal: NodeJS.Signals | null) => void): unknown;
}

export interface SpawnInPlaceInput {
	readonly file: string;
	readonly args: readonly string[];
	readonly cwd: string;
	readonly env: NodeJS.ProcessEnv;
}

export interface ResumeInPlaceDeps
	extends Pick<
		VisibleResumeDeps,
		"acquireLock" | "releaseLock" | "reservePiDurable" | "withdrawPiDurable" | "observePiDurable" | "sleep" | "now"
	> {
	/** The three streams' terminal facts, read by the entry. */
	readonly isTTY: { readonly stdin: boolean; readonly stdout: boolean; readonly stderr: boolean };
	/** The environment the child inherits (production: this process's own). */
	readonly env: NodeJS.ProcessEnv;
	/** The classifying read: the record's backend, through the addressable read (production:
	 * `readAddressableMetaIdentity(gid).backend`). Throws when the id has no addressable record. */
	readonly classifyRecordBackend: (gardenId: string) => string;
	/** Where `entwurf` is on PATH; throws `LaunchPreconditionError` when it is not. */
	readonly resolveRuntime: (env: NodeJS.ProcessEnv) => string;
	/** The foreground spawn, stdio inherited. Production: `child_process.spawn(file, args, {stdio:"inherit", cwd, env})`. */
	readonly spawn: (input: SpawnInPlaceInput) => SpawnedChild;
	/** Ignore SIGINT/SIGQUIT in this process while the child lives; returns the restore. */
	readonly shieldSignals: () => () => void;
}

export type ReservationDisposition =
	| "none"
	| "withdrawn-none-created"
	| "withdrawn-after-child-ended"
	| "withdraw-failed"
	| "kept-adopted"
	| "kept-lost"
	| "kept-unobserved";

export type InPlaceAdoptionReceipt = PiDurableAdoptionObservationReceipt | { kind: "child-exited"; waitedMs: number };

export type ResumeInPlaceRefusal =
	| typeof RESUME_NO_TTY
	| typeof RESUME_SAME_TERMINAL_UNSUPPORTED_BACKEND
	| "runtime-unresolved"
	| "target-invalid"
	| "target-locked"
	| "target-live"
	| "target-indeterminate"
	| "launch-failed";

export type ResumeInPlaceResult =
	| {
			ok: true;
			targetGardenId: string;
			cwd: string;
			reservation: { generation: string; resource: string; ownerPid: number };
			/** The bounded observation taken under the lock, before the wait; `child-exited` when the child
			 * ended inside it (what the claim said about that afterwards is `afterExit`). */
			adoption: InPlaceAdoptionReceipt;
			/** What the claim said once the child had ended, and what was done about it. */
			afterExit: ReservationDisposition;
			detail: string;
			exit: { code: number | null; signal: NodeJS.Signals | null };
			/** The status this process should end with: the child's code, or 128 + its signal number. */
			exitCode: number;
	  }
	| { ok: false; reason: ResumeInPlaceRefusal; detail: string; reservation: ReservationDisposition };

/**
 * Raised only after the child has ended: everything that went wrong between the `spawn` event and
 * `exit` (an observation that threw, a lock release that did not return `released`), with the child's
 * exit status, so the operator reads it on a terminal the TUI has given back.
 */
export class ResumeInPlaceDeferredError extends Error {
	readonly causes: readonly string[];
	readonly exit: { code: number | null; signal: NodeJS.Signals | null };
	readonly exitCode: number;
	readonly afterExit: ReservationDisposition;
	constructor(
		targetGardenId: string,
		causes: readonly string[],
		exit: { code: number | null; signal: NodeJS.Signals | null },
		after: { disposition: ReservationDisposition; detail: string },
	) {
		super(
			`resume-in-place: ${targetGardenId}'s child has ended (${describeExit(exit)}; ${after.detail}); while it ran, ` +
				`${causes.length === 1 ? "this was" : "these were"} held back so nothing landed on its terminal: ${causes.join(" | ")}`,
		);
		this.name = "ResumeInPlaceDeferredError";
		this.causes = causes;
		this.exit = exit;
		this.exitCode = mirroredExitCode(exit.code, exit.signal);
		this.afterExit = after.disposition;
	}
}

/** The shell convention: a signal-ended child reports 128 + n (`os.constants.signals`); no code and no signal is 1. */
export function mirroredExitCode(code: number | null, signal: NodeJS.Signals | null): number {
	if (code !== null) return code;
	if (signal !== null) {
		const n = (os.constants.signals as Readonly<Record<string, number>>)[signal];
		return 128 + (typeof n === "number" ? n : 0);
	}
	return 1;
}

const describeExit = (exit: { code: number | null; signal: NodeJS.Signals | null }): string =>
	exit.signal !== null ? `ended by ${exit.signal}` : `exit code ${exit.code ?? "unknown"}`;

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** The child's environment: the caller's, minus the two names every rail scrubs, plus the fixed adopt five. */
export function childEnvironment(parent: NodeJS.ProcessEnv, adoptEnv: PiDurableAdoptEnv): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = { ...parent };
	for (const scrubbed of SCRUBBED_INHERITED_ENV) delete env[scrubbed.slice(0, -1)];
	return { ...env, ...adoptEnv };
}

/** The sentinel the observation's sleep throws once the child has ended; never a stored rejection. */
const CHILD_EXITED: unique symbol = Symbol("resume-in-place:child-exited");
/** The sentinel a refusal decided under the lock leaves the try with, so the release runs and is measured first. */
const REFUSED: unique symbol = Symbol("resume-in-place:refused");

type ExitStatus = { code: number | null; signal: NodeJS.Signals | null };
type Creation = { created: true } | { created: false; error: Error };

/** The three listeners, attached synchronously on the child the seam returned, and the facts they settle. */
function attach(child: SpawnedChild): { creation: Promise<Creation>; exited: Promise<ExitStatus> } {
	let settleCreation: ((c: Creation) => void) | null = null;
	let settleExit: ((e: ExitStatus) => void) | null = null;
	const creation = new Promise<Creation>((resolve) => {
		settleCreation = resolve;
	});
	const exited = new Promise<ExitStatus>((resolve) => {
		settleExit = resolve;
	});
	child.once("spawn", () => settleCreation?.({ created: true }));
	child.once("error", (error) => settleCreation?.({ created: false, error }));
	child.once("exit", (code, signal) => {
		// An exit without a spawn event (not observed on Node, kept honest): the child existed.
		settleCreation?.({ created: true });
		settleExit?.({ code, signal });
	});
	return { creation, exited };
}

export async function resumeInPlace(targetGardenId: string, deps: ResumeInPlaceDeps): Promise<ResumeInPlaceResult> {
	// 1. Three terminals, before anything is read.
	const { stdin, stdout, stderr } = deps.isTTY;
	if (!(stdin && stdout && stderr)) {
		const missing = (["stdin", "stdout", "stderr"] as const).filter((s) => !deps.isTTY[s]).join(", ");
		return {
			ok: false,
			reason: RESUME_NO_TTY,
			detail: `${missing} is not a terminal; the citizen's TUI needs all three. Nothing was read, locked or opened`,
			reservation: "none",
		};
	}
	// 2. The one address grammar, then the lock.
	if (!isValidSessionId(targetGardenId)) {
		return {
			ok: false,
			reason: "target-invalid",
			detail: `${JSON.stringify(targetGardenId)} is not a garden id (YYYYMMDDTHHMMSS-xxxxxx)`,
			reservation: "none",
		};
	}
	const acquired = deps.acquireLock(targetGardenId);
	if (!acquired.ok) {
		return { ok: false, reason: "target-locked", detail: acquired.conflict.detail, reservation: "none" };
	}
	const claim = acquired.claim;
	let released = false;
	/** Release exactly once; a release that is not `released` is a fact, raised by the caller of this
	 * function where it is safe to raise it (at once with no child; after the child's end with one). */
	const release = (): string | null => {
		if (released) return null;
		released = true;
		let outcome: string;
		try {
			outcome = deps.releaseLock(claim);
		} catch (err) {
			return `releasing the lock for ${targetGardenId} threw (${messageOf(err)}) at ${claim.lockPath}; whether the per-gid lock is still held is not established`;
		}
		return outcome === "released"
			? null
			: `releasing the lock for ${targetGardenId} returned "${outcome}" instead of "released" (${claim.lockPath}); ` +
					`the per-gid lock may still be held by this process's claim`;
	};

	let reservation: PiDurableReservation | undefined;
	let created = false;
	let exited: Promise<ExitStatus> | undefined;
	let adoption: InPlaceAdoptionReceipt | undefined;
	let unshield: (() => void) | null = null;
	/** Everything that went wrong after the child was created; raised only after it has ended. */
	const deferred: string[] = [];
	let refusal: ResumeInPlaceResult | undefined;

	try {
		// 3. The classifying read, before PATH, before any transcript, before any write.
		const backend = deps.classifyRecordBackend(targetGardenId);
		if (backend !== "pi-durable") {
			// The hint names the one verb that DOES reopen this citizen, and only where one exists: pi and
			// Claude Code have a same-id visible resume beside a caller; any other backend has none, and the
			// refusal says so without pointing anywhere.
			const hint = VISIBLE_RESUME_BACKENDS.has(backend)
				? " — entwurf_resume_call reopens it beside this terminal"
				: "; it has no same-id resume on any surface";
			refusal = {
				ok: false,
				reason: RESUME_SAME_TERMINAL_UNSUPPORTED_BACKEND,
				detail:
					`${targetGardenId} is a ${backend} citizen; only a pi-durable citizen opens in the calling terminal. ` +
					`Its record was read and its lock was taken; nothing was reserved, spawned or opened${hint}`,
				reservation: "none",
			};
			throw REFUSED;
		}
		// 4. A runtime that is not here cannot be launched; ask before any write.
		let runtime: string;
		try {
			runtime = deps.resolveRuntime(deps.env);
		} catch (err) {
			if (err instanceof LaunchPreconditionError) {
				refusal = {
					ok: false,
					reason: "runtime-unresolved",
					detail: `${err.message}. The record was read and the lock was taken; nothing was written or opened`,
					reservation: "none",
				};
				throw REFUSED;
			}
			throw err;
		}
		// 5. Reserve D for one child; its under-arm re-read of the record is the authority for the launch.
		try {
			reservation = await deps.reservePiDurable(targetGardenId);
		} catch (err) {
			if (err instanceof PiDurableOwnerFenceError) {
				const refused = piDurableReserveRefusal(targetGardenId, err);
				if (refused !== null && !refused.ok) {
					refusal = {
						ok: false,
						reason: refused.reason as "target-live" | "target-indeterminate",
						detail: refused.detail,
						reservation: "none",
					};
					throw REFUSED;
				}
				if (err.written !== undefined) {
					throw new Error(
						`resume-in-place: ${targetGardenId}'s reservation of ${err.written.resource} was WRITTEN (generation ` +
							`${err.written.generation}) and then releasing its transaction failed (${err.message}); nothing was ` +
							`launched or withdrawn, and while it stays reserved under this process (pid ${process.pid}) a resume refuses`,
					);
				}
			}
			throw err;
		}
		// 6. Spawn, stdio inherited, the rail's own bytes; listeners and shield at once.
		const launch = buildPiDurableAdoptLaunch(reservation);
		const env = childEnvironment(deps.env, launch.piDurableAdoptEnv);
		let child: SpawnedChild;
		unshield = deps.shieldSignals();
		try {
			child = deps.spawn({ file: runtime, args: launch.runtimeArgs, cwd: launch.cwd, env });
		} catch (err) {
			unshield();
			unshield = null;
			const outcome = await withdrawNoneCreated(reservation, deps);
			refusal = {
				ok: false,
				reason: "launch-failed",
				detail: `spawning ${runtime} threw: ${messageOf(err)}${outcome.detail}`,
				reservation: outcome.disposition,
			};
			throw REFUSED;
		}
		const attached = attach(child);
		exited = attached.exited;
		const creation = await attached.creation;
		if (!creation.created) {
			unshield();
			unshield = null;
			const outcome = await withdrawNoneCreated(reservation, deps);
			refusal = {
				ok: false,
				reason: "launch-failed",
				detail: `${runtime} did not start (${messageOf(creation.error)})${outcome.detail}`,
				reservation: outcome.disposition,
			};
			throw REFUSED;
		}
		created = true;
		// 7. The bounded observation, still under the lock; the child ending ends the wait. The exit
		// outcome never rejects (Astra B1): the sentinel is thrown by the sleep that observed it, so a
		// first read of `adopted` leaves no stored rejection behind.
		const started = deps.now();
		const exitSeen = exited.then(() => CHILD_EXITED);
		let childExited = false;
		try {
			adoption = await observePiDurableAdoption(reservation, {
				observePiDurable: deps.observePiDurable,
				now: deps.now,
				sleep: async (ms) => {
					if (childExited) throw CHILD_EXITED;
					const seen = await Promise.race([deps.sleep(ms), exitSeen]);
					if (seen === CHILD_EXITED) {
						childExited = true;
						throw CHILD_EXITED;
					}
				},
			});
		} catch (err) {
			if (err === CHILD_EXITED) {
				adoption = { kind: "child-exited", waitedMs: deps.now() - started };
			} else {
				deferred.push(`the adoption observation threw: ${messageOf(err)}`);
				adoption = {
					kind: "unobserved",
					reason: "observe-threw",
					detail: messageOf(err),
					waitedMs: deps.now() - started,
				};
			}
		}
	} catch (err) {
		if (err === REFUSED) {
			// A refusal decided above: it is returned below, once the release has run and been measured.
		} else if (created) {
			// Nothing after creation is raised on the child's terminal; it waits for the child.
			deferred.push(messageOf(err));
		} else {
			unshield?.();
			unshield = null;
			const releaseFailure = release();
			if (releaseFailure !== null) {
				throw new Error(`${messageOf(err)}; and then ${releaseFailure}`, { cause: err });
			}
			throw err;
		}
	} finally {
		const releaseFailure = release();
		if (created) {
			if (releaseFailure !== null) deferred.push(releaseFailure);
		} else if (refusal !== undefined) {
			// The refusal says what the release did, now that it has run — never before.
			refusal = {
				...refusal,
				detail: `${refusal.detail}; ${releaseFailure === null ? "the lock was released" : `and then ${releaseFailure}`}`,
			};
		}
	}
	if (!created) {
		if (refusal !== undefined) return refusal;
		throw new Error(`resume-in-place: ${targetGardenId} reached no outcome`);
	}

	// 8. Wait outside the lock; the terminal is the child's. Then one more read of the claim.
	let exit: ExitStatus;
	try {
		exit = await (exited as Promise<ExitStatus>);
	} finally {
		unshield?.();
	}
	const after = await disposeAfterExit(reservation as PiDurableReservation, deps);
	if (deferred.length > 0) throw new ResumeInPlaceDeferredError(targetGardenId, deferred, exit, after);
	const held = reservation as PiDurableReservation;
	return {
		ok: true,
		targetGardenId,
		cwd: held.cwd,
		reservation: { generation: held.generation, resource: held.resource, ownerPid: held.owner.pid },
		adoption: adoption as InPlaceAdoptionReceipt,
		afterExit: after.disposition,
		detail: after.detail,
		exit,
		exitCode: mirroredExitCode(exit.code, exit.signal),
	};
}

/** Nothing was created: withdraw this process's own reservation, and say what the withdrawal did. */
async function withdrawNoneCreated(
	reservation: PiDurableReservation,
	deps: Pick<ResumeInPlaceDeps, "withdrawPiDurable">,
): Promise<{ disposition: ReservationDisposition; detail: string }> {
	const held = `the reservation of ${reservation.resource} at generation ${reservation.generation}`;
	try {
		await deps.withdrawPiDurable(reservation);
		return { disposition: "withdrawn-none-created", detail: ` — ${held} was withdrawn, since nothing was created` };
	} catch (err) {
		return { disposition: "withdraw-failed", detail: withdrawFailed(held, reservation, err) };
	}
}

const withdrawFailed = (held: string, reservation: PiDurableReservation, err: unknown): string =>
	` — withdrawing ${held} FAILED (${messageOf(err)}); while it stays reserved under this process ` +
	`(pid ${reservation.owner.pid}) a resume refuses`;

/**
 * After the child ended: the claim decides, read now, not the observation taken earlier. Only a claim still
 * `reserved` at THIS generation is withdrawn (the fence re-checks generation and pid itself), and that
 * withdrawal is named for what it is: after a child existed and ended without adopting.
 */
async function disposeAfterExit(
	reservation: PiDurableReservation,
	deps: Pick<ResumeInPlaceDeps, "observePiDurable" | "withdrawPiDurable">,
): Promise<{ disposition: ReservationDisposition; detail: string }> {
	const held = `the reservation of ${reservation.resource} at generation ${reservation.generation}`;
	let seen: ReturnType<ResumeInPlaceDeps["observePiDurable"]>;
	try {
		seen = deps.observePiDurable(reservation);
	} catch (err) {
		return {
			disposition: "kept-unobserved",
			detail: `${held} could not be read after the child ended (${messageOf(err)}); it was left as it is`,
		};
	}
	switch (seen.class) {
		case "adopted":
			return {
				disposition: "kept-adopted",
				detail: `the child adopted ${held}; its claim carries the child's own end`,
			};
		case "not-yet-adopted":
			try {
				await deps.withdrawPiDurable(reservation);
				return {
					disposition: "withdrawn-after-child-ended",
					detail: `the child ended without adopting ${held}; it was withdrawn after the child ended`,
				};
			} catch (err) {
				return {
					disposition: "withdraw-failed",
					detail: `the child ended without adopting ${held}${withdrawFailed(held, reservation, err)}`,
				};
			}
		case "lost":
			return {
				disposition: "kept-lost",
				detail: `${held} was replaced by another claim before the child ended; nothing here withdrew it`,
			};
		case "unobserved":
			return {
				disposition: "kept-unobserved",
				detail: `${held} is unobserved after the child ended (${seen.reason}: ${seen.detail}); it was left as it is`,
			};
	}
}

/** The production seams this mode owns; the shared ones come from `makeVisibleResumeDeps`. */
export function productionInPlaceSeams(): Pick<
	ResumeInPlaceDeps,
	"isTTY" | "env" | "classifyRecordBackend" | "resolveRuntime" | "spawn" | "shieldSignals"
> {
	return {
		isTTY: {
			stdin: process.stdin.isTTY === true,
			stdout: process.stdout.isTTY === true,
			stderr: process.stderr.isTTY === true,
		},
		env: process.env,
		classifyRecordBackend: (gid) => readAddressableMetaIdentity(gid).backend,
		resolveRuntime: (env) => resolveRuntimeOnPath(RESUME_CALL_PI_DURABLE_RUNTIME, env),
		spawn: ({ file, args, cwd, env }) => nodeSpawn(file, [...args], { stdio: "inherit", cwd, env }),
		shieldSignals: () => {
			const ignore = (): void => {};
			process.on("SIGINT", ignore);
			process.on("SIGQUIT", ignore);
			return () => {
				process.off("SIGINT", ignore);
				process.off("SIGQUIT", ignore);
			};
		},
	};
}
