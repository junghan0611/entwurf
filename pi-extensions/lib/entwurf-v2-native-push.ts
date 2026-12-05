/**
 * entwurf-v2-native-push — the native-push SEND hand (봉인 3/4, the executor half of the
 * native-push rail). It takes the `native-push` ExecutionPlan the 5b decider ALREADY chose
 * and direct-injects the message into the live conversation via the adapter. It DECIDES NO
 * ROUTING (the NATIVE_PUSH_DISPATCH_TABLE did) and carries NO release seam — a native-push
 * plan is the LOCK-FREE path (봉인 4), so a lock leak is structurally impossible here.
 *
 * Retry is an adapter capability, not a rail-wide assumption. Antigravity re-probes once
 * because its volatile LS port can shift before send. Codex never retries: `codex queue`
 * may have accepted the message before its receipt failed, so replay could duplicate it.
 * The decider stays pure; this hand enforces the adapter's declared policy.
 *
 * A native-push send has NO in-band refuse (there is no live receiver to answer
 * success:false) — like a mailbox enqueue, it either succeeds or THROWS. The hand never
 * folds a throw into {success:false}; the runner maps a thrown error to execution-failed.
 */

import { type ExecutionPlan, NotDispatchedError } from "./entwurf-v2-decider.ts";
import type { LockClaim } from "./entwurf-v2-lock.ts";
import { formatMetaMailboxBody, type MailboxSenderEnvelope } from "./meta-mailbox-body.ts";
import { type NativePushAdapter, type NativePushRoute, resolveNativePushAdapter } from "./native-push/adapter.ts";

/** The native-push slice of the ExecutionPlan union (the decider plants it, this consumes it). */
export type NativePushPlan = Extract<ExecutionPlan, { transport: "native-push" }>;

export interface NativePushSendResult {
	success: true;
	/** Whether the adapter's one permitted re-probe→re-send fired. */
	retried: boolean;
	/** Only on a plan that carried a target Home claim: how that claim settled after the send. A
	 * failed settlement never changes the send's own outcome. */
	targetPermit?: "released" | "settlement-failed";
	/** The settlement failure, when `targetPermit` is `settlement-failed`. */
	targetPermitDetail?: string;
}

/**
 * Deliver `content` through the decider-probed route. A non-retriable adapter propagates
 * the first failure unchanged. A retriable adapter re-probes once and sends once more only
 * when the target is still alive; no adapter gets a third attempt.
 */
export async function deliverViaNativePush(
	adapter: NativePushAdapter,
	route: NativePushRoute,
	nativeSessionId: string,
	content: string,
): Promise<NativePushSendResult> {
	try {
		await adapter.send(route, nativeSessionId, content);
		return { success: true, retried: false };
	} catch (firstErr) {
		if (!adapter.retriable) throw firstErr;
		// One re-probe and one retry for adapters whose send boundary is safe to replay.
		const reprobe = await adapter.probe(nativeSessionId);
		if (reprobe.status !== "alive") {
			throw new Error(
				`native-push deliver: first send failed and re-probe found target ${reprobe.status} (${reprobe.reason}) — not retried`,
				{ cause: firstErr },
			);
		}
		// A second failure THROWS out of this call (fail-loud) — no third attempt.
		await adapter.send(reprobe.route, nativeSessionId, content);
		return { success: true, retried: true };
	}
}

/** Deps for the production native-push send hand — the adapter resolver (default: the real
 *  registry). Injected so the 5d gate proves the wiring with a fake adapter. */
export interface NativePushSendDeps {
	resolveAdapter?: (backend: string) => NativePushAdapter;
	/** The SAME provider the mailbox hand receives (`makeProductionEntwurfV2Deps` passes one
	 * `opts.senderProvider` to both). When it yields an envelope, the injected content is the
	 * mailbox-serialized body — see the render note on `makeNativePushSend`. Absent/undefined
	 * preserves the raw `plan.message`. */
	senderProvider?: () => MailboxSenderEnvelope | undefined;
}

/**
 * Build the production `sendNativePush(plan, lock)` adapter the runner consumes. It IGNORES
 * `lock` entirely (a native-push plan is lock-free, 봉인 4), resolves the adapter, then applies
 * that adapter's retry policy. A delivery throw surfaces as a REJECTED promise (the runner's
 * try/catch maps it to execution-failed).
 *
 * SENDER ENVELOPE (measured #95). Direct injection used to hand the adapter the raw
 * `plan.message`, so a native-push citizen received a body with no sender. The #95 A LIVE run
 * measured what that costs: a fresh Pi's nonce-only callback landed in the Codex thread as
 * bare text, and Codex could not name who called it — the callback was uncorrelatable. The
 * control-socket rail carries the envelope in its RPC framing and the mailbox rail serializes
 * it into the body; this rail has neither, so it renders the SAME `formatMetaMailboxBody` SSOT
 * the mailbox uses. Rendered ONCE, before `deliverViaNativePush`, so an Antigravity re-probe
 * retry replays byte-identical content (including its timestamp) instead of a second render.
 * The adapter stays a dumb pipe — its signature is unchanged and it never learns about senders.
 */
export function makeNativePushSend(
	deps: NativePushSendDeps = {},
): (plan: NativePushPlan, lock: LockClaim | null) => Promise<NativePushSendResult> {
	const resolveAdapter = deps.resolveAdapter ?? resolveNativePushAdapter;
	const senderProvider = deps.senderProvider;
	// `_lock` is named for the hand contract but NEVER read — native-push owns/releases no lock.
	return async (plan: NativePushPlan, _lock: LockClaim | null): Promise<NativePushSendResult> => {
		// The target Home claim the decider took, if any. It is settled exactly once below: released
		// when nothing reached the adapter or the send was accepted, unknown when the send threw.
		const permit = plan.targetPermit;
		let content: string;
		let adapter: NativePushAdapter;
		try {
			// Resolve the sender BEFORE the adapter is resolved or touched: a provider throw must
			// reject this send with nothing injected, not leave a half-delivered conversation.
			const sender = senderProvider?.();
			content = sender ? formatMetaMailboxBody(sender, plan.message, plan.wantsReply) : plan.message;
			adapter = resolveAdapter(plan.backend);
		} catch (err) {
			// Only a send holding a target Home claim is typed not dispatched; any other keeps its throw.
			if (permit === undefined) throw err;
			let unsettled: string | undefined;
			try {
				permit.settle("released");
			} catch (settleErr) {
				unsettled = settleErr instanceof Error ? settleErr.message : String(settleErr);
			}
			throw new NotDispatchedError(err, unsettled);
		}
		let result: NativePushSendResult;
		try {
			result = await deliverViaNativePush(adapter, plan.route, plan.nativeSessionId, content);
		} catch (err) {
			// The adapter was called, so the vendor may have taken it: the claim stays as unknown.
			if (permit === undefined) throw err;
			try {
				permit.settle("unknown");
			} catch (settleErr) {
				const detail = settleErr instanceof Error ? settleErr.message : String(settleErr);
				throw new AggregateError(
					[err, settleErr],
					`${err instanceof Error ? err.message : String(err)}; the target Home claim could not be kept as unknown ` +
						`(${detail}): its claim state is unsettled — do not resend this message`,
				);
			}
			throw err;
		}
		if (permit === undefined) return result;
		try {
			permit.settle("released");
			return { ...result, targetPermit: "released" };
		} catch (settleErr) {
			return {
				...result,
				targetPermit: "settlement-failed",
				targetPermitDetail: settleErr instanceof Error ? settleErr.message : String(settleErr),
			};
		}
	};
}
