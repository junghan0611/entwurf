/**
 * OpenClaw inbound Home admission: a v2 send TO an `openclaw` citizen claims that citizen's Home before
 * the adapter probe, and the native-push hand settles the claim once from what the send did.
 *
 * Subjects: `decideDispatch` (admission, the re-read under the claim, the withdraw on every path that
 * sends nothing), `makeNativePushSend` (settlement after the send), the runner/classify reading of a
 * send typed not dispatched (a decider throw after the admission, a hand that reached no adapter), and
 * the production wiring that asks only an `openclaw` target. The Homes are real (`admitOpenclawTarget`
 * and `admitOpenclawSend` over a temporary store); the record reads, probe and vendor are fakes.
 *
 * Not claimed here: the real entry and vendor process (openclaw-send-roundtrip.test.ts), a real Gateway.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	type DispatchDeciderDeps,
	type DispatchDecision,
	decideDispatch,
	NotDispatchedError,
	type TargetResolution,
} from "./entwurf-v2-decider.ts";
import { classifyEntwurfV2Handoff } from "./entwurf-v2-handoff.ts";
import { makeNativePushSend, type NativePushPlan } from "./entwurf-v2-native-push.ts";
import { makeProductionEntwurfV2Deps } from "./entwurf-v2-production.ts";
import { type DispatchExecutorDeps, executeDispatch, runEntwurfV2 } from "./entwurf-v2-runner.ts";
import { readEntwurfV2Result, toDispatchInput } from "./entwurf-v2-surface.ts";
import type { MetaIdentity } from "./meta-session.ts";
import type { NativePushAdapter, NativePushProbeResult, NativePushRoute } from "./native-push/adapter.ts";
import { parseOpenclawCitizensDeclaration } from "./openclaw-citizens.ts";
import {
	admitOpenclawSend,
	admitOpenclawTarget,
	type OpenclawHomePermitState,
	openclawHomePermitPath,
	scanOpenclawHomeSends,
	stageOpenclawHomePhase,
} from "./openclaw-home-permit.ts";
import { type OpenclawRecordView, receiveOpenclawClaim } from "./openclaw-send.ts";

const GID = "20261205T143000-a1b2c3";
const KEY = "agent:peer:main";
const NATIVE = `openclaw:lab:${KEY}`;
const ROUTE: NativePushRoute = { backend: "openclaw", url: "ws://127.0.0.1:18811", sessionKey: KEY };

let root: string;
let store: string;
let home: string;

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-openclaw-inbound-"));
	store = path.join(root, "meta-sessions");
	home = openclawHomePermitPath(store, "lab", "peer");
});
afterEach(() => {
	if (fs.existsSync(path.join(home, "sends"))) fs.chmodSync(path.join(home, "sends"), 0o700);
	fs.rmSync(root, { recursive: true, force: true });
});

function identity(over: Partial<MetaIdentity> = {}): MetaIdentity {
	return {
		schemaVersion: 3,
		gardenId: GID,
		backend: "openclaw",
		nativeSessionId: NATIVE,
		cwd: root,
		model: null,
		transcriptPath: null,
		createdAt: "2026-12-05T05:30:00.000Z",
		recordUpdatedAt: "2026-12-05T05:30:00.000Z",
		attachIncarnation: null,
		...over,
	};
}

const stateFile = () => path.join(home, "state.json");
const readState = (): OpenclawHomePermitState => JSON.parse(fs.readFileSync(stateFile(), "utf8"));
function provision() {
	fs.mkdirSync(path.join(home, "sends"), { recursive: true });
	fs.writeFileSync(
		stateFile(),
		JSON.stringify({ v: 1, generation: "00000000-0000-4000-8000-000000000001", phase: "open", claim: null }),
	);
}
/** The test is the only co-operating admin: a close publishes `closing` before it scans. */
function stage(kind: "begin-close" | "finish-close") {
	const next = stageOpenclawHomePhase(
		readState(),
		kind === "finish-close" ? { kind, sends: scanOpenclawHomeSends(store, "lab", "peer") } : { kind },
	);
	const pending = path.join(home, "fixture-publish");
	fs.writeFileSync(pending, JSON.stringify(next), { flag: "wx" });
	fs.renameSync(pending, stateFile());
}
const scan = () => scanOpenclawHomeSends(store, "lab", "peer");

