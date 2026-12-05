/**
 * entwurf-v2-surface — 5d-3a: the ctx-free SURFACE adapter that joins a surface's raw params
 * to `runEntwurfV2` and renders the outcome-rich result back to a human/tool string. It is the
 * ONE place a surface (the MCP `entwurf_v2` verb — the only one since #125 retired the
 * pi-native copy) crosses into the v2 fence; the MCP bridge (a `.ts`-import consumer) imports
 * it directly. Either way the ctx binding stays OUT of the fence: the caller builds
 * `senderProvider` from its own envelope source and passes it in `opts`.
 *
 * Three exports:
 *   - `toDispatchInput` — surface params → `DispatchInput` (the `wants_reply`→`wantsReply`
 *     snake→camel bridge; `intent` is REQUIRED and passed through verbatim, never inferred
 *     from mode/action — that would blur the F1 ownership contract).
 *   - `renderEntwurfV2Result` — the result union → `{ text, isError }`, surfacing the carry-overs
 *     the surface must NOT drop: a reject's reason+diagnostic, a control `rejectReason` (N3), a
 *     and the N1 delivered+lock-dirty `execution-failed`.
 *   - `runAndRenderEntwurfV2FromSurface` — assemble production deps + run + render, so the root
 *     surface never needs to name the `EntwurfV2RunResult` union (it only sees `{text,isError}`).
 */

import { basename } from "node:path";
import {
	ENTWURF_DELIVERY_RESULT_CLAUSES,
	ENTWURF_REJECT_HINTS,
	ENTWURF_SLOTTED_REJECT_HINTS,
} from "./agent-guidance.ts";
import { renderAcceptanceDiagnostic } from "./control-send-receipt.ts";
import type { SenderEnvelope } from "./entwurf-control-rpc.ts";
import type { DispatchInput, EntwurfV2Mode } from "./entwurf-v2-decider.ts";
import { classifyEntwurfV2Handoff, type EntwurfV2HandoffVerdict } from "./entwurf-v2-handoff.ts";
import { makeProductionEntwurfV2Deps, type ProductionEntwurfV2Opts } from "./entwurf-v2-production.ts";
import { type EntwurfV2RunResult, runEntwurfV2 } from "./entwurf-v2-runner.ts";
import { FRESH_CUT_PRESCRIPTION } from "./meta-session.ts";

/** The raw shape a surface (pi tool / MCP verb) collects. `wants_reply` is snake_case to
 * match the external `entwurf_v2` convention; the runner sees `wantsReply`. */
export interface SurfaceEntwurfV2Params {
	target: string;
	intent: "fire-and-forget";
	mode?: EntwurfV2Mode;
	wants_reply?: boolean;
	message: string;
}

/** ctx-free run options. The caller (entwurf-control.ts / MCP bridge) builds `senderProvider`
 * from its own envelope source — this module never touches `ExtensionContext`. It is one
 * field: the trust-preflight inputs (`agentDir`/`prefixRoots`, and the `ENTWURF_PREFIX_ROOTS`
 * env SSOT behind them) went with the resume verdict they existed to guard. */
export interface EntwurfV2SurfaceRunOptions {
	senderProvider: () => SenderEnvelope | undefined;
}

/** What the surface renders: the human/tool text + whether it is an error (a non-delivery). */
export interface EntwurfV2SurfaceRendered {
	text: string;
	isError: boolean;
}

/** Surface params → the runner's `DispatchInput`. `wants_reply`→`wantsReply`; `intent` and
 * `message` pass through; `mode`/`wantsReply` are left undefined when absent so the decider's
 * own defaults (follow_up / false) apply — no double-default. */
export function toDispatchInput(params: SurfaceEntwurfV2Params): DispatchInput {
	return {
		target: params.target,
		intent: params.intent,
		message: params.message,
		mode: params.mode,
		wantsReply: params.wants_reply,
	};
}

/**
 * Detour B (B-a) — actionable rendering of an honest reject. The decider is UNCHANGED:
 * a reject stays a reject (Hard Rule 3). This only appends a one-line "what to do instead"
 * to the reject TEXT, so an honest reject stops reading as "delivery impossible". Returns
 * undefined for rejects with no useful next step. Hint English is authored in root ENTWURF.json
 * (#154); the reason switch stays here, and so do the record-less-socket slot value and its
 * concatenation (#154 E1b).
 */
