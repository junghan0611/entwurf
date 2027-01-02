/**
 * resume-in-place — `entwurf resume`: a dormant pi, pi-durable or Claude Code citizen opened IN THE
 * CALLING TERMINAL (#180; pi and Claude Code since the #180 follow-up).
 *
 * The visible same-id resume (`entwurf-v2-visible-resume`) opens a citizen BESIDE the caller: a tmux
 * window, a herdr tab, an hc terminal. An operator who types `entwurf resume` wants the TUI here, on
 * the terminal the command was typed in, and their shell prompt back when it ends. This module is that
 * mode. It is the human CLI's path only; `entwurf_resume_call` (the MCP verb) keeps the placement leaf
 * unchanged.
 *
 * ONE DORMANCY CONTRACT PER BACKEND, SHARED WITH THE PLACEMENT LEAF — nothing is re-derived here:
 *   pi-durable   this process RESERVES the session directory D (`pi-durable-owner-fence.ts`); the child
 *                ADOPTS the reservation and is the holder for the session's lifetime.
 *   pi           the citizen's control socket is provably dead (`provePiSocketDormant`); the launch is
 *                the record's transcript, its session-header cwd and its resume-path model
 *                (`resolveResumeLaunchIdentity`, `buildResumePiArgs`); back = that socket answers again.
 *   claude-code  the last owner the Entwurf hook armed is proven dead AND the record still carries the
 *                binding the marker copied (`proveClaudeCodeDormant`); the launch is
 *                `claude --resume <record session id>` in the record's cwd; back = a NEW live owner —
 *                THIS call's child — re-armed the marker with a fresh binding the record carries
 *                (`observeReceiverReattached`, joined on the child's pid where the placement rails join
 *                on the pane's direct child).
 * The v2 per-target lock is held only prove/reserve → spawn → one bounded observation, exactly as in the
 * placement leaf; nothing about the session's lifetime hangs on this process, so a foreground child
 * needs no lock handoff. A citizen of any other backend is the named refusal
 * `resume-same-terminal-unsupported-backend`: it has no same-id resume on any surface.
 *
 * THE OPERATOR'S NATIVE MODULE. `ENTWURF_RESUME_NATIVE_MODULE` names one absolute file (GLG, 2027-01-02). This
 * module is its only reader: a pi-durable child is started with the bootstrap's own `--native-module <file>`
 * after the shared adopt argv. Unset or empty is no module. A pi or Claude Code launch never looks at it, the
 * bridge's `entwurf_resume_call` never reads it, and a value that is not an absolute regular file refuses
 * before the reservation instead of opening the session without it. What the file exports, and whether its
 * evaluation succeeds, is the bootstrap's to judge, before the child adopts: a module that throws ends the
 * child unadopted and step 9 withdraws the reservation.
 *
 * ORDER (each question once, the first that applies wins):
 *   1. stdin, stdout AND stderr are terminals, else `resume-no-tty` — before any read, lock or write.
 *   2. the id's grammar (`target-invalid`), then the per-gid v2 lock (`target-locked` when held).
 *   3. under the lock, ONE classifying read of the record (the addressable read): a citizen of a
 *      backend outside pi, pi-durable and Claude Code is the NAMED refusal, taken before a transcript
 *      is opened, PATH is searched or anything is written. No fall-through to a placement rail, ever.
 *   4. pi and Claude Code only: the record-authoritative launch identity (`resolveResumeLaunchIdentity`).
 *      Its cause-rich throws stay throws; an uncurated ACP model and a record mid-/renew are named
 *      refusals, matched on the error's own field.
 *   5. pi-durable only: the operator's native module, when one is named, is an absolute regular file, else
 *      `native-module-path-not-absolute` / `native-module-path-invalid`. Then
 *      the backend's fixed runtime resolves on PATH (`entwurf`, `pi`, `claude`), else
 *      `runtime-unresolved` — a launch that cannot start must not reserve anything, and the dormancy
 *      answer below is then as fresh as it can be at the spawn.
 *   6. dormancy, by the backend's own contract above. pi-durable: reserve D (a live holder — a
 *      reservation awaiting adoption included — refuses by the leaf's own classification); the reserve
 *      re-reads the record and its C4 location inside its own holds, and the launch's cwd comes from
 *      THAT pair. pi: socket dead, else `target-live` / `target-indeterminate` /
 *      `target-address-conflict`. Claude Code: the marker and binding proof, else `target-live`,
 *      `target-indeterminate` or one of the four `target-receiver-*`. Nothing is written for pi or
 *      Claude Code at any step.
 *   7. spawn with stdio INHERITED, the cwd the contract names, and this process's environment minus
 *      `PI_SESSION_ID`/`PI_AGENT_ID` (plus, for pi-durable, the fixed five adopt names) — the SAME
 *      argv the placement rails pass (`buildPiDurableAdoptLaunch`, `buildResumePiArgs`,
 *      `claudeCodeResumeArgs`, `SCRUBBED_INHERITED_ENV`), rebuilt nowhere; the operator's native module is
 *      the one thing appended to it, for pi-durable. The `spawn`, `error` and
 *      `exit` listeners are attached synchronously, inside the spawn seam's return, and the signal
 *      shield goes up at once. Whether a child was CREATED is the `spawn` event (or `error` before
 *      it), never a pid guess or a tick's wait: an exec that failed created nothing, so a pi-durable
 *      reservation is withdrawn as `withdrawn-none-created`; once `spawn` fired nothing is ever
 *      withdrawn as "none created".
 *   8. observe, under the lock, by the backend's own bounded observation (`observePiDurableAdoption`,
 *      `observeSameGidSocket`, `observeReceiverReattached`), with the one difference a foreground child
 *      makes possible: the child ENDING ends the wait (`child-exited`), because no later read can
 *      become the citizen coming back. Then RELEASE the lock; the child's lifetime is waited for
 *      OUTSIDE it — with ONE exception: a pi or Claude Code child that was not seen coming back
 *      (the wait ran out, the observation threw, the child reported no pid) and is still running holds
 *      nothing of its own that a second resume's dormancy proof would see, so the lock is KEPT until
 *      that child ends and released then, exactly once. A parent killed in that state leaves a lock a
 *      later resume reclaims by the lock's own dead-pid rule, with the child possibly still running:
 *      measured nowhere, promised nowhere.
 *   9. when the child ends — pi-durable only — read the claim ONCE MORE: `adopted` → KEPT (the child
 *      was the holder and wrote its own end); still `not-yet-adopted` at THIS generation → withdraw,
 *      reported as `withdrawn-after-child-ended` (own generation and pid are the fence's own test;
 *      `withdraw-not-own` is reported, never retried); anything else → KEPT, said so. pi and Claude
 *      Code reserved nothing, so nothing is read or withdrawn for them.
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
 * a signal's exit status survives every shell. For pi and Claude Code: a process that holds the session
 * without the rail fact the proof reads (a pi with no control socket; a Claude Code with no committed
 * hook attach) is invisible to it, exactly as on the placement rails; and whether the pid the Entwurf
 * hook arms the marker with IS this call's direct child for a given `claude` on PATH (a wrapper that
 * does not exec would break the join and end as `resume-unobserved`, with the TUI open) is a LIVE
 * fact no stub settles. `scripts/check-resume-in-place-pty.ts` measures the kernel-decided part with
 * real processes on a private PTY; the beside test proves the order above with fakes; this header
 * claims only that order.
 */

