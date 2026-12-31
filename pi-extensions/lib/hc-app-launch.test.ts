/**
 * Beside test for `hc-app-launch.ts` (#188): the App half of a same-id resume, through the real leaf
 * (`hcResumeCall`) over a scripted core and a scripted App. The fresh call's half is held by the
 * `HCF-APP-*` and `HCF-CONN-*` cells of `hc-fresh-call.test.ts`.
 *
 *   HCAL-RESUME-BESIDE-CALLER         one labelled write, one move, adjacency read back, selection kept
 *   HCAL-RESUME-REFUSED-BEFORE-WRITE  an App that cannot place it refuses by name with no terminal.run
 *   HCAL-RESUME-LAUNCH-STANDS         an unplaced launch is still a launch, and is never made twice
 *   HCAL-PLACE-FAILURE-KEEPS-LAUNCH   an App half that throws after the launch keeps its receipt, move unknown
 *   HCAL-RESUME-STANDALONE-UNCHANGED  a caller no App seats sends the same packets and gets no App layer
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { HcAppConnectionDeps } from "./hc-app-connection.ts";
import { prepareHcResumeApp } from "./hc-app-launch.ts";
import { HC_APP_SOCKET_ENV, type HcAppDeps } from "./hc-app-placement.ts";
import { type HcLaunchDeps, type HcSocketOutcome, hcResumeCall, hcResumeLaunchOutcome } from "./hc-launch.ts";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "hc-app-launch-"));
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));
const ENV: NodeJS.ProcessEnv = { HC_TERMINAL_ID: "t7", HC_TERMINAL_SOCKET: "/run/core.sock" };
const APP_SOCKET = "/run/app.sock";
const NAME = "entwurf-resume-0123456789abcdef";
const CORE = { id: "96a4987dcca010b410faac93b2d0607c", name: "oracle" };
const SP = "sp-caller";
const NEW_TAB = "adopt:t15";
const PI = { backend: "pi", cwd: TMP, runtimeArgs: ["--session", "/x.jsonl"] };

type Request = { method: string; id: string; params: Record<string, unknown> };
/** A core that admits the caller and echoes the one run; every request is kept. */
function core(labels: Record<string, string> | undefined, echoLabels = true) {
	const requests: Request[] = [];
	const reply = (id: string, result: unknown): HcSocketOutcome => ({
		kind: "reply",
		line: JSON.stringify({ jsonrpc: "2.0", id, result }),
	});
	const deps: HcLaunchDeps = {
		socket: () => async (line) => {
			const r = JSON.parse(line) as Request;
			requests.push(r);
			if (r.method === "hello") return reply(r.id, { generation: 1, version: "0.1.23", core: CORE, framed: false });
			if (r.method === "terminal.get") {
				return reply(r.id, { address: "t7", state: "live", pid: 100, ...(labels === undefined ? {} : { labels }) });
			}
			return reply(r.id, {
				address: "t15",
				argv: r.params.argv,
				cwd: r.params.cwd,
				name: r.params.name,
				die_with_parent: false,
				parent: null,
				notify: false,
				rm: false,
				state: "live",
				pid: 4242,
				labels: echoLabels ? (r.params.labels ?? {}) : {},
				keep: r.params.labels !== undefined && echoLabels,
			});
		},
		resolveRuntime: () => "/opt/bin/pi",
		packageLayout: () => null,
		runtimeVerdict: () => null,
		isExecutable: () => true,
	};
	return { deps, requests, runs: () => requests.filter((r) => r.method === "terminal.run") };
}

const tab = (id: string, terminal: string, name: string | null, active = false) => ({
	id,
	name: "",
	active,
	settled: false,
	terminals: [{ terminal, pane: "p", status: null, app: null, name, sub_agents: [] }],
});
const listing = (...tabs: ReturnType<typeof tab>[]): HcSocketOutcome => ({
	kind: "reply",
	line: JSON.stringify({ spaces: [{ id: SP, name: "", folder: "/", machine: null, active: true, tabs }], recent: [] }),
});
const A = tab("tb-a", "t7", null);
const B = tab("tb-b", "t8", null, true);
const NEW = tab(NEW_TAB, "t15", NAME);
const SEATED = listing(A, B);

function app(replies: HcSocketOutcome[], probe: "socket" | "absent" = "socket") {
	const requests: string[] = [];
	let clock = 0;
	const deps: HcAppDeps = {
		probe: () => probe,
		appSocket: () => async (line) => {
			requests.push(line);
			return replies[Math.min(requests.length, replies.length) - 1];
		},
		now: () => clock,
		sleep: async (ms) => {
			clock += ms;
		},
	};
	return { deps, requests, moves: () => requests.filter((r) => r.includes("tab.move")) };
}
const CONNECTED: HcAppConnectionDeps = {
	read: () => ({
		ok: true,
		connection: { mode: "app", appSocket: APP_SOCKET } as never,
	}),
	where: "/state/hc-app",
};
const NONE: HcAppConnectionDeps = { read: () => ({ ok: true, connection: null }), where: "/state/hc-app" };
const SEAT = { "herdr.space": SP, "herdr.tab": "tb-a" };

const resume = (c: ReturnType<typeof core>, a: ReturnType<typeof app>, conn = CONNECTED, env = ENV) =>
	hcResumeCall(PI, env, c.deps, NAME, (e, caller) => prepareHcResumeApp(e, caller, a.deps, conn));

