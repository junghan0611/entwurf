/**
 * entwurf-v2-visible-resume — the S1 visible same-id resume composition, proven beside the
 * module it composes (#119 V3, slice 2).
 *
 * MIGRATED from scripts/check-entwurf-v2-visible-resume.ts. Every label is verbatim, and each
 * of the seventeen QK claims is its OWN test title: this lane carries seventeen mutants and
 * `run_vitest` attributes a kill from the failed TEST TITLE (run.sh:104-113), so a QK living
 * only in an assertion message would leave its mutant unattributed.
 *
 * Where several claims shared one drive of the subject, each test REPLAYS that drive rather
 * than sharing it. The harness is deterministic fakes and the replay is cheap; what it buys is
 * that the call-order traces these claims read are this test's own, which is the whole basis
 * of every "X happened BEFORE Y" assertion here.
 *
 * The original header, unchanged — check-entwurf-v2-visible-resume — deterministic gate for the visible-resume composition
 * (`pi-extensions/lib/entwurf-v2-visible-resume.ts`).
 *
 * Every IO seam is injected, so this gate drives the whole state machine — including the timeout
 * branch — without a tmux, a lock file, a socket or a clock.
 *
 * Block order is deliberate: the REFUSALS run before the happy path. A defect that makes the
 * composition launch something it should have refused must be reported by the assertion that owns
 * that rule, not by whichever happy-path expectation happens to notice first.
 *
 *   V2RESUME-LIVE-REFUSED            an already-live citizen is refused, never reopened — that is
 *                                    also what stops two windows existing for one garden id
 *   V2RESUME-INDETERMINATE-NO-START  nothing is started when the probe cannot prove dormancy
 *   V2RESUME-CONFLICT-NO-START       a corrupt control-socket address starts nothing
 *   V2RESUME-LOCKED-NO-RESOLVE       a locked target refuses before identity is even read
 *   V2RESUME-NO-TRANSCRIPT-FAILS-LOUD a citizen with no transcript keeps the leaf's own cause and
 *                                    opens no window
 *   V2RESUME-LOCK-BEFORE-LIVENESS    the lock is taken BEFORE the liveness question is asked
 *   V2RESUME-IDENTITY-BEFORE-WINDOW  identity is resolved before the launcher is ever called
 *   V2RESUME-ARGV-FROM-RECORD        the launcher gets the record's cwd and the measured argv
 *   V2RESUME-OBSERVE-IS-BOUNDED-WAIT the observation WAITS (measured: the socket appeared ~2–4s
 *                                    after launch, so an immediate single probe would report a
 *                                    successful resume as unobserved)
 *   V2RESUME-RECEIPTS-SEPARATE       launch and observation are two objects, not one verdict
 *   V2RESUME-RENDER-SEPARATES        the rendered text keeps them apart by name
 *   V2RESUME-UNOBSERVED-IS-REAL      a timeout is ok:true + resume-unobserved: the window is real
 *   V2RESUME-TIMEOUT-RELEASES        …and the lock is released, the pane untouched, nothing retried
 *   V2RESUME-RELEASE-FAILURE-LOUD    a release that does not return "released" throws
 *   V2RESUME-BACKEND-UNSUPPORTED-REFUSED  an out-of-domain backend is a NAMED refusal, not an error
 *   V2RESUME-BACKEND-UNSUPPORTED-BY-FIELD …matched on the error's reason FIELD, backend quoted from it
 *   V2RESUME-SHARED-ID-GRAMMAR       the address grammar is the session-id SSOT, not a local copy
 *   V2RESUME-REJECT-HINTS-FROM-ROOT  each static record/liveness rejection renders the root ENTWURF.json hint
 *                                    (#154 C1-C); the shared ACP hint is not taken from it
 *
 * #147 L2 adds the Claude Code half (`V2RESUME-CC-*`, its own describe block below): dormancy only
 * from a DEAD receiver-marker owner, every other marker state a named refusal, the fixed
 * `--resume <id>` argv, and an observation that needs a NEW live owner plus the same record.
 *
 * #157 G1a puts the herdr rail behind the same seam (its own describe block): the launch is awaited
 * (V2RESUME-LAUNCH-AWAITED), a herdr handle renders herdr's view and no tmux field
 * (V2RESUME-HERDR-RENDER), a failure after the tab create is its own result
 * (V2RESUME-POST-CREATE-FAILURE-NAMED) whose header claims no more than its recovery
 * (V2RESUME-LAUNCH-FAILED-HEADER-HONEST), and a Claude Code resume never observes on a handle that
 * carries no pane direct child (V2RESUME-CC-JOIN-HANDLE-ONLY). #157 stage 4 adds the herdr layout
 * handle that does carry one: the same join (V2RESUME-CC-HERDR-JOIN), no wait without a pid
 * (V2RESUME-CC-HERDR-PROCESS-UNREAD), and herdr's own words (V2RESUME-CC-HERDR-RENDER).
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ACP_MODEL_NOT_CURATED_HINT, AcpModelNotCuratedError } from "./acp/model-ids.js";
import { ENTWURF_RESUME_REJECT_HINTS } from "./agent-guidance.ts";
import type { AcquireLockResult, LockClaim, ReleaseResult } from "./entwurf-v2-lock.ts";
import {
	buildPiDurableAdoptLaunch,
	inspectReceiverMarker,
	makeVisibleResumeDeps,
	observePiDurableAdoption,
	observeReceiverReattached,
	observeSameGidSocket,
	RESUME_OBSERVE_INTERVAL_MS,
	RESUME_OBSERVE_TIMEOUT_MS,
	type ReceiverInspection,
	type ReceiverObservationReceipt,
	renderVisibleResume,
	type VisibleResumeDeps,
	type VisibleResumeHerdrLayoutLaunchHandle,
	type VisibleResumeLaunchFailure,
	type VisibleResumeLaunchHandle,
	type VisibleResumeLaunchInput,
	type VisibleResumeLaunchOutcome,
	type VisibleResumeResult,
	visibleResume,
} from "./entwurf-v2-visible-resume.ts";
import { processStartKey } from "./meta-session.ts";
import {
	PiDurableOwnerFenceError,
	type PiDurableReservation,
	type PiDurableReservationObservation,
} from "./pi-durable-owner-fence.ts";
import {
	type ClaudeCodeLaunchIdentity,
	type LaunchIdentity,
	type PiDurableLaunchIdentity,
	type PiLaunchIdentity,
	ResumeBackendUnsupportedError,
} from "./resume-launch-identity.ts";
import type { TargetSocketInspection } from "./socket-discovery.ts";
import type { SocketLiveness } from "./socket-probe.ts";

// The label is the contract, so it travels as expect's message.
function ok(label: string, cond: boolean): void {
	expect(cond, label).toBe(true);
}

// Two levels up, not one: this file moved from scripts/ to pi-extensions/lib/, and the source
// reads below address the repo root.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), "utf8");

const GID = "20260806T183749-145a26";
const SOCK = `/home/op/.pi/entwurf-control/${GID}.sock`;

const IDENTITY: PiLaunchIdentity = {
	backend: "pi",
	sessionFile: "/home/op/.pi/agent/sessions/-p/2026-08-06T09-37-48-973Z_019fd66f.jsonl",
	cwd: "/home/op/project",
	explicitExtensionArgs: ["-e", "/opt/entwurf"],
	provider: "entwurf",
	model: "claude-sonnet-5-5",
};

const CLAIM: LockClaim = {
	gardenId: GID,
	pid: 4242,
	hostname: "h",
	createdAt: "2026-08-06T09:00:00.000Z",
	nonce: "n",
	owner: "entwurf_v2",
	lockPath: `/tmp/locks/${GID}.lock`,
};

interface Harness {
	deps: VisibleResumeDeps;
	trace: string[];
	readonly launches: number;
	/** Every input the launch seam was handed, whole (#157 B3 reads the adopt projection from it). */
	inputs: VisibleResumeLaunchInput[];
}

/** Records the ORDER of every seam, which is where most of this contract lives. */
function harness(opts: {
	livenessSequence: SocketLiveness[];
	inspectionKind?: TargetSocketInspection["kind"];
	acquire?: AcquireLockResult;
	release?: ReleaseResult;
	resolveIdentity?: () => LaunchIdentity;
	launchOk?: boolean;
	/** The receiver marker each inspection reads, in order (the last one repeats). Claude Code only. */
	receiverSequence?: ReceiverInspection[];
	/** Replaces the tmux handle / refusal with any launch outcome, sync or awaited (#157 G1a). */
	launchResult?: (cwd: string) => VisibleResumeLaunchOutcome | Promise<VisibleResumeLaunchOutcome>;
	/** #157 B3, the pi-durable seams. Unset, each one throws: no other backend may reach them. */
	reserve?: () => Promise<PiDurableReservation>;
	withdraw?: (reservation: PiDurableReservation) => Promise<void>;
	/** What each D-claim read says, in order (the last one repeats). */
	observeSequence?: (PiDurableReservationObservation | Error)[];
}): Harness {
	const trace: string[] = [];
	const inputs: VisibleResumeLaunchInput[] = [];
	let clock = 0;
	let probeIdx = 0;
	let receiverIdx = 0;
	let observeIdx = 0;
	let launches = 0;
	const kind = opts.inspectionKind ?? "socket-file";
	const deps: VisibleResumeDeps = {
		acquireLock: (gid) => {
			trace.push(`acquireLock:${gid}`);
			return opts.acquire ?? { ok: true, claim: CLAIM };
		},
		releaseLock: () => {
			trace.push("releaseLock");
			return opts.release ?? "released";
		},
		resolveIdentity: (gid) => {
			trace.push(`resolveIdentity:${gid}`);
			return (opts.resolveIdentity ?? (() => IDENTITY))();
		},
		inspectSocket: async () => {
			trace.push("inspectSocket");
			return kind === "absent"
				? { kind: "absent", socketPath: SOCK }
				: kind === "address-conflict"
					? { kind: "address-conflict", socketPath: SOCK, reason: "symlink" }
					: kind === "indeterminate"
						? { kind: "indeterminate", socketPath: SOCK, error: "EACCES" }
						: { kind: "socket-file", socketPath: SOCK };
		},
		probeSocket: async () => {
			const value = opts.livenessSequence[Math.min(probeIdx, opts.livenessSequence.length - 1)] ?? "dead";
			probeIdx++;
			trace.push(`probeSocket:${value}`);
			return value;
		},
		inspectReceiver: () => {
			const seq = opts.receiverSequence ?? [{ kind: "absent" }];
			const value = seq[Math.min(receiverIdx, seq.length - 1)] as ReceiverInspection;
			receiverIdx++;
			trace.push(`inspectReceiver:${value.kind === "marker" ? `${value.owner}:${value.marker.ownerPid}` : value.kind}`);
			return value;
		},
		launch: (input) => {
			launches++;
			inputs.push(input);
			trace.push(`launch-backend:${input.backend}`);
			trace.push(`launch:${input.cwd}:${input.runtimeArgs.join(" ")}`);
			if (opts.launchResult !== undefined) return opts.launchResult(input.cwd);
			return opts.launchOk === false
				? { ok: false, reason: "cwd-missing", hint: "the recorded cwd no longer exists" }
				: {
						ok: true,
						handle: {
							rail: "tmux",
							serverPid: "1",
							sessionId: "$0",
							windowId: "@9",
							windowIndex: "9",
							paneId: "%9",
							panePid: "999",
							runtimePath: "/usr/bin/pi",
							cwd: input.cwd,
						},
					};
		},
		reservePiDurable: async (gid) => {
			trace.push(`reservePiDurable:${gid}`);
			if (opts.reserve === undefined) throw new Error("reservePiDurable reached outside a pi-durable resume");
			return opts.reserve();
		},
		withdrawPiDurable: async (reservation) => {
			trace.push(`withdrawPiDurable:${reservation.generation}`);
			if (opts.withdraw === undefined) throw new Error("withdrawPiDurable reached outside a pi-durable resume");
			return opts.withdraw(reservation);
		},
		observePiDurable: () => {
			const seq = opts.observeSequence;
			if (seq === undefined) throw new Error("observePiDurable reached outside a pi-durable resume");
			const value = seq[Math.min(observeIdx, seq.length - 1)] as PiDurableReservationObservation | Error;
			observeIdx++;
			trace.push(`observePiDurable:${value instanceof Error ? "throw" : value.class}`);
			if (value instanceof Error) throw value;
			return value;
		},
		sleep: async (ms) => {
			trace.push(`sleep:${ms}`);
			clock += ms;
		},
		now: () => clock,
	};
	return {
		deps,
		trace,
		inputs,
		get launches() {
			return launches;
		},
	};
}

// ══ REFUSALS FIRST — see the header note on block order ═════════════════════════
// ── a malformed target ───────────────────────────────────────────────────────────
describe("a malformed target", () => {
	it("a malformed garden id is refused BEFORE the lock — it names no citizen, so it never becomes a filesystem path", async () => {
		{
			const h = harness({ livenessSequence: ["dead"] });
			const result = await visibleResume("../../etc/passwd", h.deps);
			ok(
				"a malformed garden id is refused BEFORE the lock — it names no citizen, so it never becomes a filesystem path",
				!result.ok && result.reason === "target-invalid" && h.trace.length === 0,
			);
		}
	});
});

// ── a locked target ──────────────────────────────────────────────────────────────
describe("a locked target", () => {
	it("[QK:V2RESUME-LOCKED-NO-RESOLVE] a locked target refuses without resolving identity, inspecting, or launching — the lock IS the gate, and reading a record behind someone else's lock is how two resumes race one transcript", async () => {
		{
			const h = harness({
				livenessSequence: ["dead"],
				acquire: {
					ok: false,
					conflict: { reason: "target-locked", lockPath: "/tmp/l", holder: null, detail: "held by pid 7" },
				},
			});
			const result = await visibleResume(GID, h.deps);
			ok(
				"a locked target refuses without resolving identity, inspecting, or launching — the lock IS the gate, and reading a record behind someone else's lock is how two resumes race one transcript",
				!result.ok &&
					result.reason === "target-locked" &&
					h.launches === 0 &&
					!h.trace.some((t) => t.startsWith("resolveIdentity")),
			);
		}
	});

	it("a failed acquire releases nothing — there is no claim to give back", async () => {
		{
			const h = harness({
				livenessSequence: ["dead"],
				acquire: {
					ok: false,
					conflict: { reason: "target-locked", lockPath: "/tmp/l", holder: null, detail: "held by pid 7" },
				},
			});
			const result = await visibleResume(GID, h.deps);
			ok(
				"a locked target refuses without resolving identity, inspecting, or launching — the lock IS the gate, and reading a record behind someone else's lock is how two resumes race one transcript",
				!result.ok &&
					result.reason === "target-locked" &&
					h.launches === 0 &&
					!h.trace.some((t) => t.startsWith("resolveIdentity")),
			);
			ok("a failed acquire releases nothing — there is no claim to give back", !h.trace.includes("releaseLock"));
		}
	});
});