import { spawn as nodeSpawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ACP_MODEL_NOT_CURATED_HINT, AcpModelNotCuratedError } from "./acp/model-ids.js";
import { buildResumePiArgs } from "./entwurf-resume-args.ts";
import {
	buildPiDurableAdoptLaunch,
	claudeCodeResumeArgs,
	observePiDurableAdoption,
	observeReceiverReattached,
	observeSameGidSocket,
	type PiDurableAdoptEnv,
	type PiDurableAdoptionObservationReceipt,
	piDurableReserveRefusal,
	proveClaudeCodeDormant,
	provePiSocketDormant,
	type ReceiverObservationReceipt,
	type ResumeObservationReceipt,
	type VisibleResumeDeps,
} from "./entwurf-v2-visible-resume.ts";
import {
	LaunchPreconditionError,
	RESUME_CALL_PI_DURABLE_RUNTIME,
	RESUME_CALL_RUNTIME,
	resolveRuntimeOnPath,
	SCRUBBED_INHERITED_ENV,
} from "./launch-runtime.ts";
import { readAddressableMetaIdentity } from "./meta-session.ts";
import { PiDurableOwnerFenceError, type PiDurableReservation } from "./pi-durable-owner-fence.ts";
import {
	type ClaudeCodeLaunchIdentity,
	type PiLaunchIdentity,
	RESUME_BACKENDS,
	type ResumeBackend,
	ResumeRenewInProgressError,
} from "./resume-launch-identity.ts";
import { isValidSessionId } from "./session-id.js";

