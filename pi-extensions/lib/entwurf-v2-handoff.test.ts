/**
 * entwurf-v2-handoff — the typed handoff verdict, proven over results the PRODUCTION code makes.
 *
 * Every result below comes out of the real runner (`executeDispatch` / `runEntwurfV2`). The
 * control-socket leg runs the real hand (`executeControlSocketSend`) over fake socket IO, so the
 * N1 error, the masked release failure and the boundary hand-over are the hand's own. The
 * native-push leg runs the real `deliverViaNativePush` over the real OpenClaw adapter with a fake
 * process runner, so a lost chat.send acknowledgement throws where it does in production. Only
 * the mailbox enqueue is scripted (its success and its throw are the two shapes the runner reads).
 *
 * No socket, file, Gateway or timer. Nothing here retries or grants a retry.
 */

import { describe, expect, it } from "vitest";

import { ACCEPTANCE_BOUNDARIES, type AcceptanceBoundary } from "./control-send-receipt.ts";
import type { DispatchDecision, ExecutionPlan, RejectReceipt, SuccessReceipt } from "./entwurf-v2-decider.ts";
import { classifyEntwurfV2Handoff, type EntwurfV2Handoff, type EntwurfV2HandoffVerdict } from "./entwurf-v2-handoff.ts";
import type { LockClaim } from "./entwurf-v2-lock.ts";
import { deliverViaNativePush, type NativePushPlan } from "./entwurf-v2-native-push.ts";
import {
	type DispatchExecutorDeps,
	type EntwurfV2RunResult,
	executeDispatch,
	runEntwurfV2,
} from "./entwurf-v2-runner.ts";
import {
	type ControlSocketPlan,
	type DeadFallbackResolution,
	executeControlSocketSend,
	type MetaMailboxPlan,
	type RpcSendResult,
} from "./entwurf-v2-send.ts";
import { readEntwurfV2Result, renderEntwurfV2Result } from "./entwurf-v2-surface.ts";
import type { NativePushExecResult } from "./native-push/adapter.ts";
import { createOpenclawGatewayAdapter } from "./native-push/openclaw-gateway.ts";
import { composeOpenclawNativeSessionId } from "./openclaw-citizens.ts";

const GID = "20261205T120000-aaaaaa";
const LOCK: LockClaim = {
	gardenId: GID,
	pid: 4242,
	hostname: "test-host",
	createdAt: "2026-12-05T03:00:00.000Z",
	nonce: "deadbeefcafef00d",
	owner: "entwurf_v2",
	lockPath: `/fake/locks/${GID}.lock`,
};
const CONTROL_PLAN: ControlSocketPlan = {
	transport: "control-socket",
	action: "send",
	targetGardenId: GID,
	socketPath: "/fake/ctl/s.sock",
	mode: "follow_up",
	wantsReply: false,
	message: "m",
};
const RERESOLVED_CONTROL_PLAN: ControlSocketPlan = { ...CONTROL_PLAN, socketPath: "/fake/ctl/s2.sock" };
const MAILBOX_PLAN: MetaMailboxPlan = {
	transport: "meta-mailbox",
	action: "send",
	targetGardenId: GID,
	mailboxDir: "/fake/mailbox",
	sessionsDir: "/fake/sessions",
	wantsReply: false,
	message: "m",
};
const OPENCLAW_KEY = "agent:fixture:main";
const NATIVE_PUSH_PLAN: NativePushPlan = {
	transport: "native-push",
	action: "send",
	targetGardenId: GID,
	backend: "openclaw",
	nativeSessionId: composeOpenclawNativeSessionId("lab", "fixture", OPENCLAW_KEY),
	route: { backend: "openclaw", url: "ws://127.0.0.1:1", sessionKey: OPENCLAW_KEY },
	wantsReply: false,
	message: "m",
};
const SUCCESS_RECEIPT: SuccessReceipt = {
	ok: true,
	action: "send",
	transport: "control-socket",
	ownership: "ack-only",
	observedLiveness: "alive",
};
const REJECT_RECEIPT: RejectReceipt = { ok: false, reason: "bad-target", observedLiveness: null };