interface Scenario {
	/** The resolutions `resolveTarget` answers, in order (the last one repeats). */
	resolutions?: TargetResolution[];
	probe?: NativePushProbeResult | (() => NativePushProbeResult);
}
function deps(s: Scenario = {}) {
	const events: string[] = [];
	const resolutions = s.resolutions ?? [{ identity: identity(), preProbeAddressConflict: false }];
	let reads = 0;
	const d: DispatchDeciderDeps = {
		resolveTarget: () => {
			events.push("resolve");
			return resolutions[Math.min(reads++, resolutions.length - 1)];
		},
		acquireLock: () => {
			throw new Error("test: a native-push dispatch takes no lock");
		},
		releaseLock: () => {
			throw new Error("test: a native-push dispatch takes no lock");
		},
		inspectSocket: () => Promise.reject(new Error("test: no socket on the native-push branch")),
		probeSocket: () => Promise.reject(new Error("test: no socket on the native-push branch")),
		mailboxDeliverabilityFor: () => {
			throw new Error("test: no mailbox on the native-push branch");
		},
		nativePushProbe: () => {
			events.push(`probe(active=${fs.existsSync(path.join(home, "sends")) ? scan().active : "-"})`);
			const p = s.probe ?? { status: "alive", route: ROUTE };
			return typeof p === "function" ? p() : p;
		},
		admitNativePushTarget: (target) => {
			events.push("admit");
			return admitOpenclawTarget(store, target.nativeSessionId);
		},
	};
	return { d, events };
}
const decide = (d: DispatchDeciderDeps) =>
	decideDispatch({ target: GID, intent: "fire-and-forget", message: "nonce-in", wantsReply: false }, d);
const planOf = (decision: DispatchDecision): NativePushPlan => {
	if (decision.kind !== "execute" || decision.plan.transport !== "native-push") {
		throw new Error(`test: expected a native-push execute, got ${JSON.stringify(decision)}`);
	}
	return decision.plan;
};