export function actionableRejectHint(reason: string): string | undefined {
	switch (reason) {
		case "dormant-fire-forget-unsupported":
			// The cell that carries the whole cost of the visible-first cut. Naming the real
			// state — the citizen exists and is not running — matters more than ever now that
			// there is no verb behind it: a caller that reads "reject" as "wrong id" goes
			// looking in the wrong place.
			return ENTWURF_REJECT_HINTS["dormant-fire-forget-unsupported"];
		case "indeterminate-no-spawn":
			// The socket probe did not settle, so liveness is UNKNOWN — an unestablished probe
			// is not a measured death, and dispatching into it could double-deliver. Say
			// "the PROBE was inconclusive", never "the socket answered inconclusively":
			// `indeterminate` also covers a probe that got no answer at all, was refused by
			// permissions, or timed out, and "answered" claims a reply that may never have
			// existed. The wire id is FROZEN and still spells "-no-spawn"; it names the rule
			// (never dispatch into an indeterminate target), not a capability that still
			// exists. So the hint's job is to say plainly what did NOT happen: nothing
			// delivered, nothing started.
			return ENTWURF_REJECT_HINTS["indeterminate-no-spawn"];
		case "native-push-target-dead":
			// The adapter probe found no live native host serving this conversation/thread. Stays
			// backend-neutral: agy speaks conversations over an LS port, Codex threads over an
			// app-server socket, and this hint is read by callers of both.
			return ENTWURF_REJECT_HINTS["native-push-target-dead"];
		case "native-push-probe-indeterminate":
			// Native host up, but nothing served this conversation/thread — inconclusive, not a
			// hard dead. Backend-neutral for the same reason as the dead cell above.
			return ENTWURF_REJECT_HINTS["native-push-probe-indeterminate"];
		case "native-push-paused":
			// #152: a policy refusal, not a liveness verdict — this dispatch probed and sent nothing.
			return ENTWURF_REJECT_HINTS["native-push-paused"];
		case "backend-retired":
			// OMP removal: a record fact about the product, not a liveness verdict — nothing was probed.
			return ENTWURF_REJECT_HINTS["backend-retired"];
		case "renew-in-progress":
			// #151 R-2: the record marks a /renew transition — a record fact, not a liveness verdict.
			return ENTWURF_REJECT_HINTS["renew-in-progress"];
		case "openclaw-target-home-not-admitted":
			// The target's OpenClaw Home refused admission before the probe — nothing was probed or sent.
			return ENTWURF_REJECT_HINTS["openclaw-target-home-not-admitted"];
		case "record-less-socket": {
			// #50 C4: name the true cause AND the fix — a bare socket is a diagnostic
			// state, not an addressable citizen (the record is the address). The text on either
			// side of the fix command is authored in root ENTWURF.json; the command itself stays
			// with its owner (meta-session.ts), so the root file never copies it.
			const hint = ENTWURF_SLOTTED_REJECT_HINTS["record-less-socket"];
			return `${hint.beforeFreshCutPrescription}${FRESH_CUT_PRESCRIPTION}${hint.afterFreshCutPrescription}`;
		}
		default:
			return undefined;
	}
}

/** Render the outcome-rich result to `{ text, isError }`. A reject or a thrown/failed/dirty
 * delivery is `isError:true`; a sent/fallback-sent/enqueued/observed delivery is `isError:false`.
 * A control in-band `rejected` is a non-delivery (isError:true) and carries N3 `rejectReason`
 * when present. */
