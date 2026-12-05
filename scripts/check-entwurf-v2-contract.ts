/**
 * check-entwurf-v2-contract — deterministic gate for 0.11 Stage 0 step 4-pre:
 * the FROZEN entwurf_v2 contract (동결결정 10 + 버킷 B F1/F4/F6 + Fable R1-R5).
 *
 * This gate IS the executable proof F6 demands ("산문 금지"): the intent×liveness
 * decision table is a constant, and the "table cell ↔ dispatch receipt"
 * round-trip is asserted exhaustively — so the contract is enforced by code, not
 * by prose. Pure; no backend, no socket, no API.
 *
 * Proves:
 *   - R1 domain guard: the control-socket domain currently contains pi; claude-code / codex /
 *     antigravity are `unsupported` — NEVER folded into dead/indeterminate.
 *   - the 6-cell table is exhaustive and every cell is a SINGLE verdict (Q2):
 *     ONE allow cell (ff+live=send) plus two rejects — the visible-first cut removed the
 *     `owned-outcome` row, and with it the only resume/spawn verdict the table had.
 *   - N1/F3: an indeterminate target never spawns (both intents reject it).
 *   - F-mailbox: an `unsupported` citizen routes through a SEPARATE intent-keyed
 *     mailbox mini-table (NOT the 6-cell table): ff+deliverable → meta-mailbox/
 *     ack-only, ff+undeliverable → mailbox-undeliverable (fail-closed),
 *     Deliverability is a 2nd fact ignored
 *     in-domain (pi). The N2 asymmetry (dormant-pi reject vs unsupported mailbox)
 *     is pinned side-by-side.
 *   - R3: resolveDispatch round-trip — receipt.observedLiveness === input AND
 *     action/transport/ownership/reason === the table cell, every (intent × liveness).
 *   - R5: taxonomy covers the table reasons + pre-claims bad-target /
 *     target-locked (so bucket B F2 won't reopen it), and
 *     is PRE-DISPATCH only (no send-fail-fallback member).
 *   - schema ↔ types drift guard: the pi-schema input/receipt property keysets and
 *     the StringEnum members match the hand-written contract constants.
 */

import assert from "node:assert/strict";
import {
	DISPATCH_LIVENESSES,
	DISPATCH_TABLE,
	type DispatchLiveness,
	dispatchLivenessOf,
	ENTWURF_INTENTS,
	ENTWURF_V2_ACTIONS,
	ENTWURF_V2_MODES,
	ENTWURF_V2_OWNERSHIPS,
	ENTWURF_V2_REJECT_REASONS,
	ENTWURF_V2_TRANSPORTS,
	FACT_LIVENESSES,
	type FactLiveness,
	factLivenessOf,
	isLivenessSupported,
	isPreProbeReject,
	LIVENESS_DOMAIN_BACKENDS,
	makeRejectReceipt,
	NATIVE_PUSH_BACKENDS,
	NATIVE_PUSH_DISPATCH_TABLE,
	NATIVE_PUSH_REJECT_REASONS,
	type NativePushLiveness,
	nativePushSupported,
	PRE_PROBE_REJECT_REASONS,
	RESOLVER_REJECT_REASONS,
	rejectObservedLivenessWellFormed,
	resolveDispatch,
	resolveNativePushDispatch,
	UNSUPPORTED_DISPATCH_TABLE,
} from "../pi-extensions/lib/entwurf-v2-contract.ts";
import {
	EntwurfV2InputSchema,
	EntwurfV2ReceiptRejectSchema,
	EntwurfV2ReceiptSchema,
	EntwurfV2ReceiptSuccessSchema,
} from "../pi-extensions/lib/entwurf-v2-contract-schema.ts";
import { SESSION_ID_RE } from "../pi-extensions/lib/session-id.js";
import type { SocketLiveness } from "../pi-extensions/lib/socket-probe.ts";

let passed = 0;
function ok(label: string, cond: boolean): void {
	assert.ok(cond, label);
	console.log(`  ok    ${label}`);
	passed++;
}
function eq(label: string, actual: unknown, expected: unknown): void {
	assert.deepStrictEqual(actual, expected, label);
	console.log(`  ok    ${label}`);
	passed++;
}

// Pull the literal members out of a StringEnum / Optional(StringEnum) schema,
// whichever shape the schema builder emits — so the schema↔const drift guard is real.
function enumValues(schema: unknown): string[] {
	const s = schema as { enum?: unknown[]; anyOf?: { const?: unknown }[] };
	if (Array.isArray(s?.enum)) return s.enum.map(String);
	if (Array.isArray(s?.anyOf)) return s.anyOf.map((m) => String(m.const));
	return [];
}