describe("the decider admits an openclaw target's Home before its probe", () => {
	it("[QK:OPENCLAW-INBOUND-ADMIT-BEFORE-PROBE] the claim is taken and the record re-read before the probe, and rides the plan to the hand", async () => {
		provision();
		const { d, events } = deps();
		const plan = planOf(await decide(d));
		expect(events).toEqual(["resolve", "admit", "resolve", "probe(active=1)"]);
		expect(plan.targetPermit).toBeDefined();
		expect(scan()).toEqual({ active: 1, unknown: 0 });
	});

	it("[QK:OPENCLAW-INBOUND-NOT-ADMITTED] a closing Home refuses by name before any probe: nothing sent, no claim left", async () => {
		provision();
		stage("begin-close");
		const { d, events } = deps();
		const decision = await decide(d);
		expect(decision).toMatchObject({
			kind: "reject",
			receipt: { ok: false, reason: "openclaw-target-home-not-admitted", observedLiveness: null },
			diagnostic: { kind: "target-admission", refusal: expect.stringContaining("openclaw-home-permit-closing") },
		});
		expect(events).toEqual(["resolve", "admit"]);
		expect(scan()).toEqual({ active: 0, unknown: 0 });
		const shown = readEntwurfV2Result(await executeDispatch(decision, unusedHands()));
		expect(shown.verdict.handoff).toBe("rejected");
		expect(shown.rendered.text).toMatch(
			/openclaw-target-home-not-admitted[\s\S]*target Home: openclaw-home-permit-closing/,
		);
	});

	it("[QK:OPENCLAW-INBOUND-REJOIN] a record that changed under the claim (reborn, or another native id) is refused by name; only this claim is withdrawn and nothing is probed", async () => {
		provision();
		for (const now of [null, identity({ nativeSessionId: "openclaw:lab:agent:peer:other" })]) {
			const { d, events } = deps({
				resolutions: [
					{ identity: identity(), preProbeAddressConflict: false },
					{ identity: now, preProbeAddressConflict: false },
				],
			});
			const decision = await decide(d);
			expect(decision).toMatchObject({
				kind: "reject",
				receipt: { reason: "openclaw-target-home-not-admitted", observedLiveness: null },
				diagnostic: { kind: "target-admission", refusal: expect.stringContaining("target record changed") },
			});
			expect(events).toEqual(["resolve", "admit", "resolve"]);
			expect(scan()).toEqual({ active: 0, unknown: 0 });
		}
	});

	it("[QK:OPENCLAW-INBOUND-PROBE-REJECT-WITHDRAWS] a probe that refuses or throws after the admission withdraws the claim", async () => {
		provision();
		const dead = await decide(deps({ probe: { status: "dead", reason: "fake: gone" } }).d);
		expect(dead).toMatchObject({ kind: "reject", receipt: { reason: "native-push-target-dead" } });
		expect(dead.kind === "reject" ? dead.diagnostic : "execute").toBeUndefined();
		expect(scan()).toEqual({ active: 0, unknown: 0 });
		const broken = deps({
			probe: () => {
				throw new Error("fake: declaration broken");
			},
		});
		await expect(decide(broken.d)).rejects.toThrow("fake: declaration broken");
		expect(scan()).toEqual({ active: 0, unknown: 0 });
	});

	it("[QK:OPENCLAW-INBOUND-REJECT-UNSETTLED-SEPARATE] a refusal whose claim cannot be withdrawn keeps its typed reason and says separately that the claim is unsettled", async () => {
		provision();
		const { d } = deps({
			probe: () => {
				fs.chmodSync(path.join(home, "sends"), 0o500);
				return { status: "dead", reason: "fake: gone" };
			},
		});
		const decision = await decide(d);
		fs.chmodSync(path.join(home, "sends"), 0o700);
		expect(decision).toMatchObject({
			kind: "reject",
			receipt: { reason: "native-push-target-dead" },
			diagnostic: { kind: "target-admission", unsettled: expect.stringContaining("settlement-failed") },
		});
		const shown = readEntwurfV2Result(await executeDispatch(decision, unusedHands()));
		expect(shown.verdict.handoff).toBe("rejected");
		expect(shown.rendered.text).toMatch(/native-push-target-dead[\s\S]*claim state is unsettled — do not resend/);
		expect(scan()).toEqual({ active: 1, unknown: 0 });
	});

	it("[QK:OPENCLAW-INBOUND-UNPROVISIONED] an unprovisioned Home is left as it was: no permit path, no claim on the plan", async () => {
		const { d, events } = deps();
		const plan = planOf(await decide(d));
		expect(Object.keys(plan)).not.toContain("targetPermit");
		expect(events).toEqual(["resolve", "admit", "probe(active=-)"]);
		expect(fs.existsSync(path.dirname(home))).toBe(false);
	});

	it("[QK:OPENCLAW-INBOUND-MALFORMED-ID-REFUSED] a native id that names no Home is refused by name, never read as unprovisioned: nothing probed, nothing sent", async () => {
		const bad = identity({ nativeSessionId: "openclaw:lab:peer-without-agent-prefix" });
		for (const provisioned of [false, true]) {
			if (provisioned) provision();
			const { d, events } = deps({ resolutions: [{ identity: bad, preProbeAddressConflict: false }] });
			const decision = await decide(d);
			expect(decision).toMatchObject({
				kind: "reject",
				receipt: { reason: "openclaw-target-home-not-admitted", observedLiveness: null },
				diagnostic: {
					kind: "target-admission",
					refusal: expect.stringMatching(/^openclaw-target-native-id-unparsable: /),
				},
			});
			expect(events).toEqual(["resolve", "admit"]);
			const shown = readEntwurfV2Result(await executeDispatch(decision, unusedHands()));
			expect(shown.verdict.handoff).toBe("rejected");
			expect(shown.rendered.text).toContain("target Home: openclaw-target-native-id-unparsable: ");
		}
		expect(scan()).toEqual({ active: 0, unknown: 0 });
	});

	it("[QK:OPENCLAW-INBOUND-OTHER-BACKEND-UNASKED] production asks only an openclaw target's Home; another native-push backend never reaches it", async () => {
		const asked: string[] = [];
		const run = async (target: MetaIdentity) => {
			const prod = makeProductionEntwurfV2Deps({
				senderProvider: () => undefined,
				sessionsDir: store,
				seams: {
					metaRecordExists: () => true,
					readIdentity: () => target,
					inspectPath: async (socketPath) => ({ kind: "absent", socketPath }),
					resolveNativePushAdapter: () => fakeAdapter(async () => undefined),
					admitOpenclawTarget: (dir, nativeSessionId) => {
						asked.push(`${dir}|${nativeSessionId}`);
						return { kind: "not-provisioned" };
					},
				},
			});
			return prod.decide({ target: GID, intent: "fire-and-forget", message: "nonce-in" });
		};
		await run(identity({ backend: "codex", nativeSessionId: "019a0000-0000-7000-8000-000000000001" }));
		expect(asked).toEqual([]);
		await run(identity());
		expect(asked).toEqual([`${store}|${NATIVE}`]);
	});
});