describe("hc-app-launch: a same-id resume", () => {
	it("[QK:HCAL-RESUME-BESIDE-CALLER] the reopened terminal is labelled in the one write, moved once to right after the caller's tab, and reported adjacent only from the read that shows it, with the selected tab kept", async () => {
		for (const [env, conn, head] of [
			[ENV, CONNECTED, "connected for this core"],
			[{ ...ENV, [HC_APP_SOCKET_ENV]: APP_SOCKET }, NONE, "opt-in"],
		] as const) {
			const c = core(SEAT);
			const a = app([SEATED, listing(A, B, NEW), { kind: "reply", line: '{"ok":true}' }, listing(A, NEW, B)]);
			const result = await resume(c, a, conn, env);
			expect(c.runs().map((r) => r.params.labels)).toEqual([{ "herdr.space": SP }]);
			// A resume submits nothing: the argv is the record's, and no first message rides the write.
			expect(c.runs()[0].params.argv).toEqual(["/opt/bin/pi", ...PI.runtimeArgs]);
			expect(a.moves().length).toBe(1);
			expect(JSON.parse(a.moves()[0])).toMatchObject({ do: "tab.move", args: { id: NEW_TAB, index: 2 } });
			const text = (result.ok && result.receipt.app) || "";
			expect(text).toContain(head);
			expect(text).toContain(`placed:   adjacent — tab ${NEW_TAB}`);
			expect(text).toContain("selected tab unchanged (tb-b)");
			// The seam's handle keeps the core's coordinates beside the App's view.
			expect(hcResumeLaunchOutcome(result)).toMatchObject({
				ok: true,
				handle: { rail: "hc", core: CORE, terminal: "t15", app: text },
			});
		}
	});

	it("[QK:HCAL-RESUME-REFUSED-BEFORE-WRITE] an App that cannot place the sibling refuses by name, with the way out in the hint and no terminal.run", async () => {
		const named = { ...ENV, [HC_APP_SOCKET_ENV]: APP_SOCKET };
		for (const [env, conn, a, reason, says] of [
			[{ ...ENV, [HC_APP_SOCKET_ENV]: "rel.sock" }, NONE, app([]), "hc-app-socket-malformed", HC_APP_SOCKET_ENV],
			[named, NONE, app([], "absent"), "hc-app-endpoint-unavailable", "no such path"],
			[named, NONE, app([listing(B)]), "hc-app-caller-not-shown", "does not show"],
			[ENV, NONE, app([]), "hc-app-not-connected", "/state/hc-app"],
			[ENV, CONNECTED, app([], "absent"), "hc-app-connected-unavailable", "entwurf hc-app off"],
			[ENV, CONNECTED, app([listing(A, tab("tb-c", "t7", null))]), "hc-app-connected-not-shown", ""],
		] as const) {
			const c = core(reason === "hc-app-connected-not-shown" ? { "herdr.space": "sp-other" } : SEAT);
			const outcome = hcResumeLaunchOutcome(await resume(c, a, conn, env));
			expect(outcome).toMatchObject({ ok: false, reason });
			expect("failure" in outcome).toBe(false);
			expect(!outcome.ok && outcome.hint).toContain(says);
			expect(c.runs()).toEqual([]);
		}
	});

	it("[QK:HCAL-RESUME-LAUNCH-STANDS] an App that never showed it, or would not move it, leaves a launched terminal reported with its address, and nothing is opened or moved a second time", async () => {
		for (const [replies, says, moves] of [
			[[SEATED], "placed:   unbound", 0],
			[[SEATED, listing(A, B, NEW), { kind: "reply", line: '{"error":"no tab"}' }], "placed:   move-not-applied", 1],
		] as [HcSocketOutcome[], string, number][]) {
			const c = core(SEAT);
			const a = app(replies);
			const result = await resume(c, a);
			expect(result.ok && result.receipt.terminal).toBe("t15");
			expect(result.ok && result.receipt.app).toContain(says);
			expect(result.ok && result.receipt.app).not.toContain("adjacent —");
			expect([c.runs().length, a.moves().length]).toEqual([1, moves]);
		}
	});

	it("[QK:HCAL-PLACE-FAILURE-KEEPS-LAUNCH] an App half that throws after the launch, before or at the move, keeps the one terminal's receipt and says the move is unknown", async () => {
		for (const failAt of [2, 3]) {
			const c = core(SEAT);
			const a = app([SEATED, listing(A, B, NEW)]);
			const deps: HcAppDeps = {
				...a.deps,
				appSocket: (p) => async (line, ms) => {
					const reply = await a.deps.appSocket(p)(line, ms);
					if (a.requests.length === failAt) throw new Error("socket exploded");
					return reply;
				},
			};
			const result = await resume(c, { ...a, deps });
			expect(result.ok && result.receipt.terminal).toBe("t15");
			const text = (result.ok && result.receipt.app) || "";
			expect(text).toContain(
				'placed:   unread — the terminal opened, but App placement could not be confirmed ("socket exploded")',
			);
			expect(text).toContain("whether its tab moved is unknown");
			expect(text).not.toContain("nothing was moved");
			expect(c.runs().length).toBe(1);
		}
	});

	it("[QK:HCAL-RESUME-STANDALONE-UNCHANGED] a caller no App seats, or a core set to standalone, sends the packets it always sent and its receipt says nothing of an App", async () => {
		const base = core(undefined);
		const before = await hcResumeCall(PI, ENV, base.deps, NAME);
		const off: HcAppConnectionDeps = {
			read: () => ({ ok: true, connection: { mode: "standalone" } as never }),
			where: "/state/hc-app",
		};
		for (const [labels, conn] of [
			[undefined, NONE],
			[SEAT, off],
		] as const) {
			const c = core(labels);
			const a = app([]);
			expect(await resume(c, a, conn)).toEqual(before);
			expect(c.requests).toEqual(base.requests);
			expect(a.requests).toEqual([]);
		}
	});
});