const SOCKET_LIVENESSES = ["alive", "dead", "indeterminate"] as const;

// ── R1: control-socket capability domain — currently pi ────────────────────
eq("domain: pi is supported", isLivenessSupported("pi"), true);
eq("domain: claude-code unsupported (self-fetch, no socket)", isLivenessSupported("claude-code"), false);
eq("domain: codex unsupported (no probe surface yet)", isLivenessSupported("codex"), false);
eq("domain: antigravity unsupported", isLivenessSupported("antigravity"), false);

// ── R1: factLivenessOf — out-of-domain → unsupported, never dead/indeterminate ──
eq("fact: pi+alive → alive", factLivenessOf("pi", "alive"), "alive");
eq("fact: pi+dead → dead", factLivenessOf("pi", "dead"), "dead");
eq("fact: pi+indeterminate → indeterminate", factLivenessOf("pi", "indeterminate"), "indeterminate");
eq("fact: pi+no-probe → indeterminate (no proof, never coerced to dead)", factLivenessOf("pi", null), "indeterminate");
eq("fact: claude-code → unsupported (NOT folded into dead, R1)", factLivenessOf("claude-code", "alive"), "unsupported");
eq("fact: codex+no-probe → unsupported (NOT indeterminate)", factLivenessOf("codex", null), "unsupported");

// ── dispatchLivenessOf: socket result → routing axis ───────────────────────
eq("dispatch-liveness: alive → live", dispatchLivenessOf("alive"), "live");
eq("dispatch-liveness: dead → dormant", dispatchLivenessOf("dead"), "dormant");
eq("dispatch-liveness: indeterminate → indeterminate", dispatchLivenessOf("indeterminate"), "indeterminate");

