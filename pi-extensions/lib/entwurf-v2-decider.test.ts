/**
 * entwurf-v2-decider — the PURE dispatch decider (0.11 Stage 0 step 5b), proven beside
 * the module it drives (#119 V3).
 *
 * MIGRATED from scripts/check-entwurf-v2-decider.ts. This one is TRANSCRIBED rather than
 * rewritten: ninety-four assertions, each keeping its exact label, because here the labels
 * ARE the contract — every one of them names a frozen invariant. `ok` is expect with that
 * label as its message, so a failure still reports the invariant by name.
 *
 * Each scenario keeps its own mkDeps inside its own test. The acquire/release counts are
 * what prove "no lock retained", so a tracker shared across tests would count a
 * neighbour's calls and the invariant would stop being checkable.
 *
 * The original header, unchanged — deterministic gate for the PURE dispatch decider
 * (0.11 Stage 0 step 5b). Drives `decideDispatch` over INJECTED fakes (no IO) and
 * proves the frozen invariants (design §5):
 *
 *   1. reject ⇒ NO plan AND NO lock retained (any acquired lock was released).
 *   2. execute ⇒ plan present ∧ receipt.transport === plan.transport ∧
 *      (in-domain ⇒ lock non-null, mailbox ⇒ lock null).
 *   3. pre-probe rejects (bad-target / target-locked / target-address-conflict)
 *      carry observedLiveness=null; every post-probe reject carries the measured
 *      `dead` (non-null), and the deny path releases the lock (nonce-owned).
 *   4. meta-mailbox plan has NO mode. (The resume-plan cell — no mode, wantsReply,
 *      expectedSocketPath/observeTimeoutMs/releaseWhen — went with the transport in
 *      the visible-first cut; there is no plan variant left to hold those fields.)
 *   5. control-socket execute lock non-null; meta-mailbox execute lock null (？7).
 *   6. the unsupported (mailbox) path acquires NO lock (？7).
 *   7. a pre-probe address conflict rejects WITHOUT probing (inspectSocket unused).
 *   8. unsupported + fire-and-forget: deliverability comes from the REQUIRED
 *      mailboxDeliverabilityFor seam (active-receiver), NOT wake-mode alone. seam
 *      deliverable=true ⇒ meta-mailbox execute; false ⇒ mailbox-undeliverable reject —
 *      a self-fetch citizen with an INACTIVE receiver is refused (SE-2 2d-3), no plan,
 *      no lock, no probe; the seam is consulted exactly once on the resolved identity.
 *   9. an invalid garden id throws BEFORE any path/lock is built (F2-P1).
 *  11. (B2) a throw AFTER the lock is acquired (inspect/probe) releases
 *      the held lock before the error propagates — no leak. A reject-path
 *      releaseLock that itself throws is RETRIED (the unlink never happened, so the
 *      lock is still ours) and the ORIGINAL error propagates — retry-pinned so a
 *      refactor cannot drop it.
 *  12. (B3) a target-locked reject carries the lock's holder evidence as a
 *      diagnostic (pid/lockPath/detail), including the corrupt null-holder case;
 *      no other reject carries one.
 *
 * No IO — the target lookup, lock, and socket inspection/probe are all
 * REQUIRED injected deps (the decider keeps NO live IO default); lock
 * acquire/release calls are tracked so "no-lock-retained" is proven, not assumed.
 */

import { describe, expect, it } from "vitest";

import {
	type DispatchDeciderDeps,
	type DispatchDecision,
	decideDispatch,
	type ExecutionPlan,
	resolveMailboxWakeModeCapability,
	type TargetResolution,
} from "./entwurf-v2-decider.ts";
import type { AcquireLockResult, LockClaim } from "./entwurf-v2-lock.ts";
import type { MetaCapability, MetaCitizenBackend, MetaIdentity } from "./meta-session.ts";
import type { NativePushProbeResult } from "./native-push/adapter.ts";
import { controlSocketPath, type TargetSocketInspection } from "./socket-discovery.ts";
import type { SocketLiveness } from "./socket-probe.ts";

// The label is the contract, so it travels as expect's message: a failure names the frozen
// invariant it broke, exactly as the hand-built gate did.
function ok(label: string, cond: boolean): void {
	expect(cond, label).toBe(true);
}

const GID = "20260612T100000-aaaaaa";
const CWD = "/home/junghan/repos/gh/entwurf";