export const RESUME_NO_TTY = "resume-no-tty" as const;
/** The operator's native module for a pi-durable citizen opened by `entwurf resume`: one absolute file. */
export const RESUME_NATIVE_MODULE_ENV = "ENTWURF_RESUME_NATIVE_MODULE" as const;
/** The fixed runtime each backend this mode opens is started with: the placement rails' own table plus
 * the managed pi-durable verb. A closed table keyed by the resume domain, never a command input. */
export const IN_PLACE_RUNTIME: Readonly<Record<ResumeBackend, string>> = {
	...RESUME_CALL_RUNTIME,
	"pi-durable": RESUME_CALL_PI_DURABLE_RUNTIME,
};
const isResumeBackend = (backend: string): backend is ResumeBackend =>
	(RESUME_BACKENDS as readonly string[]).includes(backend);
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
		| "acquireLock"
		| "releaseLock"
		| "resolveIdentity"
		| "inspectSocket"
		| "probeSocket"
		| "inspectReceiver"
		| "reservePiDurable"
		| "withdrawPiDurable"
		| "observePiDurable"
		| "sleep"
		| "now"
	> {
	/** The three streams' terminal facts, read by the entry. */
	readonly isTTY: { readonly stdin: boolean; readonly stdout: boolean; readonly stderr: boolean };
	/** The environment the child inherits (production: this process's own). */
	readonly env: NodeJS.ProcessEnv;
	/** The classifying read: the record's backend, through the addressable read (production:
	 * `readAddressableMetaIdentity(gid).backend`). Throws when the id has no addressable record. */
	readonly classifyRecordBackend: (gardenId: string) => string;
	/** Where the backend's fixed runtime (`IN_PLACE_RUNTIME`) is on PATH; throws `LaunchPreconditionError` when it is not. */
	readonly resolveRuntime: (command: string, env: NodeJS.ProcessEnv) => string;
	/** Is this path a regular file, symlinks followed? An unreadable or missing path is `false`. */
	readonly isRegularFile: (file: string) => boolean;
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

/** The child ended inside the bounded observation: no later read can become the citizen coming back. */
export type ChildExitedReceipt = { kind: "child-exited"; waitedMs: number };
export type InPlaceAdoptionReceipt = PiDurableAdoptionObservationReceipt | ChildExitedReceipt;

export type ResumeInPlaceRefusal =
	| typeof RESUME_NO_TTY
	| typeof RESUME_SAME_TERMINAL_UNSUPPORTED_BACKEND
	| "native-module-path-not-absolute"
	| "native-module-path-invalid"
	| "runtime-unresolved"
	| "target-invalid"
	| "target-locked"
	| "target-live"
	| "target-indeterminate"
	| "target-address-conflict"
	| "target-receiver-absent"
	| "target-receiver-corrupt"
	| "target-receiver-mismatch"
	| "target-receiver-unbound"
	| "acp-model-not-curated"
	| "target-renew-in-progress"
	| "launch-failed";

type ExitFacts = {
	exit: { code: number | null; signal: NodeJS.Signals | null };
	/** The status this process should end with: the child's code, or 128 + its signal number. */
	exitCode: number;
};

export type ResumeInPlaceResult =
	| ({
			ok: true;
			backend: "pi-durable";
			targetGardenId: string;
			cwd: string;
			reservation: { generation: string; resource: string; ownerPid: number };
			/** The bounded observation taken under the lock, before the wait; `child-exited` when the child
			 * ended inside it (what the claim said about that afterwards is `afterExit`). */
			adoption: InPlaceAdoptionReceipt;
			/** What the claim said once the child had ended, and what was done about it. */
			afterExit: ReservationDisposition;
			detail: string;
	  } & ExitFacts)
	| ({
			ok: true;
			backend: "pi";
			targetGardenId: string;
			cwd: string;
			sessionFile: string;
			/** The bounded socket observation taken under the lock; `child-exited` when the child ended inside it. */
			observation: ResumeObservationReceipt | ChildExitedReceipt;
			detail: string;
	  } & ExitFacts)
	| ({
			ok: true;
			backend: "claude-code";
			targetGardenId: string;
			cwd: string;
			nativeSessionId: string;
			/** The bounded receiver observation taken under the lock, joined on the child's own pid. */
			observation: ReceiverObservationReceipt | ChildExitedReceipt;
			detail: string;
	  } & ExitFacts)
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

/** The child's environment: the caller's, minus the two names every rail scrubs, plus — for a pi-durable
 * adoption only — the fixed adopt five. */
export function childEnvironment(parent: NodeJS.ProcessEnv, adoptEnv?: PiDurableAdoptEnv): NodeJS.ProcessEnv {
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

	let prepared: Prepared | undefined;
	let created = false;
	let exited: Promise<ExitStatus> | undefined;
	let observation: InPlaceObservation | undefined;
	let unshield: (() => void) | null = null;
	/** Everything that went wrong after the child was created; raised only after it has ended. */
	const deferred: string[] = [];
	let refusal: ResumeInPlaceResult | undefined;
	/** The lock is kept past the observation, until the child ends (see the `finally` below). */
	let holdLock = false;

	try {
		// 3. The classifying read, before PATH, before any transcript, before any write.
		const backend = deps.classifyRecordBackend(targetGardenId);
		if (!isResumeBackend(backend)) {
			refusal = {
				ok: false,
				reason: RESUME_SAME_TERMINAL_UNSUPPORTED_BACKEND,
				detail:
					`${targetGardenId} is a ${backend} citizen; only pi, pi-durable and Claude Code citizens reopen under ` +
					`the same garden id, and it has no same-id resume on any surface. ` +
					`Its record was read and its lock was taken; nothing was reserved, spawned or opened`,
				reservation: "none",
			};
			throw REFUSED;
		}
		// 4-6. Identity, runtime and dormancy, by the backend's own contract.
		const outcome = await prepare(targetGardenId, backend, deps);
		if ("refused" in outcome) {
			refusal = outcome.refused;
			throw REFUSED;
		}
		prepared = outcome;
		// 7. Spawn, stdio inherited, the rail's own bytes; listeners and shield at once.
		const launch = prepared.launch;
		let child: SpawnedChild;
		unshield = deps.shieldSignals();
		try {
			child = deps.spawn(launch);
		} catch (err) {
			unshield();
			unshield = null;
			const outcome = await noneCreated(prepared, deps);
			refusal = {
				ok: false,
				reason: "launch-failed",
				detail: `spawning ${launch.file} threw: ${messageOf(err)}${outcome.detail}`,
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
			const outcome = await noneCreated(prepared, deps);
			refusal = {
				ok: false,
				reason: "launch-failed",
				detail: `${launch.file} did not start (${messageOf(creation.error)})${outcome.detail}`,
				reservation: outcome.disposition,
			};
			throw REFUSED;
		}
		created = true;
		// 8. The bounded observation, still under the lock; the child ending ends the wait. The exit
		// outcome never rejects (Astra B1): the sentinel is thrown by the sleep that observed it, so a
		// first read that already answers leaves no stored rejection behind.
		const started = deps.now();
		const exitSeen = exited.then(() => CHILD_EXITED);
		let childExited = false;
		const sleep = async (ms: number): Promise<void> => {
			if (childExited) throw CHILD_EXITED;
			const seen = await Promise.race([deps.sleep(ms), exitSeen]);
			if (seen === CHILD_EXITED) {
				childExited = true;
				throw CHILD_EXITED;
			}
		};
		try {
			observation = await observe(targetGardenId, prepared, child, { ...deps, sleep });
		} catch (err) {
			if (err === CHILD_EXITED) {
				observation = { kind: "child-exited", waitedMs: deps.now() - started };
			} else {
				deferred.push(`the ${OBSERVED[prepared.backend]} observation threw: ${messageOf(err)}`);
				observation = unobserved(prepared, err, deps.now() - started);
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
		// A pi or Claude Code child that was NOT seen coming back holds nothing of its own yet — no socket,
		// no re-armed marker, and (unlike pi-durable) no reservation — so a second resume would pass the
		// same dormancy proof and open a second process on one transcript. This process outlives that
		// child, so it keeps the per-gid lock until the child ends (`heldUntilExit`).
		holdLock = created && heldUntilExit(prepared, observation);
		if (!holdLock) {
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
	}
	if (!created) {
		if (refusal !== undefined) return refusal;
		throw new Error(`resume-in-place: ${targetGardenId} reached no outcome`);
	}

	// 9. Wait for the child; the terminal is its own. The lock is already released, except for a pi or Claude
	// Code child not seen coming back (`holdLock`): that one is released just below, once the child has ended.
	// Then, for a reservation, one more read of the claim.
	let exit: ExitStatus;
	try {
		exit = await (exited as Promise<ExitStatus>);
	} finally {
		unshield?.();
	}
	if (holdLock) {
		// The child has ended and the terminal is this process's again: release exactly once, as a fact.
		const releaseFailure = release();
		if (releaseFailure !== null) deferred.push(releaseFailure);
	}
	const opened = prepared as Prepared;
	const after = opened.backend === "pi-durable" ? await disposeAfterExit(opened.reservation, deps) : NOTHING_RESERVED;
	if (deferred.length > 0) throw new ResumeInPlaceDeferredError(targetGardenId, deferred, exit, after);
	const ended = { exit, exitCode: mirroredExitCode(exit.code, exit.signal) };
	switch (opened.backend) {
		case "pi-durable": {
			const held = opened.reservation;
			return {
				ok: true,
				backend: "pi-durable",
				targetGardenId,
				cwd: held.cwd,
				reservation: { generation: held.generation, resource: held.resource, ownerPid: held.owner.pid },
				adoption: observation as InPlaceAdoptionReceipt,
				afterExit: after.disposition,
				detail: after.detail,
				...ended,
			};
		}
		case "pi":
			return {
				ok: true,
				backend: "pi",
				targetGardenId,
				cwd: opened.launch.cwd,
				sessionFile: opened.identity.sessionFile,
				observation: observation as ResumeObservationReceipt | ChildExitedReceipt,
				detail: after.detail,
				...ended,
			};
		case "claude-code":
			return {
				ok: true,
				backend: "claude-code",
				targetGardenId,
				cwd: opened.launch.cwd,
				nativeSessionId: opened.current.nativeSessionId,
				observation: observation as ReceiverObservationReceipt | ChildExitedReceipt,
				detail: after.detail,
				...ended,
			};
	}
}

/** What a prepared launch carries: the spawn input and the facts its backend's observation joins on. */
type Prepared =
	| { backend: "pi-durable"; launch: SpawnInPlaceInput; reservation: PiDurableReservation }
	| { backend: "pi"; launch: SpawnInPlaceInput; identity: PiLaunchIdentity; socketPath: string }
	| {
			backend: "claude-code";
			launch: SpawnInPlaceInput;
			current: ClaudeCodeLaunchIdentity;
			previous: { ownerPid: number; ownerStartKey: string; attachIncarnation: string };
	  };

type Refused = { refused: Extract<ResumeInPlaceResult, { ok: false }> };

type InPlaceObservation =
	| PiDurableAdoptionObservationReceipt
	| ResumeObservationReceipt
	| ReceiverObservationReceipt
	| ChildExitedReceipt;

/** What each backend's observation looks at, for the one sentence a deferred error needs. */
const OBSERVED: Readonly<Record<ResumeBackend, string>> = {
	"pi-durable": "adoption",
	pi: "control-socket",
	"claude-code": "receiver",
};

/** pi and Claude Code reserve nothing: their own process holds its session, so nothing is read or withdrawn. */
const NOTHING_RESERVED: { disposition: ReservationDisposition; detail: string } = {
	disposition: "none",
	detail: "nothing was reserved for it — its own process held the session",
};

const refused = (reason: ResumeInPlaceRefusal, detail: string): Refused => ({
	refused: { ok: false, reason, detail, reservation: "none" },
});

/** Step 5: the backend's fixed runtime on PATH, or the named refusal — asked before any write. */
function runtimeOf(backend: ResumeBackend, deps: Pick<ResumeInPlaceDeps, "resolveRuntime" | "env">): string | Refused {
	try {
		return deps.resolveRuntime(IN_PLACE_RUNTIME[backend], deps.env);
	} catch (err) {
		if (err instanceof LaunchPreconditionError) {
			return refused(
				"runtime-unresolved",
				`${err.message}. The record was read and the lock was taken; nothing was written or opened`,
			);
		}
		throw err;
	}
}

/**
 * Step 5, pi-durable only: the bootstrap argv for the operator's native module, or the named refusal (the
 * bootstrap's own words for the same two mistakes). The path is handed over as it was written.
 */
function nativeModuleArgs(deps: Pick<ResumeInPlaceDeps, "env" | "isRegularFile">): readonly string[] | Refused {
	const file = deps.env[RESUME_NATIVE_MODULE_ENV];
	if (file === undefined || file === "") return [];
	const named = `${RESUME_NATIVE_MODULE_ENV}=${JSON.stringify(file)}`;
	const nothing = "Nothing was reserved or opened; correct it, or empty it to reopen without a module";
	if (!path.isAbsolute(file)) {
		return refused("native-module-path-not-absolute", `${named} is not an absolute path. ${nothing}`);
	}
	if (!deps.isRegularFile(file)) {
		return refused("native-module-path-invalid", `${named} does not resolve to a regular file. ${nothing}`);
	}
	return ["--native-module", file];
}

/** Steps 4-6 for one backend: identity, runtime, dormancy — a launch ready to spawn, or the named refusal. */
async function prepare(
	targetGardenId: string,
	backend: ResumeBackend,
	deps: ResumeInPlaceDeps,
): Promise<Prepared | Refused> {
	if (backend === "pi-durable") {
		const moduleArgs = nativeModuleArgs(deps);
		if ("refused" in moduleArgs) return moduleArgs;
		const runtime = runtimeOf(backend, deps);
		if (typeof runtime !== "string") return runtime;
		// Reserve D for one child; its under-arm re-read of the record is the authority for the launch.
		let reservation: PiDurableReservation;
		try {
			reservation = await deps.reservePiDurable(targetGardenId);
		} catch (err) {
			if (err instanceof PiDurableOwnerFenceError) {
				const reserveRefused = piDurableReserveRefusal(targetGardenId, err);
				if (reserveRefused !== null && !reserveRefused.ok) {
					return refused(reserveRefused.reason as "target-live" | "target-indeterminate", reserveRefused.detail);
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
		const adopt = buildPiDurableAdoptLaunch(reservation);
		return {
			backend,
			reservation,
			launch: {
				file: runtime,
				args: [...adopt.runtimeArgs, ...moduleArgs],
				cwd: adopt.cwd,
				env: childEnvironment(deps.env, adopt.piDurableAdoptEnv),
			},
		};
	}

	// pi and Claude Code: the record-authoritative identity, under the lock, before PATH and before the
	// rail is asked. Its cause-rich throws stay throws; the two expected refusals are matched on a FIELD.
	let identity: ReturnType<ResumeInPlaceDeps["resolveIdentity"]>;
	try {
		identity = deps.resolveIdentity(targetGardenId);
	} catch (err) {
		if (err instanceof AcpModelNotCuratedError) {
			return refused(
				err.reason,
				`${targetGardenId} would launch model ${JSON.stringify(err.model)} under the entwurf provider (the resolved ` +
					`launch pair, which may differ from the recorded provider). ${ACP_MODEL_NOT_CURATED_HINT}`,
			);
		}
		if (err instanceof ResumeRenewInProgressError) {
			return refused(
				err.reason,
				`${targetGardenId}'s record carries a renewing block; it still names the outgoing chapter. Nothing was opened`,
			);
		}
		throw err;
	}
	if (identity.backend !== backend) {
		throw new Error(
			`resume-in-place: ${targetGardenId}'s record named ${backend} at the classifying read and ${identity.backend} ` +
				`at the identity read; nothing was opened`,
		);
	}
	const runtime = runtimeOf(backend, deps);
	if (typeof runtime !== "string") return runtime;
	const env = childEnvironment(deps.env);

	if (identity.backend === "pi") {
		const dead = await provePiSocketDormant(targetGardenId, deps);
		if (!dead.ok) return refused(dead.reason, dead.detail);
		return {
			backend: "pi",
			identity,
			socketPath: dead.socketPath,
			launch: {
				file: runtime,
				args: buildResumePiArgs({
					sessionFile: identity.sessionFile,
					explicitExtensionArgs: identity.explicitExtensionArgs,
					provider: identity.provider,
					model: identity.model,
				}),
				cwd: identity.cwd,
				env,
			},
		};
	}
	if (identity.backend === "claude-code") {
		const dormant = proveClaudeCodeDormant(targetGardenId, identity, deps);
		if (!dormant.ok) return refused(dormant.reason, dormant.detail);
		return {
			backend: "claude-code",
			current: dormant.current,
			previous: dormant.previous,
			launch: {
				file: runtime,
				args: claudeCodeResumeArgs(dormant.current.nativeSessionId),
				cwd: dormant.current.cwd,
				env,
			},
		};
	}
	throw new Error(`resume-in-place: ${targetGardenId} reached no launch for ${backend}`);
}

/**
 * Whether the per-gid lock must outlive the observation. pi-durable never: its reservation (then the
 * child's adoption) is the exclusivity, and the lock is released as before. pi and Claude Code: unless
 * the citizen was SEEN back on its own rail (`socket-alive`, `receiver-armed`) or the child has already
 * ended (`child-exited`), nothing but this lock stands between a second resume and a second process.
 */
function heldUntilExit(prepared: Prepared | undefined, observation: InPlaceObservation | undefined): boolean {
	if (prepared === undefined || prepared.backend === "pi-durable") return false;
	const seen = observation?.kind;
	return !(seen === "socket-alive" || seen === "receiver-armed" || seen === "child-exited");
}

/** Nothing was created: a reservation is withdrawn and said so; pi and Claude Code wrote nothing to undo. */
async function noneCreated(
	prepared: Prepared,
	deps: Pick<ResumeInPlaceDeps, "withdrawPiDurable">,
): Promise<{ disposition: ReservationDisposition; detail: string }> {
	if (prepared.backend === "pi-durable") return withdrawNoneCreated(prepared.reservation, deps);
	return { disposition: "none", detail: " — nothing was reserved or written for it" };
}

/** Step 8: the backend's own bounded observation; `deps.sleep` is the one that ends when the child does. */
async function observe(
	targetGardenId: string,
	prepared: Prepared,
	child: SpawnedChild,
	deps: ResumeInPlaceDeps,
): Promise<InPlaceObservation> {
	switch (prepared.backend) {
		case "pi-durable":
			return observePiDurableAdoption(prepared.reservation, deps);
		case "pi":
			return observeSameGidSocket(targetGardenId, prepared.socketPath, deps);
		case "claude-code":
			// The join the placement rails make on the pane's direct child is made on THIS call's child.
			// A child with no pid cannot be joined, so no wait runs; the TUI is open and nothing is closed.
			if (child.pid === undefined) {
				return { kind: "pane-process-unread", cause: "the spawned child reported no pid", waitedMs: 0 };
			}
			return observeReceiverReattached(targetGardenId, prepared.current, prepared.previous, String(child.pid), deps);
	}
}

/** An observation that threw is not a verdict: each backend's own "not seen", with the cause kept in the deferred error. */
function unobserved(prepared: Prepared, err: unknown, waitedMs: number): InPlaceObservation {
	switch (prepared.backend) {
		case "pi-durable":
			return { kind: "unobserved", reason: "observe-threw", detail: messageOf(err), waitedMs };
		case "pi":
			return { kind: "resume-unobserved", socketPath: prepared.socketPath, waitedMs };
		case "claude-code":
			return { kind: "resume-unobserved", waitedMs };
	}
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
	"isTTY" | "env" | "classifyRecordBackend" | "resolveRuntime" | "isRegularFile" | "spawn" | "shieldSignals"
> {
	return {
		isTTY: {
			stdin: process.stdin.isTTY === true,
			stdout: process.stdout.isTTY === true,
			stderr: process.stderr.isTTY === true,
		},
		env: process.env,
		classifyRecordBackend: (gid) => readAddressableMetaIdentity(gid).backend,
		resolveRuntime: (command, env) => resolveRuntimeOnPath(command, env),
		isRegularFile: (file) => {
			try {
				return fs.statSync(file).isFile();
			} catch {
				// Bounded environment probe: a path that cannot be looked at is not a file this mode hands over.
				return false;
			}
		},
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
