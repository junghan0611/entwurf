/**
 * entwurf-v2-handoff — what one v2 dispatch is KNOWN to have done, read from the runner's
 * outcome-rich result (`EntwurfV2RunResult`), never from the rendered line.
 *
 * Two independent axes, because a lock that failed to release says nothing about the message:
 *
 *  - `handoff` — the message.
 *      `rejected`  no receiver took it: a decider reject before any send, a receiver's in-band
 *                  refusal, a dead-socket re-resolve that found no route, or a native-push send
 *                  typed not dispatched under a target Home claim (a hand that failed before any
 *                  adapter call, `notDispatched`; a decider that threw after the admission,
 *                  `not-dispatched`).
 *      `accepted`  a receiver took it at a named boundary, a mailbox `.msg` was written, or the
 *                  native-push vendor acknowledged it.
 *      `unknown`   it may or may not have been taken: a `steer-unknown` boundary, or any hand that
 *                  threw (a stalled socket, a mailbox enqueue that failed partway or timed out, a
 *                  native-push send whose acknowledgement was lost).
 *  - `lock` — the per-target dispatch lock THIS call took, afterwards. It says nothing about a
 *    lock another dispatcher holds: a `target-locked` reject leaves that holder's lock in place.
 *      `not-held`        this call holds none: a lock-free rail, or a decider reject (the decider
 *                        releases any lock it took before it returns a reject; a release throw
 *                        there propagates instead of producing a result).
 *      `released`        the control-socket hand released this call's lock after a terminal result.
 *      `release-failed`  the send reached a terminal result and the release then threw (N1); the
 *                        `handoff` axis still reads that result, as far as it is determined.
 *      `unreported`      the control-socket send failed; the hand releases and rethrows the send
 *                        error, and a release failure there is not reported.
 *
 * There is no retry field, and neither axis grants a resend. `rejected` says only that this
 * attempt was not taken; whether to send again is not decided here (#120 P2, N1).
 */

import type { AcceptanceBoundary } from "./control-send-receipt.ts";
import type { EntwurfV2RunResult } from "./entwurf-v2-runner.ts";
import type { SendFinalOutcome } from "./entwurf-v2-send.ts";

export type EntwurfV2Handoff = "rejected" | "accepted" | "unknown";
export type EntwurfV2LockAfter = "not-held" | "released" | "release-failed" | "unreported";

export interface EntwurfV2HandoffVerdict {
	readonly handoff: EntwurfV2Handoff;
	readonly lock: EntwurfV2LockAfter;
	/** `null` for a decider reject: no hand ran. */
	readonly transport: "control-socket" | "meta-mailbox" | "native-push" | null;
}

/** Every acceptance boundary, named one by one. A new member is a compile error here, never a
 * silent acceptance. */
function boundaryHandoff(boundary: AcceptanceBoundary): EntwurfV2Handoff {
	switch (boundary) {
		case "sent":
		case "queued-steer":
		case "queued-follow-up":
		case "steer-in-turn":
		case "accepted-unknown-boundary":
			return "accepted";
		case "steer-unknown":
			// The steer left and whether the receiver took it is unknown (never retried).
			return "unknown";
		default: {
			const exhaustive: never = boundary;
			return exhaustive;
		}
	}
}

/**
 * A control-socket terminal outcome, read only as far as the hand determined it. The boundary
 * pairs production makes (entwurf-v2-send.ts): every completed RPC success passes
 * `requireBoundary`, which throws on an answer without one and so finalizes as `failed`. A `sent`
 * therefore always carries a boundary, and so does a `fallback-sent` a re-resolved socket answered.
 * A `fallback-sent` without one is the mailbox leg, which wrote a `.msg`. A `sent` without one is
 * not produced, and is read as nothing determined.
 */
function controlHandoff(outcome: SendFinalOutcome, boundary: AcceptanceBoundary | undefined): EntwurfV2Handoff {
	switch (outcome) {
		case "rejected":
			return "rejected";
		case "failed":
			// The hand throws on `failed`; a result carrying it is read as nothing determined.
			return "unknown";
		case "sent":
			return boundary === undefined ? "unknown" : boundaryHandoff(boundary);
		case "fallback-sent":
			return boundary === undefined ? "accepted" : boundaryHandoff(boundary);
		default: {
			const exhaustive: never = outcome;
			return exhaustive;
		}
	}
}

export function classifyEntwurfV2Handoff(result: EntwurfV2RunResult): EntwurfV2HandoffVerdict {
	switch (result.kind) {
		case "rejected":
			return { handoff: "rejected", lock: "not-held", transport: null };
		case "executed": {
			const o = result.outcome;
			switch (o.transport) {
				case "control-socket":
					return { handoff: controlHandoff(o.outcome, o.boundary), lock: "released", transport: o.transport };
				case "meta-mailbox":
				case "native-push":
					return { handoff: "accepted", lock: "not-held", transport: o.transport };
				default: {
					const exhaustive: never = o;
					return exhaustive;
				}
			}
		}
		case "not-dispatched":
			// The decider threw before any hand, typed: nothing was sent and no lock is held.
			return { handoff: "rejected", lock: "not-held", transport: result.transport };
		case "execution-failed": {
			const transport = result.transport;
			if (transport !== "control-socket") {
				// A native-push hand that failed before any adapter call sent nothing: no receiver took it.
				return { handoff: result.notDispatched === true ? "rejected" : "unknown", lock: "not-held", transport };
			}
			if (result.releaseFailed === true && result.finalizedOutcome !== undefined) {
				return {
					handoff: controlHandoff(result.finalizedOutcome, result.finalizedBoundary),
					lock: "release-failed",
					transport,
				};
			}
			return { handoff: "unknown", lock: "unreported", transport };
		}
		default: {
			const exhaustive: never = result;
			return exhaustive;
		}
	}
}
