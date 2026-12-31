/**
 * hc-fresh-call — the Herdr Core launch of a fresh call (#181), proven beside the module.
 *
 * Deterministic. The core is a scripted table of replies in call order; an UNSCRIPTED request fails
 * the test, so a stage that runs when it should not have is a failure. The verb-neutral reads, write
 * and echo are `hc-launch.test.ts`'s claims and are not repeated here: this file certifies what a
 * FRESH call adds, with the shared composition (`composeBackendArgs`, `composeFreshCallPrompt`,
 * `callbackEnvAssignments`) and herdr's cwd rule as the independent oracles.
 *
 *   HCF-CONTEXT-NO-FALLBACK     a missing or malformed hc context refuses with zero requests
 *   HCF-PLACEMENT-REJECTED      any placement object is refused; nothing is asked
 *   HCF-BACKEND-CLOSED          only pi, pi-durable and Claude Code reach the core
 *   HCF-INPUTS-SHARED           the five shared input refusals, in the shared order, ask nothing
 *   HCF-CWD-NEVER-SUBSTITUTED   requested, else Codex record, else the caller's own; a bad or missing one refuses
 *   HCF-CODEX-CWD-REQUIRED     a Codex caller with no record cwd is refused; herdr's chooser is the oracle
 *   HCF-RUNTIME-ABSOLUTE        argv[0] is an absolute file from the caller's PATH, or nothing is asked
 *   HCF-PACKET-IS-THE-SHARED-COMPOSITION  argv, cwd, env and name of the one write
 *   HCF-DURABLE-PREFLIGHT-FIRST the pi-durable preflight and launcher are decided before the core
 *   HCF-RECEIPT-IS-A-LAUNCH     the receipt names a view and the nonce, and claims no arrival
 *   HCF-MAYBE-CREATED-CARRIES-NONCE  unknown and left-open keep the nonce; none does not; never resent
 *   HCF-NO-OTHER-RAIL           the module imports no mux, tmux, herdr or delivery module
 *   HCF-APP-STANDALONE-UNCHANGED  without ENTWURF_HC_APP_SOCKET the App is never asked and the write is the same
 *   HCF-APP-REFUSED-BEFORE-WRITE  a named App that cannot place the sibling refuses with no terminal.run
 *   HCF-APP-ONE-LABELLED-WRITE  seat read, one write with the space label, then this launch seen, one move
 *   HCF-APP-LAUNCH-STANDS       what the App did is its own layer: an unplaced launch is still a launch
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { CALLBACK_NONCE_ENV, CALLBACK_TARGET_ENV } from "./callback-env.ts";
import { composeBackendArgs, composeFreshCallPrompt } from "./fresh-call-composition.ts";
import { type HcAppConnection, type HcAppConnectionDeps, writeHcAppConnection } from "./hc-app-connection.ts";
import { HC_APP_SOCKET_ENV, type HcAppDeps } from "./hc-app-placement.ts";
import {
	chooseHcFreshCwd,
	HC_FRESH_CALL_OPENING_LINE,
	type HcFreshCallDeps,
	hcFreshCall,
	mintHcFreshTerminalName,
	renderHcFreshCall,
} from "./hc-fresh-call.ts";
import { HC_SCRUBBED_ENV, type HcSocketOutcome, resolveHcRuntimeOnPath } from "./hc-launch.ts";
import { chooseHerdrLayoutCwd } from "./herdr-fresh-call.ts";
import type { PiDurablePackageLayout } from "./pi-durable-runtime.ts";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "hc-fresh-"));
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));
const CWD = path.join(TMP, "cwd");
fs.mkdirSync(CWD);
const HERE = path.join(TMP, "here");
fs.mkdirSync(HERE);
const RECORD_CWD = path.join(TMP, "codex-record");
fs.mkdirSync(RECORD_CWD);
const FILE = path.join(TMP, "a-file");
fs.writeFileSync(FILE, "");
const BIN = path.join(TMP, "bin");
fs.mkdirSync(BIN);
for (const name of ["pi", "claude"]) fs.writeFileSync(path.join(BIN, name), "#!/bin/sh\n", { mode: 0o755 });

const SOCKET = "/run/user/1000/herdr-core/default.sock";
// #183: a private state root, so a call that takes the production connection seam reads this, never the
// operator's own records; with the fake core id below no real record could match either.
const STATE = path.join(TMP, "state");
const ENV: NodeJS.ProcessEnv = { HC_TERMINAL_ID: "t7", HC_TERMINAL_SOCKET: SOCKET, PATH: BIN, XDG_STATE_HOME: STATE };
const NAME = "entwurf-fresh-0123456789abcdef";
const NONCE = "mux-fresh-call-0123456789abcdef01234567";
const CALLER = "20261014T212756-68bd94";
const CORE = { id: "0000000000000000000000000000c183", name: "oracle" };
const LAYOUT = { root: path.join(TMP, "pkg") } as PiDurablePackageLayout;
const TASK = "line one\nline two — with a tab\there";

type Reply = HcSocketOutcome | ((request: Record<string, unknown>) => HcSocketOutcome);
const reply = (id: string, result: unknown): HcSocketOutcome => ({
	kind: "reply",
	line: JSON.stringify({ jsonrpc: "2.0", id, result }),
});
const errorReply = (id: string, kind: string): HcSocketOutcome => ({
	kind: "reply",
	line: JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32000, message: "m", data: { kind, hint: "h" } } }),
});
const HELLO: Reply = (r) => reply(String(r.id), { generation: 1, version: "0.1.20", core: CORE, framed: false });
const CALLER_LIVE: Reply = (r) => reply(String(r.id), { address: "t7", state: "live", pid: 100 });
const echoOf = (request: Record<string, unknown>, over: Record<string, unknown> = {}) => {
	const p = request.params as Record<string, unknown>;
	return reply(String(request.id), {
		address: "t15",
		argv: p.argv,
		cwd: p.cwd,
		die_with_parent: false,
		keep: false,
		name: p.name,
		notify: false,
		parent: null,
		pid: 4242,
		state: "live",
		...over,
	});
};
const LAUNCHES: Reply[] = [HELLO, CALLER_LIVE, (r) => echoOf(r)];

function scripted(
	replies: Reply[],
	over: Partial<HcFreshCallDeps> = {},
): { deps: HcFreshCallDeps; requests: Record<string, unknown>[] } {
	const requests: Record<string, unknown>[] = [];
	const deps: HcFreshCallDeps = {
		socket: () => async (line) => {
			const request = JSON.parse(line) as Record<string, unknown>;
			const next = replies[requests.length];
			requests.push(request);
			if (next === undefined) throw new Error(`unscripted hc request: ${String(request.method)}`);
			return typeof next === "function" ? next(request) : next;
		},
		resolveRuntime: resolveHcRuntimeOnPath,
		packageLayout: () => LAYOUT,
		runtimeVerdict: () => null,
		isExecutable: () => true,
		callerProcessCwd: () => HERE,
		durablePreflight: () => null,
		...over,
	};
	return { deps, requests };
}

const pi = { backend: "pi", model: "openai-codex/gpt-6.1-terra", task: TASK, cwd: CWD, callerGardenId: CALLER };
const runParams = (requests: Record<string, unknown>[]) =>
	requests[2].params as { argv: string[]; cwd: string; env: Record<string, string>; name: string } & Record<
		string,
		unknown
	>;
const never = (): string => {
	throw new Error("codex thunk reached");
};

// ── a scripted Herdr App (#182) ──
const APP_SOCKET = "/run/user/1000/herdr-app-test/herdr-app.sock";
const APP_ENV: NodeJS.ProcessEnv = { ...ENV, [HC_APP_SOCKET_ENV]: APP_SOCKET };
const SP = "sp-caller";
const TA = "tb-a";
const TB = "tb-b";
const NEW_TAB = "adopt:tb:t15";
const tabOf = (id: string, terminals: [string, string | null][], active = false) => ({
	id,
	name: "",
	active,
	settled: false,
	terminals: terminals.map(([terminal, name]) => ({
		terminal,
		pane: "p",
		status: null,
		app: null,
		name,
		sub_agents: [],
	})),
});
const listing = (...tabs: ReturnType<typeof tabOf>[]): HcSocketOutcome => ({
	kind: "reply",
	line: JSON.stringify({ spaces: [{ id: SP, name: "", folder: "/", machine: null, active: true, tabs }], recent: [] }),
});
const SEATED_LS = listing(tabOf(TA, [["t7", null]]), tabOf(TB, [["t8", null]], true));
const ADOPTED_LS = listing(tabOf(TA, [["t7", null]]), tabOf(TB, [["t8", null]], true), tabOf(NEW_TAB, [["t15", NAME]]));
const MOVED_LS = listing(tabOf(TA, [["t7", null]]), tabOf(NEW_TAB, [["t15", NAME]]), tabOf(TB, [["t8", null]], true));
const MOVE_OK: HcSocketOutcome = { kind: "reply", line: '{"ok":true}' };
const CALLER_SEATED: Reply = (r) =>
	reply(String(r.id), { address: "t7", state: "live", pid: 100, labels: { "herdr.space": SP, "herdr.tab": TA } });
const LABELLED_ECHO: Reply = (r) => echoOf(r, { labels: { "herdr.space": SP }, keep: true });

type AppReply = HcSocketOutcome | ((request: string) => HcSocketOutcome);
function appScripted(
	replies: AppReply[],
	probe: "socket" | "absent" | "other" = "socket",
): { deps: HcAppDeps; requests: string[] } {
	const requests: string[] = [];
	let clock = 0;
	const deps: HcAppDeps = {
		probe: () => probe,
		appSocket: () => async (line) => {
			const next = replies[requests.length];
			requests.push(line);
			if (next === undefined) throw new Error(`unscripted App request: ${line.trim()}`);
			return typeof next === "function" ? next(line) : next;
		},
		now: () => clock,
		sleep: async (ms) => {
			clock += ms;
		},
	};
	return { deps, requests };
}
/** An App seam that must never be touched. */
const NO_APP: HcAppDeps = {
	probe: () => {
		throw new Error("App probe reached");
	},
	appSocket: () => {
		throw new Error("App socket reached");
	},
	now: () => {
		throw new Error("App clock reached");
	},
	sleep: () => {
		throw new Error("App sleep reached");
	},
};

