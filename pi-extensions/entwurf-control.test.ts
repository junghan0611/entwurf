/**
 * entwurf-control — the born pi citizen hands its verbs to Pi's built-in MCP (#125).
 *
 * The production subject is the REAL extension (`entwurf-control.ts`) loaded by Pi's REAL public
 * loader and driven through its own session_start: record birth, the control socket and the
 * `registerMcpServer` call are the shipped code, and the registration lands in Pi's own runtime
 * registry. Only the session context is a stub (no model, no network, no child process of Pi's).
 *
 * The independent oracle is the RECORD FILE the store holds for that native session, read by the
 * harness from disk — not anything the extension reports about itself.
 *
 * Process isolation is load-bearing: the extension derives its control-socket dir from HOME at module
 * load and births into PI_CODING_AGENT_DIR, so it runs in a child with a throwaway HOME / agent dir and
 * NO inherited identity carrier. Running it in this worker would birth into the invoking operator's
 * store.
 *
 * Requires the compiled bridge (`pnpm run build-bridge`): the registration refuses by name when the
 * compiled entry is missing, and that refusal would be the red here — there is no TS fallback to hide it.
 *
 * What this does NOT prove: that Pi's built-in MCP spawns the child with this env, the names a model
 * sees, or the new-session transition. `check-pi-mcp-bridge` observes those end to end.
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveLifecyclePolicy } from "./lib/acp/session-store.ts";
import { readAcpHostFacts, reportAcpHostMode, reportEntwurfControlFlag } from "./lib/acp-host-facts.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const HARNESS = path.join(REPO, "test", "helpers", "entwurf-control-birth-harness.mjs");
const EXTENSION = path.join(HERE, "entwurf-control.ts");

interface Registration {
	name: string;
	config: {
		command?: string;
		args?: string[];
		env?: Record<string, string>;
		exposure?: string;
		toolExposure?: Record<string, string>;
		cwd?: string;
	};
}
interface HarnessOut {
	afterFactory: Registration[];
	afterStart: Registration[];
	afterShutdown: Registration[];
	controlFlagAfterStart: boolean | null;
	controlFlagAfterShutdown: boolean | null;
	envAfterStart: { PI_SESSION_ID: string | null; PI_AGENT_ID: string | null };
	records: Array<{ gardenId: string; backend: string }>;
	order: Array<{ what: string; envAtRegister?: string | null }>;
	errors: string[];
	execPath: string;
	deliveries: Array<{ message: { customType: string; content: string }; options: { triggerTurn: boolean } }>;
	sendResults: Array<{ success: boolean }>;
	getInfo: { success: boolean; data?: Record<string, unknown> };
	nativeSessionId: string;
	pid: number;
	selfProc: { pid: number; tick: string; pidNs: string; mntNs: string } | null;
}

const roots: string[] = [];
function runHarness(ui: "ok" | "throws"): HarnessOut {
	// Short on purpose: the control socket lives at <HOME>/.pi/entwurf-control/<gardenId>.sock and a
	// unix socket path has a ~107-byte ceiling (a long TMPDIR plus a long prefix hit it: listen EINVAL).
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "ec-"));
	roots.push(root);
	const home = path.join(root, "h");
	const cwd = path.join(root, "c");
	fs.mkdirSync(cwd, { recursive: true });
	const result = spawnSync(process.execPath, [HARNESS, EXTENSION, cwd, ui], {
		cwd: REPO,
		encoding: "utf8",
		timeout: 20_000,
		env: { PATH: process.env.PATH, HOME: home, PI_CODING_AGENT_DIR: path.join(home, ".pi", "agent") },
	});
	if (result.status !== 0) throw new Error(`harness exited ${result.status}: ${result.stdout}\n${result.stderr}`);
	return JSON.parse(result.stdout.trim().split("\n").at(-1) as string) as HarnessOut;
}

let ok: HarnessOut;
let throwing: HarnessOut;
beforeAll(() => {
	ok = runHarness("ok");
	throwing = runHarness("throws");
});
afterAll(() => {
	for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

describe("entwurf-control registers the compiled bridge with the born identity", () => {
	it("[QK:PI-MCP-REGISTER-AFTER-BIRTH] nothing is registered at load; session_start registers exactly one entwurf-bridge server whose explicit PI_SESSION_ID is the gardenId of the record the store holds for this session", () => {
		expect(ok.errors).toEqual([]);
		expect(ok.afterFactory).toEqual([]);
		expect(ok.records).toHaveLength(1);
		const [record] = ok.records;
		expect(record?.backend).toBe("pi");
		expect(ok.afterStart.map((s) => s.name)).toEqual(["entwurf-bridge"]);
		expect(ok.afterStart[0]?.config.env?.PI_SESSION_ID).toBe(record?.gardenId);
		expect(ok.afterStart[0]?.config.env?.PI_AGENT_ID).toBe("gate/entwurf-control-test");
		// The ambient carrier agrees — it is what this pi process's own children read.
		expect(ok.envAfterStart.PI_SESSION_ID).toBe(record?.gardenId);
	});

	it("[QK:PI-MCP-IDENTITY-BEFORE-UI] identity is carried before any status rendering — with a UI that throws, the handler fails loud and the carrier and the registration are already in place", () => {
		// Ordering on the healthy run: the registry sees the registration before the status line,
		// and the ambient carrier is already the born id at that moment.
		const registerAt = ok.order.findIndex((e) => e.what === "register");
		const statusAt = ok.order.findIndex((e) => e.what === "status");
		expect(registerAt).toBeGreaterThanOrEqual(0);
		expect(statusAt).toBeGreaterThan(registerAt);
		expect(ok.order[registerAt]?.envAtRegister).toBe(ok.records[0]?.gardenId);
		// The throwing UI: the failure surfaces (no swallow) and identity survived it.
		expect(throwing.errors.some((e) => e.includes("theme unavailable"))).toBe(true);
		expect(throwing.records).toHaveLength(1);
		expect(throwing.afterStart[0]?.config.env?.PI_SESSION_ID).toBe(throwing.records[0]?.gardenId);
		expect(throwing.envAfterStart.PI_SESSION_ID).toBe(throwing.records[0]?.gardenId);
	});

	it("[QK:PIOWN-GETINFO-WITNESS] the real listener's get_info names its garden, its chapter, its pid and, on Linux, its own process witness", () => {
		expect(ok.getInfo.success).toBe(true);
		const data = ok.getInfo.data ?? {};
		expect(data.sessionId).toBe(ok.records[0]?.gardenId);
		expect(data.nativeSessionId).toBe(ok.nativeSessionId);
		expect(data.pid).toBe(ok.pid);
		if (ok.selfProc === null) {
			// No such procfs here: the field is omitted, and the rest of the reply is as before.
			expect(data.procWitness).toBeUndefined();
			return;
		}
		// The oracle is the harness's own read of /proc/self in that same process.
		expect(ok.selfProc.pid).toBe(ok.pid);
		expect(data.procWitness).toEqual({
			pid: ok.pid,
			startKey: `linux:${ok.selfProc.tick}`,
			pidNs: ok.selfProc.pidNs,
			mntNs: ok.selfProc.mntNs,
		});
	});

	it("[QK:ACP-D18-FLAG-REVOKED-AT-SHUTDOWN] the control flag is reported at session_start and taken back at session_shutdown, so a reload without this extension leaves no resident behind", () => {
		expect(ok.controlFlagAfterStart).toBe(true);
		expect(ok.controlFlagAfterShutdown).toBeNull();
		// true → shutdown → a provider-only reload reports only the mode: not a resident.
		const host = {};
		reportEntwurfControlFlag(ok.controlFlagAfterStart ?? undefined, host);
		reportEntwurfControlFlag(ok.controlFlagAfterShutdown ?? undefined, host);
		reportAcpHostMode("tui", host);
		expect(resolveLifecyclePolicy(readAcpHostFacts(host))).toBe("unhosted");
	});

	it("[QK:PI-MCP-EXPOSURE] the server runs the compiled bridge with pi's own node, declares the verbs directly, hides exactly the two host-irrelevant tools, and pins no cwd so Pi starts it in the session's own directory", () => {
		const config = ok.afterStart[0]?.config;
		expect(config?.command).toBe(ok.execPath);
		expect(config?.args).toHaveLength(1);
		expect(config?.args?.[0]).toBe(
			path.join(REPO, "mcp", "entwurf-bridge", "dist", "mcp", "entwurf-bridge", "src", "index.js"),
		);
		expect(config?.exposure).toBe("direct");
		expect(config?.toolExposure).toEqual({ entwurf_inbox_read: "hidden", entwurf_register_native: "hidden" });
		expect(config && "cwd" in config).toBe(false);
	});

	it("[QK:PI-RECEIVED-REPLY-GUIDANCE] the real socket delivers the original body and per-message sender with conditional reply guidance", () => {
		expect(ok.sendResults.map((result) => result.success)).toEqual([true, true, true, true]);
		const guidance =
			"\n\n[entwurf: When a reply is requested, send the result via entwurf_v2 to the requested recipient (default: sender_info.sessionId); a local final is not delivery. Honor routing and no-send instructions; an absent or false wants_reply does not cancel a request. A replyable address alone needs no acknowledgment.]";
		const sender = {
			sessionId: "20260101T000000-aaaaaa",
			agentId: "gate/sender",
			cwd: "/w",
			timestamp: "2026-01-01T00:00:00Z",
			origin: "pi-session",
			replyable: true,
		};
		const block = (value: object) => `\n\n<sender_info>${JSON.stringify(value)}</sender_info>`;
		expect(ok.deliveries.map((delivery) => delivery.message.content)).toEqual([
			`Please report the result.${guidance}${block(sender)}`,
			`Do not send now.${guidance}${block({ ...sender, sessionId: "20260101T000001-bbbbbb", wants_reply: true })}`,
			`FYI${block({ ...sender, replyable: false })}`,
			"anonymous",
		]);
		expect(
			ok.deliveries.every(
				(delivery) => delivery.message.customType === "entwurf-message" && delivery.options.triggerTurn,
			),
		).toBe(true);
	});

	it("shutdown leaves the registration to Pi — the built-in MCP owns the child's lifecycle, so there is no unregister to race it", () => {
		expect(ok.afterShutdown.map((s) => s.name)).toEqual(["entwurf-bridge"]);
		expect(ok.errors.filter((e) => e.startsWith("shutdown:"))).toEqual([]);
	});
});