export function renderEntwurfV2Result(result: EntwurfV2RunResult): EntwurfV2SurfaceRendered {
	switch (result.kind) {
		case "rejected": {
			const r = result.receipt;
			let text = `entwurf_v2 rejected: ${r.reason} (observed liveness: ${r.observedLiveness ?? "n/a"})`;
			const hint = actionableRejectHint(r.reason);
			if (hint) text += `\n  → ${hint}`;
			if (result.diagnostic?.kind === "target-locked") {
				const c = result.diagnostic.conflict;
				text +=
					`\n  target-locked: ${c.lockPath}` +
					`\n  ${c.detail}` +
					(c.holder ? `\n  holder: pid ${c.holder.pid} on ${c.holder.hostname} since ${c.holder.createdAt}` : "");
			}
			// #101 갭 C: name WHICH receiver axis failed. "mailbox-undeliverable" alone sent a
			// caller looking for a dead session when the session was alive and had simply
			// switched to another garden — the predicate knew that and the surface threw it away.
			if (result.diagnostic?.kind === "mailbox-undeliverable") {
				text += `\n  mailbox-undeliverable: ${result.diagnostic.reason}`;
			}
			// The target Home's own words: why it refused, and whether this dispatch's claim on it was
			// left unsettled. Nothing was sent either way; an unsettled claim still says do not resend.
			if (result.diagnostic?.kind === "target-admission") {
				if (result.diagnostic.refusal !== undefined) text += `\n  target Home: ${result.diagnostic.refusal}`;
				if (result.diagnostic.unsettled !== undefined) {
					text +=
						`\n  target Home claim could not be released (${result.diagnostic.unsettled}): ` +
						"its claim state is unsettled — do not resend this message";
				}
			}
			return { text, isError: true };
		}
		case "executed": {
			const o = result.outcome;
			if (o.transport === "control-socket") {
				const delivered = o.outcome === "sent" || o.outcome === "fallback-sent";
				const reason = o.rejectReason ? ` (reason: ${o.rejectReason})` : "";
				// #98 R, fallback leg: a dead socket that re-resolved to the mailbox wrote a
				// `.msg` — name it, exactly as the primary mailbox rail does. Absent on a
				// socket-to-socket retry (no file) and on every non-mailbox outcome, so the
				// line degrades to the bare outcome rather than printing "undefined".
				const enqueued = o.messagePath ? ` (enqueued ${basename(o.messagePath)})` : "";
				if (delivered) {
					// #120 P2 — THE BOUNDARY IS THE RECEIPT, and the route is an annotation.
					// `sent` / `fallback-sent` name which LEG carried the bytes. An operator
					// cannot act on that: for 78 minutes this line said `sent` about a message
					// lying in a queue. So the visible word is what the RECEIVER observed —
					// `sent` only for an idle direct trigger, `queued-steer` /
					// `queued-follow-up` for the two volatile in-process queues, and
					// `accepted-unknown-boundary` when a peer answered success in a shape this
					// build cannot classify. That last one is never spelled with the word
					// "sent": it was accepted, and saying "sent (unknown)" would put back the
					// exact false claim this axis exists to remove.
					//
					// A re-resolved MAILBOX leg has no turn-injection boundary at all — it
					// wrote a durable file — so it says `mailbox-enqueued` rather than a bare
					// route word. The route survives as a separate annotation either way,
					// because "your first socket was dead" is a real thing to have been told.
					const route = o.outcome === "fallback-sent" ? " (via a re-resolved route)" : "";
					// A re-resolved leg with no boundary IS the mailbox leg — that rail reports a
					// durable file instead. A PRIMARY leg with no boundary is structurally
					// impossible (the send hand throws on it), so if one ever arrives here it is
					// named as the acceptance we could not classify rather than dressed as a
					// mailbox file that was never written.
					const boundary =
						o.boundary ?? (o.outcome === "fallback-sent" ? "mailbox-enqueued" : "accepted-unknown-boundary");
					// #163 S7 (SOL D1): what the receiver said beside a steer-* boundary — why its
					// acceptance is unknown, or that the steer's record did not land — already
					// normalized at the wire seam. Still a success: admission does not change.
					const note = renderAcceptanceDiagnostic(o.diagnostic);
					return { text: `entwurf_v2 control-socket → ${boundary}${note}${route}${enqueued}`, isError: false };
				}
				return {
					text: `entwurf_v2 control-socket → ${o.outcome}${reason}${enqueued}`,
					isError: true,
				};
			}
			if (o.transport === "native-push") {
				// direct-inject succeeded; note if the 1-shot re-probe retry fired.
				// A target Home claim that could not be released after an accepted send keeps the
				// delivered line and its exit; it only adds that the claim is unsettled.
				const unsettled =
					o.targetPermit === "settlement-failed"
						? `\n  target Home permit settlement failed (${o.targetPermitDetail ?? "no detail"}); ` +
							"this send's claim state is unsettled — do not resend this message"
						: "";
				return {
					text: `entwurf_v2 native-push → delivered${o.retried ? " (after a 1-shot re-probe retry)" : ""}${unsettled}`,
					isError: false,
				};
			}
			// meta-mailbox. #98 R: name the FILE that was enqueued, so the sender's transcript
			// carries a per-message identifier instead of a bare literal. Only the basename —
			// the directory is `<meta-mailbox>/<target garden id>/`, which the caller already
			// typed. Deliberately NOT a read stamp: at enqueue time `lastReadAt` belongs to the
			// PREVIOUS message, so printing it would claim a read that has not happened.
			// A dep that omits the receipt falls back to the old literal rather than printing
			// "undefined" — the delivery still happened.
			return {
				text: `entwurf_v2 meta-mailbox → enqueued${o.messagePath ? ` (${basename(o.messagePath)})` : ""}`,
				isError: false,
			};
		}
		case "not-dispatched": {
			// The decider's own failure after a target Home admission: named, an error, and nothing sent.
			const unsettled =
				result.unsettled === undefined
					? ""
					: `\n  target Home claim could not be released (${result.unsettled}): ` +
						"its claim state is unsettled — do not resend this message";
			return {
				text: `entwurf_v2 ${result.transport} failed before any send: ${result.error}${unsettled}`,
				isError: true,
			};
		}
		case "execution-failed": {
			if (result.releaseFailed && result.finalizedOutcome) {
				// N1: the send reached a terminal result and `releaseLock` then threw.
				//
				// #120 P2 — THIS LINE USED TO SAY `DELIVERED (<route>)` ABOUT ALL THREE SHAPES THAT
				// REACH IT, and it was wrong about two of them: a `rejected` finalization delivered
				// nothing at all, and a `queued-*` one is sitting in volatile receiver memory. So
				// the same acceptance vocabulary the ordinary receipt uses is named here too — a
				// dirty lock is a reason to be MORE precise about what happened, not less, because
				// the operator is about to decide by hand whether anything needs re-sending.
				// The two static clauses are authored in root ENTWURF.json (#154 E1a); this receipt's
				// syntax, branches and slots stay here.
				const what =
					result.finalizedOutcome === "rejected"
						? `rejected${result.finalizedRejectReason ? ` (${result.finalizedRejectReason})` : ""} — ${ENTWURF_DELIVERY_RESULT_CLAUSES["finalized-rejected"]}`
						: `${result.finalizedBoundary ?? "mailbox-enqueued"}${
								result.finalizedMessagePath ? ` (enqueued ${basename(result.finalizedMessagePath)})` : ""
							}`;
				return {
					text:
						`entwurf_v2 ${result.transport} finalized as ${what}, and ` +
						`${ENTWURF_DELIVERY_RESULT_CLAUSES["dirty-lock"]}\n  error: ${result.error}`,
					isError: true,
				};
			}
			return {
				text: `entwurf_v2 ${result.transport} execution failed: ${result.error} (retry-safe: ${result.retrySafe})`,
				isError: true,
			};
		}
	}
}

