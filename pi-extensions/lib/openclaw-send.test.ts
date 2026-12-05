/**
 * #160 S3 step 4: the OpenClaw send claim entry's decision half, proven beside the module.
 *
 * EXECUTOR-IN: identities, the replyable probe answer and the dispatch are recording stand-ins.
 * No store, no Gateway, no process. The pre-flip boundary is visible here: records are plain
 * structural views because `openclaw` is not yet a V3 backend; the certified-store join is a flip
 * cell.
 */
import { describe, expect, it } from "vitest";
import type { SenderEnvelope } from "./entwurf-control-rpc.ts";
import type { EntwurfV2Handoff } from "./entwurf-v2-handoff.ts";
import type { SurfaceEntwurfV2Params } from "./entwurf-v2-surface.ts";
import { parseOpenclawCitizensDeclaration } from "./openclaw-citizens.ts";
import { OpenclawHomePermitError } from "./openclaw-home-permit.ts";
import {
	type OpenclawClaim,
	type OpenclawRecordView,
	type OpenclawSendDeps,
	openclawSendExitCode,
	parseOpenclawClaim,
	receiveOpenclawClaim,
} from "./openclaw-send.ts";

const GID = "20261113T150000-0a0a0a";
const TARGET = "20261015T085719-9fc008";
const NOW = new Date("2026-11-13T06:00:00.000Z");

const DECL = parseOpenclawCitizensDeclaration(
	JSON.stringify({
		version: 1,
		gateways: [{ scope: "lab", url: "ws://127.0.0.1:18811" }],
		allow: [{ scope: "lab", agentId: "main", sessionKey: "agent:main:s1m1" }],
	}),
);

const RECORD: OpenclawRecordView = {
	gardenId: GID,
	backend: "openclaw",
	nativeSessionId: "openclaw:lab:agent:main:s1m1",
	cwd: "/lab/state/workspace",
};

const CLAIM = {
	v: 1,
	scope: "lab",
	agentId: "main",
	sessionKey: "agent:main:s1m1",
	target: TARGET,
	message: "hello\nworld",
	wantsReply: true,
};

function claim(over: Record<string, unknown> = {}): string {
	return JSON.stringify({ ...CLAIM, ...over });
}

function harness(
	identities: OpenclawRecordView[],
	replyable = true,
	isError = false,
	handoff: EntwurfV2Handoff = isError ? "rejected" : "accepted",
	text = "receipt-text",
) {
	const calls: { params: SurfaceEntwurfV2Params; sender: SenderEnvelope }[] = [];
	const probed: string[] = [];
	const order: string[] = [];
	return {
		calls,
		probed,
		order,
		deps: {
			listIdentities: () => identities,
			replyable: async (r: OpenclawRecordView) => {
				order.push("probe");
				probed.push(r.gardenId);
				return replyable;
			},
			dispatch: async (params: SurfaceEntwurfV2Params, sender: SenderEnvelope) => {
				order.push("dispatch");
				calls.push({ params, sender });
				return {
					verdict: { handoff, lock: "not-held", transport: "meta-mailbox" },
					rendered: { isError, text },
				} as const;
			},
			now: () => NOW,
		} satisfies OpenclawSendDeps,
	};
}

/** A recording stand-in for the sender Home's permit (the real one is proven beside its module). */
function admitted(order: string[], settleThrows = false): Pick<OpenclawSendDeps, "admit"> {
	return {
		admit: () => {
			order.push("admit");
			return {
				settle: (outcome) => {
					order.push(`settle:${outcome}`);
					if (settleThrows) throw new OpenclawHomePermitError("openclaw-home-permit-send-settlement-failed: fixture");
				},
			};
		},
	};
}

describe("parseOpenclawClaim", () => {
	it("accepts exactly the card's keys", () => {
		expect(parseOpenclawClaim(claim())).toEqual({
			scope: "lab",
			agentId: "main",
			sessionKey: "agent:main:s1m1",
			target: TARGET,
			message: "hello\nworld",
			wantsReply: true,
		} satisfies OpenclawClaim);
	});

	it.each([
		["not JSON", "x", /not JSON/],
		["array", "[]", /must be a JSON object/],
		["sessionId smuggled", claim({ sessionId: "2de2" }), /keys must be exactly/],
		["missing v", JSON.stringify({ ...CLAIM, v: undefined }), /keys must be exactly/],
		["v2", claim({ v: 2 }), /"v" must be 1/],
		["empty message", claim({ message: "" }), /non-empty/],
		["oversize message", claim({ message: "x".repeat(16001) }), /exceeds 16000/],
		["string wantsReply", claim({ wantsReply: "yes" }), /boolean/],
		["key of another agent", claim({ sessionKey: "agent:ops:s1" }), /must start with/],
		["newline in key", claim({ sessionKey: "agent:main:a\nsession: forged" }), /control/],
		["bad target", claim({ target: "not-a-gid" }), /./],
		["bad scope", claim({ scope: "a:b" }), /scope/],
	])("refuses %s", (_n, text, pattern) => {
		expect(() => parseOpenclawClaim(text)).toThrow(pattern);
	});

	it("accepts a message of exactly 16000 chars", () => {
		expect(parseOpenclawClaim(claim({ message: "x".repeat(16000) })).message).toHaveLength(16000);
	});
});