function fakeAdapter(send: () => Promise<void>): NativePushAdapter {
	return {
		id: "openclaw",
		retriable: false,
		probe: async () => ({ status: "alive", route: ROUTE }),
		send,
	};
}
function unusedHands(): DispatchExecutorDeps {
	const no = () => Promise.reject(new Error("test: no hand runs on a reject"));
	return { sendControl: no, sendMailbox: no, sendNativePush: no };
}
/** One admitted plan, then the real hand over `adapter`, through the real runner and classifier. */
async function sendThrough(resolveAdapter: () => NativePushAdapter) {
	provision();
	const decision = await decide(deps().d);
	const hand = makeNativePushSend({ resolveAdapter });
	const result = await executeDispatch(decision, {
		...unusedHands(),
		sendNativePush: (plan, lock) => hand(plan, lock),
	});
	return { result, read: readEntwurfV2Result(result), handoff: classifyEntwurfV2Handoff(result).handoff };
}

/** The run as production joins it, over these decider deps; no hand may run. */
const runWith = (d: DispatchDeciderDeps, message = "nonce-in") =>
	runEntwurfV2(
		{ target: GID, intent: "fire-and-forget", message, wantsReply: false },
		{ decide: (input) => decideDispatch(input, d), executor: unusedHands() },
	);
const throwingProbe = () => {
	throw new Error("fake: declaration broken");
};

/** The sender's real Home (`main`) beside the target's (`peer`), and the real send entry over them; the
 * entry dispatches through the real runner and these decider deps, and a hand only on an execute. */
function twoHomes() {
	const SENDER = "20261205T143100-d4e5f6";
	const SENDER_KEY = "agent:main:s1m1";
	const senderHome = openclawHomePermitPath(store, "lab", "main");
	fs.mkdirSync(path.join(senderHome, "sends"), { recursive: true });
	fs.writeFileSync(
		path.join(senderHome, "state.json"),
		JSON.stringify({ v: 1, generation: "00000000-0000-4000-8000-000000000002", phase: "open", claim: null }),
	);
	provision();
	const decl = parseOpenclawCitizensDeclaration(
		JSON.stringify({
			version: 1,
			gateways: [{ scope: "lab", url: "ws://127.0.0.1:18811" }],
			allow: [{ scope: "lab", agentId: "main", sessionKey: SENDER_KEY }],
		}),
	);
	const sender: OpenclawRecordView = {
		gardenId: SENDER,
		backend: "openclaw",
		nativeSessionId: `openclaw:lab:${SENDER_KEY}`,
		cwd: root,
	};
	const send = (d: DispatchDeciderDeps) =>
		receiveOpenclawClaim(
			{ scope: "lab", agentId: "main", sessionKey: SENDER_KEY, target: GID, message: "nonce-in", wantsReply: false },
			decl,
			{
				listIdentities: () => [sender],
				replyable: async () => false,
				dispatch: async (params, envelope) =>
					readEntwurfV2Result(
						await runEntwurfV2(toDispatchInput(params), {
							decide: (input) => decideDispatch(input, d),
							executor: {
								...unusedHands(),
								sendNativePush: (plan, lock) =>
									makeNativePushSend({
										senderProvider: () => envelope,
										resolveAdapter: () => fakeAdapter(async () => undefined),
									})(plan, lock),
							},
						}),
					),
				admit: (scope, agentId) => admitOpenclawSend(store, scope, agentId),
			},
		);
	const senderScan = () => scanOpenclawHomeSends(store, "lab", "main");
	return { send, senderScan };
}

