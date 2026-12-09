/**
 * #183 beside test: `entwurf hc-app connect | off | check` against a scripted core and App, writing
 * only under a private temporary state directory.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { type HcAppCliDeps, runHcAppCli } from "./hc-app-cli.ts";
import { readHcAppConnection } from "./hc-app-connection.ts";
import { HC_APP_SOCKET_ENV } from "./hc-app-placement.ts";
import type { HcSocketOutcome } from "./hc-launch.ts";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "hc-app-cli-"));
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));
let n = 0;

// A fake id: no test may name a core a person runs.
const CORE = { id: "0000000000000000000000000000c183", name: "oracle" };
const SOCKET = "/run/user/1000/herdr-core/default.sock";
const APP_SOCKET = "/run/user/1000/herdr-app-test/herdr-app.sock";
const ENV: NodeJS.ProcessEnv = { HC_TERMINAL_ID: "t7", HC_TERMINAL_SOCKET: SOCKET };
const SP = "sp-caller";
const NOW = new Date("2026-12-09T12:50:00.000Z");

const reply = (id: string, result: unknown): HcSocketOutcome => ({
	kind: "reply",
	line: JSON.stringify({ jsonrpc: "2.0", id, result }),
});
const caller = (labels?: Record<string, string>) => [
	(r: Record<string, unknown>) => reply(String(r.id), { generation: 1, version: "0.1.23", core: CORE, framed: false }),
	(r: Record<string, unknown>) =>
		reply(String(r.id), { address: "t7", state: "live", pid: 100, ...(labels === undefined ? {} : { labels }) }),
];
const SEATED = { "herdr.space": SP, "herdr.tab": "tb-a" };
const showing = (terminal: string): HcSocketOutcome => ({
	kind: "reply",
	line: JSON.stringify({
		spaces: [
			{
				id: SP,
				name: "",
				folder: "/",
				machine: null,
				active: true,
				tabs: [
					{
						id: "tb-a",
						name: "",
						active: true,
						settled: false,
						terminals: [{ terminal, pane: "p", status: null, app: null, name: null, sub_agents: [] }],
					},
				],
			},
		],
		recent: [],
	}),
});

function harness(
	core: ((r: Record<string, unknown>) => HcSocketOutcome)[],
	app: HcSocketOutcome[] = [],
	probe: "socket" | "absent" | "other" = "socket",
) {
	const dir = path.join(TMP, `state-${n++}`);
	const coreMethods: string[] = [];
	const appRequests: string[] = [];
	const out: string[] = [];
	const err: string[] = [];
	const deps: HcAppCliDeps = {
		socket: () => async (line) => {
			const request = JSON.parse(line) as Record<string, unknown>;
			coreMethods.push(String(request.method));
			const next = core.shift();
			if (next === undefined) throw new Error(`unscripted core request ${String(request.method)}`);
			return next(request);
		},
		app: {
			probe: () => probe,
			appSocket: () => async (line) => {
				appRequests.push(line);
				const next = app.shift();
				if (next === undefined) throw new Error(`unscripted App request ${line.trim()}`);
				return next;
			},
		},
		dir: () => dir,
		now: () => NOW,
	};
	const io = { out: (t: string) => out.push(t), err: (t: string) => err.push(t) };
	return { deps, io, dir, coreMethods, appRequests, out, err };
}

describe("hc-app-cli", () => {
	it("[QK:HCAPP-CLI-CONNECT] connect records the App only after it shows this terminal; refusals write nothing", async () => {
		const h = harness(caller(SEATED), [showing("t7")]);
		expect(await runHcAppCli(["connect", "--socket", APP_SOCKET], ENV, h.io, h.deps)).toBe(0);
		expect(h.coreMethods).toEqual(["hello", "terminal.get"]);
		expect(h.appRequests.length).toBe(1);
		expect(readHcAppConnection(h.dir, CORE.id)).toEqual({
			ok: true,
			connection: {
				mode: "app",
				appSocket: APP_SOCKET,
				coreId: CORE.id,
				coreName: CORE.name,
				recordedAt: NOW.toISOString(),
			},
		});
		expect(h.out.join("").includes("Nothing to restart.")).toBe(true);
		// The record names where this shell keeps it, so a person can compare a refused call's place with it.
		expect(h.out.join("").includes(`  record: ${h.dir}/`)).toBe(true);

		const refusals: [ReturnType<typeof harness>, string[]][] = [
			[harness(caller(SEATED), [showing("t9")]), ["connect", "--socket", APP_SOCKET]],
			[harness(caller(SEATED), [], "absent"), ["connect", "--socket", APP_SOCKET]],
			[harness(caller()), ["connect", "--socket", APP_SOCKET]],
			[harness([]), ["connect", "--socket", "herdr-app.sock"]],
		];
		for (const [r, argv] of refusals) {
			const code = await runHcAppCli(argv, ENV, r.io, r.deps);
			expect(code, r.err.join("")).toBe(4);
			expect(fs.existsSync(r.dir)).toBe(false);
			expect(r.err.join("").endsWith("Nothing was written.\n")).toBe(true);
		}
		// Outside a Core terminal nothing is asked of anyone.
		const outside = harness([]);
		expect(await runHcAppCli(["check"], {}, outside.io, outside.deps)).toBe(4);
		expect(outside.coreMethods).toEqual([]);
	});

	it("[QK:HCAPP-CLI-OFF-CHECK] off records standalone; check reads only and says what a fresh call would do", async () => {
		const h = harness(caller(SEATED));
		// Not connected: check reports the refusal a seated caller would get, and writes nothing.
		expect(await runHcAppCli(["check"], ENV, h.io, h.deps)).toBe(3);
		expect(h.out.join("").includes("refuse: hc-app-not-connected")).toBe(true);
		expect(h.out.join("").includes(`  kept under: ${h.dir} (as this shell resolves`)).toBe(true);
		expect(fs.existsSync(h.dir)).toBe(false);

		const off = harness(caller(SEATED));
		expect(await runHcAppCli(["off"], ENV, off.io, off.deps)).toBe(0);
		expect(readHcAppConnection(off.dir, CORE.id)).toEqual({
			ok: true,
			connection: { mode: "standalone", coreId: CORE.id, coreName: CORE.name, recordedAt: NOW.toISOString() },
		});
		const after = { ...harness(caller(SEATED)), dir: off.dir };
		after.deps = { ...after.deps, dir: () => off.dir };
		expect(await runHcAppCli(["check"], ENV, after.io, after.deps)).toBe(0);
		expect(after.out.join("").includes("launch standalone (chosen for this core")).toBe(true);
		expect(after.appRequests).toEqual([]);

		// The variable, when this shell carries it, is what check reads first.
		const named = harness(caller(SEATED), [showing("t7")]);
		expect(await runHcAppCli(["check"], { ...ENV, [HC_APP_SOCKET_ENV]: APP_SOCKET }, named.io, named.deps)).toBe(0);
		expect(named.out.join("").includes(`ask the Herdr App named by ${HC_APP_SOCKET_ENV}`)).toBe(true);

		for (const argv of [[], ["connect"], ["connect", "--socket"], ["off", "now"], ["status"]]) {
			const u = harness([]);
			expect(await runHcAppCli(argv, ENV, u.io, u.deps)).toBe(2);
			expect(u.coreMethods).toEqual([]);
		}
	});
});