// ── a #183 per-core connection seam ──
/** A connection seam that must never be read. */
const NO_CONNECTIONS: HcAppConnectionDeps = {
	read: () => {
		throw new Error("connection record read");
	},
	where: "never read",
};
const FIXTURE_WHERE = "/fixture/state/entwurf/hc-app";
function connections(connection: HcAppConnection | null | { unreadable: string }): {
	deps: HcAppConnectionDeps;
	reads: string[];
} {
	const reads: string[] = [];
	return {
		reads,
		deps: {
			read: (coreId) => {
				reads.push(coreId);
				return connection !== null && "unreadable" in connection
					? { ok: false, reported: connection.unreadable }
					: { ok: true, connection };
			},
			where: FIXTURE_WHERE,
		},
	};
}
const CONNECTED: HcAppConnection = {
	mode: "app",
	appSocket: APP_SOCKET,
	coreId: CORE.id,
	coreName: CORE.name,
	recordedAt: "2026-12-09T12:40:00.000Z",
};
const CHOSEN_STANDALONE: HcAppConnection = {
	mode: "standalone",
	coreId: CORE.id,
	coreName: CORE.name,
	recordedAt: "2026-12-09T12:40:00.000Z",
};
const LOOKED = `core oracle (${CORE.id}), under ${FIXTURE_WHERE}`;