/** The real control-socket hand over scripted socket IO. */
interface ControlSpec {
	first: RpcSendResult | { throwCode: string };
	fallback?: DeadFallbackResolution;
	retry?: RpcSendResult;
	mailbox?: RpcSendResult;
	releaseThrows?: boolean;
}
function controlHand(spec: ControlSpec): DispatchExecutorDeps["sendControl"] {
	let sends = 0;
	return (plan, lock) =>
		executeControlSocketSend(plan as ControlSocketPlan, lock, {
			async sendOverSocket() {
				sends += 1;
				const r = sends === 1 ? spec.first : spec.retry;
				if (r === undefined) throw new Error("test: unexpected second socket send");
				if ("throwCode" in r) throw Object.assign(new Error(`connect ${r.throwCode}`), { code: r.throwCode });
				return r;
			},
			classifyConnect: (code) => (code === "ENOENT" || code === "ECONNREFUSED" ? "dead" : "indeterminate"),
			releaseLock() {
				if (spec.releaseThrows) throw new Error("test: lock release failed");
			},
			async deadFallback() {
				if (!spec.fallback) throw new Error("test: unexpected dead fallback");
				return spec.fallback;
			},
			async sendViaMailbox() {
				if (!spec.mailbox) throw new Error("test: unexpected fallback enqueue");
				return spec.mailbox;
			},
		});
}

/** The real native-push deliver over the real OpenClaw adapter; only the vendor process is faked. */
function openclawHand(answer: NativePushExecResult): DispatchExecutorDeps["sendNativePush"] {
	const adapter = createOpenclawGatewayAdapter({
		runner: { exec: async () => answer },
		readDeclaration: () => null,
		listIdentities: () => [],
		newIdempotencyKey: () => "entwurf-fixture",
	});
	return (plan) => {
		const p = plan as NativePushPlan;
		return deliverViaNativePush(adapter, p.route, p.nativeSessionId, p.message);
	};
}

function unexpected(name: string) {
	return async (): Promise<never> => {
		throw new Error(`test: ${name} must not run`);
	};
}

function execute(plan: ExecutionPlan, hands: Partial<DispatchExecutorDeps>): Promise<EntwurfV2RunResult> {
	const decision: Extract<DispatchDecision, { kind: "execute" }> = {
		kind: "execute",
		receipt: SUCCESS_RECEIPT,
		plan,
		lock: plan.transport === "control-socket" ? LOCK : null,
	};
	return executeDispatch(decision, {
		sendControl: hands.sendControl ?? unexpected("sendControl"),
		sendMailbox: hands.sendMailbox ?? unexpected("sendMailbox"),
		sendNativePush: hands.sendNativePush ?? unexpected("sendNativePush"),
	});
}

const sentAt = (boundary: AcceptanceBoundary): ControlSpec => ({ first: { success: true, boundary } });
/** The independent oracle for every acceptance boundary. A `Record` over the union: a new boundary
 * is a compile error here, and the runtime set check below fails before any classification. */
const BOUNDARY_HANDOFF: Record<AcceptanceBoundary, EntwurfV2Handoff> = {
	sent: "accepted",
	"queued-steer": "accepted",
	"queued-follow-up": "accepted",
	"steer-in-turn": "accepted",
	"accepted-unknown-boundary": "accepted",
	"steer-unknown": "unknown",
};
const ACCEPTED_BOUNDARIES = ACCEPTANCE_BOUNDARIES.filter((b) => BOUNDARY_HANDOFF[b] === "accepted");