function identity(backend: MetaCitizenBackend): MetaIdentity {
	return {
		schemaVersion: 3,
		gardenId: GID,
		backend,
		nativeSessionId: `native-${GID}`,
		cwd: CWD,
		model: null,
		transcriptPath: null,
		createdAt: "2026-06-12T01:00:00.000Z",
		recordUpdatedAt: "2026-06-12T01:00:00.000Z",
		attachIncarnation: null,
	};
}

function lockClaim(gardenId: string): LockClaim {
	return {
		gardenId,
		pid: 4242,
		hostname: "test-host",
		createdAt: "2026-06-12T01:00:00.000Z",
		nonce: "deadbeefcafef00d",
		owner: "entwurf_v2",
		lockPath: `/fake/locks/${gardenId}.lock`,
	};
}

function capability(wakeMode: "self-fetch" | "direct-inject"): MetaCapability {
	return { wakeMode, deliveryLevel: "D6", nativeIdLabel: "session" };
}

interface ScenarioOpts {
	resolution: TargetResolution;
	lock?: "ok" | "conflict";
	inspection?: TargetSocketInspection;
	probe?: SocketLiveness;
	/** SE-2 2d-3: the verdict the injected mailboxDeliverabilityFor seam returns on the
	 * unsupported path. Default false (fail-closed) — the decider trusts the seam, never
	 * wake-mode alone, so this is how a test asserts both the deliverable and inactive cells. */
	mailboxDeliverable?: boolean;
	/** 봉인 4: the native-push adapter probe result the injected nativePushProbe seam returns
	 * (only reached on a nativePushSupported backend, e.g. antigravity). */
	nativePush?: NativePushProbeResult;
}

interface Tracked {
	deps: DispatchDeciderDeps;
	acquireCalls: string[];
	releaseCalls: LockClaim[];
	inspectCalls: string[];
	mailboxCalls: MetaIdentity[];
	nativePushCalls: MetaIdentity[];
}

// Build injected deps with call tracking. A lock "conflict" returns a failed
// acquire; "ok" returns a fresh claim. If the unsupported path is exercised the
// acquireLock fake STILL records its (non-)use so the no-lock invariant is provable.
function mkDeps(opts: ScenarioOpts): Tracked {
	const acquireCalls: string[] = [];
	const releaseCalls: LockClaim[] = [];
	const inspectCalls: string[] = [];
	const mailboxCalls: MetaIdentity[] = [];
	const nativePushCalls: MetaIdentity[] = [];
	const deps: DispatchDeciderDeps = {
		resolveTarget: () => opts.resolution,
		acquireLock: (gardenId: string): AcquireLockResult => {
			acquireCalls.push(gardenId);
			if (opts.lock === "conflict") {
				return {
					ok: false,
					conflict: {
						reason: "target-locked",
						lockPath: `/fake/locks/${gardenId}.lock`,
						holder: lockClaim(gardenId),
						detail: "held by a live dispatcher",
					},
				};
			}
			return { ok: true, claim: lockClaim(gardenId) };
		},
		releaseLock: (claim: LockClaim) => {
			releaseCalls.push(claim);
		},
		inspectSocket: async (gardenId: string): Promise<TargetSocketInspection> => {
			inspectCalls.push(gardenId);
			return opts.inspection ?? { kind: "absent", socketPath: controlSocketPath(gardenId, "/fake/ctl") };
		},
		probeSocket: async (): Promise<SocketLiveness> => opts.probe ?? "dead",
		mailboxDeliverabilityFor: (identity: MetaIdentity) => {
			mailboxCalls.push(identity);
			return { deliverable: opts.mailboxDeliverable ?? false, reason: "fake-deliverability" };
		},
		nativePushProbe: (identity: MetaIdentity): NativePushProbeResult => {
			nativePushCalls.push(identity);
			return opts.nativePush ?? { status: "dead", reason: "fake: no native-push probe configured" };
		},
		mailboxDir: "/fake/mailbox",
		sessionsDir: "/fake/sessions",
	};
	return { deps, acquireCalls, releaseCalls, inspectCalls, mailboxCalls, nativePushCalls };
}

function isExecute(d: DispatchDecision): d is Extract<DispatchDecision, { kind: "execute" }> {
	return d.kind === "execute";
}
function planKeys(plan: ExecutionPlan): string[] {
	return Object.keys(plan).sort();
}