describe("hc-fresh-call", () => {
	it("[QK:HCF-CONTEXT-NO-FALLBACK] a missing or malformed hc context refuses with zero requests", async () => {
		for (const env of [
			{ HC_TERMINAL_ID: "t7" },
			{ HC_TERMINAL_SOCKET: SOCKET },
			{ HC_TERMINAL_ID: "t7", HC_TERMINAL_SOCKET: "relative.sock" },
			{ HC_TERMINAL_ID: "vps/t7", HC_TERMINAL_SOCKET: SOCKET },
		] as NodeJS.ProcessEnv[]) {
			const core = scripted([]);
			const result = await hcFreshCall(pi, { ...env, PATH: BIN }, NONCE, core.deps, NAME);
			expect(result).toEqual({ ok: false, reason: "hc-context-missing" });
			expect(core.requests.length).toBe(0);
			expect(renderHcFreshCall(result).text.endsWith("No terminal was created.")).toBe(true);
		}
	});

	it("[QK:HCF-PLACEMENT-REJECTED] any placement object is refused; nothing is asked", async () => {
		for (const placement of [{}, { tmuxSession: "" }, { tmuxSession: "work" }]) {
			const core = scripted([]);
			const result = await hcFreshCall({ ...pi, placement }, ENV, NONCE, core.deps, NAME);
			expect(result).toEqual({ ok: false, reason: "hc-placement-tmux-rejected" });
			expect(core.requests.length).toBe(0);
		}
	});

	it("[QK:HCF-BACKEND-CLOSED] only pi, pi-durable and Claude Code reach the core", async () => {
		for (const backend of ["codex", "copilot", "agy", ""]) {
			const core = scripted([]);
			const result = await hcFreshCall({ ...pi, backend }, ENV, NONCE, core.deps, NAME);
			expect(result, backend).toEqual({ ok: false, reason: "hc-backend-unsupported" });
			expect(core.requests.length).toBe(0);
		}
		for (const [backend, model] of [
			["pi", "openai-codex/gpt-6.1-terra"],
			["claude-code", "opus"],
			["pi-durable", "openai-codex/gpt-6.1-terra"],
		] as const) {
			const core = scripted(LAUNCHES);
			const result = await hcFreshCall({ ...pi, backend, model }, ENV, NONCE, core.deps, NAME);
			expect(result.ok, backend).toBe(true);
			expect(core.requests.map((r) => r.method)).toEqual(["hello", "terminal.get", "terminal.run"]);
		}
	});

	it("[QK:HCF-INPUTS-SHARED] the five shared input refusals, in the shared order, ask nothing", async () => {
		for (const [over, reason] of [
			[{ callerGardenId: null }, "caller-identity-unavailable"],
			[{ callerGardenId: "" }, "caller-identity-unavailable"],
			[{ model: "  " }, "model-empty"],
			[{ model: "-x" }, "model-invalid"],
			[{ task: " \n " }, "task-empty"],
			[{ task: "x".repeat(16001) }, "task-too-long"],
			[{ callerGardenId: null, model: "", task: "" }, "caller-identity-unavailable"],
			[{ model: "", task: "" }, "model-empty"],
		] as const) {
			const core = scripted([]);
			const result = await hcFreshCall({ ...pi, ...over }, ENV, NONCE, core.deps, NAME);
			expect(result, reason).toEqual({ ok: false, reason });
			expect(core.requests.length).toBe(0);
		}
	});

	it("[QK:HCF-CWD-NEVER-SUBSTITUTED] requested, else Codex record, else the caller's own; a bad or missing one refuses", async () => {
		const { cwd: _omitted, ...noCwd } = pi;
		const cases = [
			[{ ...pi }, { cwd: CWD, source: "requested" }],
			[
				{ ...pi, callerIsCodex: true, callerCwd: RECORD_CWD },
				{ cwd: CWD, source: "requested" },
			],
			[{ ...noCwd }, { cwd: HERE, source: "caller-process" }],
			[
				{ ...noCwd, cwd: "" },
				{ cwd: HERE, source: "caller-process" },
			],
			[
				{ ...noCwd, callerCwd: RECORD_CWD },
				{ cwd: HERE, source: "caller-process" },
			],
			[
				{ ...noCwd, callerIsCodex: true, callerCwd: RECORD_CWD },
				{ cwd: RECORD_CWD, source: "codex-caller-record" },
			],
		] as const;
		for (const [params, want] of cases) {
			const core = scripted(LAUNCHES);
			const result = await hcFreshCall(params, ENV, NONCE, core.deps, NAME);
			expect(result.ok && { cwd: result.receipt.cwd, source: result.receipt.cwdSource }).toEqual(want);
			expect(runParams(core.requests).cwd).toBe(want.cwd);
		}
		// Refused, never repaired into another directory — and the caller's own directory stays unused.
		for (const [params, reason] of [
			[{ ...noCwd, callerIsCodex: true }, "codex-caller-cwd-unavailable"],
			[{ ...noCwd, callerIsCodex: true, callerCwd: "" }, "codex-caller-cwd-unavailable"],
			[{ ...pi, cwd: "relative/dir" }, "cwd-not-absolute"],
			[{ ...pi, cwd: path.join(TMP, "gone") }, "cwd-missing"],
			[{ ...pi, cwd: FILE }, "cwd-not-directory"],
			[{ ...pi, cwd: ` ${CWD}` }, "cwd-not-absolute"],
			[{ ...noCwd, callerIsCodex: true, callerCwd: path.join(TMP, "gone") }, "cwd-missing"],
		] as const) {
			const core = scripted([]);
			const result = await hcFreshCall(params, ENV, NONCE, core.deps, NAME);
			expect(result, reason).toEqual({ ok: false, reason });
			expect(core.requests.length).toBe(0);
		}
		const gone = scripted([], { callerProcessCwd: () => path.join(TMP, "gone") });
		expect(await hcFreshCall(noCwd, ENV, NONCE, gone.deps, NAME)).toEqual({ ok: false, reason: "cwd-missing" });
	});

	it("[QK:HCF-CODEX-CWD-REQUIRED] a record-backed Codex caller with no record cwd is refused, never given this process's directory; the rule is herdr's over the whole matrix", async () => {
		const { cwd: _omitted, ...noCwd } = pi;
		for (const callerCwd of [undefined, ""]) {
			const core = scripted([]);
			const result = await hcFreshCall(
				{ ...noCwd, callerIsCodex: true, ...(callerCwd === undefined ? {} : { callerCwd }) },
				ENV,
				NONCE,
				core.deps,
				NAME,
			);
			expect(result).toEqual({ ok: false, reason: "codex-caller-cwd-unavailable" });
			expect(core.requests.length).toBe(0);
		}
		// One rule on both rails: herdr's chooser is the oracle over the whole input matrix.
		for (const requestedCwd of [undefined, "/req"]) {
			for (const callerIsCodex of [false, true]) {
				for (const callerCwd of [undefined, "", "/rec"]) {
					const input = {
						...(requestedCwd === undefined ? {} : { requestedCwd }),
						callerIsCodex,
						...(callerCwd === undefined ? {} : { callerCwd }),
						callerProcessCwd: () => "/proc",
					};
					expect(chooseHcFreshCwd(input)).toEqual(chooseHerdrLayoutCwd(input));
				}
			}
		}
	});

	it("[QK:HCF-RUNTIME-ABSOLUTE] argv[0] is an absolute file from the caller's PATH, or nothing is asked", async () => {
		for (const backend of ["pi", "claude-code"]) {
			const core = scripted([]);
			const result = await hcFreshCall({ ...pi, backend, model: "p/m" }, { ...ENV, PATH: TMP }, NONCE, core.deps, NAME);
			expect(result, backend).toEqual({ ok: false, reason: "hc-runtime-unresolved" });
			expect(core.requests.length).toBe(0);
		}
		const core = scripted(LAUNCHES);
		const result = await hcFreshCall({ ...pi, backend: "claude-code", model: "opus" }, ENV, NONCE, core.deps, NAME);
		expect(runParams(core.requests).argv[0]).toBe(path.join(BIN, "claude"));
		expect(result.ok && result.receipt.runtimePath).toBe(path.join(BIN, "claude"));
	});

	it("[QK:HCF-PACKET-IS-THE-SHARED-COMPOSITION] the one write carries the shared argv, the chosen cwd, the scrub plus the callback pair, and a fresh name", async () => {
		for (const [backend, model, runtime] of [
			["pi", "openai-codex/gpt-6.1-terra", path.join(BIN, "pi")],
			["claude-code", "opus", path.join(BIN, "claude")],
			["pi-durable", "openai-codex/gpt-6.1-terra", path.join(LAYOUT.root, "run.sh")],
		] as const) {
			const core = scripted(LAUNCHES);
			const result = await hcFreshCall({ ...pi, backend, model }, ENV, NONCE, core.deps, NAME);
			expect(result.ok, backend).toBe(true);
			const prompt = composeFreshCallPrompt({
				backend,
				model,
				task: TASK,
				callerGardenId: CALLER,
				nonce: NONCE,
				openingLine: HC_FRESH_CALL_OPENING_LINE,
			});
			const sent = runParams(core.requests);
			expect(sent.argv).toEqual([runtime, ...composeBackendArgs(backend, { prompt }, model, never, never)]);
			expect(sent.argv.some((a) => a.includes(TASK) || a.includes(JSON.stringify(TASK).slice(1, -1)))).toBe(true);
			expect(sent.cwd).toBe(CWD);
			expect(sent.env).toEqual({ ...HC_SCRUBBED_ENV, [CALLBACK_TARGET_ENV]: CALLER, [CALLBACK_NONCE_ENV]: NONCE });
			expect(sent.name).toBe(NAME);
			expect([sent.no_parent, sent.no_notify]).toEqual([true, true]);
			expect(Object.keys(sent).sort()).toEqual(["argv", "cwd", "env", "name", "no_notify", "no_parent"]);
		}
		expect(mintHcFreshTerminalName()).toMatch(/^entwurf-fresh-[0-9a-f]{16}$/);
		expect(mintHcFreshTerminalName()).not.toBe(mintHcFreshTerminalName());
		// The name is a view anyone listing the core reads; the nonce never rides it.
		const minted = scripted(LAUNCHES);
		await hcFreshCall(pi, ENV, NONCE, minted.deps);
		expect(runParams(minted.requests).name).toMatch(/^entwurf-fresh-[0-9a-f]{16}$/);
		expect(NONCE.includes(runParams(minted.requests).name.slice("entwurf-fresh-".length))).toBe(false);
		// A malformed callback pair throws rather than open a terminal whose first act is a refusal.
		const bad = scripted([]);
		await expect(hcFreshCall(pi, ENV, "not-a-nonce", bad.deps, NAME)).rejects.toThrow(/callback-env/);
		expect(bad.requests.length).toBe(0);
	});

	it("[QK:HCF-DURABLE-PREFLIGHT-FIRST] the pi-durable preflight and launcher are decided before the core", async () => {
		const durable = { ...pi, backend: "pi-durable" };
		const seen: unknown[] = [];
		const refused = scripted([], {
			durablePreflight: (input) => {
				seen.push(input);
				return "pi-durable-birth-unit-missing";
			},
		});
		expect(await hcFreshCall(durable, ENV, NONCE, refused.deps, NAME)).toEqual({
			ok: false,
			reason: "pi-durable-birth-unit-missing",
		});
		expect(refused.requests.length).toBe(0);
		const prompt = composeFreshCallPrompt({
			backend: "pi-durable",
			model: pi.model,
			task: TASK,
			callerGardenId: CALLER,
			nonce: NONCE,
			openingLine: HC_FRESH_CALL_OPENING_LINE,
		});
		expect(seen).toEqual([{ model: pi.model, firstInput: prompt, layout: LAYOUT, runtime: null }]);

		const drift = scripted([], {
			runtimeVerdict: () => "pi-durable-carrier-drift",
			durablePreflight: (input) => input.runtime,
		});
		expect(await hcFreshCall(durable, ENV, NONCE, drift.deps, NAME)).toEqual({
			ok: false,
			reason: "pi-durable-carrier-drift",
		});
		const noLauncher = scripted([], { isExecutable: () => false });
		expect(await hcFreshCall(durable, ENV, NONCE, noLauncher.deps, NAME)).toEqual({
			ok: false,
			reason: "pi-durable-launcher-missing",
		});
		expect(noLauncher.requests.length).toBe(0);
		// pi and Claude Code never ask the durable preflight.
		const other = scripted(LAUNCHES, {
			durablePreflight: () => {
				throw new Error("durable preflight asked for pi");
			},
		});
		expect((await hcFreshCall(pi, ENV, NONCE, other.deps, NAME)).ok).toBe(true);
	});

	it("[QK:HCF-RECEIPT-IS-A-LAUNCH] the receipt names a view and the nonce, and claims no arrival", async () => {
		const core = scripted(LAUNCHES);
		const result = await hcFreshCall(pi, ENV, NONCE, core.deps, NAME);
		expect(result).toEqual({
			ok: true,
			receipt: {
				backend: "pi",
				model: pi.model,
				core: CORE,
				terminal: "t15",
				name: NAME,
				pid: "4242",
				runtimePath: path.join(BIN, "pi"),
				cwd: CWD,
				cwdSource: "requested",
				nonce: NONCE,
			},
		});
		const rendered = renderHcFreshCall(result);
		expect(rendered.isError).toBe(false);
		for (const said of [
			"[entwurf fresh call → hc]",
			"This is a LAUNCH receipt",
			"It does NOT mean the sibling is running",
			`nonce:    ${NONCE}`,
			`terminal: t15 named ${NAME}, pid 4242 as the core reported it — a VIEW, not an address`,
			"Nothing is polling for it",
			"setup:    unknown",
		]) {
			expect(rendered.text.includes(said), said).toBe(true);
		}
		expect(rendered.text.includes(SOCKET)).toBe(false);
		expect(rendered.text.includes(TASK)).toBe(false);
		// pi-durable prints no setup note, as on the other rails.
		const durable = scripted(LAUNCHES);
		const durableResult = await hcFreshCall({ ...pi, backend: "pi-durable" }, ENV, NONCE, durable.deps, NAME);
		expect(renderHcFreshCall(durableResult).text.includes("setup:")).toBe(false);
		// A core that reports no pid: the receipt says none, and prints none.
		const noPid = scripted([HELLO, CALLER_LIVE, (r) => echoOf(r, { pid: null })]);
		const noPidResult = await hcFreshCall(pi, ENV, NONCE, noPid.deps, NAME);
		expect(noPidResult.ok && noPidResult.receipt.pid).toBe(null);
		expect(renderHcFreshCall(noPidResult).text.includes(", pid ")).toBe(false);
	});

	it("[QK:HCF-MAYBE-CREATED-CARRIES-NONCE] unknown and left-open keep the nonce; none does not; the write is never resent", async () => {
		const unknown = scripted([HELLO, CALLER_LIVE, (r) => errorReply(String(r.id), "unavailable")]);
		const u = await hcFreshCall(pi, ENV, NONCE, unknown.deps, NAME);
		expect(u).toMatchObject({ ok: false, reason: "hc-run-failed", recovery: { outcome: "unknown" }, nonce: NONCE });
		expect(unknown.requests.filter((r) => r.method === "terminal.run").length).toBe(1);
		const uText = renderHcFreshCall(u).text;
		expect(uText.includes("UNKNOWN") && uText.includes(NONCE) && uText.includes("does not retry")).toBe(true);

		const drift = scripted([HELLO, CALLER_LIVE, (r) => echoOf(r, { cwd: "/elsewhere" })]);
		const d = await hcFreshCall(pi, ENV, NONCE, drift.deps, NAME);
		expect(d).toMatchObject({
			ok: false,
			reason: "hc-run-echo-drift",
			recovery: { outcome: "left-open", terminal: "t15" },
			nonce: NONCE,
		});
		expect(renderHcFreshCall(d).text.includes("Terminal t15") && renderHcFreshCall(d).text.includes(NONCE)).toBe(true);

		const declined = scripted([HELLO, CALLER_LIVE, (r) => errorReply(String(r.id), "name_taken")]);
		const n = await hcFreshCall(pi, ENV, NONCE, declined.deps, NAME);
		expect(n).toMatchObject({ ok: false, reason: "hc-run-refused", recovery: { outcome: "none" } });
		expect("nonce" in n).toBe(false);
		expect(renderHcFreshCall(n).text.endsWith("No terminal was created.")).toBe(true);

		// A caller terminal the core does not hold live: refused after two reads, no write at all.
		const stale = scripted([HELLO, (r) => reply(String(r.id), { address: "t7", state: "finished" })]);
		expect(await hcFreshCall(pi, ENV, NONCE, stale.deps, NAME)).toEqual({
			ok: false,
			reason: "hc-caller-terminal-not-live",
		});
		expect(stale.requests.map((r) => r.method)).toEqual(["hello", "terminal.get"]);
	});

	it("[QK:HCF-APP-STANDALONE-UNCHANGED] without ENTWURF_HC_APP_SOCKET the App is never asked and the write is the same", async () => {
		const baseline = scripted(LAUNCHES);
		const base = await hcFreshCall(pi, ENV, NONCE, baseline.deps, NAME);
		// The App's own home in the environment names nothing: only the operator's variable does.
		for (const env of [
			ENV,
			{ ...ENV, [HC_APP_SOCKET_ENV]: "" },
			{ ...ENV, HERDR_APP_HOME: "/home/op/.config/herdr-app" },
		]) {
			const core = scripted(LAUNCHES);
			// An unseated caller reads no #183 connection record either.
			const result = await hcFreshCall(pi, env, NONCE, core.deps, NAME, NO_APP, NO_CONNECTIONS);
			expect(result).toEqual(base);
			expect(core.requests).toEqual(baseline.requests);
			expect("labels" in runParams(core.requests)).toBe(false);
			expect(renderHcFreshCall(result).text.includes("Herdr App")).toBe(false);
		}
	});

	it("[QK:HCF-APP-REFUSED-BEFORE-WRITE] a named App that cannot place the sibling refuses with no terminal.run", async () => {
		// Local decisions come first: a refused backend is refused before the App is looked at.
		const local = scripted([]);
		expect(await hcFreshCall({ ...pi, backend: "codex" }, APP_ENV, NONCE, local.deps, NAME, NO_APP)).toEqual({
			ok: false,
			reason: "hc-backend-unsupported",
		});
		// A path that cannot be one: nothing is asked of the core or the App.
		for (const [env, probe, expected] of [
			[
				{ ...ENV, [HC_APP_SOCKET_ENV]: "herdr-app.sock" },
				"socket",
				{ reason: "hc-app-socket-malformed", reported: "not an absolute path" },
			],
			[APP_ENV, "absent", { reason: "hc-app-endpoint-unavailable", reported: "no such path" }],
			[APP_ENV, "other", { reason: "hc-app-endpoint-unavailable", reported: "not a unix socket" }],
		] as const) {
			const core = scripted([]);
			const appSide = appScripted([], probe);
			const result = await hcFreshCall(pi, env, NONCE, core.deps, NAME, appSide.deps);
			expect(result).toEqual({ ok: false, ...expected });
			expect(core.requests.length + appSide.requests.length).toBe(0);
			expect(renderHcFreshCall(result).text.endsWith("No terminal was created.")).toBe(true);
		}
		// An unseated caller: the core's two reads, no App request, no write.
		const unseatedCore = scripted([HELLO, CALLER_LIVE]);
		const unseatedApp = appScripted([]);
		expect(await hcFreshCall(pi, APP_ENV, NONCE, unseatedCore.deps, NAME, unseatedApp.deps)).toEqual({
			ok: false,
			reason: "hc-app-caller-unseated",
		});
		expect(unseatedCore.requests.map((r) => r.method)).toEqual(["hello", "terminal.get"]);
		expect(unseatedApp.requests).toEqual([]);
		// An App that does not show the caller, or does not answer: one listing, no write.
		for (const [appReply, expected] of [
			[listing(tabOf(TA, [["t9", null]])), { reason: "hc-app-caller-not-shown" }],
			[
				{ kind: "connect-failed", code: "ECONNREFUSED" },
				{ reason: "hc-app-endpoint-unavailable", reported: "connect-failed: ECONNREFUSED" },
			],
		] as [HcSocketOutcome, Record<string, string>][]) {
			const core = scripted([HELLO, CALLER_SEATED]);
			const appSide = appScripted([appReply]);
			expect(await hcFreshCall(pi, APP_ENV, NONCE, core.deps, NAME, appSide.deps)).toEqual({ ok: false, ...expected });
			expect(core.requests.map((r) => r.method)).toEqual(["hello", "terminal.get"]);
			expect(appSide.requests.length).toBe(1);
		}
	});

	it("[QK:HCF-APP-ONE-LABELLED-WRITE] seat read, one write with the space label, then this launch seen, one move", async () => {
		const core = scripted([HELLO, CALLER_SEATED, LABELLED_ECHO]);
		// Each App reply checks where the core is: the seat is read after the core's two reads and before
		// its write; the launch is looked for only after the write.
		const at = (coreRequests: number, outcome: HcSocketOutcome) => () => {
			expect(core.requests.length).toBe(coreRequests);
			return outcome;
		};
		const appSide = appScripted([at(2, SEATED_LS), at(3, ADOPTED_LS), at(3, MOVE_OK), at(3, MOVED_LS)]);
		const result = await hcFreshCall(pi, APP_ENV, NONCE, core.deps, NAME, appSide.deps);
		expect(result.ok && result.receipt.app).toEqual({
			socketPath: APP_SOCKET,
			source: "env",
			seat: { space: SP, tab: TA },
			placement: {
				outcome: "adjacent",
				moved: true,
				tab: NEW_TAB,
				callerTab: TA,
				selectedBefore: TB,
				selectedAfter: TB,
			},
		});
		// The one write is the standalone one plus exactly the caller's space label.
		const standalone = scripted(LAUNCHES);
		await hcFreshCall(pi, ENV, NONCE, standalone.deps, NAME);
		expect(runParams(core.requests)).toEqual({ ...runParams(standalone.requests), labels: { "herdr.space": SP } });
		expect(core.requests.filter((r) => r.method === "terminal.run").length).toBe(1);
		expect(appSide.requests).toEqual([
			'{"ls":true}\n',
			'{"ls":true}\n',
			`{"do":"tab.move","args":{"id":"${NEW_TAB}","index":2}}\n`,
			'{"ls":true}\n',
		]);
		const text = renderHcFreshCall(result).text;
		for (const said of [
			"This is a LAUNCH receipt",
			`Herdr App (opt-in, ${HC_APP_SOCKET_ENV}=${APP_SOCKET}):`,
			`caller:   tab ${TA} in space ${SP} — the App's view, not an address`,
			`placed:   adjacent — tab ${NEW_TAB}, holding only this sibling, right after the caller's ${TA} (one move requested; adjacency observed); selected tab unchanged (${TB})`,
			"closes:   Herdr App's policy for a terminal it adopts: closing the App tab, pane or space that shows it ends it; switching tabs does not close one. Not observed by this call",
			"keep:     Herdr App's policy for a terminal it adopts: keep on, so if its holder is lost the core starts a shell in its place, in its last folder — not this sibling surviving or resuming. Not observed by this call;",
			"setup:    unknown",
		]) {
			expect(text.includes(said), said).toBe(true);
		}
		// A caller the App adopted by its space label alone (a sibling this path placed) is seated too:
		// its tab is the one the App shows holding it.
		const adoptedCaller: Reply = (r) =>
			reply(String(r.id), { address: "t7", state: "live", pid: 100, labels: { "herdr.space": SP, where: "x / 1" } });
		const again = scripted([HELLO, adoptedCaller, LABELLED_ECHO]);
		const againApp = appScripted([SEATED_LS, ADOPTED_LS, MOVE_OK, MOVED_LS]);
		const chained = await hcFreshCall(pi, APP_ENV, NONCE, again.deps, NAME, againApp.deps);
		expect(chained.ok && chained.receipt.app?.seat).toEqual({ space: SP, tab: TA });
		expect(chained.ok && chained.receipt.app?.placement.outcome).toBe("adjacent");
	});

	it("[QK:HCF-APP-LAUNCH-STANDS] what the App did is its own layer: an unplaced launch is still a launch", async () => {
		// Never shown in the window: the launch receipt stands, the App layer says unbound, nothing moved.
		const core = scripted([HELLO, CALLER_SEATED, LABELLED_ECHO]);
		const appSide = appScripted([SEATED_LS, ...Array.from({ length: 32 }, () => SEATED_LS)]);
		const result = await hcFreshCall(pi, APP_ENV, NONCE, core.deps, NAME, appSide.deps);
		expect(result.ok).toBe(true);
		expect(result.ok && result.receipt.terminal).toBe("t15");
		expect(result.ok && result.receipt.app?.placement).toEqual({ outcome: "unbound" });
		expect(appSide.requests.some((r) => r.includes("tab.move"))).toBe(false);
		const text = renderHcFreshCall(result).text;
		expect(text.includes("This is a LAUNCH receipt") && text.includes("placed:   unbound")).toBe(true);
		expect(text.includes("closes:   not observed") && text.includes("keep:     not observed")).toBe(true);
		expect(renderHcFreshCall(result).isError).toBe(false);
		// A refused move is not resent, and the launch still stands.
		const refusedCore = scripted([HELLO, CALLER_SEATED, LABELLED_ECHO]);
		const refusedApp = appScripted([SEATED_LS, ADOPTED_LS, { kind: "reply", line: '{"error":"no tab"}' }]);
		const refused = await hcFreshCall(pi, APP_ENV, NONCE, refusedCore.deps, NAME, refusedApp.deps);
		expect(refused.ok && refused.receipt.app?.placement).toEqual({
			outcome: "move-not-applied",
			tab: NEW_TAB,
			reported: "app: no tab",
		});
		// A labelled echo that drifted is a failed launch: left open, nonce kept, and the App is not watched.
		const driftCore = scripted([HELLO, CALLER_SEATED, (r) => echoOf(r, { labels: {}, keep: false })]);
		const driftApp = appScripted([SEATED_LS]);
		expect(await hcFreshCall(pi, APP_ENV, NONCE, driftCore.deps, NAME, driftApp.deps)).toMatchObject({
			ok: false,
			reason: "hc-run-echo-drift",
			recovery: { outcome: "left-open", terminal: "t15" },
			nonce: NONCE,
		});
		expect(driftApp.requests.length).toBe(1);
	});

	// ── #183: the App connected for the caller's own core, when ENTWURF_HC_APP_SOCKET is unset ──

	it("[QK:HCF-CONN-NOT-CONNECTED-BEFORE-WRITE] a seated caller on a core with no connection is refused before spawn", async () => {
		for (const env of [ENV, { ...ENV, [HC_APP_SOCKET_ENV]: "" }]) {
			const core = scripted([HELLO, CALLER_SEATED]);
			const records = connections(null);
			const result = await hcFreshCall(pi, env, NONCE, core.deps, NAME, NO_APP, records.deps);
			expect(result).toEqual({ ok: false, reason: "hc-app-not-connected", looked: LOOKED });
			// The core's two reads only; the record is looked up by the id that core answered with.
			expect(core.requests.map((r) => r.method)).toEqual(["hello", "terminal.get"]);
			expect(records.reads).toEqual([CORE.id]);
			const text = renderHcFreshCall(result).text;
			expect(text.includes("entwurf hc-app connect --socket")).toBe(true);
			expect(text.includes("entwurf hc-app off")).toBe(true);
			expect(text.endsWith("No terminal was created.")).toBe(true);
			// Where this caller looked, so a person can compare it with `entwurf hc-app check` in a shell.
			expect(text.includes(`this caller looked for the record of ${LOOKED}`)).toBe(true);
		}
		// A record that cannot be read refuses too; nothing falls back.
		const core = scripted([HELLO, CALLER_SEATED]);
		expect(
			await hcFreshCall(
				pi,
				ENV,
				NONCE,
				core.deps,
				NAME,
				NO_APP,
				connections({ unreadable: "x.json: a symbolic link" }).deps,
			),
		).toEqual({
			ok: false,
			reason: "hc-app-connection-unreadable",
			reported: "x.json: a symbolic link",
			looked: LOOKED,
		});
		expect(core.requests.map((r) => r.method)).toEqual(["hello", "terminal.get"]);
	});

	it("[QK:HCF-CONN-DEFAULT-SEAM] without a seam the call reads the state root its own environment names, and says so", async () => {
		// Nothing kept under the private root: refused, naming that root.
		const empty = scripted([HELLO, CALLER_SEATED]);
		const refused = await hcFreshCall(pi, ENV, NONCE, empty.deps, NAME, NO_APP);
		expect(refused).toEqual({
			ok: false,
			reason: "hc-app-not-connected",
			looked: `core oracle (${CORE.id}), under ${path.join(STATE, "entwurf", "hc-app")}`,
		});
		// `off` kept under another private root is what that environment reads: standalone, as an unseated launch.
		const chosenRoot = path.join(TMP, "state-chosen");
		writeHcAppConnection(path.join(chosenRoot, "entwurf", "hc-app"), CHOSEN_STANDALONE);
		const baseline = scripted(LAUNCHES);
		await hcFreshCall(pi, ENV, NONCE, baseline.deps, NAME, NO_APP, NO_CONNECTIONS);
		const chosen = scripted([HELLO, CALLER_SEATED, (r) => echoOf(r)]);
		const launched = await hcFreshCall(pi, { ...ENV, XDG_STATE_HOME: chosenRoot }, NONCE, chosen.deps, NAME, NO_APP);
		expect(launched.ok && launched.receipt.app).toBe(undefined);
		expect(runParams(chosen.requests)).toEqual(runParams(baseline.requests));
	});

	it("[QK:HCF-CONN-CHOSEN-STANDALONE] a core recorded standalone launches a seated caller exactly as an unseated one", async () => {
		const baseline = scripted(LAUNCHES);
		await hcFreshCall(pi, ENV, NONCE, baseline.deps, NAME, NO_APP, NO_CONNECTIONS);
		const core = scripted([HELLO, CALLER_SEATED, (r) => echoOf(r)]);
		const result = await hcFreshCall(pi, ENV, NONCE, core.deps, NAME, NO_APP, connections(CHOSEN_STANDALONE).deps);
		expect(result.ok && result.receipt.app).toBe(undefined);
		expect(runParams(core.requests)).toEqual(runParams(baseline.requests));
		expect("labels" in runParams(core.requests)).toBe(false);
		expect(renderHcFreshCall(result).text.includes("Herdr App")).toBe(false);
	});

	it("[QK:HCF-CONN-CONNECTED-PLACES] a connected core asks its App exactly as the named one, and says how it was named", async () => {
		const run = async (env: NodeJS.ProcessEnv, records: HcAppConnectionDeps) => {
			const core = scripted([HELLO, CALLER_SEATED, LABELLED_ECHO]);
			const appSide = appScripted([SEATED_LS, ADOPTED_LS, MOVE_OK, MOVED_LS]);
			const result = await hcFreshCall(pi, env, NONCE, core.deps, NAME, appSide.deps, records);
			return { result, core: core.requests, app: appSide.requests };
		};
		const named = await run(APP_ENV, NO_CONNECTIONS);
		const connected = await run(ENV, connections(CONNECTED).deps);
		expect(connected.core).toEqual(named.core);
		expect(connected.app).toEqual(named.app);
		expect(runParams(connected.core).labels).toEqual({ "herdr.space": SP });
		if (!named.result.ok || !connected.result.ok) throw new Error("both launches should stand");
		expect(named.result.receipt.app?.source).toBe("env");
		expect(connected.result.receipt).toEqual({
			...named.result.receipt,
			app: { ...named.result.receipt.app, source: "connected" },
		});
		expect(connected.result.receipt.app?.placement.outcome).toBe("adjacent");
		const text = renderHcFreshCall(connected.result).text;
		expect(text.includes(`Herdr App (connected for this core by \`entwurf hc-app connect\`: ${APP_SOCKET}):`)).toBe(
			true,
		);
		expect(text.includes(HC_APP_SOCKET_ENV)).toBe(false);
	});

	it("[QK:HCF-CONN-CONNECTED-REFUSED] a connected App that is gone, silent or not the caller's refuses with no write", async () => {
		const gone = scripted([HELLO, CALLER_SEATED]);
		const goneApp = appScripted([], "absent");
		expect(await hcFreshCall(pi, ENV, NONCE, gone.deps, NAME, goneApp.deps, connections(CONNECTED).deps)).toEqual({
			ok: false,
			reason: "hc-app-connected-unavailable",
			reported: "no such path",
		});
		expect(goneApp.requests).toEqual([]);
		for (const [appReply, expected] of [
			[listing(tabOf(TA, [["t9", null]])), { reason: "hc-app-connected-not-shown" }],
			[
				{ kind: "connect-failed", code: "ECONNREFUSED" },
				{ reason: "hc-app-connected-unavailable", reported: "connect-failed: ECONNREFUSED" },
			],
			[listing(tabOf(TA, [["t7", null]]), tabOf(TA, [["t7", null]])), { reason: "hc-app-connected-ambiguous" }],
		] as [HcSocketOutcome, Record<string, string>][]) {
			const core = scripted([HELLO, CALLER_SEATED]);
			const appSide = appScripted([appReply]);
			const result = await hcFreshCall(pi, ENV, NONCE, core.deps, NAME, appSide.deps, connections(CONNECTED).deps);
			expect(result).toMatchObject({ ok: false, ...expected });
			expect(core.requests.map((r) => r.method)).toEqual(["hello", "terminal.get"]);
			expect(appSide.requests.length).toBe(1);
			expect(renderHcFreshCall(result).text.endsWith("No terminal was created.")).toBe(true);
		}
	});

	it("[QK:HCF-CONN-ENV-FIRST] a set ENTWURF_HC_APP_SOCKET decides alone; no connection record is read", async () => {
		const core = scripted([]);
		const appSide = appScripted([], "absent");
		expect(await hcFreshCall(pi, APP_ENV, NONCE, core.deps, NAME, appSide.deps, NO_CONNECTIONS)).toEqual({
			ok: false,
			reason: "hc-app-endpoint-unavailable",
			reported: "no such path",
		});
		const unseated = scripted([HELLO, CALLER_LIVE]);
		expect(await hcFreshCall(pi, APP_ENV, NONCE, unseated.deps, NAME, appScripted([]).deps, NO_CONNECTIONS)).toEqual({
			ok: false,
			reason: "hc-app-caller-unseated",
		});
	});

	it("[QK:HCF-NO-OTHER-RAIL] the module imports no mux, tmux, herdr or delivery module and runs no process", () => {
		const src = fs.readFileSync(path.join(import.meta.dirname, "hc-fresh-call.ts"), "utf8");
		const imports = [...src.matchAll(/^import .* from "([^"]+)";$/gm), ...src.matchAll(/^} from "([^"]+)";$/gm)].map(
			(m) => m[1],
		);
		expect(imports.sort()).toEqual(
			[
				"./callback-env.ts",
				"./fresh-call-composition.ts",
				"./hc-app-connection.ts",
				"./hc-app-launch.ts",
				"./hc-app-placement.ts",
				"./hc-launch.ts",
				"./pi-durable-fresh-preflight.ts",
				"./pi-durable-runtime.ts",
				"./setup-note.ts",
				"node:crypto",
				"node:path",
			].sort(),
		);
		for (const method of ["terminal.send", "terminal.keys", "terminal.put", "terminal.interrupt", "terminal.kill"]) {
			expect(src.includes(method), method).toBe(false);
		}
	});
});