/** One result read two ways: the typed handoff verdict a caller acts on, and the line it shows.
 * The verdict is classified from the result itself, never parsed back out of the rendered text. */
export interface EntwurfV2SurfaceRead {
	verdict: EntwurfV2HandoffVerdict;
	rendered: EntwurfV2SurfaceRendered;
}

export function readEntwurfV2Result(result: EntwurfV2RunResult): EntwurfV2SurfaceRead {
	return { verdict: classifyEntwurfV2Handoff(result), rendered: renderEntwurfV2Result(result) };
}

/** Assemble production deps, run the v2 dispatch once, and read its result both ways. */
export async function runEntwurfV2HandoffFromSurface(
	params: SurfaceEntwurfV2Params,
	opts: EntwurfV2SurfaceRunOptions,
): Promise<EntwurfV2SurfaceRead> {
	const prodOpts: ProductionEntwurfV2Opts = { senderProvider: opts.senderProvider };
	const result = await runEntwurfV2(toDispatchInput(params), makeProductionEntwurfV2Deps(prodOpts));
	return readEntwurfV2Result(result);
}

/**
 * Assemble production deps, run the v2 dispatch, and render the result. The root surface only
 * ever sees `{ text, isError }` — it never names the `EntwurfV2RunResult` union — so the v2
 * fence types stay behind this one entry point.
 */
export async function runAndRenderEntwurfV2FromSurface(
	params: SurfaceEntwurfV2Params,
	opts: EntwurfV2SurfaceRunOptions,
): Promise<EntwurfV2SurfaceRendered> {
	return (await runEntwurfV2HandoffFromSurface(params, opts)).rendered;
}