describe("decideDispatch — the frozen invariants (design §5)", () => {
	// ── 1+3: bad-target — no citizen → reject, observedLiveness null, NO lock ────
	it("1+3: bad-target — no citizen → reject, observedLiveness null, NO lock", async () => {
		const t = mkDeps({ resolution: { identity: null, preProbeAddressConflict: false } });
		const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "hi" }, t.deps);
		ok("bad-target: reject", d.kind === "reject");
		ok("bad-target: no plan field", !("plan" in d));
		ok("bad-target: observedLiveness null (pre-probe)", d.kind === "reject" && d.receipt.observedLiveness === null);
		ok("bad-target: reason", d.kind === "reject" && d.receipt.reason === "bad-target");
		ok("bad-target: no lock acquired", t.acquireCalls.length === 0);
		ok("bad-target: no diagnostic (only target-locked carries one)", d.kind === "reject" && d.diagnostic === undefined);
	});

	// ── 7: pre-probe address conflict — reject WITHOUT probing or locking ────────
	it("7: pre-probe address conflict — reject WITHOUT probing or locking", async () => {
		const t = mkDeps({ resolution: { identity: identity("claude-code"), preProbeAddressConflict: true } });
		const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "hi" }, t.deps);
		ok(
			"preprobe-conflict: reject target-address-conflict",
			d.kind === "reject" && d.receipt.reason === "target-address-conflict",
		);
		ok("preprobe-conflict: observedLiveness null", d.kind === "reject" && d.receipt.observedLiveness === null);
		ok("preprobe-conflict: NOT probed (inspectSocket unused)", t.inspectCalls.length === 0);
		ok("preprobe-conflict: no lock acquired", t.acquireCalls.length === 0);
	});

	// ── target-locked: acquire conflict → reject, null, nothing to release ───────
	it("target-locked: acquire conflict → reject, null, nothing to release", async () => {
		const t = mkDeps({ resolution: { identity: identity("pi"), preProbeAddressConflict: false }, lock: "conflict" });
		const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "hi" }, t.deps);
		ok("target-locked: reject", d.kind === "reject" && d.receipt.reason === "target-locked");
		ok("target-locked: observedLiveness null (pre-probe)", d.kind === "reject" && d.receipt.observedLiveness === null);
		ok("target-locked: lock acquire attempted", t.acquireCalls.length === 1);
		ok("target-locked: no release (acquire failed → nothing held)", t.releaseCalls.length === 0);
		ok("target-locked: not probed (lock before probe)", t.inspectCalls.length === 0);
		// B3: the holder evidence the lock produced must survive to the decision.
		ok("target-locked: diagnostic carried", d.kind === "reject" && d.diagnostic?.kind === "target-locked");
		ok(
			"target-locked: diagnostic holder pid preserved",
			d.kind === "reject" && d.diagnostic?.kind === "target-locked" && d.diagnostic.conflict.holder?.pid === 4242,
		);
		ok(
			"target-locked: diagnostic lockPath preserved",
			d.kind === "reject" &&
				d.diagnostic?.kind === "target-locked" &&
				d.diagnostic.conflict.lockPath === `/fake/locks/${GID}.lock`,
		);
	});

	// ── B3: target-locked with a corrupt (null holder) lockfile still carries the ─
	// diagnostic (lockPath + detail) — a human needs the path even when the body is
	// empty/corrupt and there is no pid to show.
	it("B3: target-locked with a corrupt (null holder) lockfile still carries the", async () => {
		const d = await decideDispatch(
			{ target: GID, intent: "fire-and-forget", message: "hi" },
			{
				resolveTarget: () => ({ identity: identity("pi"), preProbeAddressConflict: false }),
				acquireLock: () => ({
					ok: false,
					conflict: {
						reason: "target-locked",
						lockPath: `/fake/locks/${GID}.lock`,
						holder: null,
						detail: "lockfile is empty, corrupt, or holds a different garden id",
					},
				}),
				releaseLock: () => {},
				inspectSocket: async () => {
					throw new Error("target-locked(corrupt): must not probe after a lock conflict");
				},
				probeSocket: async () => "dead",
				mailboxDeliverabilityFor: () => {
					throw new Error("target-locked(corrupt): in-domain pi never consults the mailbox seam");
				},
				nativePushProbe: () => {
					throw new Error("target-locked(corrupt): in-domain pi never consults the native-push seam");
				},
			},
		);
		ok("target-locked(corrupt): reject", d.kind === "reject" && d.receipt.reason === "target-locked");
		ok(
			"target-locked(corrupt): diagnostic carried with null holder",
			d.kind === "reject" && d.diagnostic?.kind === "target-locked" && d.diagnostic.conflict.holder === null,
		);
		ok(
			"target-locked(corrupt): diagnostic detail preserved",
			d.kind === "reject" &&
				d.diagnostic?.kind === "target-locked" &&
				d.diagnostic.conflict.detail === "lockfile is empty, corrupt, or holds a different garden id",
		);
	});

	// ── post-lock address conflict (pi + symlinked own socket) → release+reject ──
	it("post-lock address conflict (pi + symlinked own socket) → release+reject", async () => {
		const t = mkDeps({
			resolution: { identity: identity("pi"), preProbeAddressConflict: false },
			lock: "ok",
			inspection: { kind: "address-conflict", socketPath: "/fake/ctl/s.sock", reason: "symlink" },
		});
		const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "hi" }, t.deps);
		ok(
			"postlock-conflict: reject target-address-conflict",
			d.kind === "reject" && d.receipt.reason === "target-address-conflict",
		);
		ok(
			"postlock-conflict: observedLiveness null (pre-probe reason)",
			d.kind === "reject" && d.receipt.observedLiveness === null,
		);
		ok("postlock-conflict: lock acquired", t.acquireCalls.length === 1);
		ok("postlock-conflict: lock RELEASED (no-lock-retained)", t.releaseCalls.length === 1);
	});

	// ── indeterminate → indeterminate-no-spawn, release ──────────────────────────
	it("indeterminate → indeterminate-no-spawn, release", async () => {
		const t = mkDeps({
			resolution: { identity: identity("pi"), preProbeAddressConflict: false },
			lock: "ok",
			inspection: { kind: "indeterminate", socketPath: "/fake/ctl/s.sock", error: "EACCES" },
		});
		const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "hi" }, t.deps);
		ok(
			"indeterminate: reject indeterminate-no-spawn",
			d.kind === "reject" && d.receipt.reason === "indeterminate-no-spawn",
		);
		ok(
			"indeterminate: observedLiveness indeterminate (non-null)",
			d.kind === "reject" && d.receipt.observedLiveness === "indeterminate",
		);
		ok("indeterminate: lock released", t.releaseCalls.length === 1);
	});

	// ── fire-and-forget + DORMANT pi → dormant-fire-forget-unsupported, release ──
	it("fire-and-forget + DORMANT pi → dormant-fire-forget-unsupported, release", async () => {
		const t = mkDeps({
			resolution: { identity: identity("pi"), preProbeAddressConflict: false },
			lock: "ok",
			inspection: { kind: "absent", socketPath: "/fake/ctl/s.sock" },
		});
		const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "hi" }, t.deps);
		ok(
			"ff-dormant: reject dormant-fire-forget-unsupported",
			d.kind === "reject" && d.receipt.reason === "dormant-fire-forget-unsupported",
		);
		ok("ff-dormant: observedLiveness dead (non-null)", d.kind === "reject" && d.receipt.observedLiveness === "dead");
		ok("ff-dormant: lock released", t.releaseCalls.length === 1);
	});

	// ── 2+4+5: control-socket SEND execute (ff + live) — lock RETAINED ───────────
	it("2+4+5: control-socket SEND execute (ff + live) — lock RETAINED", async () => {
		const t = mkDeps({
			resolution: { identity: identity("pi"), preProbeAddressConflict: false },
			lock: "ok",
			inspection: { kind: "socket-file", socketPath: "/fake/ctl/s.sock" },
			probe: "alive",
		});
		const d = await decideDispatch(
			{ target: GID, intent: "fire-and-forget", mode: "steer", wantsReply: true, message: "ping" },
			t.deps,
		);
		ok("send-execute: kind execute", isExecute(d));
		if (isExecute(d)) {
			ok("send-execute: plan transport control-socket", d.plan.transport === "control-socket");
			ok("send-execute: receipt.transport === plan.transport", d.receipt.transport === d.plan.transport);
			ok("send-execute: lock RETAINED (non-null)", d.lock !== null);
			ok("send-execute: NOT released", t.releaseCalls.length === 0);
			ok("send-execute: observedLiveness alive", d.receipt.observedLiveness === "alive");
			if (d.plan.transport === "control-socket") {
				ok("send-execute: socketPath planted", d.plan.socketPath === "/fake/ctl/s.sock");
				ok("send-execute: mode carried", d.plan.mode === "steer");
				ok("send-execute: wantsReply carried", d.plan.wantsReply === true);
				expect(planKeys(d.plan), `control-socket plan keyset drift: ${planKeys(d.plan).join(",")}`).toEqual([
					"action",
					"message",
					"mode",
					"socketPath",
					"targetGardenId",
					"transport",
					"wantsReply",
				]);
				ok("send-execute: plan keyset exact (no provider/model)", true);
			}
		}
	});

	// ── 2+5+6: meta-mailbox SEND execute (unsupported claude + ff + deliverable) ─
	// Deliverability comes from the required seam (active receiver), NOT wake-mode alone.
	it("2+5+6: meta-mailbox SEND execute (unsupported claude + ff + deliverable)", async () => {
		const t = mkDeps({
			resolution: { identity: identity("claude-code"), preProbeAddressConflict: false },
			mailboxDeliverable: true,
		});
		const d = await decideDispatch(
			{ target: GID, intent: "fire-and-forget", mode: "steer", wantsReply: true, message: "mail" },
			t.deps,
		);
		ok("mailbox-execute: kind execute", isExecute(d));
		ok("mailbox-execute: deliverability seam consulted exactly once", t.mailboxCalls.length === 1);
		ok("mailbox-execute: seam asked about the resolved identity", t.mailboxCalls[0]?.gardenId === GID);
		if (isExecute(d) && d.plan.transport === "meta-mailbox") {
			ok("mailbox-execute: receipt.transport === plan.transport", d.receipt.transport === "meta-mailbox");
			ok("mailbox-execute: lock NULL (？7 no lock)", d.lock === null);
			ok("mailbox-execute: acquireLock NOT called", t.acquireCalls.length === 0);
			ok("mailbox-execute: observedLiveness unsupported", d.receipt.observedLiveness === "unsupported");
			ok("mailbox-execute: mailboxDir planted", d.plan.mailboxDir === "/fake/mailbox");
			ok("mailbox-execute: sessionsDir planted (D2)", d.plan.sessionsDir === "/fake/sessions");
			expect(planKeys(d.plan), `meta-mailbox plan keyset drift: ${planKeys(d.plan).join(",")}`).toEqual([
				"action",
				"mailboxDir",
				"message",
				"sessionsDir",
				"targetGardenId",
				"transport",
				"wantsReply",
			]);
			ok("mailbox-execute: NO mode in plan (？2)", !("mode" in d.plan));
		}
	});

	// ── 8: unsupported + ff + seam says undeliverable → reject, no plan, no lock ─
	it("8: unsupported + ff + seam says undeliverable → reject, no plan, no lock", async () => {
		const t = mkDeps({
			resolution: { identity: identity("copilot"), preProbeAddressConflict: false },
			mailboxDeliverable: false,
		});
		const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "mail" }, t.deps);
		ok("mailbox-undeliverable: reject", d.kind === "reject" && d.receipt.reason === "mailbox-undeliverable");
		ok(
			"mailbox-undeliverable: observedLiveness unsupported (non-null)",
			d.kind === "reject" && d.receipt.observedLiveness === "unsupported",
		);
		ok("mailbox-undeliverable: no plan", !("plan" in d));
		ok("mailbox-undeliverable: acquireLock NOT called", t.acquireCalls.length === 0);
	});

	// ── SE-2 2d-3 KEY ROW: a self-fetch CITIZEN whose receiver is INACTIVE (the seam
	// says not deliverable — terminated session / drifted marker) → mailbox-undeliverable
	// reject, NO plan, NO lock, NO inspect/probe. This is the v2 closure of the gap slice
	// 2d-2 closed for v1: the decider no longer trusts wake-mode alone; the required seam's
	// active-receiver verdict governs, so a reply to a dead claude-code is refused, not
	// enqueued as mailbox garbage. ───────────────────────────────────────────────────
	it("SE-2 2d-3 KEY ROW: a self-fetch CITIZEN whose receiver is INACTIVE (the seam", async () => {
		const t = mkDeps({
			resolution: { identity: identity("claude-code"), preProbeAddressConflict: false },
			mailboxDeliverable: false,
		});
		const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "mail" }, t.deps);
		ok(
			"se2-inactive: reject mailbox-undeliverable",
			d.kind === "reject" && d.receipt.reason === "mailbox-undeliverable",
		);
		ok("se2-inactive: no plan (no enqueue plan minted)", !("plan" in d));
		ok("se2-inactive: acquireLock NOT called (？7)", t.acquireCalls.length === 0);
		ok("se2-inactive: never inspect/probe (unsupported axis)", t.inspectCalls.length === 0);
		ok("se2-inactive: deliverability seam consulted exactly once", t.mailboxCalls.length === 1);
	});

	// ── #50 C4: record-less socket (identity null + recordLessSocket) ──────────
	// The record is the sole address authority, so a bare control socket is NOT an
	// addressable citizen — EVERY intent rejects pre-probe as `record-less-socket`
	// (a diagnostic state, observedLiveness=null): no lock, no inspect, no
	// probe, no mailbox seam, no plan. NOT `bad-target` (something real answers to
	// the gid — "absent" would hide the state). The retired A1 narrow used to accept
	// ff sends into this socket; that acceptance must never come back.
	it("#50 C4: record-less socket (identity null + recordLessSocket)", async () => {
		const recordLess: TargetResolution = { identity: null, preProbeAddressConflict: false, recordLessSocket: true };
		for (const intent of ["fire-and-forget"] as const) {
			const t = mkDeps({ resolution: recordLess });
			const d = await decideDispatch({ target: GID, intent, message: "ping" }, t.deps);
			ok(
				`recordLess ${intent}: reject record-less-socket`,
				d.kind === "reject" && d.receipt.reason === "record-less-socket",
			);
			ok(
				`recordLess ${intent}: observedLiveness null (pre-probe — no citizen, no probe)`,
				d.kind === "reject" && d.receipt.observedLiveness === null,
			);
			ok(`recordLess ${intent}: NO lock acquired`, t.acquireCalls.length === 0);
			ok(`recordLess ${intent}: NO socket inspect/probe`, t.inspectCalls.length === 0);
			ok(`recordLess ${intent}: mailbox seam NEVER consulted`, t.mailboxCalls.length === 0);
			ok(`recordLess ${intent}: no plan`, !("plan" in d));
		}
		{
			// The hint is only meaningful with identity null — a PLAIN absent gid (no socket)
			// stays the honest bad-target, and the two must not blur.
			const t = mkDeps({ resolution: { identity: null, preProbeAddressConflict: false, recordLessSocket: false } });
			const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "ping" }, t.deps);
			ok("recordLess=false absent gid: reject bad-target", d.kind === "reject" && d.receipt.reason === "bad-target");
		}
	});

	// ── B2: a throw AFTER the lock is acquired RELEASES it before rethrowing ─────
	// inspectSocket / probeSocket / preflightForCwd are the three post-lock IO sites
	// that can throw. Each must leave NO held lock (else a long-lived MCP bridge pins
	// the gid forever). The decision still propagates the error (the decider does not
	// swallow it); only the lock is cleaned up.
	it("B2: a throw AFTER the lock is acquired RELEASES it before rethrowing", async () => {
		const runThrowing = async (label: string, over: Partial<DispatchDeciderDeps>): Promise<void> => {
			const released: LockClaim[] = [];
			let threw = false;
			try {
				await decideDispatch(
					{ target: GID, intent: "fire-and-forget", message: "x" },
					{
						resolveTarget: () => ({ identity: identity("pi"), preProbeAddressConflict: false }),
						acquireLock: () => ({ ok: true, claim: lockClaim(GID) }),
						releaseLock: (c: LockClaim) => {
							released.push(c);
						},
						inspectSocket: async () => ({ kind: "absent", socketPath: "/fake/ctl/s.sock" }),
						probeSocket: async () => "dead",
						mailboxDeliverabilityFor: () => ({ deliverable: false, reason: "in-domain pi: seam unused" }),
						nativePushProbe: () => {
							throw new Error("lock-leak: in-domain pi never consults the native-push seam");
						},
						...over,
					},
				);
			} catch {
				threw = true;
			}
			ok(`lock-leak(${label}): error rethrown`, threw);
			ok(`lock-leak(${label}): lock RELEASED before rethrow`, released.length === 1);
			ok(`lock-leak(${label}): released the held claim`, released[0]?.gardenId === GID);
		};

		await runThrowing("inspect throw", {
			inspectSocket: async () => {
				throw new Error("inspect boom");
			},
		});
		await runThrowing("probe throw", {
			inspectSocket: async () => ({ kind: "socket-file", socketPath: "/fake/ctl/s.sock" }),
			probeSocket: async () => {
				throw new Error("probe boom");
			},
		});
	});

	// ── B2 retry-pin (Fable 2차 권고): a reject-path releaseLock that THROWS is ──
	// retried by the catch. releaseLock can only throw when the unlink did NOT happen
	// (a successful unlink returns "released"), so at catch time the lock is still
	// ours → the 2nd attempt is a legitimate retry, not a double-free. The ORIGINAL
	// error (not the retry's) propagates, and releaseLock is called exactly twice.
	// This pins the retry so a future refactor cannot silently drop it.
	it("B2 retry-pin (Fable 2차 권고): a reject-path releaseLock that THROWS is", async () => {
		const released: LockClaim[] = [];
		let caught: unknown = null;
		try {
			await decideDispatch(
				{ target: GID, intent: "fire-and-forget", message: "x" },
				{
					resolveTarget: () => ({ identity: identity("pi"), preProbeAddressConflict: false }),
					acquireLock: () => ({ ok: true, claim: lockClaim(GID) }),
					releaseLock: (c: LockClaim) => {
						released.push(c);
						throw new Error(`release boom ${released.length}`);
					},
					// fire-and-forget + DORMANT → dormant-fire-forget-unsupported → rejectAfterRelease
					inspectSocket: async () => ({ kind: "socket-file", socketPath: "/fake/ctl/s.sock" }),
					probeSocket: async () => "dead",
					mailboxDeliverabilityFor: () => ({ deliverable: false, reason: "in-domain pi: seam unused" }),
					nativePushProbe: () => {
						throw new Error("reject-release-throw: in-domain pi never consults the native-push seam");
					},
				},
			);
		} catch (e) {
			caught = e;
		}
		ok(
			"reject-release-throw: ORIGINAL error propagates (not the retry's)",
			caught instanceof Error && caught.message === "release boom 1",
		);
		ok("reject-release-throw: releaseLock retried exactly twice", released.length === 2);
	});

	// ── 9: invalid garden id throws BEFORE resolveTarget (F2-P1) ─────────────────
	it("9: invalid garden id throws BEFORE resolveTarget (F2-P1)", async () => {
		let threw = false;
		let resolveCalled = false;
		const deps: DispatchDeciderDeps = {
			resolveTarget: () => {
				resolveCalled = true;
				return { identity: null, preProbeAddressConflict: false };
			},
			// Required IO seams: the throw at requireGardenId must precede every one of
			// them, so they are wired as "must not be reached" tripwires.
			acquireLock: () => {
				throw new Error("invalid-gid: acquireLock must not be reached");
			},
			releaseLock: () => {
				throw new Error("invalid-gid: releaseLock must not be reached");
			},
			inspectSocket: async () => {
				throw new Error("invalid-gid: inspectSocket must not be reached");
			},
			probeSocket: async () => {
				throw new Error("invalid-gid: probeSocket must not be reached");
			},
			mailboxDeliverabilityFor: () => {
				throw new Error("invalid-gid: mailboxDeliverabilityFor must not be reached");
			},
			nativePushProbe: () => {
				throw new Error("invalid-gid: nativePushProbe must not be reached");
			},
		};
		try {
			await decideDispatch({ target: "../etc/passwd", intent: "fire-and-forget", message: "x" }, deps);
		} catch {
			threw = true;
		}
		ok("invalid-gid: throws", threw);
		ok("invalid-gid: throws BEFORE resolveTarget (no path/lookup built)", !resolveCalled);
	});

	// ── native-push rail (봉인 4): a native-push backend is intercepted BEFORE the unsupported ──
	// The live rail is exercised on codex: antigravity is PAUSED (#152) and rejects before any
	// probe, which its own cell below pins.
	// mailbox branch, routed by nativePushProbe + the NATIVE_PUSH table, LOCK-FREE.
	it("native-push rail (봉인 4): codex is intercepted BEFORE the unsupported", async () => {
		const npResolution = { identity: identity("codex"), preProbeAddressConflict: false };
		{
			// ff × alive → execute native-push send; plan carries route/backend/nativeSessionId; lock null.
			const t = mkDeps({
				resolution: npResolution,
				nativePush: { status: "alive", route: { backend: "codex", socketPath: "/tmp/gate-codex.sock" } },
			});
			const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "yo" }, t.deps);
			ok("native-push ff+alive: execute", isExecute(d));
			ok("native-push ff+alive: transport native-push", isExecute(d) && d.plan.transport === "native-push");
			ok("native-push ff+alive: LOCK-FREE (decision lock null)", isExecute(d) && d.lock === null);
			ok("native-push ff+alive: acquireLock NOT called (lock-free rail)", t.acquireCalls.length === 0);
			ok("native-push ff+alive: nativePushProbe consulted once", t.nativePushCalls.length === 1);
			ok(
				"native-push ff+alive: mailbox seam NOT consulted (intercepts before unsupported branch)",
				t.mailboxCalls.length === 0,
			);
			if (isExecute(d) && d.plan.transport === "native-push") {
				ok(
					"native-push ff+alive: plan route = probed route",
					d.plan.route.backend === "codex" && d.plan.route.socketPath === "/tmp/gate-codex.sock",
				);
				ok("native-push ff+alive: plan backend = codex", d.plan.backend === "codex");
				ok("native-push ff+alive: plan nativeSessionId from identity", d.plan.nativeSessionId === `native-${GID}`);
				ok(
					"native-push ff+alive: plan keyset exact",
					planKeys(d.plan).join(",") ===
						"action,backend,message,nativeSessionId,route,targetGardenId,transport,wantsReply",
				);
			}
			ok(
				"native-push ff+alive: receipt success transport native-push, observedLiveness alive",
				isExecute(d) && d.receipt.ok && d.receipt.transport === "native-push" && d.receipt.observedLiveness === "alive",
			);
		}
		{
			// ff × dead → reject native-push-target-dead (post-probe, dead), lock-free.
			const t = mkDeps({ resolution: npResolution, nativePush: { status: "dead", reason: "no host" } });
			const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "yo" }, t.deps);
			ok(
				"native-push ff+dead: reject native-push-target-dead",
				d.kind === "reject" && d.receipt.reason === "native-push-target-dead",
			);
			ok(
				"native-push ff+dead: observedLiveness dead (post-probe stamp)",
				d.kind === "reject" && d.receipt.observedLiveness === "dead",
			);
			ok("native-push ff+dead: acquireLock NOT called", t.acquireCalls.length === 0);
		}
		{
			// ff × indeterminate → reject native-push-probe-indeterminate.
			const t = mkDeps({ resolution: npResolution, nativePush: { status: "indeterminate", reason: "no port served" } });
			const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "yo" }, t.deps);
			ok(
				"native-push ff+indeterminate: reject native-push-probe-indeterminate",
				d.kind === "reject" && d.receipt.reason === "native-push-probe-indeterminate",
			);
		}
	});

	// ── #152: antigravity native-push is PAUSED — refused before any probe ─────
	it("native-push paused (#152): antigravity rejects pre-probe with no probe, lock or mailbox", async () => {
		const t = mkDeps({
			resolution: { identity: identity("antigravity"), preProbeAddressConflict: false },
			nativePush: { status: "alive", route: { backend: "antigravity", lsAddress: "127.0.0.1:5599" } },
		});
		const d = await decideDispatch({ target: GID, intent: "fire-and-forget", message: "yo" }, t.deps);
		ok("paused: reject native-push-paused", d.kind === "reject" && d.receipt.reason === "native-push-paused");
		ok(
			"paused: observedLiveness null (pre-probe, no liveness claimed)",
			d.kind === "reject" && d.receipt.observedLiveness === null,
		);
		ok("paused: nativePushProbe NOT called", t.nativePushCalls.length === 0);
		ok("paused: acquireLock NOT called", t.acquireCalls.length === 0);
		ok("paused: mailbox seam NOT consulted", t.mailboxCalls.length === 0);
	});

	// ── the wake-mode capability HELPER stays pinned ──────────────────────────
	// The wake-mode capability HELPER stays gate-pinned (renamed; the decider no longer
	// calls it directly — deliverability flows through the required seam). It answers the
	// capability HALF only; the active-receiver half lives in the production seam.
	it("the wake-mode capability HELPER stays pinned", async () => {
		ok(
			"wakeMode-capability: claude-code (self-fetch) → capability-deliverable",
			resolveMailboxWakeModeCapability(identity("claude-code"), () => capability("self-fetch")),
		);
		ok(
			"wakeMode-capability: codex (direct-inject) → NOT capability-deliverable (fail-closed)",
			!resolveMailboxWakeModeCapability(identity("codex"), () => capability("direct-inject")),
		);
	});
});
