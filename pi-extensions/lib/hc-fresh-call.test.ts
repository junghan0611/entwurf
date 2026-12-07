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
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { CALLBACK_NONCE_ENV, CALLBACK_TARGET_ENV } from "./callback-env.ts";
import { composeBackendArgs, composeFreshCallPrompt } from "./fresh-call-composition.ts";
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
const ENV: NodeJS.ProcessEnv = { HC_TERMINAL_ID: "t7", HC_TERMINAL_SOCKET: SOCKET, PATH: BIN };
const NAME = "entwurf-fresh-0123456789abcdef";
const NONCE = "mux-fresh-call-0123456789abcdef01234567";
const CALLER = "20261014T212756-68bd94";
const CORE = { id: "96a4987dcca010b410faac93b2d0607c", name: "oracle" };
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

	it("[QK:HCF-NO-OTHER-RAIL] the module imports no mux, tmux, herdr or delivery module and runs no process", () => {
		const src = fs.readFileSync(path.join(import.meta.dirname, "hc-fresh-call.ts"), "utf8");
		const imports = [...src.matchAll(/^import .* from "([^"]+)";$/gm), ...src.matchAll(/^} from "([^"]+)";$/gm)].map(
			(m) => m[1],
		);
		expect(imports.sort()).toEqual(
			[
				"./callback-env.ts",
				"./fresh-call-composition.ts",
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