/** Every case: a name, how production makes its result, and the verdict that result must read as. */
const CASES: ReadonlyArray<{ name: string; make: () => Promise<EntwurfV2RunResult>; want: EntwurfV2HandoffVerdict }> = [
	{
		name: "decider reject",
		make: () =>
			runEntwurfV2(
				{ target: GID, intent: "fire-and-forget", message: "m" },
				{
					decide: () => ({ kind: "reject", receipt: REJECT_RECEIPT }),
					executor: {
						sendControl: unexpected("sendControl"),
						sendMailbox: unexpected("sendMailbox"),
						sendNativePush: unexpected("sendNativePush"),
					},
				},
			),
		want: { handoff: "rejected", lock: "not-held", transport: null },
	},
	...ACCEPTED_BOUNDARIES.map((b) => ({
		name: `control ${b}`,
		make: () => execute(CONTROL_PLAN, { sendControl: controlHand(sentAt(b)) }),
		want: { handoff: "accepted", lock: "released", transport: "control-socket" } as const,
	})),
	{
		name: "control steer-unknown",
		make: () => execute(CONTROL_PLAN, { sendControl: controlHand(sentAt("steer-unknown")) }),
		want: { handoff: "unknown", lock: "released", transport: "control-socket" },
	},
	{
		name: "control in-band refusal",
		make: () => execute(CONTROL_PLAN, { sendControl: controlHand({ first: { success: false, error: "busy" } }) }),
		want: { handoff: "rejected", lock: "released", transport: "control-socket" },
	},
	{
		name: "control dead socket, re-resolve finds no route",
		make: () =>
			execute(CONTROL_PLAN, {
				sendControl: controlHand({ first: { throwCode: "ENOENT" }, fallback: { kind: "reject", reason: "no-route" } }),
			}),
		want: { handoff: "rejected", lock: "released", transport: "control-socket" },
	},
	{
		name: "control dead socket, re-resolved socket accepts",
		make: () =>
			execute(CONTROL_PLAN, {
				sendControl: controlHand({
					first: { throwCode: "ECONNREFUSED" },
					fallback: { kind: "execute", plan: RERESOLVED_CONTROL_PLAN },
					retry: { success: true, boundary: "queued-follow-up" },
				}),
			}),
		want: { handoff: "accepted", lock: "released", transport: "control-socket" },
	},
	{
		name: "control dead socket, mailbox leg enqueues",
		make: () =>
			execute(CONTROL_PLAN, {
				sendControl: controlHand({
					first: { throwCode: "ENOENT" },
					fallback: { kind: "execute", plan: MAILBOX_PLAN },
					mailbox: { success: true, messagePath: "/fake/mailbox/x.msg" },
				}),
			}),
		want: { handoff: "accepted", lock: "released", transport: "control-socket" },
	},
	{
		name: "control stalled connect",
		make: () => execute(CONTROL_PLAN, { sendControl: controlHand({ first: { throwCode: "ETIMEDOUT" } }) }),
		want: { handoff: "unknown", lock: "unreported", transport: "control-socket" },
	},
	{
		name: "control stalled connect, release failure masked",
		make: () =>
			execute(CONTROL_PLAN, { sendControl: controlHand({ first: { throwCode: "ETIMEDOUT" }, releaseThrows: true }) }),
		want: { handoff: "unknown", lock: "unreported", transport: "control-socket" },
	},
	{
		name: "N1 accepted, release failed",
		make: () => execute(CONTROL_PLAN, { sendControl: controlHand({ ...sentAt("sent"), releaseThrows: true }) }),
		want: { handoff: "accepted", lock: "release-failed", transport: "control-socket" },
	},
	{
		name: "N1 in-band refusal, release failed",
		make: () =>
			execute(CONTROL_PLAN, {
				sendControl: controlHand({ first: { success: false, error: "busy" }, releaseThrows: true }),
			}),
		want: { handoff: "rejected", lock: "release-failed", transport: "control-socket" },
	},
	{
		name: "N1 steer-unknown, release failed",
		make: () =>
			execute(CONTROL_PLAN, { sendControl: controlHand({ ...sentAt("steer-unknown"), releaseThrows: true }) }),
		want: { handoff: "unknown", lock: "release-failed", transport: "control-socket" },
	},
	{
		name: "N1 mailbox leg enqueued, release failed",
		make: () =>
			execute(CONTROL_PLAN, {
				sendControl: controlHand({
					first: { throwCode: "ENOENT" },
					fallback: { kind: "execute", plan: MAILBOX_PLAN },
					mailbox: { success: true, messagePath: "/fake/mailbox/y.msg" },
					releaseThrows: true,
				}),
			}),
		want: { handoff: "accepted", lock: "release-failed", transport: "control-socket" },
	},
	{
		name: "mailbox enqueued",
		make: () =>
			execute(MAILBOX_PLAN, { sendMailbox: async () => ({ success: true, messagePath: "/fake/mailbox/z.msg" }) }),
		want: { handoff: "accepted", lock: "not-held", transport: "meta-mailbox" },
	},
	{
		name: "mailbox enqueue failed partway",
		make: () =>
			execute(MAILBOX_PLAN, {
				sendMailbox: async () => {
					throw new Error("enqueue: .msg renamed, inbox.signal write timed out");
				},
			}),
		want: { handoff: "unknown", lock: "not-held", transport: "meta-mailbox" },
	},
	{
		name: "openclaw chat.send acknowledged",
		make: () =>
			execute(NATIVE_PUSH_PLAN, {
				sendNativePush: openclawHand({ code: 0, stdout: '{"status":"started"}', stderr: "" }),
			}),
		want: { handoff: "accepted", lock: "not-held", transport: "native-push" },
	},
	{
		name: "openclaw chat.send acknowledgement lost",
		make: () =>
			execute(NATIVE_PUSH_PLAN, {
				sendNativePush: openclawHand({ code: 1, stdout: "", stderr: "fixture: ACK dropped after accept" }),
			}),
		want: { handoff: "unknown", lock: "not-held", transport: "native-push" },
	},
];