// ── an already-live citizen ──────────────────────────────────────────────────────
describe("an already-live citizen", () => {
	it("[QK:V2RESUME-LIVE-REFUSED] a LIVE citizen is refused and no window is opened — it is addressed with entwurf_v2, and refusing here is also what stops two windows existing for one garden id", async () => {
		{
			const h = harness({ livenessSequence: ["alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"a LIVE citizen is refused and no window is opened — it is addressed with entwurf_v2, and refusing here is also what stops two windows existing for one garden id",
				!result.ok && result.reason === "target-live" && h.launches === 0,
			);
		}
	});

	it("the live refusal still releases the lock", async () => {
		{
			const h = harness({ livenessSequence: ["alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"a LIVE citizen is refused and no window is opened — it is addressed with entwurf_v2, and refusing here is also what stops two windows existing for one garden id",
				!result.ok && result.reason === "target-live" && h.launches === 0,
			);
			ok("the live refusal still releases the lock", h.trace.includes("releaseLock"));
		}
	});

	it("the live refusal points the caller at the verb that DOES work", async () => {
		{
			const h = harness({ livenessSequence: ["alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"a LIVE citizen is refused and no window is opened — it is addressed with entwurf_v2, and refusing here is also what stops two windows existing for one garden id",
				!result.ok && result.reason === "target-live" && h.launches === 0,
			);
			ok("the live refusal still releases the lock", h.trace.includes("releaseLock"));
			ok(
				"the live refusal points the caller at the verb that DOES work",
				!result.ok && /entwurf_v2 fire-and-forget/.test(result.detail),
			);
		}
	});
});

// ── an inconclusive probe ────────────────────────────────────────────────────────
describe("an inconclusive probe", () => {
	it("[QK:V2RESUME-INDETERMINATE-NO-START] an inconclusive probe starts NOTHING — 'not provably dormant' is not 'dormant', and resuming a citizen that is actually running would put two processes on one transcript", async () => {
		{
			const h = harness({ livenessSequence: ["indeterminate"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"an inconclusive probe starts NOTHING — 'not provably dormant' is not 'dormant', and resuming a citizen that is actually running would put two processes on one transcript",
				!result.ok && result.reason === "target-indeterminate" && h.launches === 0,
			);
		}
	});

	it("the indeterminate refusal releases the lock", async () => {
		{
			const h = harness({ livenessSequence: ["indeterminate"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"an inconclusive probe starts NOTHING — 'not provably dormant' is not 'dormant', and resuming a citizen that is actually running would put two processes on one transcript",
				!result.ok && result.reason === "target-indeterminate" && h.launches === 0,
			);
			ok("the indeterminate refusal releases the lock", h.trace.includes("releaseLock"));
		}
	});
});

// ── a corrupt address ────────────────────────────────────────────────────────────
describe("a corrupt address", () => {
	it("[QK:V2RESUME-CONFLICT-NO-START] a symlinked / non-socket control path is refused as an address conflict, unprobed and unlaunched — standing a citizen up behind a corrupt address would make the forgery addressable", async () => {
		{
			const h = harness({ livenessSequence: ["dead"], inspectionKind: "address-conflict" });
			const result = await visibleResume(GID, h.deps);
			ok(
				"a symlinked / non-socket control path is refused as an address conflict, unprobed and unlaunched — standing a citizen up behind a corrupt address would make the forgery addressable",
				!result.ok && result.reason === "target-address-conflict" && h.launches === 0,
			);
		}
	});
});

// ── an unresumable record: the leaf's cause-rich throw survives ──────────────────
describe("an unresumable record: the leaf's cause-rich throw survives", () => {
	it("[QK:V2RESUME-NO-TRANSCRIPT-FAILS-LOUD] a citizen with a socket but NO transcript (measured: a pi that never took a turn has both a record and a socket) fails LOUD with the leaf's own cause and opens no window — the cause is not re-typed into a reject enum, where the second copy is what goes stale", async () => {
		{
			const h = harness({
				livenessSequence: ["dead"],
				resolveIdentity: () => {
					throw new Error(
						"resume-launch-identity: has no recorded transcriptPath — the citizen never wrote a session file (no turn yet)",
					);
				},
			});
			let thrown: Error | null = null;
			await visibleResume(GID, h.deps).catch((err) => {
				thrown = err as Error;
			});
			ok(
				"a citizen with a socket but NO transcript (measured: a pi that never took a turn has both a record and a socket) fails LOUD with the leaf's own cause and opens no window — the cause is not re-typed into a reject enum, where the second copy is what goes stale",
				thrown !== null && /no recorded transcriptPath/.test(String(thrown)) && h.launches === 0,
			);
		}
	});

	it("the lock is released even when identity resolution throws", async () => {
		{
			const h = harness({
				livenessSequence: ["dead"],
				resolveIdentity: () => {
					throw new Error(
						"resume-launch-identity: has no recorded transcriptPath — the citizen never wrote a session file (no turn yet)",
					);
				},
			});
			let thrown: Error | null = null;
			await visibleResume(GID, h.deps).catch((err) => {
				thrown = err as Error;
			});
			ok(
				"a citizen with a socket but NO transcript (measured: a pi that never took a turn has both a record and a socket) fails LOUD with the leaf's own cause and opens no window — the cause is not re-typed into a reject enum, where the second copy is what goes stale",
				thrown !== null && /no recorded transcriptPath/.test(String(thrown)) && h.launches === 0,
			);
			ok("the lock is released even when identity resolution throws", h.trace.includes("releaseLock"));
		}
	});
});

// ── #128: a recorded entwurf model that is not an exact curated ACP id ────────────
describe("a recorded entwurf model that is not an exact curated ACP id", () => {
	it("[QK:V2RESUME-ACP-MODEL-REFUSED] the identity leaf's AcpModelNotCuratedError becomes the named acp-model-not-curated refusal with no window — Pi would otherwise reopen a retired Claude 5 id on a Cortex row by substring", async () => {
		const h = harness({
			livenessSequence: ["dead"],
			resolveIdentity: () => {
				throw new AcpModelNotCuratedError("claude-sonnet-5");
			},
		});
		const result = await visibleResume(GID, h.deps).catch(
			(err): VisibleResumeResult => ({
				ok: false,
				reason: "target-invalid",
				detail: `threw instead of refusing: ${err instanceof Error ? err.message : String(err)}`,
			}),
		);
		ok(
			"the identity leaf's AcpModelNotCuratedError becomes the named acp-model-not-curated refusal with no window",
			!result.ok &&
				result.reason === "acp-model-not-curated" &&
				result.detail.includes('would launch model "claude-sonnet-5" under the entwurf provider') &&
				!result.detail.includes("recorded model") &&
				h.launches === 0 &&
				renderVisibleResume(result).text.includes("exact curated ACP id"),
		);
	});
});

// ── a citizen of a backend that has no same-id resume ────────────────────────────
describe("a citizen of a backend that has no same-id resume", () => {
	it("[QK:V2RESUME-BACKEND-UNSUPPORTED-REFUSED] a codex / agy target is a NAMED refusal, not an error report: nothing is corrupt, the record is right, and the operator simply reached past a capability boundary — only pi, pi-durable and Claude Code have a same-id resume", async () => {
		{
			const h = harness({
				livenessSequence: ["dead"],
				resolveIdentity: () => {
					throw new ResumeBackendUnsupportedError(GID, "codex");
				},
			});
			// The throw is CAUGHT here rather than allowed to escape: "this refusal was reported as a
			// raw error" is precisely the defect under test, and an uncaught throw would take the gate
			// down before this assertion could name it.
			const result = await visibleResume(GID, h.deps).catch(
				(err): VisibleResumeResult => ({
					ok: false,
					reason: "target-invalid",
					detail: `threw instead of refusing: ${err instanceof Error ? err.message : String(err)}`,
				}),
			);
			ok(
				"a codex / agy target is a NAMED refusal, not an error report: nothing is corrupt, the record is right, and the operator simply reached past a capability boundary — only pi, pi-durable and Claude Code have a same-id resume",
				!result.ok && result.reason === "target-backend-unsupported" && h.launches === 0,
			);
		}
	});

	it("[QK:V2RESUME-BACKEND-UNSUPPORTED-BY-FIELD] the refusal is matched on the error's own reason FIELD and its backend is quoted from the error, so no message string is parsed and the record is never read a second time to ask which backend it was", async () => {
		{
			const h = harness({
				livenessSequence: ["dead"],
				resolveIdentity: () => {
					throw new ResumeBackendUnsupportedError(GID, "codex");
				},
			});
			// The throw is CAUGHT here rather than allowed to escape: "this refusal was reported as a
			// raw error" is precisely the defect under test, and an uncaught throw would take the gate
			// down before this assertion could name it.
			const result = await visibleResume(GID, h.deps).catch(
				(err): VisibleResumeResult => ({
					ok: false,
					reason: "target-invalid",
					detail: `threw instead of refusing: ${err instanceof Error ? err.message : String(err)}`,
				}),
			);
			ok(
				"a codex / agy target is a NAMED refusal, not an error report: nothing is corrupt, the record is right, and the operator simply reached past a capability boundary — only pi, pi-durable and Claude Code have a same-id resume",
				!result.ok && result.reason === "target-backend-unsupported" && h.launches === 0,
			);
			ok(
				"the refusal is matched on the error's own reason FIELD and its backend is quoted from the error, so no message string is parsed and the record is never read a second time to ask which backend it was",
				!result.ok &&
					/codex/.test(result.detail) &&
					h.trace.filter((t) => t.startsWith("resolveIdentity")).length === 1,
			);
		}
	});

	it("the backend-unsupported refusal releases the lock", async () => {
		{
			const h = harness({
				livenessSequence: ["dead"],
				resolveIdentity: () => {
					throw new ResumeBackendUnsupportedError(GID, "codex");
				},
			});
			// The throw is CAUGHT here rather than allowed to escape: "this refusal was reported as a
			// raw error" is precisely the defect under test, and an uncaught throw would take the gate
			// down before this assertion could name it.
			const result = await visibleResume(GID, h.deps).catch(
				(err): VisibleResumeResult => ({
					ok: false,
					reason: "target-invalid",
					detail: `threw instead of refusing: ${err instanceof Error ? err.message : String(err)}`,
				}),
			);
			ok(
				"a codex / agy target is a NAMED refusal, not an error report: nothing is corrupt, the record is right, and the operator simply reached past a capability boundary — only pi, pi-durable and Claude Code have a same-id resume",
				!result.ok && result.reason === "target-backend-unsupported" && h.launches === 0,
			);
			ok(
				"the refusal is matched on the error's own reason FIELD and its backend is quoted from the error, so no message string is parsed and the record is never read a second time to ask which backend it was",
				!result.ok &&
					/codex/.test(result.detail) &&
					h.trace.filter((t) => t.startsWith("resolveIdentity")).length === 1,
			);
			ok("the backend-unsupported refusal releases the lock", h.trace.includes("releaseLock"));
		}
	});
});

// ── a refused launch ─────────────────────────────────────────────────────────────
describe("a refused launch", () => {
	it("a refused launch is a named reject carrying the launcher's own reason and hint, and it is NOT retried", async () => {
		{
			const h = harness({ livenessSequence: ["dead"], launchOk: false });
			const result = await visibleResume(GID, h.deps);
			ok(
				"a refused launch is a named reject carrying the launcher's own reason and hint, and it is NOT retried",
				!result.ok && result.reason === "launch-refused" && /cwd-missing/.test(result.detail) && h.launches === 1,
			);
		}
	});
});

// ══ THE HAPPY PATH ══════════════════════════════════════════════════════════════
describe("THE HAPPY PATH", () => {
	it("[QK:V2RESUME-LOCK-BEFORE-LIVENESS] the lock is acquired BEFORE the liveness question — asked first, the answer could change under us while a competing resume passed its own dead check", async () => {
		{
			// dead at preflight, still dead on the first observation, alive on the second — the
			// measured shape: the window opens and the socket arrives a couple of seconds later.
			const h = harness({ livenessSequence: ["dead", "dead", "alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"the lock is acquired BEFORE the liveness question — asked first, the answer could change under us while a competing resume passed its own dead check",
				h.trace[0] === `acquireLock:${GID}` && h.trace.indexOf("inspectSocket") > 0,
			);
		}
	});

	it("[QK:V2RESUME-IDENTITY-BEFORE-WINDOW] identity is resolved under the lock BEFORE the liveness question and long before the launcher — a record read after the preflight would mean the liveness answer applies to a citizen whose transcript has not been proven resumable yet, and any window would already be the wrong one", async () => {
		{
			// dead at preflight, still dead on the first observation, alive on the second — the
			// measured shape: the window opens and the socket arrives a couple of seconds later.
			const h = harness({ livenessSequence: ["dead", "dead", "alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"the lock is acquired BEFORE the liveness question — asked first, the answer could change under us while a competing resume passed its own dead check",
				h.trace[0] === `acquireLock:${GID}` && h.trace.indexOf("inspectSocket") > 0,
			);
			ok(
				"identity is resolved under the lock BEFORE the liveness question and long before the launcher — a record read after the preflight would mean the liveness answer applies to a citizen whose transcript has not been proven resumable yet, and any window would already be the wrong one",
				h.trace.indexOf(`resolveIdentity:${GID}`) < h.trace.indexOf("inspectSocket") &&
					h.trace.indexOf("inspectSocket") < h.trace.findIndex((t) => t.startsWith("launch:")),
			);
		}
	});

	it("[QK:V2RESUME-ARGV-FROM-RECORD] the launcher receives the RECORD's cwd and the measured interactive argv — no prompt, no --mode, no -p, and the bridge args exactly where the runtime accepted them", async () => {
		{
			// dead at preflight, still dead on the first observation, alive on the second — the
			// measured shape: the window opens and the socket arrives a couple of seconds later.
			const h = harness({ livenessSequence: ["dead", "dead", "alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"the lock is acquired BEFORE the liveness question — asked first, the answer could change under us while a competing resume passed its own dead check",
				h.trace[0] === `acquireLock:${GID}` && h.trace.indexOf("inspectSocket") > 0,
			);
			ok(
				"identity is resolved under the lock BEFORE the liveness question and long before the launcher — a record read after the preflight would mean the liveness answer applies to a citizen whose transcript has not been proven resumable yet, and any window would already be the wrong one",
				h.trace.indexOf(`resolveIdentity:${GID}`) < h.trace.indexOf("inspectSocket") &&
					h.trace.indexOf("inspectSocket") < h.trace.findIndex((t) => t.startsWith("launch:")),
			);
			ok(
				"the launcher receives the RECORD's cwd and the measured interactive argv — no prompt, no --mode, no -p, and the bridge args exactly where the runtime accepted them",
				h.trace.includes(
					`launch:${IDENTITY.cwd}:--entwurf-control -e /opt/entwurf --session ${IDENTITY.sessionFile} --provider entwurf --model claude-sonnet-5-5`,
				),
			);
		}
	});

	it("[QK:V2RESUME-OBSERVE-IS-BOUNDED-WAIT] the observation SLEEPS and re-inspects rather than probing once — measured, the resumed socket appeared ~2–4s after the window opened, so a single immediate probe would have reported a successful resume as unobserved", async () => {
		{
			// dead at preflight, still dead on the first observation, alive on the second — the
			// measured shape: the window opens and the socket arrives a couple of seconds later.
			const h = harness({ livenessSequence: ["dead", "dead", "alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"the lock is acquired BEFORE the liveness question — asked first, the answer could change under us while a competing resume passed its own dead check",
				h.trace[0] === `acquireLock:${GID}` && h.trace.indexOf("inspectSocket") > 0,
			);
			ok(
				"identity is resolved under the lock BEFORE the liveness question and long before the launcher — a record read after the preflight would mean the liveness answer applies to a citizen whose transcript has not been proven resumable yet, and any window would already be the wrong one",
				h.trace.indexOf(`resolveIdentity:${GID}`) < h.trace.indexOf("inspectSocket") &&
					h.trace.indexOf("inspectSocket") < h.trace.findIndex((t) => t.startsWith("launch:")),
			);
			ok(
				"the launcher receives the RECORD's cwd and the measured interactive argv — no prompt, no --mode, no -p, and the bridge args exactly where the runtime accepted them",
				h.trace.includes(
					`launch:${IDENTITY.cwd}:--entwurf-control -e /opt/entwurf --session ${IDENTITY.sessionFile} --provider entwurf --model claude-sonnet-5-5`,
				),
			);
			ok(
				"the observation SLEEPS and re-inspects rather than probing once — measured, the resumed socket appeared ~2–4s after the window opened, so a single immediate probe would have reported a successful resume as unobserved",
				result.ok &&
					result.observation.kind === "socket-alive" &&
					h.trace.filter((t) => t.startsWith("probeSocket")).length >= 3 &&
					h.trace.some((t) => t.startsWith("sleep:")),
			);
		}
	});

	it("the launcher was called exactly once — a startup wait is not a retry loop", async () => {
		{
			// dead at preflight, still dead on the first observation, alive on the second — the
			// measured shape: the window opens and the socket arrives a couple of seconds later.
			const h = harness({ livenessSequence: ["dead", "dead", "alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"the lock is acquired BEFORE the liveness question — asked first, the answer could change under us while a competing resume passed its own dead check",
				h.trace[0] === `acquireLock:${GID}` && h.trace.indexOf("inspectSocket") > 0,
			);
			ok(
				"identity is resolved under the lock BEFORE the liveness question and long before the launcher — a record read after the preflight would mean the liveness answer applies to a citizen whose transcript has not been proven resumable yet, and any window would already be the wrong one",
				h.trace.indexOf(`resolveIdentity:${GID}`) < h.trace.indexOf("inspectSocket") &&
					h.trace.indexOf("inspectSocket") < h.trace.findIndex((t) => t.startsWith("launch:")),
			);
			ok(
				"the launcher receives the RECORD's cwd and the measured interactive argv — no prompt, no --mode, no -p, and the bridge args exactly where the runtime accepted them",
				h.trace.includes(
					`launch:${IDENTITY.cwd}:--entwurf-control -e /opt/entwurf --session ${IDENTITY.sessionFile} --provider entwurf --model claude-sonnet-5-5`,
				),
			);
			ok(
				"the observation SLEEPS and re-inspects rather than probing once — measured, the resumed socket appeared ~2–4s after the window opened, so a single immediate probe would have reported a successful resume as unobserved",
				result.ok &&
					result.observation.kind === "socket-alive" &&
					h.trace.filter((t) => t.startsWith("probeSocket")).length >= 3 &&
					h.trace.some((t) => t.startsWith("sleep:")),
			);
			ok("the launcher was called exactly once — a startup wait is not a retry loop", h.launches === 1);
		}
	});

	it("the lock is released on the success path too", async () => {
		{
			// dead at preflight, still dead on the first observation, alive on the second — the
			// measured shape: the window opens and the socket arrives a couple of seconds later.
			const h = harness({ livenessSequence: ["dead", "dead", "alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"the lock is acquired BEFORE the liveness question — asked first, the answer could change under us while a competing resume passed its own dead check",
				h.trace[0] === `acquireLock:${GID}` && h.trace.indexOf("inspectSocket") > 0,
			);
			ok(
				"identity is resolved under the lock BEFORE the liveness question and long before the launcher — a record read after the preflight would mean the liveness answer applies to a citizen whose transcript has not been proven resumable yet, and any window would already be the wrong one",
				h.trace.indexOf(`resolveIdentity:${GID}`) < h.trace.indexOf("inspectSocket") &&
					h.trace.indexOf("inspectSocket") < h.trace.findIndex((t) => t.startsWith("launch:")),
			);
			ok(
				"the launcher receives the RECORD's cwd and the measured interactive argv — no prompt, no --mode, no -p, and the bridge args exactly where the runtime accepted them",
				h.trace.includes(
					`launch:${IDENTITY.cwd}:--entwurf-control -e /opt/entwurf --session ${IDENTITY.sessionFile} --provider entwurf --model claude-sonnet-5-5`,
				),
			);
			ok(
				"the observation SLEEPS and re-inspects rather than probing once — measured, the resumed socket appeared ~2–4s after the window opened, so a single immediate probe would have reported a successful resume as unobserved",
				result.ok &&
					result.observation.kind === "socket-alive" &&
					h.trace.filter((t) => t.startsWith("probeSocket")).length >= 3 &&
					h.trace.some((t) => t.startsWith("sleep:")),
			);
			ok("the launcher was called exactly once — a startup wait is not a retry loop", h.launches === 1);
			ok("the lock is released on the success path too", h.trace.filter((t) => t === "releaseLock").length === 1);
		}
	});

	it("[QK:V2RESUME-RECEIPTS-SEPARATE] launch and observation are two separate objects: the launch receipt carries the window handle and the transcript and says nothing about liveness, and only the observation says the citizen answered", async () => {
		{
			// dead at preflight, still dead on the first observation, alive on the second — the
			// measured shape: the window opens and the socket arrives a couple of seconds later.
			const h = harness({ livenessSequence: ["dead", "dead", "alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"the lock is acquired BEFORE the liveness question — asked first, the answer could change under us while a competing resume passed its own dead check",
				h.trace[0] === `acquireLock:${GID}` && h.trace.indexOf("inspectSocket") > 0,
			);
			ok(
				"identity is resolved under the lock BEFORE the liveness question and long before the launcher — a record read after the preflight would mean the liveness answer applies to a citizen whose transcript has not been proven resumable yet, and any window would already be the wrong one",
				h.trace.indexOf(`resolveIdentity:${GID}`) < h.trace.indexOf("inspectSocket") &&
					h.trace.indexOf("inspectSocket") < h.trace.findIndex((t) => t.startsWith("launch:")),
			);
			ok(
				"the launcher receives the RECORD's cwd and the measured interactive argv — no prompt, no --mode, no -p, and the bridge args exactly where the runtime accepted them",
				h.trace.includes(
					`launch:${IDENTITY.cwd}:--entwurf-control -e /opt/entwurf --session ${IDENTITY.sessionFile} --provider entwurf --model claude-sonnet-5-5`,
				),
			);
			ok(
				"the observation SLEEPS and re-inspects rather than probing once — measured, the resumed socket appeared ~2–4s after the window opened, so a single immediate probe would have reported a successful resume as unobserved",
				result.ok &&
					result.observation.kind === "socket-alive" &&
					h.trace.filter((t) => t.startsWith("probeSocket")).length >= 3 &&
					h.trace.some((t) => t.startsWith("sleep:")),
			);
			ok("the launcher was called exactly once — a startup wait is not a retry loop", h.launches === 1);
			ok("the lock is released on the success path too", h.trace.filter((t) => t === "releaseLock").length === 1);
			ok(
				"launch and observation are two separate objects: the launch receipt carries the window handle and the transcript and says nothing about liveness, and only the observation says the citizen answered",
				result.ok &&
					result.launch.handle.rail === "tmux" &&
					result.launch.handle.windowId === "@9" &&
					result.launch.backend === "pi" &&
					result.launch.sessionFile === IDENTITY.sessionFile &&
					!("kind" in result.launch) &&
					"socketPath" in result.observation &&
					result.observation.socketPath === SOCK,
			);
		}
	});

	it("[QK:V2RESUME-RENDER-SEPARATES] the rendered text keeps the two receipts apart BY NAME, so a reader can tell WHICH fact is missing when only one is there, and it refuses to claim a turn ran", async () => {
		{
			// dead at preflight, still dead on the first observation, alive on the second — the
			// measured shape: the window opens and the socket arrives a couple of seconds later.
			const h = harness({ livenessSequence: ["dead", "dead", "alive"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"the lock is acquired BEFORE the liveness question — asked first, the answer could change under us while a competing resume passed its own dead check",
				h.trace[0] === `acquireLock:${GID}` && h.trace.indexOf("inspectSocket") > 0,
			);
			ok(
				"identity is resolved under the lock BEFORE the liveness question and long before the launcher — a record read after the preflight would mean the liveness answer applies to a citizen whose transcript has not been proven resumable yet, and any window would already be the wrong one",
				h.trace.indexOf(`resolveIdentity:${GID}`) < h.trace.indexOf("inspectSocket") &&
					h.trace.indexOf("inspectSocket") < h.trace.findIndex((t) => t.startsWith("launch:")),
			);
			ok(
				"the launcher receives the RECORD's cwd and the measured interactive argv — no prompt, no --mode, no -p, and the bridge args exactly where the runtime accepted them",
				h.trace.includes(
					`launch:${IDENTITY.cwd}:--entwurf-control -e /opt/entwurf --session ${IDENTITY.sessionFile} --provider entwurf --model claude-sonnet-5-5`,
				),
			);
			ok(
				"the observation SLEEPS and re-inspects rather than probing once — measured, the resumed socket appeared ~2–4s after the window opened, so a single immediate probe would have reported a successful resume as unobserved",
				result.ok &&
					result.observation.kind === "socket-alive" &&
					h.trace.filter((t) => t.startsWith("probeSocket")).length >= 3 &&
					h.trace.some((t) => t.startsWith("sleep:")),
			);
			ok("the launcher was called exactly once — a startup wait is not a retry loop", h.launches === 1);
			ok("the lock is released on the success path too", h.trace.filter((t) => t === "releaseLock").length === 1);
			ok(
				"launch and observation are two separate objects: the launch receipt carries the window handle and the transcript and says nothing about liveness, and only the observation says the citizen answered",
				result.ok &&
					result.launch.handle.rail === "tmux" &&
					result.launch.handle.windowId === "@9" &&
					result.launch.backend === "pi" &&
					result.launch.sessionFile === IDENTITY.sessionFile &&
					!("kind" in result.launch) &&
					"socketPath" in result.observation &&
					result.observation.socketPath === SOCK,
			);
			const rendered = renderVisibleResume(result.ok ? result : result);
			ok(
				"the rendered text keeps the two receipts apart BY NAME, so a reader can tell WHICH fact is missing when only one is there, and it refuses to claim a turn ran",
				rendered.text.includes("LAUNCH receipt") &&
					rendered.text.includes("OBSERVATION receipt") &&
					/No turn was run/.test(rendered.text) &&
					!rendered.isError,
			);
		}
	});
});

// ══ THE TIMEOUT BRANCH ══════════════════════════════════════════════════════════
describe("THE TIMEOUT BRANCH", () => {
	it("[QK:V2RESUME-UNOBSERVED-IS-REAL] a timeout is ok:true with observation=resume-unobserved — the window WAS opened and is left open, which is the same rule fresh-call already ships: a launch with no callback is a real outcome, not an error to retry", async () => {
		{
			const h = harness({ livenessSequence: ["dead"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"a timeout is ok:true with observation=resume-unobserved — the window WAS opened and is left open, which is the same rule fresh-call already ships: a launch with no callback is a real outcome, not an error to retry",
				result.ok && result.observation.kind === "resume-unobserved",
			);
		}
	});

	it("[QK:V2RESUME-TIMEOUT-RELEASES] the timeout releases the lock, never relaunches, and never kills the pane — a retained lock on a visible artifact is the worse failure and would have to be cleared by hand on every slow host", async () => {
		{
			const h = harness({ livenessSequence: ["dead"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"a timeout is ok:true with observation=resume-unobserved — the window WAS opened and is left open, which is the same rule fresh-call already ships: a launch with no callback is a real outcome, not an error to retry",
				result.ok && result.observation.kind === "resume-unobserved",
			);
			ok(
				"the timeout releases the lock, never relaunches, and never kills the pane — a retained lock on a visible artifact is the worse failure and would have to be cleared by hand on every slow host",
				h.trace.includes("releaseLock") && h.launches === 1 && !h.trace.some((t) => /kill|relaunch/.test(t)),
			);
		}
	});

	it("the observation stops AT the deadline rather than running forever", async () => {
		{
			const h = harness({ livenessSequence: ["dead"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"a timeout is ok:true with observation=resume-unobserved — the window WAS opened and is left open, which is the same rule fresh-call already ships: a launch with no callback is a real outcome, not an error to retry",
				result.ok && result.observation.kind === "resume-unobserved",
			);
			ok(
				"the timeout releases the lock, never relaunches, and never kills the pane — a retained lock on a visible artifact is the worse failure and would have to be cleared by hand on every slow host",
				h.trace.includes("releaseLock") && h.launches === 1 && !h.trace.some((t) => /kill|relaunch/.test(t)),
			);
			ok(
				"the observation stops AT the deadline rather than running forever",
				result.ok && result.observation.waitedMs >= RESUME_OBSERVE_TIMEOUT_MS,
			);
		}
	});

	it("the unobserved text tells the operator exactly what was and was not done: window open, lock released, nothing retried, nothing killed", async () => {
		{
			const h = harness({ livenessSequence: ["dead"] });
			const result = await visibleResume(GID, h.deps);
			ok(
				"a timeout is ok:true with observation=resume-unobserved — the window WAS opened and is left open, which is the same rule fresh-call already ships: a launch with no callback is a real outcome, not an error to retry",
				result.ok && result.observation.kind === "resume-unobserved",
			);
			ok(
				"the timeout releases the lock, never relaunches, and never kills the pane — a retained lock on a visible artifact is the worse failure and would have to be cleared by hand on every slow host",
				h.trace.includes("releaseLock") && h.launches === 1 && !h.trace.some((t) => /kill|relaunch/.test(t)),
			);
			ok(
				"the observation stops AT the deadline rather than running forever",
				result.ok && result.observation.waitedMs >= RESUME_OBSERVE_TIMEOUT_MS,
			);
			const rendered = renderVisibleResume(result);
			ok(
				"the unobserved text tells the operator exactly what was and was not done: window open, lock released, nothing retried, nothing killed",
				/resume-unobserved/.test(rendered.text) && /nothing was retried/.test(rendered.text) && !rendered.isError,
			);
		}
	});
});

// ══ A FAILED RELEASE ════════════════════════════════════════════════════════════
describe("A FAILED RELEASE", () => {
	it('[QK:V2RESUME-RELEASE-FAILURE-LOUD] a release that does not return "released" THROWS — a lock this verb took and could not give back will refuse the next resume or dispatch, and folding it into a green receipt would send the operator looking at the wrong layer', async () => {
		{
			const h = harness({ livenessSequence: ["dead", "alive"], release: "not-owned" });
			let thrown: Error | null = null;
			await visibleResume(GID, h.deps).catch((err) => {
				thrown = err as Error;
			});
			ok(
				'a release that does not return "released" THROWS — a lock this verb took and could not give back will refuse the next resume or dispatch, and folding it into a green receipt would send the operator looking at the wrong layer',
				thrown !== null && /instead of/.test(String(thrown)) && /clear it by hand/.test(String(thrown)),
			);
		}
	});
});

// ══ THE OBSERVATION HELPER, DRIVEN DIRECTLY ═════════════════════════════════════
describe("THE OBSERVATION HELPER, DRIVEN DIRECTLY", () => {
	it("the observation returns as soon as the socket answers, and reports how long it actually waited — the number is evidence, not decoration", async () => {
		{
			let clock = 0;
			let calls = 0;
			const receipt = await observeSameGidSocket(
				GID,
				SOCK,
				{
					inspectSocket: async () => ({ kind: "socket-file", socketPath: SOCK }),
					probeSocket: async () => {
						calls++;
						return calls >= 5 ? "alive" : "dead";
					},
					sleep: async (ms) => {
						clock += ms;
					},
					now: () => clock,
				},
				10_000,
				500,
			);
			ok(
				"the observation returns as soon as the socket answers, and reports how long it actually waited — the number is evidence, not decoration",
				receipt.kind === "socket-alive" && receipt.waitedMs === 2000,
			);
		}
	});
});

// ══ THE HERDR RAIL (#157 G1a) ═══════════════════════════════════════════════════
// The same composition behind a launcher that answers the herdr way: asynchronously, with a handle
// that carries herdr's VIEW coordinates and no tmux field, or with a failure AFTER its tab create.
// The launcher is a stub on purpose — the herdr protocol itself is herdr-resume-call.test.ts's.
describe("the herdr rail (#157 G1a)", () => {
	const herdrHandle = (cwd: string): VisibleResumeLaunchOutcome => ({
		ok: true,
		handle: {
			rail: "herdr",
			requestedKind: "pi",
			cwd,
			herdrAgentName: "entwurf-resume-0123456789abcdef",
			herdrWorkspaceId: "w3",
			herdrTabId: "w3:t7",
			herdrPaneId: "w3:p9",
			herdrTerminalId: "term_9",
		},
	});
	const CREATED_FAILURE: VisibleResumeLaunchFailure = {
		rail: "herdr",
		vendorCode: "timeout",
		recovery: { outcome: "orphan-unreclaimed", paneId: "w3:p9", reason: "agent-present" },
		created: { herdrWorkspaceId: "w3", herdrTabId: "w3:t7", herdrPaneId: "w3:p9", herdrTerminalId: "term_9" },
	};

	it("[QK:V2RESUME-LAUNCH-AWAITED] an ASYNCHRONOUS launcher is awaited: a herdr handle that arrives through a promise becomes the launch receipt, and only then does the same-gid socket observation run", async () => {
		const h = harness({ livenessSequence: ["dead", "dead", "alive"], launchResult: async (cwd) => herdrHandle(cwd) });
		const result = await visibleResume(GID, h.deps);
		ok(
			"the awaited herdr handle is the pi launch receipt, unchanged, and the observation is the socket answering under the same id",
			result.ok &&
				result.launch.backend === "pi" &&
				result.launch.handle.rail === "herdr" &&
				result.launch.handle.herdrTabId === "w3:t7" &&
				result.launch.handle.cwd === IDENTITY.cwd &&
				result.observation.kind === "socket-alive" &&
				h.launches === 1 &&
				h.trace.filter((t) => t === "releaseLock").length === 1,
		);
	});

	it("[QK:V2RESUME-HERDR-RENDER] a herdr launch renders herdr's tab and pane VIEW and says herdr created that tab — no tmux window, runtime path or pane pid is invented for it, and the two receipts stay apart", async () => {
		const h = harness({ livenessSequence: ["dead", "dead", "alive"], launchResult: async (cwd) => herdrHandle(cwd) });
		const rendered = renderVisibleResume(await visibleResume(GID, h.deps));
		ok(
			"the herdr receipt names the tab, the pane and the requested kind, keeps LAUNCH and OBSERVATION apart, and carries nothing tmux-shaped",
			rendered.text.includes(
				"LAUNCH receipt: herdr created that tab and was asked to start pi on the transcript above.",
			) &&
				rendered.text.includes("tab:      w3:t7 in workspace w3") &&
				rendered.text.includes("pane:     w3:p9 terminal term_9") &&
				rendered.text.includes("requested kind pi") &&
				rendered.text.includes("OBSERVATION receipt: the control socket for") &&
				!/window:|tmux created|undefined/.test(rendered.text) &&
				!rendered.isError,
		);
	});

	it("[QK:V2RESUME-POST-CREATE-FAILURE-NAMED] a launch that failed AFTER its tab create is launch-failed, never launch-refused: herdr's code, the recovery and the created tab pass through, nothing is observed, and the text never says no window was opened", async () => {
		const h = harness({
			livenessSequence: ["dead"],
			launchResult: async () => ({
				ok: false,
				reason: "herdr-agent-start-failed",
				hint: "herdr did not report pi as started in the tab that was just created",
				failure: CREATED_FAILURE,
			}),
		});
		const result = await visibleResume(GID, h.deps);
		const rendered = renderVisibleResume(result);
		ok(
			"the result is launch-failed with the failure passed through untouched, after exactly one launch and no observation",
			!result.ok &&
				result.reason === "launch-failed" &&
				"failure" in result &&
				JSON.stringify(result.failure) === JSON.stringify(CREATED_FAILURE) &&
				h.launches === 1 &&
				h.trace.filter((t) => t === "inspectSocket").length === 1 &&
				h.trace.includes("releaseLock"),
		);
		ok(
			"the text names the created tab, herdr's own code and the unreclaimed pane, and refuses to say nothing was opened",
			rendered.isError &&
				rendered.text.startsWith(
					"entwurf_resume_call failed after the herdr tab was created: herdr-agent-start-failed",
				) &&
				rendered.text.includes("[herdr: timeout]") &&
				rendered.text.includes("created:  tab w3:t7 in workspace w3, pane w3:p9") &&
				rendered.text.includes("recovery: orphan-unreclaimed:agent-present (w3:p9)") &&
				rendered.text.includes("No observation was attempted") &&
				!rendered.text.includes("No window was opened"),
		);
	});

	it("[QK:V2RESUME-LAUNCH-FAILED-HEADER-HONEST] the failure header claims no more than its recovery knows: herdr declining by name before anything existed is the tab create step with recovery none, and an answer we could not act on is UNKNOWN — neither says a tab was created", async () => {
		const render = async (failure: VisibleResumeLaunchFailure): Promise<string> => {
			const h = harness({
				livenessSequence: ["dead"],
				launchResult: () => ({
					ok: false,
					reason: "herdr-tab-create-failed",
					hint: "the tab create did not succeed",
					failure,
				}),
			});
			return renderVisibleResume(await visibleResume(GID, h.deps)).text;
		};
		const none = await render({ rail: "herdr", vendorCode: "workspace_not_found", recovery: { outcome: "none" } });
		const unknown = await render({ rail: "herdr", recovery: { outcome: "unknown" } });
		ok(
			"recovery none → the tab create step with nothing to look at; recovery unknown → UNKNOWN, a tab MAY exist; neither claims the tab was created",
			none.startsWith("entwurf_resume_call failed at the herdr tab create step: herdr-tab-create-failed") &&
				none.includes("[herdr: workspace_not_found]") &&
				none.includes("recovery: none") &&
				unknown.startsWith("entwurf_resume_call failed at the herdr tab create step with an UNKNOWN outcome") &&
				unknown.includes("a tab MAY exist") &&
				![none, unknown].some((t) => /after the herdr tab was created|created: {2}tab/.test(t)),
		);
	});
});

// ══ CONSTANTS AND BOUNDARIES, ASSERTED ON SOURCE ════════════════════════════════
describe("CONSTANTS AND BOUNDARIES, ASSERTED ON SOURCE", () => {
	it("the timeout and interval are product constants with no env knob — a tunable would make 'unobserved' mean different things on different hosts and the receipt would stop being comparable", () => {
		{
			const SRC = read("pi-extensions/lib/entwurf-v2-visible-resume.ts");
			// CODE, not prose. The module explains at length why there is no watcher and no retry, so
			// scanning the raw file would forbid the explanation instead of the behaviour.
			const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
			ok(
				"the timeout and interval are product constants with no env knob — a tunable would make 'unobserved' mean different things on different hosts and the receipt would stop being comparable",
				RESUME_OBSERVE_TIMEOUT_MS === 30_000 && RESUME_OBSERVE_INTERVAL_MS === 500 && !/process\.env/.test(CODE),
			);
		}
	});

	it("[QK:V2RESUME-SHARED-ID-GRAMMAR] the address grammar comes from the session-id SSOT, not a local regex — this value becomes a lock path and a control-socket path a few lines later, and a second copy could drift into accepting an id the record or the socket filename would reject", () => {
		{
			const SRC = read("pi-extensions/lib/entwurf-v2-visible-resume.ts");
			// CODE, not prose. The module explains at length why there is no watcher and no retry, so
			// scanning the raw file would forbid the explanation instead of the behaviour.
			const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
			ok(
				"the timeout and interval are product constants with no env knob — a tunable would make 'unobserved' mean different things on different hosts and the receipt would stop being comparable",
				RESUME_OBSERVE_TIMEOUT_MS === 30_000 && RESUME_OBSERVE_INTERVAL_MS === 500 && !/process\.env/.test(CODE),
			);
			ok(
				"the address grammar comes from the session-id SSOT, not a local regex — this value becomes a lock path and a control-socket path a few lines later, and a second copy could drift into accepting an id the record or the socket filename would reject",
				/from "\.\/session-id\.js"/.test(CODE) &&
					/isValidSessionId\(targetGardenId\)/.test(CODE) &&
					!/\\d\{8\}T\\d\{6\}/.test(CODE),
			);
		}
	});

	it("the composition ships no watcher and no retry machinery: no interval timer, no child-process handling, no kill", () => {
		{
			const SRC = read("pi-extensions/lib/entwurf-v2-visible-resume.ts");
			// CODE, not prose. The module explains at length why there is no watcher and no retry, so
			// scanning the raw file would forbid the explanation instead of the behaviour.
			const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
			ok(
				"the timeout and interval are product constants with no env knob — a tunable would make 'unobserved' mean different things on different hosts and the receipt would stop being comparable",
				RESUME_OBSERVE_TIMEOUT_MS === 30_000 && RESUME_OBSERVE_INTERVAL_MS === 500 && !/process\.env/.test(CODE),
			);
			ok(
				"the address grammar comes from the session-id SSOT, not a local regex — this value becomes a lock path and a control-socket path a few lines later, and a second copy could drift into accepting an id the record or the socket filename would reject",
				/from "\.\/session-id\.js"/.test(CODE) &&
					/isValidSessionId\(targetGardenId\)/.test(CODE) &&
					!/\\d\{8\}T\\d\{6\}/.test(CODE),
			);
			ok(
				"the composition ships no watcher and no retry machinery: no interval timer, no child-process handling, no kill",
				!/setInterval|spawn|child_process|\.kill\(|SIGTERM/.test(CODE),
			);
			ok(
				"production deps wire the real lock, record leaf, socket inspection and probe, and take the launcher as an argument",
				typeof makeVisibleResumeDeps === "function" &&
					/makeVisibleResumeDeps\(\s*launch/.test(SRC) &&
					/resolveResumeLaunchIdentity/.test(SRC),
			);
		}
	});
});

// ══ CLAUDE CODE (#147 L2) ═══════════════════════════════════════════════════════
// Dormancy is the receiver marker's owner proven DEAD AND bound to the record's last arm (B1), and
// nothing weaker. Every refusal below opens no window and releases the lock; the observation needs a
// NEW live owner in the opened pane, a fresh binding, and the same record.
describe("a Claude Code citizen", () => {
	const NATIVE = "0b5e2a4c-1f3d-4e8a-9c7b-2d6f8e1a3c5d";
	const BIND_A = "a".repeat(32);
	const BIND_B = "b".repeat(32);
	/** The harness launcher reports pane pid 999; a new owner there is the window this call opened. */
	const PANE_PID = 999;
	const CC: ClaudeCodeLaunchIdentity = {
		backend: "claude-code",
		nativeSessionId: NATIVE,
		cwd: "/home/op/cc-project",
		createdAt: "2026-10-01T00:00:00.000Z",
		attachIncarnation: BIND_A,
	};
	const marker = (
		owner: "live" | "dead" | "uncertain",
		ownerPid = 5151,
		over: Partial<{
			gardenId: string;
			backend: string;
			nativeSessionId: string;
			ownerStartKey: string;
			attachIncarnation: string | null;
		}> = {},
	): ReceiverInspection => ({
		kind: "marker",
		marker: {
			gardenId: GID,
			backend: "claude-code",
			nativeSessionId: NATIVE,
			ownerPid,
			ownerStartKey: `linux:${ownerPid}00`,
			attachIncarnation: BIND_A,
			ownerKind: "claude-code-cli",
			armProvenance: "session-start",
			...over,
		},
		owner,
	});
	/** Record reads in order: the first two (identity, then the binding re-read) carry `before`, every
	 * later one (the observation) carries `after` — the relaunched session's own arm. */
	const records =
		(before: ClaudeCodeLaunchIdentity, after: ClaudeCodeLaunchIdentity = { ...CC, attachIncarnation: BIND_B }) =>
		() => {
			let reads = 0;
			return (): LaunchIdentity => {
				reads++;
				return reads <= 2 ? before : after;
			};
		};
	const reattached = marker("live", PANE_PID, { attachIncarnation: BIND_B });
	const ccHarness = (receiverSequence: ReceiverInspection[], resolveIdentity: () => LaunchIdentity = records(CC)()) =>
		harness({ livenessSequence: ["dead"], receiverSequence, resolveIdentity });
	const refusedWithNothingOpened = (h: Harness, result: VisibleResumeResult, reason: string): boolean =>
		!result.ok && result.reason === reason && h.launches === 0 && h.trace.includes("releaseLock");

	it("[QK:V2RESUME-CC-DEAD-OWNER-LAUNCHES] a DEAD owner bound to the record reopens the session as `claude --resume <its id>` at the record's cwd, exactly once, with no socket question asked", async () => {
		const h = ccHarness([marker("dead"), reattached]);
		const result = await visibleResume(GID, h.deps);
		ok(
			"the launcher gets backend claude-code, the record's cwd and exactly --resume <nativeSessionId>",
			h.trace.includes("launch-backend:claude-code") && h.trace.includes(`launch:${CC.cwd}:--resume ${NATIVE}`),
		);
		ok(
			"exactly one launch, and pi's socket is never inspected for a Claude Code target",
			h.launches === 1 && !h.trace.includes("inspectSocket"),
		);
		ok(
			"the dormancy proof is read under the lock, after identity, before the launch",
			h.trace.indexOf(`resolveIdentity:${GID}`) < h.trace.indexOf("inspectReceiver:dead:5151") &&
				h.trace.indexOf("inspectReceiver:dead:5151") < h.trace.indexOf("launch-backend:claude-code"),
		);
		ok(
			"the result is ok with the claude-code launch receipt",
			result.ok && result.launch.backend === "claude-code" && result.launch.nativeSessionId === NATIVE,
		);
	});

	it("[QK:V2RESUME-CC-BINDING-REREAD] the binding is the record read AFTER the dead verdict: a later arm committed between the first read and that re-read refuses, and the launch uses the re-read record", async () => {
		const later = ccHarness([marker("dead")]);
		let reads = 0;
		later.deps.resolveIdentity = () => {
			reads++;
			return reads === 1 ? CC : { ...CC, attachIncarnation: BIND_B };
		};
		const refused = await visibleResume(GID, later.deps);
		ok(
			"record A at the first read, B at the re-read, marker A → unbound, nothing opened",
			refusedWithNothingOpened(later, refused, "target-receiver-unbound"),
		);
		const moved = ccHarness([marker("dead"), reattached], records({ ...CC, cwd: "/home/op/moved" })());
		await visibleResume(GID, moved.deps);
		ok(
			"the launch takes its cwd from the re-read record",
			moved.trace.includes(`launch:/home/op/moved:--resume ${NATIVE}`),
		);
	});

	it("[QK:V2RESUME-CC-UNBOUND-LEGACY] a record or marker with no binding (null) is target-receiver-unbound — null is never read as a match, null == null included", async () => {
		const recordNull = ccHarness(
			[marker("dead", 5151, { attachIncarnation: null })],
			records({ ...CC, attachIncarnation: null })(),
		);
		const markerNull = ccHarness([marker("dead", 5151, { attachIncarnation: null })]);
		const onlyRecordNull = ccHarness([marker("dead")], records({ ...CC, attachIncarnation: null })());
		ok(
			"both null / marker null / record null each refuse as unbound with nothing opened",
			refusedWithNothingOpened(recordNull, await visibleResume(GID, recordNull.deps), "target-receiver-unbound") &&
				refusedWithNothingOpened(markerNull, await visibleResume(GID, markerNull.deps), "target-receiver-unbound") &&
				refusedWithNothingOpened(
					onlyRecordNull,
					await visibleResume(GID, onlyRecordNull.deps),
					"target-receiver-unbound",
				),
		);
	});

	it("[QK:V2RESUME-CC-UNBOUND-STALE] a dead marker whose binding is older than the record's — an attach committed after that owner's (owner unproven, marker write failed) — is target-receiver-unbound", async () => {
		const h = ccHarness([marker("dead")], records({ ...CC, attachIncarnation: BIND_B })());
		const result = await visibleResume(GID, h.deps);
		ok(
			"marker A, record B → unbound with nothing opened",
			refusedWithNothingOpened(h, result, "target-receiver-unbound"),
		);
	});

	it("[QK:V2RESUME-CC-UNBOUND-RECORD-MOVED] a record whose session or createdAt changed between the two reads is target-receiver-unbound", async () => {
		const h = ccHarness([marker("dead")]);
		let reads = 0;
		h.deps.resolveIdentity = () => {
			reads++;
			return reads === 1 ? CC : { ...CC, createdAt: "2026-10-09T00:00:00.000Z" };
		};
		const result = await visibleResume(GID, h.deps);
		ok(
			"a moved record refuses as unbound with nothing opened",
			refusedWithNothingOpened(h, result, "target-receiver-unbound"),
		);
	});

	it("[QK:V2RESUME-CC-LIVE-REFUSED] a marker whose owner is still the same live process is target-live: no window, lock released", async () => {
		const h = ccHarness([marker("live")]);
		const result = await visibleResume(GID, h.deps);
		ok(
			"a live Claude Code owner is refused as target-live with nothing opened",
			refusedWithNothingOpened(h, result, "target-live"),
		);
	});

	it("[QK:V2RESUME-CC-UNCERTAIN-REFUSED] an owner the shared rule cannot judge is target-indeterminate, never treated as dormant", async () => {
		const h = ccHarness([marker("uncertain")]);
		const result = await visibleResume(GID, h.deps);
		ok(
			"an uncertain owner is refused as target-indeterminate with nothing opened",
			refusedWithNothingOpened(h, result, "target-indeterminate"),
		);
	});

	it("[QK:V2RESUME-CC-ABSENT-REFUSED] no receiver marker at all proves nothing and is target-receiver-absent — a switched-away session is not a false dormant", async () => {
		const h = ccHarness([{ kind: "absent" }]);
		const result = await visibleResume(GID, h.deps);
		ok(
			"an absent marker is refused as target-receiver-absent with nothing opened",
			refusedWithNothingOpened(h, result, "target-receiver-absent"),
		);
	});

	it("[QK:V2RESUME-CC-CORRUPT-REFUSED] an unreadable marker is target-receiver-corrupt, not absent and not dead", async () => {
		const h = ccHarness([{ kind: "corrupt" }]);
		const result = await visibleResume(GID, h.deps);
		ok(
			"a corrupt marker is refused as target-receiver-corrupt with nothing opened",
			refusedWithNothingOpened(h, result, "target-receiver-corrupt"),
		);
	});

	it("[QK:V2RESUME-CC-MISMATCH-REFUSED] a dead marker that names another native session than the record is target-receiver-mismatch — its death says nothing about THIS session", async () => {
		const h = ccHarness([marker("dead", 5151, { nativeSessionId: "0b5e2a4c-1f3d-4e8a-9c7b-2d6f8e1a3c5e" })]);
		const result = await visibleResume(GID, h.deps);
		ok(
			"a marker for another session is refused as target-receiver-mismatch with nothing opened",
			refusedWithNothingOpened(h, result, "target-receiver-mismatch"),
		);
	});

	it("[QK:V2RESUME-CC-OBSERVES-NEW-OWNER] the observation is success only for a DIFFERENT live owner with a FRESH binding the record carries — the old marker read back, or a new owner still showing the old binding, is not success", async () => {
		const h = ccHarness([
			marker("dead"),
			marker("dead"),
			marker("live", 5151),
			marker("live", PANE_PID, { attachIncarnation: BIND_A }),
			reattached,
		]);
		const result = await visibleResume(GID, h.deps);
		ok(
			"the observation waited past the old marker and the stale binding and reported the NEW owner",
			result.ok &&
				result.observation.kind === "receiver-armed" &&
				"ownerPid" in result.observation &&
				result.observation.ownerPid === PANE_PID &&
				h.trace.filter((t) => t.startsWith("sleep:")).length === 3,
		);
		// SYNTHETIC same-owner read-back negative (a guard-contract probe, not a measured PID reuse):
		// the owner the dormancy proof judged dead is read back as live with the SAME pid and the SAME
		// start key, in the opened pane, with a fresh binding the record carries. Every other join
		// passes, so only the owner-differ guard can refuse it. (Same pid with a DIFFERENT start key is
		// a new process and is success.)
		const sameOwner = ccHarness(
			[marker("dead", PANE_PID), marker("live", PANE_PID, { attachIncarnation: BIND_B })],
			records(CC)(),
		);
		const readBack = await visibleResume(GID, sameOwner.deps);
		ok(
			"the dead owner's own identity (same pid, same start key) read back as live is not a new owner → resume-unobserved",
			readBack.ok && readBack.observation.kind === "resume-unobserved",
		);
	});

	it("[QK:V2RESUME-CC-OBSERVE-PANE-JOIN] a new live owner that is not the pane this call opened is not success: the wait ends as resume-unobserved", async () => {
		const elsewhere = ccHarness([marker("dead"), marker("live", 6262, { attachIncarnation: BIND_B })]);
		const result = await visibleResume(GID, elsewhere.deps);
		ok("an owner elsewhere → resume-unobserved", result.ok && result.observation.kind === "resume-unobserved");
	});

	it("[QK:V2RESUME-CC-OBSERVE-BACKEND] a live marker of another backend in the opened pane is not success", async () => {
		const otherBackend = ccHarness([
			marker("dead"),
			marker("live", PANE_PID, { attachIncarnation: BIND_B, backend: "codex" }),
		]);
		const result = await visibleResume(GID, otherBackend.deps);
		ok("a foreign-backend marker → resume-unobserved", result.ok && result.observation.kind === "resume-unobserved");
	});

	it("[QK:V2RESUME-CC-OBSERVE-FRESH-BINDING] a new live owner in the opened pane that still shows the binding the dormancy proof bound is not success", async () => {
		// SYNTHETIC guard-contract probe: the record still carries A to the end (`records(CC, CC)`), so
		// the new pane owner's marker A also matches the record — every other join passes and only the
		// fresh-binding guard can refuse it.
		const stale = ccHarness(
			[marker("dead"), marker("live", PANE_PID, { attachIncarnation: BIND_A })],
			records(CC, CC)(),
		);
		const result = await visibleResume(GID, stale.deps);
		ok("the old binding read back → resume-unobserved", result.ok && result.observation.kind === "resume-unobserved");
	});

	it("[QK:V2RESUME-CC-OLD-MARKER-NEVER-SUCCESS] when only the old dead marker is ever read back, the bounded wait ends as resume-unobserved: the window stays, the lock is released, nothing is retried", async () => {
		const h = ccHarness([marker("dead")]);
		const result = await visibleResume(GID, h.deps);
		ok(
			"the old marker alone ends in resume-unobserved after one launch, with the lock released",
			result.ok &&
				result.observation.kind === "resume-unobserved" &&
				h.launches === 1 &&
				h.trace.filter((t) => t === "releaseLock").length === 1,
		);
	});

	it("[QK:V2RESUME-CC-RECORD-DRIFT-UNOBSERVED] a new live bound marker is not success while the record no longer names the same session with the same createdAt", async () => {
		const drifted = ccHarness(
			[marker("dead"), reattached],
			records(CC, { ...CC, attachIncarnation: BIND_B, createdAt: "2026-10-02T00:00:00.000Z" })(),
		);
		const result = await visibleResume(GID, drifted.deps);
		ok(
			"a drifted createdAt keeps the observation unproven until the deadline",
			result.ok && result.observation.kind === "resume-unobserved",
		);
	});

	it("[QK:V2RESUME-CC-OBSERVE-RECORD-BINDING] a new live marker is not success while the current record carries another binding than the marker's — the marker alone never vouches for the record", async () => {
		const otherBinding = ccHarness(
			[marker("dead"), reattached],
			records(CC, { ...CC, attachIncarnation: "c".repeat(32) })(),
		);
		const result = await visibleResume(GID, otherBinding.deps);
		ok(
			"a record carrying another binding keeps the observation unproven until the deadline",
			result.ok && result.observation.kind === "resume-unobserved",
		);
	});

	it("[QK:V2RESUME-CC-OBSERVE-RECORD-UNREADABLE] a record defect during the observation stops it at once as record-unreadable with its cause: the launch receipt is kept, the lock released, nothing retried", async () => {
		const h = ccHarness([marker("dead"), reattached]);
		let reads = 0;
		h.deps.resolveIdentity = () => {
			reads++;
			if (reads <= 2) return CC;
			throw new Error("store defect: duplicate nativeSessionId");
		};
		const result = await visibleResume(GID, h.deps);
		ok(
			"record-unreadable with the cause, no sleep, one launch, one release",
			result.ok &&
				result.observation.kind === "record-unreadable" &&
				"cause" in result.observation &&
				result.observation.cause.includes("duplicate nativeSessionId") &&
				!h.trace.some((t) => t.startsWith("sleep:")) &&
				h.launches === 1 &&
				h.trace.filter((t) => t === "releaseLock").length === 1 &&
				renderVisibleResume(result).text.includes("record-unreadable"),
		);
	});

	it("[QK:V2RESUME-PI-NEVER-READS-RECEIVER] a pi resume never consults a receiver marker — its dormancy and its return are the control socket's", async () => {
		const h = harness({ livenessSequence: ["dead", "alive"] });
		await visibleResume(GID, h.deps);
		ok(
			"no inspectReceiver on the pi path, and the pi launch says backend pi",
			!h.trace.some((t) => t.startsWith("inspectReceiver")) && h.trace.includes("launch-backend:pi"),
		);
	});

	it("[QK:V2RESUME-CC-RENDER] the Claude Code receipt names claude --resume, keeps LAUNCH and OBSERVATION apart, claims only that this call submitted no prompt, and states the actor as attribution, not authority", async () => {
		const h = ccHarness([marker("dead"), reattached]);
		const result = await visibleResume(GID, h.deps);
		const attributed = renderVisibleResume(result, { actor: "20261014T212756-68bd94" }).text;
		const anonymous = renderVisibleResume(result).text;
		ok(
			"the rendered Claude Code receipt",
			attributed.includes("claude --resume") &&
				attributed.includes("LAUNCH receipt") &&
				attributed.includes("OBSERVATION receipt: receiver-armed") &&
				attributed.includes("in the window this call opened") &&
				/submitted no prompt/.test(attributed) &&
				/is unmeasured/.test(attributed) &&
				!/No turn was run/.test(attributed) &&
				attributed.includes("actor:    20261014T212756-68bd94 (record-backed caller; attribution, not authority)") &&
				anonymous.includes("actor:    unattributed"),
		);
	});

	it("[QK:V2RESUME-CC-OBSERVE-HELPER-BOUNDED] the observation helper alone stops at its deadline and never reports the previous owner", async () => {
		let clock = 0;
		const seen = await observeReceiverReattached(
			GID,
			CC,
			{ ownerPid: PANE_PID, ownerStartKey: `linux:${PANE_PID}00`, attachIncarnation: BIND_A },
			String(PANE_PID),
			{
				inspectReceiver: () => marker("live", PANE_PID),
				resolveIdentity: () => CC,
				sleep: async (ms: number) => {
					clock += ms;
				},
				now: () => clock,
			},
			2_000,
			500,
		);
		ok(
			"the previous owner read as live is never success, and the wait ends at the deadline",
			seen.kind === "resume-unobserved" && seen.waitedMs >= 2_000,
		);
	});

	it("[QK:V2RESUME-CC-JOIN-HANDLE-ONLY] a Claude Code resume handed a launch handle that carries no pane direct child — herdr's agent-start handle, or the pi-durable layout handle — fails LOUD instead of watching for a pid that does not exist: no observation runs and the lock is still released", async () => {
		const handed = async (handle: VisibleResumeLaunchHandle | VisibleResumeHerdrLayoutLaunchHandle) => {
			const h = harness({
				livenessSequence: ["dead"],
				receiverSequence: [marker("dead"), reattached],
				resolveIdentity: records(CC)(),
				launchResult: () => ({ ok: true, handle }),
			});
			let thrown: Error | null = null;
			await visibleResume(GID, h.deps).catch((err) => {
				thrown = err as Error;
			});
			return { h, thrown: thrown as Error | null };
		};
		const agentStart = await handed({
			rail: "herdr",
			requestedKind: "claude",
			cwd: CC.cwd,
			herdrAgentName: "entwurf-resume-0123456789abcdef",
			herdrWorkspaceId: "w1",
			herdrTabId: "w1:t1",
			herdrPaneId: "w1:p1",
			herdrTerminalId: "term_1",
		});
		const layout = await handed({
			rail: "herdr-layout",
			runtime: "/opt/entwurf/run.sh",
			cwd: CC.cwd,
			herdrWorkspaceId: "w1",
			herdrTabId: "w1:t2",
			herdrPaneId: "w1:p2",
		});
		ok(
			"each: one launch, then the wiring defect throws by name before any receiver observation, and the lock is released",
			[agentStart, layout].every(
				({ h, thrown }) =>
					thrown !== null &&
					/the opened pane's direct child/.test(String(thrown)) &&
					h.launches === 1 &&
					h.trace.filter((t) => t.startsWith("inspectReceiver")).length === 1 &&
					h.trace.includes("releaseLock"),
			),
		);
	});

	/** #157 stage 4: herdr's layout handle for a Claude Code resume, reporting `paneChild`. */
	const herdrClaude =
		(paneChild: { pid: string } | { unread: string }) =>
		(cwd: string): VisibleResumeLaunchOutcome => ({
			ok: true,
			handle: {
				rail: "herdr-layout-claude",
				runtime: "claude",
				cwd,
				herdrWorkspaceId: "w7",
				herdrTabId: "w7:t9",
				herdrPaneId: "w7:p9",
				paneChild,
			},
		});
	const HERDR_CHILD = 4242;
	const herdrReattached = marker("live", HERDR_CHILD, { attachIncarnation: BIND_B });

	it("[QK:V2RESUME-CC-HERDR-JOIN] on herdr the observation is the SAME join as on tmux, against the pane's direct child herdr reported: a new live owner with that pid and a fresh binding the record carries is receiver-armed, and the same marker against another pane's child is never success", async () => {
		const run = async (pid: string) => {
			const h = harness({
				livenessSequence: ["dead"],
				receiverSequence: [marker("dead"), herdrReattached],
				resolveIdentity: records(CC)(),
				launchResult: herdrClaude({ pid }),
			});
			return { h, result: await visibleResume(GID, h.deps) };
		};
		const joined = await run(String(HERDR_CHILD));
		const elsewhere = await run(String(PANE_PID));
		ok(
			"the herdr child pid joins the new owner → receiver-armed with that pid, launched as claude --resume at the record's cwd",
			joined.result.ok &&
				(joined.result.observation as ReceiverObservationReceipt).kind === "receiver-armed" &&
				(joined.result.observation as { ownerPid: number }).ownerPid === HERDR_CHILD &&
				joined.h.trace.includes(`launch:${CC.cwd}:--resume ${NATIVE}`),
		);
		ok(
			"a pid that is not the new owner's ends resume-unobserved, released, nothing relaunched",
			elsewhere.result.ok &&
				(elsewhere.result.observation as ReceiverObservationReceipt).kind === "resume-unobserved" &&
				elsewhere.h.launches === 1 &&
				elsewhere.h.trace.includes("releaseLock"),
		);
	});

	it("[QK:V2RESUME-CC-HERDR-PROCESS-UNREAD] when herdr did not report the opened pane's direct child there is nothing to join: the observation is pane-process-unread with herdr's cause at once — no receiver wait, no retry — and the receipt says the tab is open and nothing was closed", async () => {
		const h = harness({
			livenessSequence: ["dead"],
			receiverSequence: [marker("dead"), herdrReattached],
			resolveIdentity: records(CC)(),
			launchResult: herdrClaude({ unread: "herdr reported no live direct child for the pane (shell_pid null)" }),
		});
		const result = await visibleResume(GID, h.deps);
		const text = renderVisibleResume(result).text;
		ok(
			"pane-process-unread with the cause, zero wait, one receiver read (the dormancy proof), no sleep, lock released",
			result.ok &&
				(result.observation as ReceiverObservationReceipt).kind === "pane-process-unread" &&
				(result.observation as { cause: string }).cause.includes("shell_pid null") &&
				(result.observation as { waitedMs: number }).waitedMs === 0 &&
				h.trace.filter((t) => t.startsWith("inspectReceiver")).length === 1 &&
				!h.trace.some((t) => t.startsWith("sleep")) &&
				h.trace.includes("releaseLock"),
		);
		ok(
			"rendered: the cause, the open tab, nothing closed",
			text.includes("OBSERVATION receipt: pane-process-unread") &&
				text.includes("shell_pid null") &&
				text.includes("The tab is open and visible") &&
				text.includes("nothing was closed"),
		);
	});

	/** #178: the hc rail's handle for a Claude Code resume, reporting the terminal's own pid. */
	const hcClaude =
		(pid: string | null) =>
		(cwd: string): VisibleResumeLaunchOutcome => ({
			ok: true,
			handle: {
				rail: "hc",
				core: { id: "96a4987dcca010b410faac93b2d0607c", name: "oracle" },
				terminal: "t15",
				name: "entwurf-resume-0123456789abcdef",
				pid,
				runtimePath: "/home/op/.local/bin/claude",
				cwd,
			},
		});

	it("[QK:V2RESUME-CC-HC-JOIN] on hc the observation is the SAME join as on tmux, against the terminal's own pid the core reported: a new live owner with that pid and a fresh binding the record carries is receiver-armed, another pid is never success, and the receipt names the core and terminal as a view with no tmux or herdr coordinate (#178)", async () => {
		const run = async (pid: string) => {
			const h = harness({
				livenessSequence: ["dead"],
				receiverSequence: [marker("dead"), herdrReattached],
				resolveIdentity: records(CC)(),
				launchResult: hcClaude(pid),
			});
			return { h, result: await visibleResume(GID, h.deps) };
		};
		const joined = await run(String(HERDR_CHILD));
		const elsewhere = await run(String(PANE_PID));
		const text = renderVisibleResume(joined.result, { actor: null }).text;
		ok(
			"the terminal pid joins the new owner → receiver-armed with that pid, launched as --resume at the record's cwd",
			joined.result.ok &&
				(joined.result.observation as ReceiverObservationReceipt).kind === "receiver-armed" &&
				(joined.result.observation as { ownerPid: number }).ownerPid === HERDR_CHILD &&
				joined.h.trace.includes(`launch:${CC.cwd}:--resume ${NATIVE}`),
		);
		ok(
			"a pid that is not the new owner's ends resume-unobserved, released, nothing relaunched",
			elsewhere.result.ok &&
				(elsewhere.result.observation as ReceiverObservationReceipt).kind === "resume-unobserved" &&
				elsewhere.h.launches === 1 &&
				elsewhere.h.trace.includes("releaseLock"),
		);
		ok(
			"rendered: hc header, the core and terminal as VIEW coordinates, the absolute runtime, the joined pid; no tmux or herdr word",
			text.startsWith("[entwurf resume call ↻ hc]\n") &&
				text.includes("  backend:  claude-code\n") &&
				text.includes("  runtime:  /home/op/.local/bin/claude --resume (requested start cwd ") &&
				text.includes(
					"  terminal: t15 on hc core oracle (96a4987dcca010b410faac93b2d0607c), named entwurf-resume-0123456789abcdef",
				) &&
				text.includes("hc VIEW coordinates, not an address") &&
				text.includes(`  process:  pid ${HERDR_CHILD} (the core's report for that terminal; a join, not an address)`) &&
				text.includes("LAUNCH receipt: the hc core created that terminal") &&
				text.includes("OBSERVATION receipt: receiver-armed") &&
				text.includes("This call submitted no prompt") &&
				!/tmux|herdr created|window:|tab:|beside|focus/.test(text),
		);
	});

	it("[QK:V2RESUME-CC-HC-PID-UNREPORTED] when the core reported no pid for the terminal it created there is nothing to join: the observation is pane-process-unread at once — no receiver wait, no retry — and the receipt says the terminal exists and nothing was closed (#178)", async () => {
		const h = harness({
			livenessSequence: ["dead"],
			receiverSequence: [marker("dead"), herdrReattached],
			resolveIdentity: records(CC)(),
			launchResult: hcClaude(null),
		});
		const result = await visibleResume(GID, h.deps);
		const text = renderVisibleResume(result).text;
		ok(
			"pane-process-unread, zero wait, one receiver read (the dormancy proof), no sleep, lock released",
			result.ok &&
				(result.observation as ReceiverObservationReceipt).kind === "pane-process-unread" &&
				(result.observation as { waitedMs: number }).waitedMs === 0 &&
				h.trace.filter((t) => t.startsWith("inspectReceiver")).length === 1 &&
				!h.trace.some((t) => t.startsWith("sleep")) &&
				h.trace.includes("releaseLock"),
		);
		ok(
			"rendered: the cause, the terminal that exists, nothing closed",
			text.includes("  process:  not reported by the core\n") &&
				text.includes(
					"OBSERVATION receipt: pane-process-unread — the core reported no pid for the terminal it created",
				) &&
				text.includes("The terminal exists on that core") &&
				text.includes("nothing was closed"),
		);
	});

	it("[QK:V2RESUME-CC-HERDR-RENDER] the herdr Claude Code receipt says herdr made a NEW tab with ONE layout.apply, that herdr resolved claude, and which pid it joined — herdr's view coordinates and no tmux window, pane id or runtime path", async () => {
		const h = harness({
			livenessSequence: ["dead"],
			receiverSequence: [marker("dead"), herdrReattached],
			resolveIdentity: records(CC)(),
			launchResult: herdrClaude({ pid: String(HERDR_CHILD) }),
		});
		const text = renderVisibleResume(await visibleResume(GID, h.deps), { actor: "20261014T212756-68bd94" }).text;
		ok(
			"the herdr Claude Code receipt",
			text.startsWith("[entwurf resume call ↻ herdr]\n") &&
				text.includes("  backend:  claude-code\n") &&
				text.includes("herdr resolved the executable, we did not") &&
				text.includes("w7:t9 in workspace w7 — a NEW tab from ONE layout.apply") &&
				text.includes(
					`  child:    pid ${HERDR_CHILD} (herdr's process report for that pane; a join, not an address)`,
				) &&
				text.includes("LAUNCH receipt: herdr created that tab and was asked to start claude --resume") &&
				text.includes(`the direct child of the pane this call opened (pid ${HERDR_CHILD})`) &&
				/submitted no prompt/.test(text) &&
				!text.includes("window:") &&
				!text.includes("%9"),
		);
	});
});

describe("the receiver marker read, on real files", () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v2resume-receiver-"));
	const NATIVE = "0b5e2a4c-1f3d-4e8a-9c7b-2d6f8e1a3c5d";
	const write = (gid: string, body: unknown): string => {
		const file = path.join(dir, `${gid}.json`);
		fs.writeFileSync(file, typeof body === "string" ? body : JSON.stringify(body));
		return file;
	};
	const body = (gid: string, ownerStartKey: string) => ({
		gardenId: gid,
		backend: "claude-code",
		nativeSessionId: NATIVE,
		ownerPid: process.pid,
		ownerStartKey,
		ownerKind: "claude-code-cli",
		armProvenance: "session-start",
		updatedAt: "2026-10-21T00:00:00.000Z",
	});

	it("[QK:V2RESUME-CC-MARKER-READ-RAW] the marker is read raw and judged by the shared owner rule: absent, a symlink (never followed), garbage, a live owner and a reused pid are each told apart", () => {
		try {
			const live = "20261021T000001-aaaaaa";
			const reused = "20261021T000002-bbbbbb";
			const garbage = "20261021T000003-cccccc";
			const linked = "20261021T000004-dddddd";
			write(live, body(live, processStartKey(process.pid)));
			write(reused, body(reused, "linux:1"));
			write(garbage, "{not json");
			fs.symlinkSync(
				write("20261021T000005-eeeeee", body(linked, processStartKey(process.pid))),
				path.join(dir, `${linked}.json`),
			);
			const at = (gid: string) => inspectReceiverMarker(gid, dir);
			const liveSeen = at(live);
			const reusedSeen = at(reused);
			ok(
				"absent / symlink / garbage / live / reused-pid",
				at("20261021T000009-ffffff").kind === "absent" &&
					at(linked).kind === "corrupt" &&
					at(garbage).kind === "corrupt" &&
					liveSeen.kind === "marker" &&
					liveSeen.owner === "live" &&
					reusedSeen.kind === "marker" &&
					reusedSeen.owner === "dead",
			);
		} finally {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("the receiver marker binding, on real files", () => {
	it("[QK:V2RESUME-CC-MARKER-BINDING-READ] the fd reader carries the marker's binding: a valid copy reads back, an absent key reads as null, a malformed one and a non-regular entry are corrupt", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v2resume-binding-"));
		try {
			const base = {
				backend: "claude-code",
				nativeSessionId: "0b5e2a4c-1f3d-4e8a-9c7b-2d6f8e1a3c5d",
				ownerPid: process.pid,
				ownerStartKey: processStartKey(process.pid),
				ownerKind: "claude-code-cli",
				armProvenance: "session-start",
				updatedAt: "2026-10-21T00:00:00.000Z",
			};
			const bound = "20261021T000011-aaaaaa";
			const legacy = "20261021T000012-bbbbbb";
			const malformed = "20261021T000013-cccccc";
			const directory = "20261021T000014-dddddd";
			const put = (gid: string, extra: Record<string, unknown>) =>
				fs.writeFileSync(path.join(dir, `${gid}.json`), JSON.stringify({ gardenId: gid, ...base, ...extra }));
			put(bound, { attachIncarnation: "e".repeat(32) });
			put(legacy, {});
			put(malformed, { attachIncarnation: "not-hex" });
			fs.mkdirSync(path.join(dir, `${directory}.json`));
			const b = inspectReceiverMarker(bound, dir);
			const l = inspectReceiverMarker(legacy, dir);
			ok(
				"bound / legacy-null / malformed / directory",
				b.kind === "marker" &&
					b.marker.attachIncarnation === "e".repeat(32) &&
					l.kind === "marker" &&
					l.marker.attachIncarnation === null &&
					inspectReceiverMarker(malformed, dir).kind === "corrupt" &&
					inspectReceiverMarker(directory, dir).kind === "corrupt",
			);
		} finally {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	});
});

// ══ PI-DURABLE (#157 B3) ════════════════════════════════════════════════════════
// Dormancy is THIS process's reservation of D, taken by the fence lib inside its own record-arm then
// S_D holds while this module's per-target lock stays the outer scope. From the reservation on, the
// launch outcome alone decides what happens to it: withdrawn only when nothing was created, kept
// otherwise. The observation is one bounded read of the D claim, and `adopted` is an adoption write.
describe("a pi-durable citizen (#157 B3)", () => {
	const PD_IDENTITY: PiDurableLaunchIdentity = {
		backend: "pi-durable",
		nativeSessionId: "1730000000000-0b5e2a4c-1f3d-4e8a-9c7b-2d6f8e1a3c5d",
		cwd: "/home/op/pd-project",
	};
	const G_R = "a".repeat(32);
	// A raw profile with a trailing `/` and an inner `..`: the launch must carry it byte for byte.
	const RAW_PROFILE = "/home/op/profiles/../profiles/pd/";
	const RESERVATION: PiDurableReservation = {
		gardenId: GID,
		metaRoot: "/home/op/meta",
		resource: "/home/op/.pi/agent/experimental/durable-sessions/0123456789abcdef01234567/N",
		generation: G_R,
		profile: RAW_PROFILE,
		cwd: "/home/op/pd-project",
		owner: { pid: 4242, startKey: "linux:1", hostname: "h" },
	};
	const ADOPTED: PiDurableReservationObservation = { class: "adopted" };
	const NOT_YET: PiDurableReservationObservation = { class: "not-yet-adopted" };
	const pd = (opts: Partial<Parameters<typeof harness>[0]> = {}) =>
		harness({
			livenessSequence: ["dead"],
			resolveIdentity: () => PD_IDENTITY,
			reserve: async () => RESERVATION,
			withdraw: async () => {},
			observeSequence: [ADOPTED],
			...opts,
		});
	const failure = (outcome: "none" | "unknown" | "closed" | "orphan-unreclaimed"): VisibleResumeLaunchOutcome => ({
		ok: false,
		reason: "herdr-layout-transport-failed",
		hint: "HINT",
		failure: {
			rail: "herdr-layout",
			recovery:
				outcome === "closed"
					? { outcome, paneId: "w7:p7", terminalId: "term_x" }
					: outcome === "orphan-unreclaimed"
						? { outcome, paneId: "w7:p7", reason: "terminal-id-mismatch" }
						: { outcome },
		},
	});
	const layoutHandle = (cwd: string): VisibleResumeLaunchOutcome => ({
		ok: true,
		handle: {
			rail: "herdr-layout",
			runtime: "/opt/entwurf/run.sh",
			cwd,
			herdrWorkspaceId: "w7",
			herdrTabId: "w7:t1",
			herdrPaneId: "w7:p7",
		},
	});

	it("pi-durable: the reservation is taken under the per-target lock, after the record names a pi-durable citizen and before the one launch; no control socket or receiver marker is asked, and the lock is released after the observation", async () => {
		const h = pd();
		const result = await visibleResume(GID, h.deps);
		const order = h.trace.filter((t) => !t.startsWith("launch:") && !t.startsWith("sleep"));
		ok(
			"lock → identity → reserve → launch → observe → release, and nothing else",
			result.ok &&
				JSON.stringify(order) ===
					JSON.stringify([
						`acquireLock:${GID}`,
						`resolveIdentity:${GID}`,
						`reservePiDurable:${GID}`,
						"launch-backend:pi-durable",
						"observePiDurable:adopted",
						"releaseLock",
					]),
		);
	});

	it("[QK:V2RESUME-PD-ADOPT-LAUNCH] the launch is the managed verb with the closed adopt context, the reservation's cwd, and EXACTLY the five-name projection of its raw profile and meta root", async () => {
		const h = pd();
		await visibleResume(GID, h.deps);
		const input = h.inputs[0];
		const context = input?.backend === "pi-durable" ? JSON.parse(input.runtimeArgs[2] ?? "null") : null;
		ok(
			"pi-durable, the reservation's cwd, `pi-durable --entwurf-adopt <json>` and nothing after it",
			h.inputs.length === 1 &&
				input?.backend === "pi-durable" &&
				input.cwd === RESERVATION.cwd &&
				input.runtimeArgs.length === 3 &&
				input.runtimeArgs[0] === "pi-durable" &&
				input.runtimeArgs[1] === "--entwurf-adopt",
		);
		ok(
			"the context is exactly {v:1, gardenId, metaRoot, sourceGeneration} — no session, cwd, profile, model, prompt or callback",
			JSON.stringify(Object.keys(context ?? {}).sort()) ===
				JSON.stringify(["gardenId", "metaRoot", "sourceGeneration", "v"]) &&
				context.v === 1 &&
				context.gardenId === GID &&
				context.metaRoot === RESERVATION.metaRoot &&
				context.sourceGeneration === G_R,
		);
		ok(
			"the projection is the five names, the raw profile byte for byte, and the meta root's standard children",
			input?.backend === "pi-durable" &&
				JSON.stringify(input.piDurableAdoptEnv) ===
					JSON.stringify({
						PI_CODING_AGENT_DIR: RAW_PROFILE,
						ENTWURF_META_SESSIONS_DIR: "/home/op/meta/meta-sessions",
						ENTWURF_META_MAILBOX_DIR: "/home/op/meta/meta-mailbox",
						ENTWURF_META_SENDERS_DIR: "/home/op/meta/meta-senders",
						ENTWURF_META_RECEIVERS_DIR: "/home/op/meta/meta-receivers",
					}) &&
				JSON.stringify(buildPiDurableAdoptLaunch(RESERVATION)) === JSON.stringify(input),
		);
	});

	it("[QK:V2RESUME-PD-WITHDRAW-NONE-CREATED] a launch that created nothing withdraws THIS reservation exactly once — the seam's refusal, and a failure whose recovery is none — and says so", async () => {
		const withdrawn: string[] = [];
		const refused = pd({
			launchOk: false,
			withdraw: async (r) => {
				withdrawn.push(r.generation);
			},
		});
		const r1 = await visibleResume(GID, refused.deps);
		const none = pd({
			launchResult: () => failure("none"),
			withdraw: async (r) => {
				withdrawn.push(r.generation);
			},
		});
		const r2 = await visibleResume(GID, none.deps);
		ok(
			"two withdrawals of g_r, a launch-refused and a launch-failed, each naming the withdrawal, no observation, lock released",
			JSON.stringify(withdrawn) === JSON.stringify([G_R, G_R]) &&
				!r1.ok &&
				r1.reason === "launch-refused" &&
				/was withdrawn/.test(r1.detail) &&
				!r2.ok &&
				r2.reason === "launch-failed" &&
				/was withdrawn/.test(r2.detail) &&
				![...refused.trace, ...none.trace].some((t) => t.startsWith("observePiDurable")) &&
				refused.trace.at(-1) === "releaseLock" &&
				none.trace.at(-1) === "releaseLock",
		);
		ok("the refusal still renders as nothing opened", /No window was opened/.test(renderVisibleResume(r1).text));
	});

	it("[QK:V2RESUME-PD-KEEP-POSSIBLY-CREATED] a failure whose recovery is unknown, closed or orphan-unreclaimed KEEPS the reservation — something may exist that can still adopt it — and says who holds it", async () => {
		for (const outcome of ["unknown", "closed", "orphan-unreclaimed"] as const) {
			const h = pd({ launchResult: () => failure(outcome) });
			const result = await visibleResume(GID, h.deps);
			ok(
				`${outcome}: launch-failed, no withdrawal, the detail says KEPT and names this process`,
				!result.ok &&
					result.reason === "launch-failed" &&
					/was KEPT/.test(result.detail) &&
					result.detail.includes(`pid ${RESERVATION.owner.pid}`) &&
					!h.trace.some((t) => t.startsWith("withdrawPiDurable")) &&
					h.trace.at(-1) === "releaseLock",
			);
		}
	});

	it("[QK:V2RESUME-PD-THROW-KEEPS] a launcher that throws is unknown whatever its position: the reservation is kept, the error says so, and the lock is released", async () => {
		const h = pd({
			launchResult: () => {
				throw new Error("tmux new-window: server exited");
			},
		});
		let thrown: unknown = null;
		try {
			await visibleResume(GID, h.deps);
		} catch (err) {
			thrown = err;
		}
		ok(
			"the throw carries its cause and KEPT, nothing was withdrawn or observed, the lock released",
			thrown instanceof Error &&
				/server exited/.test(thrown.message) &&
				/was KEPT/.test(thrown.message) &&
				!h.trace.some((t) => t.startsWith("withdrawPiDurable") || t.startsWith("observePiDurable")) &&
				h.trace.at(-1) === "releaseLock",
		);
	});

	it("[QK:V2RESUME-PD-WITHDRAW-FAILURE-REPORTED] a withdrawal that fails is reported with the refusal it followed and is never retried", async () => {
		let calls = 0;
		const h = pd({
			launchOk: false,
			withdraw: async () => {
				calls++;
				throw new Error("tx-held: S_D busy");
			},
		});
		const result = await visibleResume(GID, h.deps);
		ok(
			"one attempt, launch-refused, the detail names the failure and claims no state the failure did not record",
			calls === 1 &&
				!result.ok &&
				result.reason === "launch-refused" &&
				/FAILED \(tx-held: S_D busy\)/.test(result.detail) &&
				/what its claim holds now is not established here/.test(result.detail) &&
				!/until it ends/.test(result.detail),
		);
	});

	it("[QK:V2RESUME-PD-WITHDRAW-PARTIAL-STATE] a failed withdrawal says only what its failure records: a write this call made and the transaction file left (which this process ending does not clear), a left file with no write recorded, or — for any other failure — no state at all beyond the conditional hold", async () => {
		const withdrawThrowing = async (err: unknown) => {
			const h = pd({
				launchOk: false,
				withdraw: async () => {
					throw err;
				},
			});
			const result = await visibleResume(GID, h.deps);
			return !result.ok && result.reason === "launch-refused" ? result.detail : "";
		};
		const residue =
			"if that transaction file remains, this process ending does not remove it, and it fails closed until an operator removes it";
		const written = await withdrawThrowing(
			new PiDurableOwnerFenceError("tx-release-failed", "the tx could not be unlinked", {
				written: { resource: RESERVATION.resource, state: "closed", generation: "d".repeat(32), ownerPid: 77 },
			}),
		);
		const unwritten = await withdrawThrowing(
			new PiDurableOwnerFenceError("tx-release-failed", "the tx could not be unlinked; the step had already failed"),
		);
		const generic = await withdrawThrowing(new Error("EIO: the disk went away"));
		ok(
			"written: the write this call made, at its generation, then the release's own words and the residue",
			written.includes(`this call wrote the withdrawal of ${GID}'s reservation`) &&
				written.includes(`the donor's closed row at generation ${"d".repeat(32)}`) &&
				written.includes("tx-release-failed: the tx could not be unlinked") &&
				written.includes(residue) &&
				!written.includes("FAILED"),
		);
		ok(
			"left file, no write recorded: not presented as a write, and the residue named",
			unwritten.includes("FAILED at its transaction release") &&
				unwritten.includes("whether this call wrote anything is not recorded") &&
				unwritten.includes(residue) &&
				!unwritten.includes("this call wrote the withdrawal"),
		);
		ok(
			"any other failure: no write, no residue, no certainty — only the conditional hold by this process",
			generic.includes("FAILED (EIO: the disk went away)") &&
				generic.includes("what its claim holds now is not established here") &&
				generic.includes(`stays reserved, unadopted, under this live process (pid ${RESERVATION.owner.pid})`) &&
				!generic.includes("transaction file") &&
				!generic.includes("this call wrote"),
		);
	});

	it("[QK:V2RESUME-PD-RESERVE-LIVE-REFUSED] a reserve refused because the holder is alive is target-live, an unprovable holder is target-indeterminate, and every other fence refusal keeps its own cause — none of them launches or withdraws", async () => {
		const refusedBy = async (reason: ConstructorParameters<typeof PiDurableOwnerFenceError>[0]) => {
			const h = pd({
				reserve: async () => {
					throw new PiDurableOwnerFenceError(reason, "D is storage-open under pid 77 on h");
				},
			});
			let thrown: unknown = null;
			let result: VisibleResumeResult | null = null;
			try {
				result = await visibleResume(GID, h.deps);
			} catch (err) {
				thrown = err;
			}
			return { h, result, thrown };
		};
		const live = await refusedBy("owner-live");
		const uncertain = await refusedBy("owner-uncertain");
		const otherHost = await refusedBy("owner-other-host");
		const unarmed = await refusedBy("reserve-unarmed");
		const all = [live, uncertain, otherHost, unarmed];
		const reasonOf = (result: VisibleResumeResult | null): string | null =>
			result !== null && !result.ok ? result.reason : null;
		ok(
			"live → target-live; uncertain / other-host → target-indeterminate; reserve-unarmed throws its own cause",
			reasonOf(live.result) === "target-live" &&
				reasonOf(uncertain.result) === "target-indeterminate" &&
				reasonOf(otherHost.result) === "target-indeterminate" &&
				unarmed.thrown instanceof PiDurableOwnerFenceError &&
				unarmed.thrown.reason === "reserve-unarmed",
		);
		ok(
			"no launch, no withdrawal, every lock released",
			all.every(
				({ h }) =>
					h.launches === 0 &&
					!h.trace.some((t) => t.startsWith("withdrawPiDurable")) &&
					h.trace.at(-1) === "releaseLock",
			),
		);
	});

	it("[QK:V2RESUME-PD-RESERVED-HOLDER-NOT-ADDRESS] a live holder is not an address: a reservation's live parent is named as a reservation that refuses a resume while that process lives and that entwurf_v2 does not reach, and any other live holder gets only a conditional pointer — neither answer tells the caller to send", async () => {
		const liveHolder = async (holderState?: "reserved" | "storage-open") => {
			const h = pd({
				reserve: async () => {
					throw new PiDurableOwnerFenceError("owner-live", "D is held under pid 77 on h: live", { holderState });
				},
			});
			const result = await visibleResume(GID, h.deps);
			return { h, result };
		};
		const reserved = await liveHolder("reserved");
		const running = await liveHolder("storage-open");
		const unnamed = await liveHolder(undefined);
		const detailOf = (result: VisibleResumeResult): string => (!result.ok ? result.detail : "");
		ok(
			"every live holder stays target-live, opens nothing, withdraws nothing and releases the lock",
			[reserved, running, unnamed].every(
				({ h, result }) =>
					!result.ok &&
					result.reason === "target-live" &&
					h.launches === 0 &&
					!h.trace.some((t) => t.startsWith("withdrawPiDurable")) &&
					h.trace.at(-1) === "releaseLock",
			),
		);
		const r = detailOf(reserved.result);
		ok(
			"a reservation's parent: reserved for a child to adopt, refused while that process lives (no release claimed), and not reachable by entwurf_v2",
			r.includes(
				"is reserved for a child to adopt by a live process (owner-live: D is held under pid 77 on h: live)",
			) &&
				r.includes(`while that reservation stays unadopted under that live process a resume of ${GID} refuses on it`) &&
				r.includes("nothing clears it automatically, a child that adopts it becomes its holder") &&
				!r.includes("clears when") &&
				r.includes("entwurf_v2 does not reach a reservation"),
		);
		ok(
			"any other live holder: held by a live process, and only a conditional pointer at the rail",
			[running, unnamed].every(({ result }) => {
				const d = detailOf(result);
				return (
					d.includes("is held by a live process") &&
					d.includes(
						"if that process is the running citizen, entwurf_v2 reaches it only through the rail its own dispatch decides",
					) &&
					!d.includes("entwurf_peers") &&
					!d.includes("reserved for a child")
				);
			}),
		);
		ok(
			"no answer tells the caller to send",
			[reserved, running, unnamed].every(({ result }) => !/send to it/.test(detailOf(result))),
		);
	});

	it("[QK:V2RESUME-PD-RESERVE-WRITTEN-THEN-FAILED] a reserve whose lock release failed after its write is not an eligibility refusal: the error names the reservation it wrote, keeps the release's own words, says nothing launched or withdrew it and that a resume refuses while its holder lives — a release failure that names no write passes through as it was", async () => {
		const reserveThrowing = async (err: PiDurableOwnerFenceError) => {
			const h = pd({
				reserve: async () => {
					throw err;
				},
			});
			let thrown: unknown = null;
			try {
				await visibleResume(GID, h.deps);
			} catch (caught) {
				thrown = caught;
			}
			return { h, thrown };
		};
		const written = {
			resource: RESERVATION.resource,
			state: "reserved" as const,
			generation: "e".repeat(32),
			ownerPid: 4242,
		};
		const tx = await reserveThrowing(
			new PiDurableOwnerFenceError("tx-release-failed", "the tx could not be unlinked", { written }),
		);
		const arm = await reserveThrowing(
			new PiDurableOwnerFenceError("record-arm-release-failed", "the record-arm lock answered not-owned", { written }),
		);
		const bare = new PiDurableOwnerFenceError("tx-release-failed", "the tx could not be unlinked");
		const unnamed = await reserveThrowing(bare);
		const messageOf = (thrown: unknown): string => (thrown instanceof Error ? thrown.message : "");
		ok(
			"named: the reservation it wrote, the release's own words, nothing launched or withdrawn, refused while its holder lives",
			[tx, arm].every(({ thrown }) => {
				const m = messageOf(thrown);
				return (
					!(thrown instanceof PiDurableOwnerFenceError) &&
					m.includes(
						`the reserve of ${GID} WROTE its reservation of ${RESERVATION.resource} at generation ${"e".repeat(32)} for pid 4242`,
					) &&
					m.includes("Nothing was launched and nothing withdrew that reservation") &&
					m.includes(`while it stays unadopted under live pid 4242, a resume of ${GID} refuses`)
				);
			}) &&
				messageOf(tx.thrown).includes("(tx-release-failed: the tx could not be unlinked)") &&
				messageOf(arm.thrown).includes("(record-arm-release-failed: the record-arm lock answered not-owned)"),
		);
		ok(
			"only the S_D residue is said to outlive that process; the record-arm answer is left to its own words",
			messageOf(tx.thrown).includes(
				"if the transaction file that release named remains, that process ending does not remove it",
			) && !messageOf(arm.thrown).includes("transaction file"),
		);
		ok("a release failure that names no write is rethrown as it was", unnamed.thrown === bare);
		ok(
			"no launch, no withdrawal, every lock released",
			[tx, arm, unnamed].every(
				({ h }) =>
					h.launches === 0 &&
					!h.trace.some((t) => t.startsWith("withdrawPiDurable")) &&
					h.trace.at(-1) === "releaseLock",
			),
		);
	});

	it("[QK:V2RESUME-PD-OBSERVE-BOUNDED-WAIT] the observation waits: an adoption written after two reads is reported as adopted, and a reservation never adopted ends at the fixed deadline as not-yet-adopted — kept, not withdrawn, nothing retried", async () => {
		const later = pd({ observeSequence: [NOT_YET, NOT_YET, ADOPTED] });
		const r1 = await visibleResume(GID, later.deps);
		const never = pd({ observeSequence: [NOT_YET] });
		const r2 = await visibleResume(GID, never.deps);
		ok(
			"adopted after two intervals",
			r1.ok &&
				r1.observation.kind === "adopted" &&
				later.trace.filter((t) => t === `sleep:${RESUME_OBSERVE_INTERVAL_MS}`).length === 2,
		);
		ok(
			"not-yet-adopted at the deadline, one launch, no withdrawal, lock released",
			r2.ok &&
				r2.observation.kind === "not-yet-adopted" &&
				r2.observation.waitedMs >= RESUME_OBSERVE_TIMEOUT_MS &&
				never.launches === 1 &&
				!never.trace.some((t) => t.startsWith("withdrawPiDurable")) &&
				never.trace.at(-1) === "releaseLock",
		);
	});

	it("[QK:V2RESUME-PD-OBSERVE-CLASSES] a lost claim, an unreadable one and a read that throws each stop the wait at once by their own name — an unreadable claim is never read as lost, and the launch receipt survives", async () => {
		const lost = await observePiDurableAdoption(RESERVATION, pd({ observeSequence: [{ class: "lost" }] }).deps);
		const unreadable = await observePiDurableAdoption(
			RESERVATION,
			pd({ observeSequence: [{ class: "unobserved", reason: "claim-unreadable", detail: "bad schema" }] }).deps,
		);
		const threw = await observePiDurableAdoption(RESERVATION, pd({ observeSequence: [new Error("EACCES")] }).deps);
		ok(
			"reservation-lost / unobserved(claim-unreadable) / unobserved(observe-threw), each at 0ms",
			lost.kind === "reservation-lost" &&
				lost.waitedMs === 0 &&
				unreadable.kind === "unobserved" &&
				unreadable.reason === "claim-unreadable" &&
				unreadable.waitedMs === 0 &&
				threw.kind === "unobserved" &&
				threw.reason === "observe-threw" &&
				/EACCES/.test(threw.detail),
		);
	});

	it("pi-durable: a pi-durable launch handed a herdr agent-start or Claude Code layout handle, or a pi launch handed either layout handle, fails loud as wiring: no observation, the reservation kept, the lock released", async () => {
		const pdAgent = pd({
			launchResult: (cwd) => ({
				ok: true,
				handle: {
					rail: "herdr",
					requestedKind: "pi",
					cwd,
					herdrAgentName: "entwurf-resume-0",
					herdrWorkspaceId: "w7",
					herdrTabId: "w7:t1",
					herdrPaneId: "w7:p7",
					herdrTerminalId: "term_x",
				},
			}),
		});
		const piLayout = harness({ livenessSequence: ["dead"], launchResult: layoutHandle });
		// #157 stage 4: the Claude Code layout handle carries a pane child pid neither other resume joins.
		const claudeLayout = (cwd: string): VisibleResumeLaunchOutcome => ({
			ok: true,
			handle: {
				rail: "herdr-layout-claude",
				runtime: "claude",
				cwd,
				herdrWorkspaceId: "w7",
				herdrTabId: "w7:t9",
				herdrPaneId: "w7:p9",
				paneChild: { pid: "4242" },
			},
		});
		const pdClaude = pd({ launchResult: claudeLayout });
		const piClaude = harness({ livenessSequence: ["dead"], launchResult: claudeLayout });
		const thrownOf = async (h: Harness) => {
			try {
				await visibleResume(GID, h.deps);
				return null;
			} catch (err) {
				return err;
			}
		};
		const a = await thrownOf(pdAgent);
		const b = await thrownOf(piLayout);
		const c = await thrownOf(pdClaude);
		const d = await thrownOf(piClaude);
		ok(
			"both throw by name, nothing observed, nothing withdrawn, both locks released",
			a instanceof Error &&
				/herdr agent-start handle/.test(a.message) &&
				/was KEPT/.test(a.message) &&
				b instanceof Error &&
				/herdr-layout handle/.test(b.message) &&
				!pdAgent.trace.some((t) => t.startsWith("observePiDurable") || t.startsWith("withdrawPiDurable")) &&
				piLayout.trace.filter((t) => t === "inspectSocket").length === 1 &&
				pdAgent.trace.at(-1) === "releaseLock" &&
				piLayout.trace.at(-1) === "releaseLock",
		);
		ok(
			"the Claude Code layout handle is refused the same way on both: named, the reservation kept, nothing observed, locks released",
			c instanceof Error &&
				/herdr-layout-claude handle/.test(c.message) &&
				/was KEPT/.test(c.message) &&
				d instanceof Error &&
				/herdr-layout-claude handle/.test(d.message) &&
				!pdClaude.trace.some((t) => t.startsWith("observePiDurable") || t.startsWith("withdrawPiDurable")) &&
				pdClaude.trace.at(-1) === "releaseLock" &&
				piClaude.trace.at(-1) === "releaseLock",
		);
	});

	it("[QK:V2RESUME-PD-RENDER] the receipt keeps the reservation, the LAUNCH and the OBSERVATION apart, and says an adoption is not readiness — on tmux and on herdr's layout tab", async () => {
		const tmux = await visibleResume(GID, pd().deps);
		const herdr = await visibleResume(GID, pd({ launchResult: layoutHandle }).deps);
		const waiting = await visibleResume(GID, pd({ observeSequence: [NOT_YET] }).deps);
		const t = renderVisibleResume(tmux, { actor: "20261102T000000-abcdef" });
		const hd = renderVisibleResume(herdr);
		const w = renderVisibleResume(waiting);
		ok(
			"tmux: backend, reservation, window, both receipts, adoption is not readiness, no prompt",
			!t.isError &&
				t.text.startsWith("[entwurf resume call ↻]\n") &&
				t.text.includes("  backend:  pi-durable\n") &&
				t.text.includes(`at generation ${G_R}`) &&
				t.text.includes("  window:   @9") &&
				t.text.includes("LAUNCH receipt: tmux created that window") &&
				t.text.includes("OBSERVATION receipt: adopted") &&
				t.text.includes("That is not readiness") &&
				t.text.includes("This call submitted no prompt") &&
				t.text.includes("attribution, not authority") &&
				!t.text.includes("No window was opened"),
		);
		ok(
			"herdr: the layout tab and pane as views, no agent name or terminal",
			!hd.isError &&
				hd.text.startsWith("[entwurf resume call ↻ herdr]\n") &&
				hd.text.includes("  tab:      w7:t1 in workspace w7") &&
				hd.text.includes("LAUNCH receipt: herdr created that tab") &&
				!hd.text.includes("agent:") &&
				!hd.text.includes("terminal"),
		);
		ok(
			"not-yet-adopted names who holds the reservation and that nothing was withdrawn",
			w.text.includes("OBSERVATION receipt: not-yet-adopted") &&
				w.text.includes(`pid ${RESERVATION.owner.pid}`) &&
				w.text.includes("Nothing was retried, withdrawn or killed"),
		);
	});

	it("[QK:V2RESUME-PD-LAUNCH-FAILED-STEP] a pi-durable layout.apply failure names that step, never a tab create, says a request that made nothing may never have been written, and points entwurf_peers at its rail rather than a control socket", async () => {
		const none = renderVisibleResume(await visibleResume(GID, pd({ launchResult: () => failure("none") }).deps));
		const unknown = renderVisibleResume(await visibleResume(GID, pd({ launchResult: () => failure("unknown") }).deps));
		ok(
			"none → the layout.apply step, nothing to look at; unknown → UNKNOWN, a tab MAY exist; neither names a tab create step or a control socket",
			none.isError &&
				none.text.startsWith(
					"entwurf_resume_call failed at the herdr layout.apply step: herdr-layout-transport-failed",
				) &&
				none.text.includes("the layout request was never written") &&
				unknown.isError &&
				unknown.text.startsWith("entwurf_resume_call failed at the herdr layout.apply step with an UNKNOWN outcome") &&
				unknown.text.includes("a tab MAY exist") &&
				[none, unknown].every((r) => r.text.includes("entwurf_peers shows whether its rail answers")) &&
				![none, unknown].some((r) => /tab create step|control socket/.test(r.text)),
		);
	});

	const hcHandle = (cwd: string): VisibleResumeLaunchOutcome => ({
		ok: true,
		handle: {
			rail: "hc",
			core: { id: "96a4987dcca010b410faac93b2d0607c", name: "oracle" },
			terminal: "t16",
			name: "entwurf-resume-fedcba9876543210",
			pid: "5151",
			runtimePath: "/opt/entwurf/run.sh",
			cwd,
		},
	});
	const hcFailure = (
		recovery: { outcome: "none" } | { outcome: "unknown" } | { outcome: "left-open"; terminal: string },
	): VisibleResumeLaunchOutcome => ({
		ok: false,
		reason: recovery.outcome === "left-open" ? "hc-run-echo-drift" : "hc-run-failed",
		hint: "HINT",
		failure: { rail: "hc", vendorCode: "spawn_failed", recovery, core: { id: "c0de", name: "oracle" } },
	});

	it("[QK:V2RESUME-HC-APP-LAYER] what the caller's Herdr App was seen to do closes the receipt of all three backends as its own layer: launch and observation read as they did without it, and an unplaced sibling is no error (#188)", async () => {
		const layer = "Herdr App (connected for this core):\n  placed:   unbound";
		const withApp = (cwd: string): VisibleResumeLaunchOutcome => {
			const o = hcHandle(cwd);
			if (!o.ok) throw new Error("unreachable");
			return { ok: true, handle: { ...o.handle, app: layer } as typeof o.handle };
		};
		for (const make of [
			(launchResult: typeof hcHandle) => harness({ livenessSequence: ["dead", "alive"], launchResult }),
			(launchResult: typeof hcHandle) => pd({ launchResult }),
		]) {
			const plain = renderVisibleResume(await visibleResume(GID, make(hcHandle).deps));
			const seen = renderVisibleResume(await visibleResume(GID, make(withApp).deps));
			expect(plain.text).toContain("t16 on hc core oracle");
			expect(seen).toEqual({ text: `${plain.text}\n\n${layer}`, isError: false });
		}
		const cc = await visibleResume(GID, harness({ livenessSequence: ["dead", "alive"], launchResult: withApp }).deps);
		if (!cc.ok || cc.launch.backend !== "pi") throw new Error("unreachable");
		const asClaude = {
			ok: true,
			launch: { backend: "claude-code", targetGardenId: GID, nativeSessionId: "n", handle: cc.launch.handle },
			observation: { kind: "resume-unobserved", waitedMs: 1 },
		} as unknown as typeof cc;
		expect(renderVisibleResume(asClaude).text.endsWith(`\n\n${layer}`)).toBe(true);
	});
	it("[QK:V2RESUME-PD-HC-LAUNCH] an hc handle is a pi-durable launch like tmux's: observed once through the reservation's D claim, and rendered as an hc terminal with the reservation, the adopt launch and no tmux or herdr coordinate (#178)", async () => {
		const h = pd({ launchResult: hcHandle });
		const result = await visibleResume(GID, h.deps);
		const text = renderVisibleResume(result, { actor: null }).text;
		ok(
			"launched once, adopted, nothing withdrawn, lock released",
			result.ok &&
				(result.observation as { kind: string }).kind === "adopted" &&
				h.launches === 1 &&
				!h.trace.some((t) => t.startsWith("withdrawPiDurable")) &&
				h.trace.includes("releaseLock"),
		);
		ok(
			"rendered: hc header, reservation, managed adopt runtime, core/terminal view, adopted is not readiness",
			text.startsWith("[entwurf resume call ↻ hc]\n") &&
				text.includes("  backend:  pi-durable\n") &&
				text.includes(`  reserved: ${RESERVATION.resource} at generation ${G_R}`) &&
				text.includes(
					"  runtime:  /opt/entwurf/run.sh pi-durable --entwurf-adopt (requested start cwd /home/op/pd-project)\n",
				) &&
				text.includes(
					"  terminal: t16 on hc core oracle (96a4987dcca010b410faac93b2d0607c), named entwurf-resume-fedcba9876543210",
				) &&
				text.includes(
					"LAUNCH receipt: the hc core created that terminal and was asked to start the managed entwurf pi-durable",
				) &&
				text.includes("OBSERVATION receipt: adopted") &&
				text.includes("That is not readiness") &&
				!/tmux created|herdr created|window:|tab:/.test(text),
		);
		const waiting = pd({ launchResult: hcHandle, observeSequence: [NOT_YET] });
		const late = renderVisibleResume(await visibleResume(GID, waiting.deps)).text;
		ok("not-yet-adopted names the terminal, not a window or tab", late.includes("The terminal is open and visible"));
	});

	it("[QK:V2RESUME-PD-HC-RESERVATION] an hc launch failure decides the reservation by its recovery alone: none withdraws it, unknown and left-open KEEP it — a terminal that may or does exist can still adopt it (#178)", async () => {
		const run = async (recovery: Parameters<typeof hcFailure>[0]) => {
			const h = pd({ launchResult: () => hcFailure(recovery) });
			const result = await visibleResume(GID, h.deps);
			return { h, result, text: renderVisibleResume(result).text };
		};
		const none = await run({ outcome: "none" });
		const unknown = await run({ outcome: "unknown" });
		const leftOpen = await run({ outcome: "left-open", terminal: "t17" });
		const withdrew = (h: Harness) => h.trace.some((t) => t.startsWith("withdrawPiDurable"));
		ok(
			"none → withdrawn; unknown and left-open → kept and said so; each is launch-failed, released, never retried",
			withdrew(none.h) &&
				!withdrew(unknown.h) &&
				!withdrew(leftOpen.h) &&
				none.text.includes("was withdrawn, since nothing was created") &&
				[unknown, leftOpen].every((r) => r.text.includes("was KEPT")) &&
				[none, unknown, leftOpen].every(
					(r) =>
						!r.result.ok &&
						r.result.reason === "launch-failed" &&
						r.h.launches === 1 &&
						r.h.trace.includes("releaseLock") &&
						!r.h.trace.some((t) => t.startsWith("observePiDurable")),
				),
		);
		ok(
			"the header claims no more than the recovery knows, and nothing says a terminal was closed",
			none.text.startsWith("entwurf_resume_call failed at the hc terminal.run step: hc-run-failed") &&
				none.text.includes("[hc: spawn_failed]") &&
				none.text.includes("recovery: none") &&
				unknown.text.startsWith("entwurf_resume_call failed at the hc terminal.run step with an UNKNOWN outcome") &&
				unknown.text.includes("a terminal MAY exist") &&
				leftOpen.text.startsWith("entwurf_resume_call failed after the hc terminal was created: hc-run-echo-drift") &&
				leftOpen.text.includes("recovery: left-open — terminal t17 exists and was NOT closed") &&
				[none, unknown, leftOpen].every(
					(r) =>
						r.text.includes("  core:     oracle (c0de)") &&
						r.text.includes("No observation was attempted") &&
						!/herdr|tab create|No window was opened/.test(r.text),
				),
		);
	});
});

describe("a pi citizen on the hc rail (#178)", () => {
	const hcPi = (cwd: string): VisibleResumeLaunchOutcome => ({
		ok: true,
		handle: {
			rail: "hc",
			core: { id: "96a4987dcca010b410faac93b2d0607c", name: "oracle" },
			terminal: "t18",
			name: "entwurf-resume-00112233445566aa",
			pid: "6161",
			runtimePath: "/home/op/.local/share/pnpm/bin/pi",
			cwd,
		},
	});

	it("[QK:V2RESUME-PI-HC-RENDER] an hc handle is a pi launch observed by the SAME same-gid control socket, and its two receipts are kept apart: the core created a terminal (a view), and the socket answered or did not — nothing is said about where an App shows it (#178)", async () => {
		const back = harness({ livenessSequence: ["dead", "alive"], launchResult: hcPi });
		const backResult = await visibleResume(GID, back.deps);
		const gone = harness({ livenessSequence: ["dead"], launchResult: hcPi });
		const goneResult = await visibleResume(GID, gone.deps);
		const text = renderVisibleResume(backResult, { actor: "20260914T174741-2e9ba9" }).text;
		const unobserved = renderVisibleResume(goneResult).text;
		ok(
			"socket-alive after one launch; the dead socket ends resume-unobserved with the terminal left",
			backResult.ok &&
				(backResult.observation as { kind: string }).kind === "socket-alive" &&
				back.launches === 1 &&
				goneResult.ok &&
				(goneResult.observation as { kind: string }).kind === "resume-unobserved" &&
				gone.trace.includes("releaseLock"),
		);
		ok(
			"rendered: hc header, transcript, absolute runtime, core/terminal view, attribution, two receipts; no placement claim",
			text.startsWith("[entwurf resume call ↻ hc]\n") &&
				text.includes(`  session:  ${IDENTITY.sessionFile}\n`) &&
				text.includes(`  runtime:  /home/op/.local/share/pnpm/bin/pi (requested start cwd ${IDENTITY.cwd})\n`) &&
				text.includes(
					"  terminal: t18 on hc core oracle (96a4987dcca010b410faac93b2d0607c), named entwurf-resume-00112233445566aa",
				) &&
				text.includes("  process:  pid 6161") &&
				text.includes("attribution, not authority") &&
				text.includes(
					"LAUNCH receipt: the hc core created that terminal and was asked to start pi on the transcript above.",
				) &&
				text.includes(`OBSERVATION receipt: the control socket for ${GID} answered`) &&
				text.includes("No turn was run by this call") &&
				unobserved.includes("OBSERVATION receipt: resume-unobserved") &&
				unobserved.includes("The terminal exists on that core") &&
				![text, unobserved].some((t) => /tmux|herdr|window:|tab:|beside|focus/.test(t)),
		);
	});
});

// ── #178 checkpoint 25: the setup note changes nothing about the launch it is printed after ──
describe("the setup note is inert", () => {
	it("[QK:SETUP-NOTE-INERT] a resume that ends unobserved hands the launch seam the same input it always did: the note's text is in no argv, cwd or env the seam received, it is written only inside a render function, and rendering leaves the result as it was", async () => {
		const h = harness({ livenessSequence: ["dead"] });
		const result = await visibleResume(GID, h.deps);
		const before = JSON.stringify(result);
		const first = renderVisibleResume(result).text;
		const second = renderVisibleResume(result).text;
		ok(
			"the receipt carries the note, twice the same, and the result object is untouched by rendering",
			result.ok &&
				(result.observation as { kind: string }).kind === "resume-unobserved" &&
				first.includes("\n  setup:    unknown — ") &&
				first === second &&
				JSON.stringify(result) === before,
		);
		ok(
			"the one launch input is the pi resume's own: its backend, the transcript header cwd and the resume argv, with no note text in any of it",
			h.launches === 1 &&
				h.inputs.length === 1 &&
				h.inputs[0]?.backend === "pi" &&
				h.inputs[0]?.cwd === IDENTITY.cwd &&
				!/setup|first-run|question|vendor settings/.test(JSON.stringify(h.inputs)),
		);
		// Where the note may be written at all: after a module's first render function, never in the code that launches.
		const outside = [
			["pi-extensions/lib/entwurf-v2-visible-resume.ts", "export function renderVisibleResume("],
			["pi-extensions/lib/mux-fresh-call.ts", "export function renderFreshCall("],
			["pi-extensions/lib/herdr-fresh-call.ts", "function renderLayoutReceipt("],
		].filter(([file, firstRenderer]) => {
			const src = read(file as string);
			const launchHalf = src.slice(0, src.indexOf(firstRenderer as string));
			return (
				!src.includes(firstRenderer as string) ||
				launchHalf.replace('import { setupNote } from "./setup-note.ts";', "").includes("setupNote")
			);
		});
		ok(
			`no module names the note before its first render function (found in: ${outside.map(([f]) => f).join(", ") || "none"})`,
			outside.length === 0,
		);
	});
});

// ── #154 C1-C: the static rejection hints come from the root file ─────────────────
describe("the visible-resume rejection hints", () => {
	it("[QK:V2RESUME-REJECT-HINTS-FROM-ROOT] each static record/liveness rejection renders exactly its root ENTWURF.json hint, and the shared ACP hint is not taken from the root file", () => {
		const reasons = Object.keys(ENTWURF_RESUME_REJECT_HINTS) as (keyof typeof ENTWURF_RESUME_REJECT_HINTS)[];
		const unwired = reasons.filter((reason) => {
			const text = renderVisibleResume({ ok: false, reason, detail: "DETAIL" }).text;
			return (
				text !==
				`entwurf_resume_call rejected: ${reason} — ${ENTWURF_RESUME_REJECT_HINTS[reason]}. DETAIL. No window was opened.`
			);
		});
		const acp = renderVisibleResume({ ok: false, reason: "acp-model-not-curated", detail: "DETAIL" }).text;
		ok(
			`all ${reasons.length} static reasons render their root hint (unwired: ${unwired.join(", ") || "none"}); acp-model-not-curated keeps the shared constant`,
			reasons.length === 12 && // #151 R-2 added target-renew-in-progress
				unwired.length === 0 &&
				!reasons.includes("acp-model-not-curated" as never) &&
				acp.includes(`— ${ACP_MODEL_NOT_CURATED_HINT}. DETAIL.`),
		);
	});
});