// ── 6-cell table: exhaustive + single verdict per cell (Q2) ────────────────
let allowCells = 0;
let rejectCells = 0;
for (const intent of ENTWURF_INTENTS) {
	for (const dl of DISPATCH_LIVENESSES) {
		const cell = DISPATCH_TABLE[intent]?.[dl as DispatchLiveness];
		ok(`table[${intent}][${dl}] present`, cell != null);
		if (cell.action === "reject") {
			rejectCells++;
			ok(
				`table[${intent}][${dl}] reject = single verdict (reason, no transport)`,
				"reason" in cell && !("transport" in cell),
			);
			ok(
				`table[${intent}][${dl}] reason in taxonomy`,
				(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes(cell.reason),
			);
		} else {
			allowCells++;
			ok(
				`table[${intent}][${dl}] allow = single verdict (transport+ownership, no reason)`,
				"transport" in cell && "ownership" in cell && !("reason" in cell),
			);
		}
	}
}
eq("table has 3 cells (1 intent × 3 liveness)", allowCells + rejectCells, 3);
eq("post-cut: exactly 1 allow cell (fire-and-forget × live)", allowCells, 1);
eq("post-cut: exactly 2 reject cells (dormant, indeterminate)", rejectCells, 2);

// the two allow cells are exactly the intended ones
eq("allow: fire-and-forget+live = send/control-socket/ack-only", DISPATCH_TABLE["fire-and-forget"].live, {
	action: "send",
	transport: "control-socket",
	ownership: "ack-only",
});

// ── N1/F3: an indeterminate target is never dispatched into ────────────────
for (const intent of ENTWURF_INTENTS) {
	const cell = DISPATCH_TABLE[intent].indeterminate;
	eq(`N1: ${intent}+indeterminate = reject(indeterminate-no-spawn)`, cell, {
		action: "reject",
		reason: "indeterminate-no-spawn",
	});
}

// ── N2: fire-and-forget+dormant = reject-for-now ───────────────────────────
eq("N2: fire-and-forget+dormant = reject(dormant-fire-forget-unsupported)", DISPATCH_TABLE["fire-and-forget"].dormant, {
	action: "reject",
	reason: "dormant-fire-forget-unsupported",
});

// ── R3: resolveDispatch round-trip — table cell ↔ receipt, every cell ──────
// In-domain (pi) liveness is authoritative; the F-mailbox deliverability fact is
// IGNORED here, so the verdict is identical for deliverable true/false.
for (const intent of ENTWURF_INTENTS) {
	for (const sl of SOCKET_LIVENESSES as readonly SocketLiveness[]) {
		const cell = DISPATCH_TABLE[intent][dispatchLivenessOf(sl)];
		for (const deliverable of [true, false]) {
			const receipt = resolveDispatch(intent, sl, deliverable);
			ok(
				`round-trip ${intent}/${sl} (deliverable=${deliverable}): observedLiveness === input`,
				receipt.observedLiveness === sl,
			);
			if (cell.action === "reject") {
				ok(
					`round-trip ${intent}/${sl} (deliverable=${deliverable}): receipt reject matches cell`,
					receipt.ok === false && receipt.reason === cell.reason,
				);
			} else {
				ok(
					`round-trip ${intent}/${sl} (deliverable=${deliverable}): receipt allow matches cell`,
					receipt.ok === true &&
						receipt.action === cell.action &&
						receipt.transport === cell.transport &&
						receipt.ownership === cell.ownership,
				);
			}
		}
	}
}

// ── F-mailbox: unsupported mailbox mini-table — SEPARATE from the 6-cell table ──
// The unsupported domain-guard routes through UNSUPPORTED_DISPATCH_TABLE (intent-
// keyed), NOT the liveness table. Two cells, each a single verdict (Q2).
eq("mini-table: 1 cell (one per intent)", Object.keys(UNSUPPORTED_DISPATCH_TABLE).length, 1);
eq(
	"mini-table[fire-and-forget] = send/meta-mailbox/ack-only (deliverable path)",
	UNSUPPORTED_DISPATCH_TABLE["fire-and-forget"],
	{
		action: "send",
		transport: "meta-mailbox",
		ownership: "ack-only",
	},
);

// ── F-mailbox: resolveDispatch over the deliverability axis ────────────────
// fire-and-forget + deliverable → meta-mailbox send (NOT reject); ack-only +
// observedLiveness stays `unsupported` (transport says it went to the mailbox).
eq(
	"F-mailbox: ff+unsupported+deliverable → send/meta-mailbox/ack-only",
	resolveDispatch("fire-and-forget", "unsupported" as FactLiveness, true),
	{
		ok: true,
		action: "send",
		transport: "meta-mailbox",
		ownership: "ack-only",
		observedLiveness: "unsupported",
	},
);
// fail-closed: unknown/undeliverable → mailbox-undeliverable (distinct reason,
// NOT backend-liveness-unsupported — that would be a lie; the backend has no
// liveness predicate but ff does not need one, the mailbox does).
eq(
	"F-mailbox: ff+unsupported+UNdeliverable → reject(mailbox-undeliverable)",
	resolveDispatch("fire-and-forget", "unsupported" as FactLiveness, false),
	{
		ok: false,
		reason: "mailbox-undeliverable",
		observedLiveness: "unsupported",
	},
);

// ── N2 asymmetry — the two tables are NOT contradictory ────────────────────
// fire-and-forget+dormant-PI = reject (confirmed not-running → enqueue is silent
// pileup) vs fire-and-forget+unsupported-CITIZEN = mailbox (unknown liveness,
// best-effort doorbell is the honest most). Asserted side-by-side so the gate
// pins the intended asymmetry, not an accident.
ok(
	"N2: ff+dormant-pi rejects but ff+unsupported-deliverable sends to mailbox (intended asymmetry)",
	resolveDispatch("fire-and-forget", "dead" as FactLiveness, true).ok === false &&
		resolveDispatch("fire-and-forget", "unsupported" as FactLiveness, true).ok === true,
);

// ── Delivery transports: exact set; process launch is not a receipt rail ───
eq(
	"[QK:V2-DELIVERY-EXCLUDES-MUX] transport enum is the exact four delivery outcomes; mux launch handles stay out",
	[...ENTWURF_V2_TRANSPORTS],
	["control-socket", "meta-mailbox", "native-push"],
);

// ── F-mailbox: transport + taxonomy members present ────────────────────────
ok(
	"transport: meta-mailbox present (F-mailbox liveness-free delivery)",
	(ENTWURF_V2_TRANSPORTS as readonly string[]).includes("meta-mailbox"),
);
// guardrail enforced by code (NEXT.md "6칸표에 mailbox 굽지 말 것"): meta-mailbox
// lives ONLY in the unsupported mini-table, never in an in-domain liveness cell.
for (const intent of ENTWURF_INTENTS) {
	for (const dl of DISPATCH_LIVENESSES) {
		const cell = DISPATCH_TABLE[intent][dl as DispatchLiveness];
		ok(
			`guard: DISPATCH_TABLE[${intent}][${dl}] is NOT meta-mailbox (mailbox stays out of the 6-cell table)`,
			cell.action === "reject" || cell.transport !== "meta-mailbox",
		);
	}
}
ok(
	"taxonomy: mailbox-undeliverable present (F-mailbox fail-closed; pre-claimed for pi-backend future-risk)",
	(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes("mailbox-undeliverable"),
);
ok(
	"taxonomy: mailbox-undeliverable is a resolver reason (in RESOLVER_REJECT_REASONS)",
	(RESOLVER_REJECT_REASONS as readonly string[]).includes("mailbox-undeliverable"),
);

// ── native-push (봉인 1/2/4): a THIRD table, disjoint from pi socket + mailbox ──
const NATIVE_PUSH_LIVENESSES = ["alive", "dead", "indeterminate"] as const;

// domain: antigravity and Codex are native-push; pi/claude-code are NOT; the domain
// is DISJOINT from pi socket liveness (a backend is never in both rails).
eq("native-push domain: antigravity supported", nativePushSupported("antigravity"), true);
eq("native-push domain: pi is NOT native-push (it is pi-socket)", nativePushSupported("pi"), false);
eq(
	"native-push domain: claude-code is NOT native-push (self-fetch mailbox)",
	nativePushSupported("claude-code"),
	false,
);
eq("native-push domain: Codex supported", nativePushSupported("codex"), true);
eq("native-push domain: NATIVE_PUSH_BACKENDS exact", [...NATIVE_PUSH_BACKENDS], ["antigravity", "codex", "openclaw"]);
ok(
	"native-push ∩ pi-socket liveness domain = ∅ (separate rails)",
	!NATIVE_PUSH_BACKENDS.some((b) => (LIVENESS_DOMAIN_BACKENDS as readonly string[]).includes(b)),
);

// transport present + stays OUT of the pi 6-cell table (like meta-mailbox).
ok(
	"transport: native-push present (direct-inject into a live app-server conversation)",
	(ENTWURF_V2_TRANSPORTS as readonly string[]).includes("native-push"),
);
for (const intent of ENTWURF_INTENTS) {
	for (const dl of DISPATCH_LIVENESSES) {
		const cell = DISPATCH_TABLE[intent][dl as DispatchLiveness];
		ok(
			`guard: DISPATCH_TABLE[${intent}][${dl}] is NOT native-push (native-push stays out of the pi 6-cell table)`,
			cell.action === "reject" || cell.transport !== "native-push",
		);
	}
}

// NATIVE_PUSH_DISPATCH_TABLE: 6 cells (2 intents × 3 liveness), single verdict each.
{
	let allow = 0;
	let reject = 0;
	for (const intent of ENTWURF_INTENTS) {
		for (const lv of NATIVE_PUSH_LIVENESSES) {
			const cell = NATIVE_PUSH_DISPATCH_TABLE[intent]?.[lv as NativePushLiveness];
			ok(`native-push table[${intent}][${lv}] present`, cell != null);
			if (cell.action === "reject") {
				reject++;
				ok(
					`native-push table[${intent}][${lv}] reason in taxonomy`,
					(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes(cell.reason),
				);
			} else {
				allow++;
			}
		}
	}
	eq("native-push table has 3 cells (1 intent × 3 liveness)", allow + reject, 3);
	eq("native-push: exactly 1 allow cell (fire-and-forget × alive)", allow, 1);
	eq("native-push: exactly 2 reject cells (dead, indeterminate)", reject, 2);
}
// the one allow cell + the intended reject reasons.
eq("native-push allow: ff+alive = send/native-push/ack-only", NATIVE_PUSH_DISPATCH_TABLE["fire-and-forget"].alive, {
	action: "send",
	transport: "native-push",
	ownership: "ack-only",
});
eq("native-push: ff+dead = reject(native-push-target-dead)", NATIVE_PUSH_DISPATCH_TABLE["fire-and-forget"].dead, {
	action: "reject",
	reason: "native-push-target-dead",
});
eq(
	"native-push: ff+indeterminate = reject(native-push-probe-indeterminate)",
	NATIVE_PUSH_DISPATCH_TABLE["fire-and-forget"].indeterminate,
	{ action: "reject", reason: "native-push-probe-indeterminate" },
);
// The removed `owned-outcome` row rejected native-push-no-resume-authority on every
// liveness. Its reason left the taxonomy with the intent, so assert it is gone rather
// than leaving a cell that proves retired behavior.
ok(
	"native-push: the no-resume-authority reason left the taxonomy with the owned-outcome intent",
	!(NATIVE_PUSH_REJECT_REASONS as readonly string[]).includes("native-push-no-resume-authority") &&
		!(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes("native-push-no-resume-authority"),
);
// resolveNativePushDispatch round-trip: observedLiveness === probed value, verdict === cell.
for (const intent of ENTWURF_INTENTS) {
	for (const lv of NATIVE_PUSH_LIVENESSES as readonly NativePushLiveness[]) {
		const cell = NATIVE_PUSH_DISPATCH_TABLE[intent][lv];
		const receipt = resolveNativePushDispatch(intent, lv);
		ok(
			`native-push round-trip ${intent}/${lv}: observedLiveness === probed value (post-probe stamp)`,
			receipt.observedLiveness === lv,
		);
		if (cell.action === "reject") {
			ok(
				`native-push round-trip ${intent}/${lv}: receipt reject matches cell`,
				receipt.ok === false && receipt.reason === cell.reason,
			);
		} else {
			ok(
				`native-push round-trip ${intent}/${lv}: receipt allow matches cell (native-push send)`,
				receipt.ok === true &&
					receipt.action === "send" &&
					receipt.transport === "native-push" &&
					receipt.ownership === "ack-only",
			);
		}
	}
}
// every native-push reject reason is post-probe (non-null) and in the master taxonomy.
for (const r of NATIVE_PUSH_REJECT_REASONS) {
	ok(`native-push taxonomy: '${r}' is in the enum`, (ENTWURF_V2_REJECT_REASONS as readonly string[]).includes(r));
	ok(`native-push: '${r}' is post-probe (non-null observedLiveness required)`, !isPreProbeReject(r));
	ok(
		`native-push: '${r}' is NOT a pi/mailbox resolver reason (separate table)`,
		!(RESOLVER_REJECT_REASONS as readonly string[]).includes(r),
	);
}

// ── R5: taxonomy coverage + pre-claims + pre-dispatch scope ────────────────
for (const r of RESOLVER_REJECT_REASONS) {
	ok(`taxonomy: resolver reason '${r}' is in the enum`, (ENTWURF_V2_REJECT_REASONS as readonly string[]).includes(r));
}
for (const pre of ["bad-target", "target-locked"]) {
	ok(
		`taxonomy: pre-claim '${pre}' present (R5 — bucket B won't reopen)`,
		(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes(pre),
	);
}
eq("taxonomy: no duplicate reasons", new Set(ENTWURF_V2_REJECT_REASONS).size, ENTWURF_V2_REJECT_REASONS.length);
ok(
	"taxonomy: pre-dispatch only (no send-fail-fallback member)",
	!ENTWURF_V2_REJECT_REASONS.some((r) => /fallback|transport-fail|send-fail/.test(r)),
);

// ── F3: target-address-conflict — named reason, pre-resolver (not RESOLVER_) ──
// A quarantined gid (garden-id-socket-conflict / symlinked socket) resolves to
// two receivers; dispatch refuses. It is the ONLY in-band honest channel for a
// dispatch-level identity-split (a v2 caller sees only the receipt, not the
// listing diagnostic). Lives with bad-target/target-locked as a pre-resolver
// reject — NOT a member of RESOLVER_REJECT_REASONS (the 6-cell + mini-table set).
ok(
	"F3: taxonomy has target-address-conflict (named, in-band honest channel)",
	(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes("target-address-conflict"),
);
ok(
	"F3: target-address-conflict is NOT a resolver reason (pre-resolver, like bad-target)",
	!(RESOLVER_REJECT_REASONS as readonly string[]).includes("target-address-conflict"),
);

// ── ？6: reject observedLiveness = required-nullable, reason-dependent ──────
// Pre-probe rejects (decided before any liveness probe) carry observedLiveness =
// null; every other reject + every success carries a non-null FactLiveness. The
// split is reason-dependent, so the receipt schema's blanket `FactLiveness | null`
// cannot enforce it — these semantic fixtures (the SSOT predicate the 5b decider
// mints against) do.
eq(
	"？6: PRE_PROBE_REJECT_REASONS = bad-target/target-locked/target-address-conflict/record-less-socket/native-push-paused/backend-retired/openclaw-target-home-not-admitted/renew-in-progress",
	[...PRE_PROBE_REJECT_REASONS],
	[
		"bad-target",
		"target-locked",
		"target-address-conflict",
		"record-less-socket",
		"native-push-paused",
		"backend-retired",
		"openclaw-target-home-not-admitted",
		"renew-in-progress",
	],
);
// the partition is exhaustive + disjoint: every reject reason is pre-probe XOR not.
for (const r of ENTWURF_V2_REJECT_REASONS) {
	const pre = (PRE_PROBE_REJECT_REASONS as readonly string[]).includes(r);
	eq(`？6: isPreProbeReject('${r}') matches the const partition`, isPreProbeReject(r), pre);
}
// the RESOLVER reasons are all POST-probe (resolveDispatch always has a real
// liveness in hand) — none may be pre-probe, so all require non-null.
for (const r of RESOLVER_REJECT_REASONS) {
	ok(`？6: resolver reason '${r}' is post-probe (non-null observedLiveness required)`, !isPreProbeReject(r));
}
// untrusted-fail-fast is GONE from the taxonomy: preflight ran only behind the resume
// verdict, so the reject it produced left with that verdict. Asserting its absence keeps
// the enum honest — a reason nothing can emit is not a reason.
ok(
	"taxonomy: untrusted-fail-fast is gone (its only producer was the removed resume verdict)",
	!(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes("untrusted-fail-fast"),
);

// #50 C4: record-less-socket — a gid-shaped non-symlink control socket with NO
// meta-record. The record is the sole address authority, so this is refused for
// EVERY intent BEFORE any lock/probe (pre-probe, null liveness) as a migration/
// diagnostic state — never the `bad-target` (absent) lie, and never dispatchable
// (the retired A1 socket-only acceptance and its post-probe
// socket-only-no-resume-authority guard are gone from the enum).
ok(
	"taxonomy: record-less-socket is in the enum",
	(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes("record-less-socket"),
);
ok("？6: record-less-socket is pre-probe (#50 C4 — no citizen, no probe)", isPreProbeReject("record-less-socket"));
ok(
	"taxonomy: record-less-socket is NOT a resolver reason (target-resolution stage, not a table cell)",
	!(RESOLVER_REJECT_REASONS as readonly string[]).includes("record-less-socket"),
);

// openclaw-target-home-not-admitted — the target's provisioned OpenClaw Home refused the send's
// admission (or the record changed under it). The decider refuses BEFORE the adapter probe, so it is
// pre-probe (null liveness), never a resolver table cell and never a post-probe native-push outcome.
ok(
	"taxonomy: openclaw-target-home-not-admitted is in the enum",
	(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes("openclaw-target-home-not-admitted"),
);
ok(
	"？6: openclaw-target-home-not-admitted is pre-probe (refused before the adapter probe)",
	isPreProbeReject("openclaw-target-home-not-admitted"),
);
ok(
	"taxonomy: openclaw-target-home-not-admitted is neither a resolver reason nor a post-probe native-push reject",
	!(RESOLVER_REJECT_REASONS as readonly string[]).includes("openclaw-target-home-not-admitted") &&
		!(NATIVE_PUSH_REJECT_REASONS as readonly string[]).includes("openclaw-target-home-not-admitted"),
);

// #152: native-push-paused — a native-push backend paused by policy (antigravity: its LS
// refused entwurf's measured external agentapi calls for a missing CSRF token). The decider refuses it BEFORE
// any adapter probe, so it is pre-probe (null liveness), never a resolver table cell and
// never one of the post-probe native-push outcomes it must not impersonate (dead /
// indeterminate).
ok(
	"taxonomy: native-push-paused is in the enum (#152)",
	(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes("native-push-paused"),
);
ok(
	"？6: native-push-paused is pre-probe (#152 — refused before any adapter probe)",
	isPreProbeReject("native-push-paused"),
);
ok(
	"taxonomy: native-push-paused is NOT a resolver reason (#152)",
	!(RESOLVER_REJECT_REASONS as readonly string[]).includes("native-push-paused"),
);
ok(
	"taxonomy: native-push-paused is NOT a post-probe native-push reject (#152 — not dead, not indeterminate)",
	!(NATIVE_PUSH_REJECT_REASONS as readonly string[]).includes("native-push-paused"),
);
ok(
	"taxonomy: the retired socket-only-no-resume-authority is GONE from the enum (#50 C4)",
	!(ENTWURF_V2_REJECT_REASONS as readonly string[]).includes("socket-only-no-resume-authority"),
);

// rejectObservedLivenessWellFormed: pre-probe ⇒ null only; post-probe ⇒ value only.
for (const r of PRE_PROBE_REJECT_REASONS) {
	ok(`？6: well-formed('${r}', null) = true`, rejectObservedLivenessWellFormed(r, null));
	for (const v of FACT_LIVENESSES) {
		ok(
			`？6: well-formed('${r}', '${v}') = false (pre-probe must not stamp a value)`,
			!rejectObservedLivenessWellFormed(r, v),
		);
	}
}
for (const r of [...RESOLVER_REJECT_REASONS, ...NATIVE_PUSH_REJECT_REASONS]) {
	ok(
		`？6: well-formed('${r}', null) = false (post-probe must carry a value)`,
		!rejectObservedLivenessWellFormed(r, null),
	);
	for (const v of FACT_LIVENESSES) {
		ok(`？6: well-formed('${r}', '${v}') = true`, rejectObservedLivenessWellFormed(r, v));
	}
}
// the illegal example from ？6: bad-target with a stamped liveness — schema cannot
// catch it (reason-dependent), the predicate does.
ok(
	"？6: illegal {ok:false, reason:'bad-target', observedLiveness:'indeterminate'} rejected by predicate",
	!rejectObservedLivenessWellFormed("bad-target", "indeterminate"),
);
ok(
	"？6: legal {ok:false, reason:'bad-target', observedLiveness:null} accepted by predicate",
	rejectObservedLivenessWellFormed("bad-target", null),
);
// every reject resolveDispatch actually emits is post-probe with a non-null value
// AND well-formed — it never mints a pre-probe reason (those come from the 5b
// stages that run before the resolver).
for (const intent of ENTWURF_INTENTS) {
	for (const lv of FACT_LIVENESSES) {
		for (const deliverable of [true, false]) {
			const receipt = resolveDispatch(intent, lv as FactLiveness, deliverable);
			if (receipt.ok === false) {
				ok(
					`？6: resolveDispatch(${intent}/${lv}/${deliverable}) reject is post-probe + well-formed`,
					!isPreProbeReject(receipt.reason) &&
						receipt.observedLiveness !== null &&
						rejectObservedLivenessWellFormed(receipt.reason, receipt.observedLiveness),
				);
			}
		}
	}
}

// ── ？6 enforcement: makeRejectReceipt is the ONLY sanctioned reject mint ───
// A pure predicate cannot force a caller to consult it (Fable 4): 5b could
// hand-assemble an ill-formed reject the blanket schema accepts. makeRejectReceipt
// THROWS on a violation, so routing every reject through it makes the bypass
// surface zero. Prove: pre-probe accepts null + rejects any value; post-probe
// accepts every value + rejects null; and resolveDispatch's own mints are exactly
// what the constructor would have produced (the in-resolver path uses it too).
for (const r of PRE_PROBE_REJECT_REASONS) {
	eq(`makeRejectReceipt('${r}', null) → well-formed reject`, makeRejectReceipt(r, null), {
		ok: false,
		reason: r,
		observedLiveness: null,
	});
	for (const v of FACT_LIVENESSES) {
		assert.throws(
			() => makeRejectReceipt(r, v),
			/ill-formed reject/,
			`makeRejectReceipt('${r}', '${v}') throws (pre-probe must not stamp a value)`,
		);
		console.log(`  ok    makeRejectReceipt('${r}', '${v}') throws (？6 chokepoint)`);
		passed++;
	}
}
for (const r of [...RESOLVER_REJECT_REASONS, ...NATIVE_PUSH_REJECT_REASONS]) {
	assert.throws(
		() => makeRejectReceipt(r, null),
		/ill-formed reject/,
		`makeRejectReceipt('${r}', null) throws (post-probe must carry a value)`,
	);
	console.log(`  ok    makeRejectReceipt('${r}', null) throws (？6 chokepoint)`);
	passed++;
	for (const v of FACT_LIVENESSES) {
		eq(`makeRejectReceipt('${r}', '${v}') → well-formed reject`, makeRejectReceipt(r, v), {
			ok: false,
			reason: r,
			observedLiveness: v,
		});
	}
}

// ── schema ↔ types drift guard (structural; no @sinclair/value) ────────────
function literalConst(schema: unknown): unknown {
	return (schema as { const?: unknown }).const;
}

// input: keys + R2/F6 garden-id pattern (executable, not prose) + every enum.
eq("input schema keys", Object.keys(EntwurfV2InputSchema.properties), ["target", "intent", "mode", "wantsReply"]);
eq(
	"input.target pattern === SESSION_ID_RE (R2/F6 — typo gid fails schema, never spawns)",
	(EntwurfV2InputSchema.properties.target as { pattern?: string }).pattern,
	SESSION_ID_RE.source,
);
eq("input.intent enum === ENTWURF_INTENTS", enumValues(EntwurfV2InputSchema.properties.intent), [...ENTWURF_INTENTS]);
eq(
	"input.mode enum === ENTWURF_V2_MODES (delivery mode, not ownership)",
	enumValues(EntwurfV2InputSchema.properties.mode),
	[...ENTWURF_V2_MODES],
);

// receipt: a DISCRIMINATED union (anyOf of 2 branches) — proves a flat illegal
// receipt {ok:true, reason:...} cannot validate. success carries the allow
// facets and NO reason; reject carries reason and NONE of the allow facets.
const receiptBranches = (EntwurfV2ReceiptSchema as { anyOf?: unknown[] }).anyOf ?? [];
eq("receipt schema is a 2-branch union (not flat optionals)", receiptBranches.length, 2);

const succ = EntwurfV2ReceiptSuccessSchema.properties;
eq("receipt.success keys", Object.keys(succ), ["ok", "action", "transport", "ownership", "observedLiveness"]);
eq("receipt.success ok literal === true", literalConst(succ.ok), true);
ok("receipt.success has NO reason (illegal {ok:true,reason} excluded)", !("reason" in succ));
eq("receipt.success.action enum === ENTWURF_V2_ACTIONS", enumValues(succ.action), [...ENTWURF_V2_ACTIONS]);
eq("receipt.success.transport enum === ENTWURF_V2_TRANSPORTS", enumValues(succ.transport), [...ENTWURF_V2_TRANSPORTS]);
eq("receipt.success.ownership enum === ENTWURF_V2_OWNERSHIPS", enumValues(succ.ownership), [...ENTWURF_V2_OWNERSHIPS]);
eq("receipt.success.observedLiveness enum === FACT_LIVENESSES (4)", enumValues(succ.observedLiveness), [
	...FACT_LIVENESSES,
]);

const rej = EntwurfV2ReceiptRejectSchema.properties;
eq("receipt.reject keys", Object.keys(rej), ["ok", "reason", "observedLiveness"]);
eq("receipt.reject ok literal === false", literalConst(rej.ok), false);
ok(
	"receipt.reject has NO allow facets (illegal {ok:false,action} excluded)",
	!("action" in rej) && !("transport" in rej) && !("ownership" in rej),
);
eq("receipt.reject.reason enum === ENTWURF_V2_REJECT_REASONS", enumValues(rej.reason), [...ENTWURF_V2_REJECT_REASONS]);
// ？6: reject.observedLiveness is a required-nullable union — union([StringEnum
// (FACT_LIVENESSES), nul()]) — NOT Optional and NOT a bare StringEnum. The
// key is always present (required), the value may be a 4-value liveness OR null.
const rejLiveness = rej.observedLiveness as { anyOf?: { type?: string }[] };
eq("？6: receipt.reject.observedLiveness is a 2-branch union (liveness | null)", rejLiveness.anyOf?.length, 2);
ok(
	"？6: receipt.reject.observedLiveness has a null branch (required-nullable, not optional)",
	(rejLiveness.anyOf ?? []).some((b) => b.type === "null"),
);
const rejLivenessEnumBranch = (rejLiveness.anyOf ?? []).find((b) => b.type !== "null");
eq("？6: receipt.reject.observedLiveness enum branch === FACT_LIVENESSES (4)", enumValues(rejLivenessEnumBranch), [
	...FACT_LIVENESSES,
]);
ok("？6: receipt.reject still has observedLiveness key (required, not optional-dropped)", "observedLiveness" in rej);

// exactness — additionalProperties:false makes the schema reject extra keys at
// the JSON-Schema level (not merely by declared-property convention). Without
// it, {ok:true, ..., reason:"bad-target"} would validate against the success
// branch (default additionalProperties=true).
function additionalProps(schema: unknown): unknown {
	return (schema as { additionalProperties?: unknown }).additionalProperties;
}
eq("input schema is exact (additionalProperties:false)", additionalProps(EntwurfV2InputSchema), false);
eq(
	"receipt.success is exact (additionalProperties:false — stray reason rejected)",
	additionalProps(EntwurfV2ReceiptSuccessSchema),
	false,
);
eq(
	"receipt.reject is exact (additionalProperties:false — stray allow facet rejected)",
	additionalProps(EntwurfV2ReceiptRejectSchema),
	false,
);

console.log(`\ncheck-entwurf-v2-contract: ${passed} assertions passed`);
