/**
 * Beside test for `hc-app-remote.ts` (#170): a launch whose Herdr App runs on another machine, through
 * the real leaf (`hcResumeCall`), the real connection decision and the real placement, over one
 * scripted core that answers `terminal.run` and `machine.exec`.
 *
 *   HCAR-BESIDE-CALLER     the caller is found under the App's own name for this core, and one move follows
 *   HCAR-SAME-NAME-IS-NOT  a machine of the same name with other spaces is not this core
 *   HCAR-UNKNOWN-READBACK  an unclear move is never resent and the readback decides; only "nothing ran" ends it
 *   HCAR-ONE-MACHINE      the recorded machine, and only it, before every command
 *   HCAR-TWO-COMMANDS      nothing but the listing and the one move is ever run on that machine
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { HcAppConnectionDeps } from "./hc-app-connection.ts";
import { prepareHcResumeApp } from "./hc-app-launch.ts";
import type { HcAppDeps } from "./hc-app-placement.ts";
import { createHcRemoteAppCall } from "./hc-app-remote.ts";
import { type HcLaunchDeps, type HcSocketCall, type HcSocketOutcome, hcResumeCall } from "./hc-launch.ts";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "hc-app-remote-"));
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));
const ENV: NodeJS.ProcessEnv = { HC_TERMINAL_ID: "t7", HC_TERMINAL_SOCKET: "/run/core.sock" };
const NAME = "entwurf-resume-0123456789abcdef";
// Fake ids: no test may name a core a person runs.
const CORE = { id: "0000000000000000000000000000c170", name: "here" };
const APP = { machineId: "0000000000000000000000000000d170", machineName: "desk", appCommand: "/opt/bin/herdr-app" };
const SP = `sp${"c170".repeat(8)}`;
const DESK = { name: APP.machineName, id: APP.machineId, state: "connected" };

type Tab = [id: string, terminal: string, name?: string | null, active?: boolean];
const space = (machine: string | null, id: string, tabs: Tab[]) => {
	const q = (x: string) => (machine === null ? x : `${machine}/${x}`);
	return {
		id: q(id),
		name: "",
		folder: "/",
		machine,
		active: false,
		tabs: tabs.map(([tab, terminal, name = null, active = false]) => ({
			id: q(tab),
			name: "",
			active,
			settled: false,
			terminals: [{ terminal: q(terminal), pane: "p", status: null, app: null, name, sub_agents: [] }],
		})),
	};
};
// The App's own machine shows the same short terminal ids: they are another core's.
const TWIN = space(null, "sp-desk", [
	["tb-a", "t7"],
	["tb-b", "t15", NAME, true],
]);
const A: Tab = ["tb-a", "t7"];
const B: Tab = ["tb-b", "t8", null, true];
const NEW: Tab = ["adopt:tb:t15", "t15", NAME];

interface Ran {
	code?: number | null;
	out?: unknown;
	err?: string;
	over?: Record<string, unknown>;
	error?: string;
	outcome?: HcSocketOutcome;
}
const shows = (...spaces: unknown[]): Ran => ({ code: 0, out: { spaces, recent: [] } });
const BEFORE = shows(TWIN, space("here-as-desk-says", SP, [A, B]));
const ADOPTED = shows(TWIN, space("here-as-desk-says", SP, [A, B, NEW]));
const PLACED = shows(TWIN, space("here-as-desk-says", SP, [A, NEW, B]));
const OK: Ran = { code: 0, out: { ok: true } };

function harness(answers: Ran[], machines: () => unknown[] = () => [DESK], space = SP) {
	const execs: Record<string, unknown>[] = [];
	let runs = 0;
	let clock = 0;
	const call: HcSocketCall = async (line) => {
		const r = JSON.parse(line) as { id: string; method: string; params: Record<string, unknown> };
		const reply = (result: unknown): HcSocketOutcome => ({
			kind: "reply",
			line: JSON.stringify({ jsonrpc: "2.0", id: r.id, result }),
		});
		if (r.method === "hello") return reply({ generation: 1, version: "0.1.23", core: CORE, framed: false });
		if (r.method === "terminal.get") {
			return reply({ address: "t7", state: "live", pid: 1, labels: { "herdr.space": space, "herdr.tab": "tb-a" } });
		}
		if (r.method === "terminal.run") {
			runs++;
			const { argv, cwd, name, labels } = r.params;
			const fixed = {
				die_with_parent: false,
				parent: null,
				notify: false,
				rm: false,
				state: "live",
				pid: 2,
				keep: false,
			};
			return reply({ address: "t15", argv, cwd, name, labels, ...fixed });
		}
		if (r.method === "machine.list") return reply({ machines: machines() });
		if (r.method !== "machine.exec") throw new Error(`unscripted ${r.method}`);
		execs.push(r.params);
		const a = answers[Math.min(execs.length, answers.length) - 1];
		if (a.outcome !== undefined) return a.outcome;
		if (a.error !== undefined) {
			const error = { code: -32000, message: a.error, data: { kind: a.error } };
			return { kind: "reply", line: JSON.stringify({ jsonrpc: "2.0", id: r.id, error }) };
		}
		const b64 = (text: string) => Buffer.from(text).toString("base64");
		// The App's command prints its answer on several lines.
		const stdout = b64(a.out === undefined ? "" : `${JSON.stringify(a.out, null, 2)}\n`);
		const done = { code: a.code ?? null, signal: null, stdout, stderr: b64(a.err ?? "") };
		return reply({ ...done, timed_out: false, truncated: false, ms: 1, ...a.over });
	};
	const core: HcLaunchDeps = {
		socket: () => call,
		resolveRuntime: () => "/opt/bin/pi",
		packageLayout: () => null,
		runtimeVerdict: () => null,
		isExecutable: () => true,
	};
	const local: HcAppDeps = {
		probe: () => {
			throw new Error("an App on another machine has no path to probe here");
		},
		appSocket: () => {
			throw new Error("an App on another machine has no socket here");
		},
		now: () => clock,
		sleep: async (ms) => {
			clock += ms;
		},
	};
	const connection = { mode: "remote-app", ...APP, coreId: CORE.id, coreName: CORE.name, recordedAt: "t" } as const;
	const conn: HcAppConnectionDeps = { read: () => ({ ok: true, connection }), where: "/state", core: call };
	const resume = () =>
		hcResumeCall({ backend: "pi", cwd: TMP, runtimeArgs: ["--session", "/x.jsonl"] }, ENV, core, NAME, (e, t) =>
			prepareHcResumeApp(e, t, local, conn),
		);
	const args = () => execs.map((p) => (p.argv as string[]).slice(1));
	return { call, execs, resume, args, runs: () => runs, moves: () => args().filter((a) => a[0] === "do") };
}
const textOf = (r: Awaited<ReturnType<typeof hcResumeCall>>) => (r.ok && r.receipt.app) || "";

describe("hc-app-remote", () => {
	it("[QK:HCAR-BESIDE-CALLER] the App on the recorded machine is asked by core id, the caller is found under that App's own name for this core, and the new tab moves once to right after it", async () => {
		const h = harness([BEFORE, ADOPTED, OK, PLACED]);
		const text = textOf(await h.resume());
		expect(text).toContain("placed:   adjacent — tab adopt:tb:t15");
		expect(text).toContain("selected tab unchanged (tb-b)");
		expect(text).toContain("/opt/bin/herdr-app on machine desk");
		expect(h.runs()).toBe(1);
		const move = ["do", "tab.move", JSON.stringify({ id: "here-as-desk-says/adopt:tb:t15", index: 2 })];
		expect(h.args()).toEqual([["ls"], ["ls"], move, ["ls"]]);
		expect(h.execs.every((p) => p.on === APP.machineId && (p.argv as string[])[0] === APP.appCommand)).toBe(true);
		expect(h.execs.every((p) => p.line === undefined && (p.timeout as number) > 0 && (p.timeout as number) <= 6)).toBe(
			true,
		);
	});

	it("[QK:HCAR-SAME-NAME-IS-NOT] a machine that App calls by this core's name but that holds other spaces is not this core, and a listing that cannot be read whole admits nobody", async () => {
		const other = space("here", "sp-other", [A, B]);
		const stray = space("here", SP, [A, B]);
		stray.tabs[1].id = "tb-b";
		const cases: [Ran, string][] = [
			[shows(TWIN, other), "hc-app-connected-not-shown"],
			// The caller's space and terminal of the App's own machine are not this core's either.
			[shows(space(null, SP, [A, B])), "hc-app-connected-not-shown"],
			[shows(stray), "hc-app-connected-unavailable"],
			[shows(space("one", SP, [A]), space("two", SP, [A])), "hc-app-connected-ambiguous"],
			[{ code: 2, err: "herdr-app: no Herdr window at /x" }, "hc-app-connected-unavailable"],
			[{ error: "unavailable" }, "hc-app-connected-unavailable"],
			[{ error: "machine_unknown" }, "hc-app-connected-unavailable"],
		];
		for (const [answer, reason] of cases) {
			const h = harness([answer]);
			expect(await h.resume()).toMatchObject({ ok: false, reason });
			expect(h.runs()).toBe(0);
			expect(h.moves()).toEqual([]);
		}
		// The seat is the whole label: where two machines show the space and terminal, the labelled tab picks one.
		const other2 = space("two", SP, [["tb-other", "t7"]]);
		const one = (...tabs: Tab[]) => shows(other2, space("one", SP, tabs));
		const picked = harness([one(A, B), one(A, B, NEW), OK, one(A, NEW, B)]);
		expect(textOf(await picked.resume())).toContain("placed:   adjacent");
		expect(picked.moves()).toEqual([["do", "tab.move", JSON.stringify({ id: "one/adopt:tb:t15", index: 2 })]]);
		// The App moves the first tab of any space by that id, so an id it lists twice is not moved.
		const again = space("here-as-desk-says", "sp-else", [["adopt:tb:t15", "t9"]]);
		const twice = harness([BEFORE, shows(again, space("here-as-desk-says", SP, [A, B, NEW]))]);
		expect(textOf(await twice.resume())).toContain("placed:   move-not-applied");
		expect(twice.moves()).toEqual([]);
		// A space a person named by hand can be on any core.
		const typed = harness([BEFORE], undefined, "sp-caller");
		expect(await typed.resume()).toMatchObject({ ok: false, reason: "hc-app-connected-unavailable" });
		expect(typed.execs).toEqual([]);
		// That App renames this core after the launch: the new name is not followed, and nothing is moved.
		const renamed = harness([BEFORE, shows(space("new-name", SP, [A, B, NEW]))]);
		expect(textOf(await renamed.resume())).toContain("placed:   unbound");
		expect(renamed.moves()).toEqual([]);
		expect(renamed.runs()).toBe(1);
	});

	it("[QK:HCAR-UNKNOWN-READBACK] a move whose end is unclear is not resent and the readback decides; only an answer that nothing ran, or the App's own refusal, ends it", async () => {
		const unclear: Ran[] = [
			{ code: 2, err: "herdr-app: the window hung up" },
			{ code: null, over: { signal: 9 } },
			{ over: { timed_out: true } },
			{ code: 0, out: { ok: true }, over: { truncated: true } },
			{ code: 1, out: { ok: true } },
			{ code: 0, out: { ok: true }, over: { signal: 9 } },
			{ code: 0, over: { stdout: "not base64" } },
			{ code: 1, out: { error: "the window did not answer" } },
			{ error: "unavailable" },
			{ outcome: { kind: "timeout" } },
			{ outcome: { kind: "eof-before-newline" } },
		];
		for (const move of unclear) {
			const h = harness([BEFORE, ADOPTED, move, PLACED]);
			expect(textOf(await h.resume()), JSON.stringify(move)).toContain("placed:   adjacent");
			expect(h.moves().length).toBe(1);
			const lost = harness([BEFORE, ADOPTED, move, ADOPTED]);
			expect(textOf(await lost.resume())).toContain("placed:   move-unobserved");
			expect(lost.moves().length).toBe(1);
			expect(lost.runs()).toBe(1);
		}
		const notRun = ["invalid_params", "spawn_failed", "machine_unknown", "needs_update"].map(
			(error): Ran => ({ error }),
		);
		for (const move of [...notRun, { code: 1, out: { error: "no such tab" } }] as Ran[]) {
			const h = harness([BEFORE, ADOPTED, move, ADOPTED]);
			expect(textOf(await h.resume())).toContain("placed:   move-not-applied");
			expect(h.args().at(-1)?.[0]).toBe("do");
			expect(h.moves().length).toBe(1);
		}
	});

	it("[QK:HCAR-ONE-MACHINE] the core's list must pick exactly the recorded machine, connected, before every command; otherwise nothing runs anywhere", async () => {
		const taken = { name: APP.machineId, id: "0000000000000000000000000000e170", state: "connected" };
		const bad: unknown[][] = [
			[],
			[taken],
			[taken, DESK],
			[DESK, taken],
			[{ ...DESK, state: "unreachable" }],
			[{ name: DESK.name, id: "0000000000000000000000000000e170", state: "connected" }],
		];
		for (const machines of bad) {
			const h = harness([BEFORE], () => machines);
			expect(await h.resume()).toMatchObject({ ok: false, reason: "hc-app-connected-unavailable" });
			expect(h.execs).toEqual([]);
			expect(h.runs()).toBe(0);
		}
		// A new name for the same machine is still that machine.
		const renamed = harness([BEFORE, ADOPTED, OK, PLACED], () => [{ ...DESK, name: "renamed" }]);
		expect(textOf(await renamed.resume())).toContain("placed:   adjacent");
		// Gone between the listing and the move: the launch stands, and no move is sent.
		let reads = 0;
		const gone = harness([BEFORE, ADOPTED], () => (++reads > 2 ? [taken] : [DESK]));
		expect(textOf(await gone.resume())).toContain("placed:   move-not-applied");
		expect(gone.moves()).toEqual([]);
		expect(gone.runs()).toBe(1);
	});

	it("[QK:HCAR-TWO-COMMANDS] nothing but the listing and the one move is run on that machine, and no move before a listing showed the caller", async () => {
		const h = harness([BEFORE]);
		const app = createHcRemoteAppCall(h.call, APP, {
			core: CORE,
			space: SP,
			tab: "tb-a",
			terminal: "t7",
		});
		const move = JSON.stringify({ do: "tab.move", args: { id: "tb-b", index: 1 } });
		expect(await app(move, 1_000)).toMatchObject({ kind: "connect-failed" });
		await app('{"ls":true}', 1_000);
		for (const request of [{ do: "tab.close", args: { id: "tb-b" } }, { do: "app.quit" }, { status: true }]) {
			expect(await app(JSON.stringify(request), 1_000)).toMatchObject({ kind: "connect-failed" });
		}
		expect(h.args()).toEqual([["ls"]]);
	});
});