describe("a decider failure after the admission is typed not dispatched, never unknown", () => {
	it("[QK:OPENCLAW-INBOUND-DECIDE-THROW-NOT-DISPATCHED] a probe or re-read that throws under the claim withdraws it and is read as not dispatched, naming the cause", async () => {
		provision();
		const probe = deps({ probe: throwingProbe });
		const viaProbe = await runWith(probe.d);
		expect(viaProbe).toEqual({ kind: "not-dispatched", transport: "native-push", error: "fake: declaration broken" });
		expect(probe.events).toEqual(["resolve", "admit", "resolve", "probe(active=1)"]);
		expect(classifyEntwurfV2Handoff(viaProbe)).toEqual({
			handoff: "rejected",
			lock: "not-held",
			transport: "native-push",
		});
		expect(readEntwurfV2Result(viaProbe).rendered).toEqual({
			text: "entwurf_v2 native-push failed before any send: fake: declaration broken",
			isError: true,
		});
		expect(scan()).toEqual({ active: 0, unknown: 0 });
		const reread = deps();
		const first = reread.d.resolveTarget;
		let reads = 0;
		reread.d.resolveTarget = (gardenId) => {
			if (reads++ === 1) throw new Error("fake: store unreadable on the re-read");
			return first(gardenId);
		};
		expect(await runWith(reread.d)).toEqual({
			kind: "not-dispatched",
			transport: "native-push",
			error: "fake: store unreadable on the re-read",
		});
		expect(scan()).toEqual({ active: 0, unknown: 0 });
	});

	it("[QK:OPENCLAW-INBOUND-DECIDE-THROW-UNSETTLED] a claim that cannot be withdrawn after such a throw is named apart from the cause, and still nothing was sent", async () => {
		provision();
		const { d } = deps({
			probe: () => {
				fs.chmodSync(path.join(home, "sends"), 0o500);
				return throwingProbe();
			},
		});
		const result = await runWith(d);
		fs.chmodSync(path.join(home, "sends"), 0o700);
		expect(result).toMatchObject({
			kind: "not-dispatched",
			error: "fake: declaration broken",
			unsettled: expect.stringContaining("openclaw-home-permit-send-settlement-failed"),
		});
		expect(classifyEntwurfV2Handoff(result).handoff).toBe("rejected");
		expect(readEntwurfV2Result(result).rendered.text).toMatch(
			/^entwurf_v2 native-push failed before any send: fake: declaration broken\n {2}target Home claim could not be released \(openclaw-home-permit-send-settlement-failed[^\n]*\): its claim state is unsettled — do not resend this message$/,
		);
		expect(scan()).toEqual({ active: 1, unknown: 0 });
	});

	it("[QK:OPENCLAW-INBOUND-DECIDE-THROW-UNCLAIMED] with no claim (an unprovisioned Home) the same throw propagates as it always did", async () => {
		const err = await runWith(deps({ probe: throwingProbe }).d).then(
			() => null,
			(e: unknown) => e,
		);
		expect(err).toBeInstanceOf(Error);
		expect(err).not.toBeInstanceOf(NotDispatchedError);
		expect((err as Error).message).toBe("fake: declaration broken");
		expect(fs.existsSync(path.dirname(home))).toBe(false);
	});

	it("[QK:OPENCLAW-INBOUND-BOTH-HOMES] through the send entry, both Homes read a decider throw as nothing sent; a target claim left behind is named and does not move the sender's", async () => {
		const { send, senderScan } = twoHomes();

		const clean = await send(deps({ probe: throwingProbe }).d);
		expect(clean).toMatchObject({ kind: "dispatched", isError: true, handoff: "rejected", homePermit: "released" });
		expect(senderScan()).toEqual({ active: 0, unknown: 0 });
		expect(scan()).toEqual({ active: 0, unknown: 0 });

		const left = await send(
			deps({
				probe: () => {
					fs.chmodSync(path.join(home, "sends"), 0o500);
					return throwingProbe();
				},
			}).d,
		);
		fs.chmodSync(path.join(home, "sends"), 0o700);
		expect(left).toMatchObject({ kind: "dispatched", isError: true, handoff: "rejected", homePermit: "released" });
		expect(left.kind === "dispatched" ? left.text : "").toMatch(
			/failed before any send: fake: declaration broken\n {2}target Home claim could not be released[\s\S]*do not resend this message/,
		);
		expect(senderScan()).toEqual({ active: 0, unknown: 0 });
		expect(scan()).toEqual({ active: 1, unknown: 0 });
	});
	it("[QK:OPENCLAW-INBOUND-ADMISSION-RAW-ERROR-REFUSED] a target Home that cannot be looked up or read (EACCES) refuses by name with its cause before any probe, and the sender's Home releases", async () => {
		const { send, senderScan } = twoHomes();
		const permits = path.dirname(home);
		const lookup = deps();
		// Every Home sits under one directory, so only the window between the sender's own admission and
		// this target's can make the target's lookup fail while the sender's claim stays reachable.
		const firstRead = lookup.d.resolveTarget;
		lookup.d.resolveTarget = (gardenId) => {
			fs.chmodSync(permits, 0o600);
			return firstRead(gardenId);
		};
		const admitTarget = lookup.d.admitNativePushTarget;
		lookup.d.admitNativePushTarget = (target) => {
			try {
				return admitTarget?.(target) ?? { kind: "not-provisioned" };
			} finally {
				fs.chmodSync(permits, 0o700);
			}
		};
		const looked = await send(lookup.d);
		expect(looked).toMatchObject({ kind: "dispatched", isError: true, handoff: "rejected", homePermit: "released" });
		expect(looked.kind === "dispatched" ? looked.text : "").toMatch(
			/openclaw-target-home-not-admitted[\s\S]*\n {2}target Home: openclaw-target-home-admission-failed: EACCES: permission denied, lstat [^\n]* \(whether this admission left a claim on that Home is not established; do not resend this message\)$/,
		);
		expect(lookup.events).toEqual(["resolve", "admit"]);
		expect(senderScan()).toEqual({ active: 0, unknown: 0 });
		expect(scan()).toEqual({ active: 0, unknown: 0 });

		fs.chmodSync(stateFile(), 0o000);
		const read = deps();
		const unread = await send(read.d);
		fs.chmodSync(stateFile(), 0o600);
		expect(unread).toMatchObject({ kind: "dispatched", isError: true, handoff: "rejected", homePermit: "released" });
		expect(unread.kind === "dispatched" ? unread.text : "").toContain(
			"target Home: openclaw-home-permit-state-unreadable",
		);
		expect(read.events).toEqual(["resolve", "admit"]);
		expect(senderScan()).toEqual({ active: 0, unknown: 0 });
		expect(scan()).toEqual({ active: 0, unknown: 0 });
	});
});