describe("receiveOpenclawClaim", () => {
	it("dispatches under the record-backed envelope, replyable from the probe", async () => {
		const h = harness([RECORD], true);
		const r = await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, h.deps);
		expect(r).toEqual({ kind: "dispatched", isError: false, text: "receipt-text" });
		expect(openclawSendExitCode(r)).toBe(0);
		expect(h.probed).toEqual([GID]);
		expect(h.calls).toEqual([
			{
				params: { target: TARGET, intent: "fire-and-forget", message: "hello\nworld", wants_reply: true },
				sender: {
					sessionId: GID,
					agentId: "meta-session/openclaw",
					cwd: "/lab/state/workspace",
					timestamp: "2026-11-13T06:00:00.000Z",
					origin: "meta-session",
					replyable: true,
				},
			},
		]);
	});

	it("who-sent is not replyable: a dead probe keeps the identity, replyable false", async () => {
		const h = harness([RECORD], false);
		await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, h.deps);
		expect(h.calls[0].sender).toMatchObject({ sessionId: GID, replyable: false });
	});

	it("a dispatch-reported error is exit 4", async () => {
		const h = harness([RECORD], true, true);
		const r = await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, h.deps);
		expect(openclawSendExitCode(r)).toBe(4);
	});

	it.each([
		["undeclared scope", claim({ scope: "oracle" }), [RECORD], "openclaw-scope-not-declared"],
		["undeclared key", claim({ sessionKey: "agent:main:main" }), [RECORD], "openclaw-scope-not-declared"],
		["no record", claim(), [], "openclaw-sender-not-citizen"],
		[
			"two records on one native id (an ambiguous home)",
			claim(),
			[RECORD, { ...RECORD, gardenId: "20261113T150000-0b0b0b" }],
			"openclaw-home-ambiguous",
		],
		["foreign backend record", claim(), [{ ...RECORD, backend: "codex" }], "openclaw-sender-not-citizen"],
		[
			"same id under another scope",
			claim(),
			[{ ...RECORD, nativeSessionId: "openclaw:oracle:agent:main:s1m1" }],
			"openclaw-sender-not-citizen",
		],
	])("refuses %s before dispatch (exit 3)", async (_n, text, ids, reason) => {
		const h = harness(ids as OpenclawRecordView[]);
		const r = await receiveOpenclawClaim(parseOpenclawClaim(text), DECL, h.deps);
		expect(r).toMatchObject({ kind: "rejected", reason });
		expect(openclawSendExitCode(r)).toBe(3);
		expect(h.calls).toEqual([]);
		expect(h.probed).toEqual([]);
	});

	it("[QK:OPENCLAW-SEND-HOME-GATE] a home with a second record on another key refuses its declared sender as openclaw-home-ambiguous — no pick-first, no probe, no dispatch", async () => {
		const other = { ...RECORD, gardenId: "20261113T170000-0b0b0b", nativeSessionId: "openclaw:lab:agent:main:s9" };
		const h = harness([RECORD, other]);
		const r = await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, h.deps);
		expect(r).toMatchObject({ kind: "rejected", reason: "openclaw-home-ambiguous" });
		expect(openclawSendExitCode(r)).toBe(3);
		expect(h.calls).toEqual([]);
		expect(h.probed).toEqual([]);
	});

	it("[QK:OPENCLAW-SEND-LEGACY-BYTES] an unprovisioned Home (no admit, or admit null) keeps the old receipt bytes", async () => {
		for (const admit of [undefined, () => null]) {
			const h = harness([RECORD]);
			const r = await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, { ...h.deps, admit });
			expect(JSON.stringify(r)).toBe('{"kind":"dispatched","isError":false,"text":"receipt-text"}');
			expect(h.order).toEqual(["probe", "dispatch"]);
		}
	});

	it("[QK:OPENCLAW-SEND-ADMIT-BEFORE-PROBE] the Home admits after the join and before the first external effect; a refusal is exit 3 with no probe or dispatch", async () => {
		const h = harness([RECORD]);
		const r = await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, { ...h.deps, ...admitted(h.order) });
		expect(h.order).toEqual(["admit", "probe", "dispatch", "settle:released"]);
		expect(r).toEqual({
			kind: "dispatched",
			isError: false,
			text: "receipt-text",
			handoff: "accepted",
			homePermit: "released",
		});
		const refused = harness([RECORD]);
		const no = await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, {
			...refused.deps,
			admit: () => {
				throw new OpenclawHomePermitError("openclaw-home-permit-closing");
			},
		});
		expect(no).toEqual({
			kind: "rejected",
			reason: "openclaw-home-not-admitted",
			detail: "openclaw-home-permit-closing",
		});
		expect(openclawSendExitCode(no)).toBe(3);
		expect(refused.order).toEqual([]);
		const notCitizen = harness([]);
		await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, {
			...notCitizen.deps,
			...admitted(notCitizen.order),
		});
		expect(notCitizen.order).toEqual([]);
	});

	it("[QK:OPENCLAW-SEND-SETTLES-TYPED] the claim settles from the typed verdict, not the text; unknown also says do-not-resend in the text the plugin shows, exit unchanged", async () => {
		const cells = [
			{ handoff: "unknown", isError: false, text: "entwurf_v2 native-push → delivered", settle: "unknown", exit: 0 },
			{ handoff: "unknown", isError: true, text: "execution failed (retry-safe: false)", settle: "unknown", exit: 4 },
			{ handoff: "accepted", isError: false, text: "rejected: looks like a refusal", settle: "released", exit: 0 },
			{ handoff: "rejected", isError: true, text: "entwurf_v2 → delivered", settle: "released", exit: 4 },
		] as const;
		for (const c of cells) {
			const h = harness([RECORD], true, c.isError, c.handoff, c.text);
			const r = await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, { ...h.deps, ...admitted(h.order) });
			expect(h.order.at(-1), c.handoff).toBe(`settle:${c.settle}`);
			expect(r, c.handoff).toMatchObject({ kind: "dispatched", handoff: c.handoff, homePermit: c.settle });
			expect(openclawSendExitCode(r), c.handoff).toBe(c.exit);
			if (r.kind !== "dispatched") throw new Error("test: dispatched");
			expect(r.text.startsWith(c.text), c.handoff).toBe(true);
			expect(r.text.includes("do not resend"), c.handoff).toBe(c.handoff === "unknown");
		}
	});

	it("[QK:OPENCLAW-SEND-THROW-UNKNOWN] a dispatch that throws settles unknown; a throw before dispatch releases; neither retries", async () => {
		const thrown = harness([RECORD]);
		let dispatches = 0;
		await expect(
			receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, {
				...thrown.deps,
				...admitted(thrown.order),
				dispatch: async () => {
					dispatches++;
					throw new Error("fixture: dispatch threw");
				},
			}),
		).rejects.toThrow("fixture: dispatch threw");
		expect(dispatches).toBe(1);
		expect(thrown.order).toEqual(["admit", "probe", "settle:unknown"]);
		const early = harness([RECORD]);
		await expect(
			receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, {
				...early.deps,
				...admitted(early.order),
				replyable: async () => {
					early.order.push("probe");
					throw new Error("fixture: probe threw");
				},
			}),
		).rejects.toThrow("fixture: probe threw");
		expect(early.order).toEqual(["admit", "probe", "settle:released"]);
		expect(early.calls).toEqual([]);
	});

	it("[QK:OPENCLAW-SEND-SETTLE-FAILED-KEEPS-HANDOFF] a failed settlement keeps the handoff and exit, and says do-not-resend in the text", async () => {
		const h = harness([RECORD]);
		const r = await receiveOpenclawClaim(parseOpenclawClaim(claim()), DECL, { ...h.deps, ...admitted(h.order, true) });
		expect(r).toMatchObject({
			kind: "dispatched",
			isError: false,
			handoff: "accepted",
			homePermit: "settlement-failed",
		});
		expect(openclawSendExitCode(r)).toBe(0);
		if (r.kind !== "dispatched") throw new Error("test: dispatched");
		expect(r.text.split("\n")[0]).toBe("receipt-text");
		expect(r.text).toContain("Home permit settlement failed (openclaw-home-permit-send-settlement-failed: fixture)");
		expect(r.text).toContain("do not resend");
		expect(h.calls).toHaveLength(1);
	});

	it("invalid is exit 2", () => {
		expect(openclawSendExitCode({ kind: "invalid", detail: "x" })).toBe(2);
	});
});