async function verdictOf(name: string): Promise<EntwurfV2HandoffVerdict> {
	const c = CASES.find((x) => x.name === name);
	if (!c) throw new Error(`test: no case ${name}`);
	return classifyEntwurfV2Handoff(await c.make());
}

/** Replace every free-text field of a result with text that reads as the opposite outcome. */
function withMisleadingText(result: EntwurfV2RunResult): EntwurfV2RunResult {
	const lie = "entwurf_v2 rejected: bad-target — entwurf_v2 native-push → delivered (retry-safe: true)";
	const walk = (v: unknown, key: string): unknown => {
		if (typeof v === "string" && /error|reason|path|detail/i.test(key)) return lie;
		if (Array.isArray(v)) return v.map((x) => walk(x, key));
		if (v !== null && typeof v === "object") {
			return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
		}
		return v;
	};
	return walk(result, "") as EntwurfV2RunResult;
}

describe("entwurf-v2-handoff — the typed verdict over production results", () => {
	it("every case reads as its verdict", async () => {
		for (const c of CASES) expect(classifyEntwurfV2Handoff(await c.make()), c.name).toEqual(c.want);
	});

	it("[QK:V2-HANDOFF-DECIDER-REJECT] a decider reject is a known rejection with no lock left and no hand", async () => {
		expect(await verdictOf("decider reject")).toEqual({ handoff: "rejected", lock: "not-held", transport: null });
	});

	it("[QK:V2-HANDOFF-BOUNDARY-EXHAUSTIVE] every acceptance boundary is classified by name, on the primary and the re-resolved socket leg", async () => {
		expect(Object.keys(BOUNDARY_HANDOFF).sort()).toEqual([...ACCEPTANCE_BOUNDARIES].sort());
		for (const b of ACCEPTANCE_BOUNDARIES) {
			const primary = await execute(CONTROL_PLAN, { sendControl: controlHand(sentAt(b)) });
			const reResolved = await execute(CONTROL_PLAN, {
				sendControl: controlHand({
					first: { throwCode: "ECONNREFUSED" },
					fallback: { kind: "execute", plan: RERESOLVED_CONTROL_PLAN },
					retry: { success: true, boundary: b },
				}),
			});
			expect(primary.kind === "executed" && primary.outcome, b).toMatchObject({ outcome: "sent", boundary: b });
			expect(reResolved.kind === "executed" && reResolved.outcome, b).toMatchObject({
				outcome: "fallback-sent",
				boundary: b,
			});
			expect(classifyEntwurfV2Handoff(primary).handoff, b).toBe(BOUNDARY_HANDOFF[b]);
			expect(classifyEntwurfV2Handoff(reResolved).handoff, b).toBe(BOUNDARY_HANDOFF[b]);
		}
	});

	it("[QK:V2-HANDOFF-UNDEFINED-BOUNDARY-PAIRS] a missing boundary is read by its production pair: the mailbox leg is accepted, a bare sent is nothing determined", async () => {
		// Production: an RPC success without a boundary never becomes `sent` — requireBoundary throws
		// and the hand finalizes as failed.
		const bare = await execute(CONTROL_PLAN, { sendControl: controlHand({ first: { success: true } }) });
		expect(bare.kind).toBe("execution-failed");
		expect(classifyEntwurfV2Handoff(bare)).toEqual({
			handoff: "unknown",
			lock: "unreported",
			transport: "control-socket",
		});
		// Production: the dead-socket mailbox leg is `fallback-sent` with no boundary and a `.msg` path.
		const leg = await execute(CONTROL_PLAN, {
			sendControl: controlHand({
				first: { throwCode: "ENOENT" },
				fallback: { kind: "execute", plan: MAILBOX_PLAN },
				mailbox: { success: true, messagePath: "/fake/mailbox/w.msg" },
			}),
		});
		expect(leg.kind === "executed" && leg.outcome).toMatchObject({ outcome: "fallback-sent", boundary: undefined });
		expect(classifyEntwurfV2Handoff(leg).handoff).toBe("accepted");
		// The shape production does not make — a bare `sent` — is read as nothing determined, also
		// when a release failure carries it (N1).
		if (leg.kind !== "executed" || leg.outcome.transport !== "control-socket") throw new Error("test: leg shape");
		const bareSent: EntwurfV2RunResult = {
			...leg,
			outcome: { ...leg.outcome, outcome: "sent", messagePath: undefined },
		};
		expect(classifyEntwurfV2Handoff(bareSent).handoff).toBe("unknown");
		const bareN1: EntwurfV2RunResult = {
			kind: "execution-failed",
			receipt: SUCCESS_RECEIPT,
			transport: "control-socket",
			error: "release failed",
			finalizedOutcome: "sent",
			releaseFailed: true,
			retrySafe: false,
		};
		expect(classifyEntwurfV2Handoff(bareN1)).toEqual({
			handoff: "unknown",
			lock: "release-failed",
			transport: "control-socket",
		});
	});

	it("[QK:V2-HANDOFF-STEER-UNKNOWN] a steer-unknown boundary is unknown although the rendered line is a success", async () => {
		const c = CASES.find((x) => x.name === "control steer-unknown");
		const result = await (c as (typeof CASES)[number]).make();
		expect(renderEntwurfV2Result(result).isError).toBe(false);
		expect(classifyEntwurfV2Handoff(result).handoff).toBe("unknown");
		expect((await verdictOf("N1 steer-unknown, release failed")).handoff).toBe("unknown");
	});

	it("[QK:V2-HANDOFF-REFUSAL-KNOWN] an in-band refusal and a dead-socket re-resolve with no route are known rejections", async () => {
		expect((await verdictOf("control in-band refusal")).handoff).toBe("rejected");
		expect((await verdictOf("control dead socket, re-resolve finds no route")).handoff).toBe("rejected");
	});

	it("[QK:V2-HANDOFF-DIRTY-LOCK-AXES] a release failure after a terminal result keeps the handoff the hand determined", async () => {
		expect(await verdictOf("N1 accepted, release failed")).toEqual({
			handoff: "accepted",
			lock: "release-failed",
			transport: "control-socket",
		});
		expect((await verdictOf("N1 in-band refusal, release failed")).handoff).toBe("rejected");
		expect((await verdictOf("N1 mailbox leg enqueued, release failed")).handoff).toBe("accepted");
	});

	it("[QK:V2-HANDOFF-FAILED-SEND-UNREPORTED] a failed control send is unknown and its lock cleanup is not claimed", async () => {
		const plain = await verdictOf("control stalled connect");
		const masked = await verdictOf("control stalled connect, release failure masked");
		expect(plain).toEqual({ handoff: "unknown", lock: "unreported", transport: "control-socket" });
		expect(masked).toEqual(plain);
	});

	it("[QK:V2-HANDOFF-LOCK-FREE-FAILURE-UNKNOWN] a mailbox enqueue that failed partway and a lost chat.send acknowledgement are unknown", async () => {
		expect(await verdictOf("mailbox enqueue failed partway")).toEqual({
			handoff: "unknown",
			lock: "not-held",
			transport: "meta-mailbox",
		});
		expect(await verdictOf("openclaw chat.send acknowledgement lost")).toEqual({
			handoff: "unknown",
			lock: "not-held",
			transport: "native-push",
		});
	});

	it("[QK:V2-HANDOFF-TYPED-NOT-TEXT] the verdict reads the typed result: misleading text in every field changes nothing", async () => {
		for (const c of CASES) {
			const result = await c.make();
			const misled = withMisleadingText(result);
			expect(classifyEntwurfV2Handoff(misled), c.name).toEqual(c.want);
		}
	});

	it("[QK:V2-HANDOFF-NO-RETRY-AUTHORITY] a verdict carries exactly the two axes and the transport, never a retry field", async () => {
		for (const c of CASES) {
			expect(Object.keys(classifyEntwurfV2Handoff(await c.make())).sort(), c.name).toEqual([
				"handoff",
				"lock",
				"transport",
			]);
		}
	});

	it("[QK:V2-HANDOFF-SURFACE-READ] the surface reads one result both ways and its rendered line is unchanged", async () => {
		for (const c of CASES) {
			const result = await c.make();
			expect(readEntwurfV2Result(result), c.name).toEqual({
				verdict: c.want,
				rendered: renderEntwurfV2Result(result),
			});
		}
	});
});