describe("the native-push hand settles the target claim once, from what the send did", () => {
	it("[QK:OPENCLAW-INBOUND-HAND-SETTLES] an accepted send releases the claim", async () => {
		const { result, handoff } = await sendThrough(() => fakeAdapter(async () => undefined));
		expect(result).toMatchObject({ kind: "executed", outcome: { transport: "native-push", targetPermit: "released" } });
		expect(handoff).toBe("accepted");
		expect(scan()).toEqual({ active: 0, unknown: 0 });
	});

	it("[QK:OPENCLAW-INBOUND-HAND-THROW-UNKNOWN] a send that threw keeps its claim as unknown on the Home", async () => {
		const { result, handoff } = await sendThrough(() =>
			fakeAdapter(async () => {
				throw new Error("native-push send failed (openclaw chat.send exit 124): fake timeout");
			}),
		);
		expect(result).toMatchObject({ kind: "execution-failed", transport: "native-push" });
		expect(handoff).toBe("unknown");
		expect(scan()).toEqual({ active: 0, unknown: 1 });
		stage("begin-close");
		expect(() => stage("finish-close")).toThrow("openclaw-home-permit-unknown");
	});

	it("[QK:OPENCLAW-INBOUND-SEND-THROW-NOT-NARROWED] a throw from the adapter is never read as not dispatched, with or without a claim", async () => {
		const threw = fakeAdapter(async () => {
			throw new Error("native-push send failed (openclaw chat.send exit 127): fake spawn");
		});
		const withClaim = await sendThrough(() => threw);
		expect(withClaim.result).not.toHaveProperty("notDispatched");
		expect(withClaim.handoff).toBe("unknown");
		const hand = makeNativePushSend({ resolveAdapter: () => threw });
		const plain: NativePushPlan = {
			transport: "native-push",
			action: "send",
			targetGardenId: GID,
			backend: "openclaw",
			nativeSessionId: NATIVE,
			route: ROUTE,
			wantsReply: false,
			message: "nonce-in",
		};
		const err = await hand(plain, null).then(
			() => null,
			(e: unknown) => e,
		);
		expect(err).toBeInstanceOf(Error);
		expect(err).not.toBeInstanceOf(NotDispatchedError);
	});

	it("[QK:OPENCLAW-INBOUND-PRE-ADAPTER-NOT-DISPATCHED] a failure before any adapter call releases the claim and is read as not dispatched, with the line it always had", async () => {
		const { result, read, handoff } = await sendThrough(() => {
			throw new Error('entwurf: no native-push adapter owns backend id "openclaw"');
		});
		expect(result).toMatchObject({ kind: "execution-failed", transport: "native-push", notDispatched: true });
		expect(handoff).toBe("rejected");
		expect(read.rendered).toEqual({
			text: 'entwurf_v2 native-push execution failed: entwurf: no native-push adapter owns backend id "openclaw" (retry-safe: false)',
			isError: true,
		});
		expect(scan()).toEqual({ active: 0, unknown: 0 });
	});

	it("[QK:OPENCLAW-INBOUND-UNCLAIMED-PRE-ADAPTER-UNCHANGED] through production wiring, only a provisioned openclaw target turns a pre-adapter failure into not dispatched; codex and an unprovisioned Home keep their unknown reading", async () => {
		const run = (target: MetaIdentity) =>
			runEntwurfV2(
				{ target: GID, intent: "fire-and-forget", message: "nonce-in" },
				makeProductionEntwurfV2Deps({
					senderProvider: () => {
						throw new Error("fake: sender envelope unreadable");
					},
					sessionsDir: store,
					seams: {
						metaRecordExists: () => true,
						readIdentity: () => target,
						inspectPath: async (socketPath) => ({ kind: "absent", socketPath }),
						resolveNativePushAdapter: () => fakeAdapter(async () => undefined),
					},
				}),
			);
		const legacy = {
			kind: "execution-failed",
			transport: "native-push",
			error: "fake: sender envelope unreadable",
			retrySafe: false,
		};
		for (const target of [
			identity({ backend: "codex", nativeSessionId: "019a0000-0000-7000-8000-000000000001" }),
			identity(),
		]) {
			const result = await run(target);
			expect(result).toMatchObject(legacy);
			expect(result).not.toHaveProperty("notDispatched");
			expect(classifyEntwurfV2Handoff(result).handoff).toBe("unknown");
		}
		expect(fs.existsSync(path.dirname(home))).toBe(false);
		provision();
		const claimed = await run(identity());
		expect(claimed).toMatchObject({ ...legacy, notDispatched: true });
		expect(classifyEntwurfV2Handoff(claimed).handoff).toBe("rejected");
		expect(scan()).toEqual({ active: 0, unknown: 0 });
	});

	it("[QK:OPENCLAW-INBOUND-SETTLE-FAILED-KEEPS-ACCEPTED] a release that fails after an accepted send keeps the accepted handoff and says do-not-resend", async () => {
		const { result, read, handoff } = await sendThrough(() =>
			fakeAdapter(async () => {
				fs.chmodSync(path.join(home, "sends"), 0o500);
			}),
		);
		fs.chmodSync(path.join(home, "sends"), 0o700);
		expect(result).toMatchObject({ kind: "executed", outcome: { targetPermit: "settlement-failed" } });
		expect(handoff).toBe("accepted");
		expect(read.rendered.isError).toBe(false);
		expect(read.rendered.text).toMatch(
			/^entwurf_v2 native-push → delivered\n {2}target Home permit settlement failed[\s\S]*do not resend this message$/,
		);
		expect(scan()).toEqual({ active: 1, unknown: 0 });
	});
});
