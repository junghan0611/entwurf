/**
 * mux-fresh-call unit cells — vitest pilot lane (issue #62), migrated from
 * scripts/check-mux-fresh-call.ts. Everything here EXECUTES the composition; the
 * few remaining source-text reads are structural contracts (interface shape,
 * forbidden imports) that have no runtime observation point and are kept per the
 * issue's three-kinds/three-fates table.
 *
 * The two argv dialects are argv FACTS measured to fail the other way round: with
 * the flag before the prompt, pi opened a window and never ran a turn; with
 * `--allowedTools <tools...>` before the prompt, Claude Code swallowed the prompt
 * as an option value and did the same. That is why they are pinned, not described.
 *
 * The real-window axis stays with the manual baseline and smoke-mux-fresh-call-live;
 * the schema/host/provider axes live in the two contract test files beside this one.
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ENTWURF_FRESH_LAUNCH_REJECT_HINTS } from "../pi-extensions/lib/agent-guidance.ts";
import { CODEX_CALLER_SEAT_HINT } from "../pi-extensions/lib/codex-caller-seat.ts";
import { CODEX_CALLER_PREFLIGHT_HINT } from "../pi-extensions/lib/codex-fresh-preflight.ts";
import { FRESH_CALL_PEERS_TOOL } from "../pi-extensions/lib/fresh-call-composition.ts";
import {
	buildBackendArgs,
	buildFreshCallArgs,
	buildFreshCallPrompt,
	buildOmpBootstrapPayload,
	FRESH_CALL_BACKENDS,
	FRESH_CALL_CALLBACK_TOOL,
	FRESH_CALL_DELIVERY_TOOL,
	FRESH_CALL_RUNTIME,
	type FreshCallReceipt,
	type FreshCallResult,
	freshCall,
	isSafeFreshCallModel,
	MODEL_MAX_CHARS,
	OMP_BOOTSTRAP_FLAG,
	OMP_BOOTSTRAP_VERSION,
	renderFreshCall,
	selectFreshCallSeat,
	TASK_MAX_CHARS,
} from "../pi-extensions/lib/mux-fresh-call.ts";
import {
	buildTmuxSessionLookupArgs,
	classifyTmuxSessionName,
	resolveTmuxSessionId,
} from "../pi-extensions/lib/resolve-tmux-session.ts";
import { setupNote } from "../pi-extensions/lib/setup-note.ts";

const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const GID = "20260805T000000-abcdef";
const NONCE = "mux-fresh-call-deadbeefdeadbeefdeadbeef";
const TASK = "summarise docs/mux-launch-rail.md";
const PI_MODEL = "entwurf/claude-sonnet-5";
const CLAUDE_MODEL = "claude-sonnet-5";
const COPILOT_MODEL = "gpt-5.6-terra";
const OMP_MODEL = "openai-codex/gpt-5.6-terra";
const CODEX_MODEL = "gpt-5.6-sol";
/** provider/<exact catalog id>; the id itself carries `/` and `:` so the FIRST-slash split is observable. */
const PI_DURABLE_MODEL = "loopback/org/exact:v1";

const read = (rel: string): string => fs.readFileSync(path.join(REPO_DIR, rel), "utf8");
const MODULE_SRC = read("pi-extensions/lib/mux-fresh-call.ts");

function reasonOf(result: FreshCallResult): string {
	if (result.ok) throw new Error("expected a refusal, got a launch receipt");
	return result.reason;
}

/** Hermetic executable `pi` on PATH, so refusal ordering past runtime resolution is
 * decidable without the developer host's real pi (GitHub's runner has none). */
function withPiRuntime<T>(run: (env: NodeJS.ProcessEnv) => T): T {
	const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-fresh-call-runtime-"));
	try {
		fs.writeFileSync(path.join(runtimeDir, "pi"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
		return run({ PATH: runtimeDir });
	} finally {
		fs.rmSync(runtimeDir, { recursive: true, force: true });
	}
}

describe("argv dialects", () => {
	/** The two shapes a launch composes. Three backends read `prompt`; omp reads the payload
	 * its own installed extension unpacks, and reads NOTHING else. */
	const COMPOSITION = { prompt: "PROMPT", bootstrapPayload: "PAYLOAD" } as const;
	const piArgs = buildBackendArgs("pi", COMPOSITION, PI_MODEL);
	const clArgs = buildBackendArgs("claude-code", COMPOSITION, CLAUDE_MODEL);

	/** The directory the pane will start in. Explicit in every codex fixture below, because the
	 * one thing these cells must be able to see is the difference between "the value freshCall
	 * chose" and "whatever directory this test process happens to run in". */
	const LAUNCH_CWD = "/repos/gh/agent-config";
	const codexArgs = buildBackendArgs("codex", COMPOSITION, CODEX_MODEL, { HOME: "/home/operator" }, LAUNCH_CWD);

	it("[QK:FRESHCALL-CODEX-ARGV] Codex attaches to the one default app-server with an explicit model, explicit yolo policy, and positional first-turn prompt", () => {
		expect(FRESH_CALL_RUNTIME.codex).toBe("codex");
		expect(codexArgs).toEqual([
			"--remote",
			"unix:///home/operator/.codex/app-server-control/app-server-control.sock",
			"-C",
			LAUNCH_CWD,
			"--model",
			CODEX_MODEL,
			"--dangerously-bypass-approvals-and-sandbox",
			"PROMPT",
		]);
	});

	it("[QK:FRESHCALL-CODEX-THREAD-CWD] Codex ALWAYS carries `-C <dir>`, and the dir is the one the launch chose — an omitted flag is not a neutral default but the APP-SERVER's own directory, because an explicit `--remote` target takes its thread cwd from that override alone (rust-v0.153.4: tui/src/lib.rs:875-876 → startup_orchestration.rs:191-194 → app_server_session.rs:2022-2033)", () => {
		const at = codexArgs.indexOf("-C");
		expect(at).toBeGreaterThan(0);
		expect(codexArgs[at + 1]).toBe(LAUNCH_CWD);
		expect(codexArgs.filter((a) => a === "-C")).toHaveLength(1);
		// A different chosen directory travels, rather than any ambient one: this is what a
		// `process.cwd()` hardcode inside the dialect would silently break, since the value it
		// would substitute is real and absolute and looks right in every other way.
		const other = buildBackendArgs("codex", COMPOSITION, CODEX_MODEL, { HOME: "/home/operator" }, "/tmp/scratch-repo");
		expect(other[other.indexOf("-C") + 1]).toBe("/tmp/scratch-repo");
		expect(other[other.indexOf("-C") + 1]).not.toBe(process.cwd());
		// The default is the inherited fact, not a convenience: a caller that names no directory
		// still tells codex the directory tmux will actually give the pane.
		const inherited = buildBackendArgs("codex", COMPOSITION, CODEX_MODEL, { HOME: "/home/operator" });
		expect(inherited[inherited.indexOf("-C") + 1]).toBe(process.cwd());
	});

	it("[QK:FRESHCALL-CWD-BACKEND-CARRIER-SCOPE] the chosen directory reaches the BACKEND dialect only for codex — the other four are byte-identical whatever directory the launch chose, so one vendor's thread-cwd defect cannot rewrite four argvs", () => {
		for (const backend of ["pi", "claude-code", "copilot", "omp", "pi-durable"] as const) {
			const model = backend === "omp" ? OMP_MODEL : PI_MODEL;
			const here = buildBackendArgs(backend, COMPOSITION, model, { HOME: "/home/operator" }, LAUNCH_CWD);
			const there = buildBackendArgs(backend, COMPOSITION, model, { HOME: "/home/operator" }, "/tmp/scratch-repo");
			expect(here, backend).toEqual(there);
			expect(here, backend).not.toContain(LAUNCH_CWD);
		}
	});

	it("[QK:FRESHCALL-CODEX-CALLBACK-DIALECT] Codex uses the measured underscore/double-underscore MCP spelling with the digit retained", () => {
		expect(FRESH_CALL_CALLBACK_TOOL.codex).toBe("mcp__entwurf_bridge__entwurf_v2");
		expect(
			buildFreshCallPrompt({ backend: "codex", model: "m", task: TASK, callerGardenId: GID, nonce: NONCE }),
		).toContain(FRESH_CALL_CALLBACK_TOOL.codex);
	});
	// Pi 0.99.2 folds every non-[A-Za-z0-9_] character of the MCP server key to `_` (#125), so pi now
	// shares Codex's spelling. Each literal is written here, never read back from the production map.
	it("[QK:FRESHCALL-PI-CALLBACK-DIALECT] pi calls back under the 0.99.2 underscore spelling, and the prompt names it", () => {
		expect(FRESH_CALL_CALLBACK_TOOL.pi).toBe("mcp__entwurf_bridge__entwurf_callback");
		expect(
			buildFreshCallPrompt({ backend: "pi", model: "m", task: TASK, callerGardenId: GID, nonce: NONCE }),
		).toContain("mcp__entwurf_bridge__entwurf_callback");
	});
	it("[QK:FRESHCALL-PI-DELIVERY-DIALECT] pi delivers its result under the 0.99.2 underscore spelling", () => {
		expect(FRESH_CALL_DELIVERY_TOOL.pi).toBe("mcp__entwurf_bridge__entwurf_v2");
	});
	it("[QK:FRESHCALL-PI-PEERS-DIALECT] pi is offered peers under the 0.99.2 underscore spelling, and the prompt names it", () => {
		expect(FRESH_CALL_PEERS_TOOL.pi).toBe("mcp__entwurf_bridge__entwurf_peers");
		expect(
			buildFreshCallPrompt({ backend: "pi", model: "m", task: TASK, callerGardenId: GID, nonce: NONCE }),
		).toContain("mcp__entwurf_bridge__entwurf_peers");
	});
	it("[QK:FRESHCALL-PI-ARGV-PROMPT-FIRST] pi argv is the prompt FIRST, then --entwurf-control — the flag-first order was measured to open a window whose turn never ran", () => {
		expect(piArgs[0]).toBe("PROMPT");
		expect(piArgs[1]).toBe("--entwurf-control");
	});

	it("[QK:FRESHCALL-PI-MODEL-ARGV] pi receives the caller's explicit canonical model instead of resolving an ambient default", () => {
		expect(piArgs.includes(PI_MODEL) || piArgs.includes(`--model=${PI_MODEL}`)).toBe(true);
	});

	it("[QK:FRESHCALL-PI-MODEL-DIALECT] pi receives the measured `--model`, value tokens — unlike Claude Code, Pi rejects the equals form", () => {
		expect(piArgs).toEqual(["PROMPT", "--entwurf-control", "--model", PI_MODEL]);
	});

	it("[QK:FRESHCALL-CLAUDE-ARGV-EQUALS-FORM] claude-code argv is the prompt then a SINGLE --allowedTools=<tool> token — the space form is variadic and was measured to eat the prompt", () => {
		expect(clArgs[0]).toBe("PROMPT");
		expect(clArgs[1]).toBe(
			`--allowedTools=${FRESH_CALL_CALLBACK_TOOL["claude-code"]},${FRESH_CALL_DELIVERY_TOOL["claude-code"]}`,
		);
		expect(clArgs[1]).not.toContain(" ");
		expect(clArgs).not.toContain("--allowedTools");
	});

	it("[QK:FRESHCALL-CLAUDE-MODEL-ARGV] Claude Code receives the caller's explicit model as one CLI token instead of resolving its ambient Opus default", () => {
		expect(clArgs).toHaveLength(3);
		expect(clArgs[2]).toBe(`--model=${CLAUDE_MODEL}`);
	});

	const cpArgs = buildBackendArgs("copilot", COMPOSITION, COPILOT_MODEL);

	it("[QK:FRESHCALL-COPILOT-MANAGED-RUNTIME] copilot opens through entwurf's OWN managed invocation — runtime `entwurf`, verb `copilot` as the first forwarded token — never the bare vendor CLI, which would start without the EXTENSIONS flag and skip the extension scan SILENTLY", () => {
		expect(FRESH_CALL_RUNTIME.copilot).toBe("entwurf");
		expect(cpArgs[0]).toBe("copilot");
	});

	it("[QK:FRESHCALL-COPILOT-ARGV-INTERACTIVE] the prompt rides --interactive, never -p/--prompt — `-p` runs the prompt and EXITS, closing the window on a sibling that is supposed to stay open and be delivered to", () => {
		expect(cpArgs[1]).toBe("--interactive");
		expect(cpArgs[2]).toBe("PROMPT");
		expect(cpArgs).not.toContain("-p");
		expect(cpArgs).not.toContain("--prompt");
	});

	it("[QK:FRESHCALL-COPILOT-MODEL-ARGV] Copilot receives the caller's explicit model as the measured `--model`, value token pair instead of falling back to the launcher's injected `--model auto`", () => {
		const m = cpArgs.indexOf("--model");
		expect(m).toBeGreaterThan(0);
		expect(cpArgs[m + 1]).toBe(COPILOT_MODEL);
	});

	it("[QK:FRESHCALL-COPILOT-YOLO-POLICY] the policy token is the explicit `--yolo` — GLG's 2026-08-25 operator decision after the callback-only `--allow-tool` grant left the fresh sibling stopping on a confirmation prompt at every task tool. A narrowed grant here recreates that measured regression", () => {
		expect(cpArgs).toContain("--yolo");
		// The regression shape, pinned negatively: no --allow-tool token in ANY spelling, and in
		// particular not the callback-only grant the first cut shipped.
		const heads = cpArgs.map((a) => a.split("=")[0]);
		expect(heads).not.toContain("--allow-tool");
		expect(cpArgs).not.toContain("--allow-tool=entwurf-bridge(entwurf_v2)");
	});

	it("[QK:FRESHCALL-COPILOT-EXPLICIT-POLICY] the policy is STATED by the composition, not left to the launcher's injection — step 9 clause 2 requires explicit model/permission, and `--yolo` is a head scripts/copilot-launch.sh recognises as an operator-stated policy", () => {
		// The launcher injects its own --yolo only when the argv names NO policy; carrying the
		// token here keeps the fresh contract explicit instead of invisibly borrowing a default.
		const heads = cpArgs.map((a) => a.split("=")[0]);
		expect(heads).toContain("--yolo");
	});

	it("[QK:FRESHCALL-COPILOT-CALLBACK-TOOL] the Copilot callback tool is the MEASURED `<server>-<tool>` composition, not Claude Code's `mcp__server__tool` spelling — a copied dialect costs the whole first turn", () => {
		expect(FRESH_CALL_CALLBACK_TOOL.copilot).toBe("entwurf-bridge-entwurf_callback");
		expect(FRESH_CALL_CALLBACK_TOOL.copilot).not.toBe(FRESH_CALL_CALLBACK_TOOL["claude-code"]);
		expect(
			buildFreshCallPrompt({ backend: "copilot", model: "m", task: TASK, callerGardenId: GID, nonce: NONCE }),
		).toContain("entwurf-bridge-entwurf_callback");
	});

	it("no backend passes a shell string, a window name, a tmux cwd or an env carrier — codex's `-C` is the one directory token, and it is the VENDOR's flag rather than tmux's", () => {
		for (const a of [...piArgs, ...clArgs, ...cpArgs, ...codexArgs]) expect(a).not.toMatch(/^-(n|c|e|b)$/);
		// Case matters and is load-bearing: `-c` is tmux's carrier (refused above for every
		// backend) while `-C` is codex's own `--cd`. Only codex carries one.
		for (const a of [...piArgs, ...clArgs, ...cpArgs, ...ompArgs]) expect(a).not.toBe("-C");
		expect(codexArgs).toContain("-C");
	});

	const ompArgs = buildBackendArgs("omp", COMPOSITION, OMP_MODEL);

	it("[QK:FRESHCALL-OMP-BARE-RUNTIME] omp opens the BARE vendor — unlike copilot there is no launcher-only flag to manage, so inventing a managed verb would add a surface with nothing behind it", () => {
		expect(FRESH_CALL_RUNTIME.omp).toBe("omp");
		expect(ompArgs[0]).toBe(`--${OMP_BOOTSTRAP_FLAG}`);
	});

	it("[QK:FRESHCALL-OMP-ARGV-BOOTSTRAP-FLAG] omp carries the task on the fixed `--entwurf-bootstrap` flag and NO positional prompt — a positional prompt was measured on 2026-08-30 to start the turn ~830ms before the callback tool existed, and the sibling answered `ACK` with zero tool calls", () => {
		expect(ompArgs).toEqual([`--${OMP_BOOTSTRAP_FLAG}`, "PAYLOAD", "--model", OMP_MODEL, "--approval-mode", "yolo"]);
		// The positional slot is the regression, pinned negatively: argv[0] is a flag, and the
		// first-turn framing three other backends pass appears nowhere in this argv.
		expect(ompArgs[0]?.startsWith("--")).toBe(true);
		expect(ompArgs).not.toContain("PROMPT");
		expect(ompArgs).not.toContain("-p");
		expect(ompArgs).not.toContain("--print");
	});

	it("[QK:FRESHCALL-OMP-FLAG-IS-ONE-PURPOSE] the bootstrap flag is a single fixed name with a single value — never an env carrier, a command, or an arbitrary caller-shaped passthrough", () => {
		expect(OMP_BOOTSTRAP_FLAG).toBe("entwurf-bootstrap");
		// Exactly one occurrence, and its value is the payload rather than anything a caller
		// could aim somewhere else.
		expect(ompArgs.filter((a) => a.startsWith(`--${OMP_BOOTSTRAP_FLAG}`))).toHaveLength(1);
		const at = ompArgs.indexOf(`--${OMP_BOOTSTRAP_FLAG}`);
		expect(ompArgs[at + 1]).toBe("PAYLOAD");
		for (const a of ompArgs) expect(a).not.toMatch(/^-(e|c|n|b)$/);
	});

	it("[QK:FRESHCALL-OMP-PAYLOAD-SHAPE] the payload is the closed {v,task} object — address rides env — and carries no model, path, command or env name", () => {
		const raw = buildOmpBootstrapPayload({ callerGardenId: GID, nonce: NONCE, task: TASK });
		expect(JSON.parse(raw)).toEqual({ v: OMP_BOOTSTRAP_VERSION, task: TASK });
		expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["task", "v"]);
	});

	it("[QK:FRESHCALL-OMP-EXPLICIT-POLICY] the permission width is an explicit argv token even though omp's schema default is ALREADY yolo — a default that grants the same thing is exactly the drift step 9 clause 2 forbids, and nothing observable would fail if this token were dropped", () => {
		const policyAt = ompArgs.indexOf("--approval-mode");
		expect(policyAt).toBeGreaterThan(0);
		expect(ompArgs[policyAt + 1]).toBe("yolo");
	});

	it("[QK:FRESHCALL-OMP-CALLBACK-TOOL-DIALECT] omp's model-facing callback name underscores the server key — a sibling's spelling copied here costs the whole first turn", () => {
		expect(FRESH_CALL_CALLBACK_TOOL.omp).toBe("mcp__entwurf_bridge_entwurf_callback");
		expect(FRESH_CALL_CALLBACK_TOOL.omp).not.toContain("entwurf_v2");
		expect(FRESH_CALL_CALLBACK_TOOL.omp).not.toBe(FRESH_CALL_CALLBACK_TOOL["claude-code"]);
		expect(
			buildFreshCallPrompt({ backend: "omp", model: "m", task: TASK, callerGardenId: GID, nonce: NONCE }),
		).toContain("mcp__entwurf_bridge_entwurf_callback");
	});

	const pdArgs = buildBackendArgs("pi-durable", COMPOSITION, PI_DURABLE_MODEL);

	it("[QK:FRESHCALL-PI-DURABLE-MANAGED-RUNTIME] pi-durable opens through the MANAGED `entwurf pi-durable` and never a bare app — the durable app is this package's carrier and only that verb verifies it and its SDK set before the resolver runs", () => {
		expect(FRESH_CALL_RUNTIME["pi-durable"]).toBe("entwurf");
		expect(pdArgs[0]).toBe("pi-durable");
	});

	it("[QK:FRESHCALL-PI-DURABLE-ARGV] pi-durable carries the explicit provider and exact model id (split at the FIRST `/`), the explicit task-wide width, and the WHOLE framing on the fixed bootstrap flag — no positional prompt", () => {
		expect(pdArgs).toEqual([
			"pi-durable",
			"--provider",
			"loopback",
			"--model",
			"org/exact:v1",
			"--width",
			"task-wide",
			`--${OMP_BOOTSTRAP_FLAG}`,
			JSON.stringify({ v: OMP_BOOTSTRAP_VERSION, task: "PROMPT" }),
		]);
		// The payload is the closed {v,task} object and its task is the FRAMING, not the omp payload.
		const payload = JSON.parse(pdArgs.at(-1) as string);
		expect(Object.keys(payload).sort()).toEqual(["task", "v"]);
		expect(payload.task).toBe(COMPOSITION.prompt);
		expect(pdArgs).not.toContain("PROMPT");
		expect(pdArgs).not.toContain("PAYLOAD");
		expect(() => buildBackendArgs("pi-durable", COMPOSITION, "scripted")).toThrow(/not <provider>\/<model id>/);
	});

	it("[QK:FRESHCALL-PI-DURABLE-CALLBACK-DIALECT] pi-durable names the bridge verbs by their bare registered names — the contact registers them as its own tools", () => {
		expect(FRESH_CALL_CALLBACK_TOOL["pi-durable"]).toBe("entwurf_callback");
		expect(FRESH_CALL_DELIVERY_TOOL["pi-durable"]).toBe("entwurf_v2");
		expect(
			buildFreshCallPrompt({ backend: "pi-durable", model: "m", task: TASK, callerGardenId: GID, nonce: NONCE }),
		).toContain(
			"BEFORE THE TASK, and before reading files or running commands: call entwurf_callback with no arguments.",
		);
	});

	it("the six backends are the whole fixed set", () => {
		expect([...FRESH_CALL_BACKENDS].sort()).toEqual(["claude-code", "codex", "copilot", "omp", "pi", "pi-durable"]);
	});
});

describe("first-turn framing", () => {
	const prompt = buildFreshCallPrompt({ backend: "pi", model: "m", task: TASK, callerGardenId: GID, nonce: NONCE });

	it("[QK:FRESHCALL-CALLBACK-PRECEDES-TASK] the framing puts the callback instruction BEFORE the task, so a sibling that stalls in the task has already named itself", () => {
		const callbackAt = prompt.indexOf("BEFORE THE TASK");
		const taskAt = prompt.indexOf(TASK);
		expect(callbackAt).toBeGreaterThanOrEqual(0);
		expect(taskAt).toBeGreaterThan(callbackAt);
	});

	it("carries the caller garden id for corroboration; the nonce is NOT in prose on env-callback rails", () => {
		expect(prompt).toContain(GID);
		expect(prompt).not.toContain(NONCE);
		expect(prompt).toContain("with no arguments");
		const codex = buildFreshCallPrompt({ backend: "codex", model: "m", task: TASK, callerGardenId: GID, nonce: NONCE });
		expect(codex).toContain(NONCE);
		expect(codex).toContain("entwurf_callback is refused on this rail");
	});

	it("names the backend's own callback tool (native entwurf_callback vs the MCP-namespaced one)", () => {
		expect(prompt).toContain("entwurf_callback");
		expect(
			buildFreshCallPrompt({ backend: "claude-code", model: "m", task: TASK, callerGardenId: GID, nonce: NONCE }),
		).toContain(FRESH_CALL_CALLBACK_TOOL["claude-code"]);
	});

	/**
	 * This replaced a cell that REQUIRED three prohibitions in the prompt ("do not inspect
	 * environment variables, do not call entwurf_self, do not start an MCP server yourself").
	 * `[GLG 직접, 날것 PC, 2026-09-17]` a Claude Sonnet 5 sibling refused its whole first turn and
	 * named that line as the reason: instructions that disable a sanity check read as an injection,
	 * and it was right. The steering those lines bought is now stated as a FACT about where the
	 * caller's address lives, and the sibling is pointed at a read-only way to corroborate the
	 * caller rather than told not to look.
	 */
	it("steers with facts instead of prohibitions — the sentence that a safety-tuned sibling refused is gone", () => {
		expect(prompt).not.toMatch(/Do not inspect environment variables/);
		expect(prompt).not.toMatch(/do not call entwurf_self/);
		expect(prompt).toMatch(/does not carry the caller's address/);
		expect(prompt).toMatch(/reporting your identity here does not reach it/);
	});

	it("offers corroboration rather than demanding it — a capped listing proves no absence, and a check that does not hold up may hold the callback and the task, with the cost stated", () => {
		expect(prompt).toContain("You may corroborate the caller before that call");
		// One voice: the framing no longer calls the callback the literal FIRST action while also
		// offering a check before it (GLG, 2026-10-24 — check the caller, then call back).
		expect(prompt).not.toContain("FIRST ACTION");
		expect(prompt).toContain("entwurf_peers");
		expect(prompt).toMatch(/does not show the caller is absent/);
		expect(prompt).toContain("you may say so here and hold the callback and the task; the");
		expect(prompt).toContain("caller then has no address for you.");
		expect(prompt).not.toMatch(/not a reason to skip the callback/);
	});
});

describe("refusals, before any mutation", () => {
	const noTmux = {} as NodeJS.ProcessEnv;

	it("a null caller identity is named, never defaulted — the sibling would have nowhere to call home", () => {
		expect(reasonOf(freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: null }, noTmux))).toBe(
			"caller-identity-unavailable",
		);
	});

	it("identity is checked BEFORE the tmux context, so an anonymous caller never learns whether tmux was there", () => {
		expect(reasonOf(freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: "" }, noTmux))).toBe(
			"caller-identity-unavailable",
		);
	});

	it("model is required and validated before runtime or tmux mutation", () => {
		expect(reasonOf(freshCall({ backend: "pi", model: " ", task: TASK, callerGardenId: GID }, noTmux))).toBe(
			"model-empty",
		);
		expect(reasonOf(freshCall({ backend: "pi", model: "sonnet;split", task: TASK, callerGardenId: GID }, noTmux))).toBe(
			"model-invalid",
		);
		expect(MODEL_MAX_CHARS).toBe(200);
		expect(isSafeFreshCallModel("claude-sonnet-5[1m]")).toBe(true);
		expect(isSafeFreshCallModel("openai-codex/gpt-5.6-terra")).toBe(true);
	});

	it("an empty (or whitespace-only) task is refused", () => {
		expect(reasonOf(freshCall({ backend: "pi", model: PI_MODEL, task: "   \n ", callerGardenId: GID }, noTmux))).toBe(
			"task-empty",
		);
	});

	it(`a task over ${TASK_MAX_CHARS} chars is refused at the interface, not truncated`, () => {
		expect(TASK_MAX_CHARS).toBe(16000);
		expect(
			reasonOf(
				freshCall(
					{ backend: "pi", model: PI_MODEL, task: "x".repeat(TASK_MAX_CHARS + 1), callerGardenId: GID },
					noTmux,
				),
			),
		).toBe("task-too-long");
	});

	it("outside tmux the reason is the leaf's own no-tmux-context, not a fallback launch", () => {
		const outside = withPiRuntime((env) =>
			freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID }, env),
		);
		expect(reasonOf(outside)).toBe("no-tmux-context");
	});

	it.each([
		"caller-identity-unavailable",
		"model-empty",
		"model-invalid",
		"task-empty",
		"task-too-long",
		"cwd-not-absolute",
		"cwd-format-token",
		"cwd-missing",
		"cwd-not-directory",
		"no-tmux-context",
		"copilot-birth-unit-missing",
		"copilot-mcp-hand-missing",
		"copilot-receive-unit-missing",
		"copilot-visible-identity-missing",
		"omp-agent-dir-ambiguous",
		"omp-birth-unit-missing",
		"omp-mcp-hand-missing",
		"omp-receive-unit-missing",
		"omp-visible-identity-missing",
		"omp-callback-tool-uncallable",
	] as const)("refusal renders as a named reason a caller can act on (%s)", (reason) => {
		const { text, isError } = renderFreshCall({ ok: false, reason });
		expect(isError).toBe(true);
		expect(text).toContain(reason);
		expect(text).toContain("No window was opened");
	});

	it("[QK:FRESHCALL-LAUNCH-REJECT-HINTS-FROM-ROOT] every static tmux launch-stage refusal renders the root ENTWURF.json hint for its own reason, byte for byte", () => {
		const reasons = Object.keys(
			ENTWURF_FRESH_LAUNCH_REJECT_HINTS,
		) as (keyof typeof ENTWURF_FRESH_LAUNCH_REJECT_HINTS)[];
		expect(reasons).toHaveLength(19);
		for (const reason of reasons) {
			const { text, isError } = renderFreshCall({ ok: false, reason });
			expect(isError).toBe(true);
			expect(text).toBe(
				`entwurf_fresh_call rejected: ${reason} — ${ENTWURF_FRESH_LAUNCH_REJECT_HINTS[reason]}. No window was opened.`,
			);
		}
	});
});

describe("copilot capability preflight, decided before any window exists (step 9 clause 3)", () => {
	/**
	 * A host with an executable `entwurf` on PATH and a sandbox HOME/XDG, and deliberately NO
	 * tmux. That combination is the whole argument: if the answer is a capability reason rather
	 * than `no-tmux-context`, the decision provably happened before placement — and placement is
	 * the last thing that runs before the single mutation.
	 */
	function withCopilotHost<T>(run: (fx: { env: NodeJS.ProcessEnv; birthHooks: string }) => T): T {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-fresh-copilot-"));
		try {
			const home = path.join(root, "home");
			const xdg = path.join(root, "xdg");
			const bin = path.join(root, "bin");
			fs.mkdirSync(bin, { recursive: true });
			fs.writeFileSync(path.join(bin, "entwurf"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
			fs.writeFileSync(path.join(bin, "entwurf-copilot-statusline"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });

			const write = (file: string, value: unknown): void => {
				fs.mkdirSync(path.dirname(file), { recursive: true });
				fs.writeFileSync(file, JSON.stringify(value));
			};
			const birthHooks = path.join(
				xdg,
				"entwurf/meta-bridge-copilot/.assembled/entwurf-meta-receive-copilot/hooks/hooks.json",
			);
			write(birthHooks, { hooks: {} });
			const mcpConfig = path.join(home, ".copilot/mcp-config.json");
			write(mcpConfig, { mcpServers: { "entwurf-bridge": {} } });
			write(path.join(xdg, "entwurf/copilot-mcp/install-state.json"), {
				managedConfigPath: mcpConfig,
				serverKey: "entwurf-bridge",
			});
			const receiveUnit = path.join(home, ".copilot/extensions/entwurf-receive");
			fs.mkdirSync(receiveUnit, { recursive: true });
			fs.writeFileSync(path.join(receiveUnit, "extension.mjs"), "");
			write(path.join(xdg, "entwurf/copilot-receive/install-state.json"), {
				unit: "entwurf-receive",
				path: receiveUnit,
			});
			write(path.join(home, ".copilot/settings.json"), {
				statusLine: { command: "entwurf-copilot-statusline" },
				footer: { showCustom: true },
			});
			return run({ env: { HOME: home, XDG_DATA_HOME: xdg, PATH: bin }, birthHooks });
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	}

	const call = (env: NodeJS.ProcessEnv): FreshCallResult =>
		freshCall({ backend: "copilot", model: COPILOT_MODEL, task: TASK, callerGardenId: GID }, env);

	it("[QK:FRESHCALL-COPILOT-PREFLIGHT-PREMUTATION] a missing Copilot capability is answered BEFORE placement — with no tmux at all the reason is still the capability's, so no window can exist by the time the caller reads it", () => {
		withCopilotHost((fx) => {
			fs.rmSync(fx.birthHooks);
			expect(reasonOf(call(fx.env))).toBe("copilot-birth-unit-missing");
		});
	});

	it("a complete Copilot host is NOT refused by the preflight — it proceeds to the tmux question, which is the leaf's own no-tmux-context here", () => {
		withCopilotHost((fx) => {
			expect(reasonOf(call(fx.env))).toBe("no-tmux-context");
		});
	});

	it("[QK:FRESHCALL-COPILOT-PREFLIGHT-AFTER-RUNTIME] a host with no `entwurf` on PATH hears runtime-unresolved, not a capability reason — telling an operator to install a Copilot unit when they have no entwurf at all sends them to the wrong repair", () => {
		withCopilotHost((fx) => {
			fs.rmSync(fx.birthHooks);
			expect(reasonOf(call({ ...fx.env, PATH: "/nonexistent-path-for-this-cell" }))).toBe("runtime-unresolved");
		});
	});

	it("the preflight is COPILOT-only: a pi launch on the same bare host is never refused for a Copilot unit", () => {
		const outside = withPiRuntime((env) =>
			freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID }, env),
		);
		expect(reasonOf(outside)).toBe("no-tmux-context");
	});
});

describe("omp capability preflight, decided before any window exists (step 9 clauses 3-5)", () => {
	/**
	 * Same argument as the Copilot fixture above: an executable `omp` on PATH, a sandbox HOME,
	 * and deliberately NO tmux. A capability reason rather than `no-tmux-context` proves the
	 * decision happened before placement, which is the last thing to run before the mutation.
	 *
	 * The fixture writes the config as YAML text rather than through a serializer on purpose —
	 * the thing under test is a reader of the operator's hand-edited file, and a serializer would
	 * only ever produce the one shape the reader already handles.
	 */
	function withOmpHost<T>(
		run: (fx: { env: NodeJS.ProcessEnv; agentDir: string; writeConfig: (yaml: string) => void }) => T,
	): T {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-fresh-omp-"));
		try {
			const home = path.join(root, "home");
			const bin = path.join(root, "bin");
			fs.mkdirSync(bin, { recursive: true });
			fs.writeFileSync(path.join(bin, "omp"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });

			const agentDir = path.join(home, ".omp", "agent");
			const extensions = path.join(agentDir, "extensions");
			fs.mkdirSync(path.join(extensions, "entwurf-meta-omp"), { recursive: true });
			fs.mkdirSync(path.join(extensions, "entwurf-receive-omp"), { recursive: true });
			fs.writeFileSync(
				path.join(agentDir, "mcp.json"),
				JSON.stringify({ mcpServers: { "entwurf-bridge": { command: "bash" } } }),
			);
			const writeConfig = (yaml: string): void => fs.writeFileSync(path.join(agentDir, "config.yml"), yaml);
			writeConfig("tools:\n  xdev: false\n");
			return run({ env: { HOME: home, PATH: bin }, agentDir, writeConfig });
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	}

	const call = (env: NodeJS.ProcessEnv): FreshCallResult =>
		freshCall({ backend: "omp", model: OMP_MODEL, task: TASK, callerGardenId: GID }, env);

	it("a complete omp host is NOT refused by the preflight — it proceeds to the tmux question, which is the leaf's own no-tmux-context here", () => {
		withOmpHost((fx) => {
			expect(reasonOf(call(fx.env))).toBe("no-tmux-context");
		});
	});

	it("[QK:FRESHCALL-OMP-PREFLIGHT-PREMUTATION] a missing OMP capability is answered BEFORE placement — with no tmux at all the reason is still the capability's, so no window can exist by the time the caller reads it", () => {
		withOmpHost((fx) => {
			fs.rmSync(path.join(fx.agentDir, "extensions", "entwurf-meta-omp"), { recursive: true });
			expect(reasonOf(call(fx.env))).toBe("omp-birth-unit-missing");
		});
	});

	it("each of the four installed-unit axes refuses under its OWN name — an operator sent to the wrong installer is worse served than one told nothing", () => {
		withOmpHost((fx) => {
			fs.rmSync(path.join(fx.agentDir, "mcp.json"));
			expect(reasonOf(call(fx.env))).toBe("omp-mcp-hand-missing");
		});
		withOmpHost((fx) => {
			fs.rmSync(path.join(fx.agentDir, "extensions", "entwurf-receive-omp"), { recursive: true });
			expect(reasonOf(call(fx.env))).toBe("omp-receive-unit-missing");
		});
		withOmpHost((fx) => {
			fs.writeFileSync(path.join(fx.agentDir, "mcp.json"), JSON.stringify({ mcpServers: { other: {} } }));
			expect(reasonOf(call(fx.env))).toBe("omp-mcp-hand-missing");
		});
	});

	it("[QK:FRESHCALL-OMP-XDEV-FAIL-CLOSED] the callback axis demands POSITIVE proof of `tools.xdev: false` — the vendor default is true and true is the broken state, so an absent file, an absent key and an unparseable config all refuse rather than assuming the host is fine", () => {
		for (const config of [null, "", "tools:\n  approvalMode: yolo\n", "tools:\n  xdev: true\n", "tools: [oops\n"]) {
			withOmpHost((fx) => {
				if (config === null) fs.rmSync(path.join(fx.agentDir, "config.yml"));
				else fx.writeConfig(config);
				expect(reasonOf(call(fx.env)), `config ${JSON.stringify(config)}`).toBe("omp-callback-tool-uncallable");
			});
		}
	});

	it("[QK:FRESHCALL-OMP-VISIBLE-IDENTITY-DEFAULT-TRUE] visible identity fails the OTHER way — showHookStatus defaults to TRUE, so only an explicit false refuses, and an absent key is a working status line rather than a missing one", () => {
		withOmpHost((fx) => {
			fx.writeConfig("tools:\n  xdev: false\nstatusLine:\n  showHookStatus: false\n");
			expect(reasonOf(call(fx.env))).toBe("omp-visible-identity-missing");
		});
		withOmpHost((fx) => {
			fx.writeConfig("tools:\n  xdev: false\nstatusLine:\n  separator: ascii\n");
			expect(reasonOf(call(fx.env))).toBe("no-tmux-context");
		});
	});

	it("[QK:FRESHCALL-OMP-AGENT-DIR-REFUSES-PI-KNOB] an inherited pi-shaped env knob is a REFUSAL, never a lookup — omp is a pi fork sharing those names, so a value in the environment does not say which harness it addresses and guessing would preflight a directory no live omp reads", () => {
		withOmpHost((fx) => {
			for (const knob of ["PI_CODING_AGENT_DIR", "PI_CONFIG_DIR"]) {
				expect(reasonOf(call({ ...fx.env, [knob]: "/some/where" })), knob).toBe("omp-agent-dir-ambiguous");
			}
			// PI_PROFILE alone is ambiguous; OMP_PROFILE beside it resolves the question.
			expect(reasonOf(call({ ...fx.env, PI_PROFILE: "work" }))).toBe("omp-agent-dir-ambiguous");
			expect(reasonOf(call({ ...fx.env, PI_PROFILE: "work", OMP_PROFILE: "work" }))).toBe("omp-birth-unit-missing");
		});
	});

	it("[QK:FRESHCALL-OMP-PREFLIGHT-AFTER-RUNTIME] a host with no `omp` on PATH hears runtime-unresolved, not a capability reason", () => {
		withOmpHost((fx) => {
			fs.rmSync(path.join(fx.agentDir, "extensions", "entwurf-meta-omp"), { recursive: true });
			expect(reasonOf(call({ ...fx.env, PATH: "/nonexistent-path-for-this-cell" }))).toBe("runtime-unresolved");
		});
	});

	it("the preflight is OMP-only: a pi launch on the same bare host is never refused for an OMP unit", () => {
		const outside = withPiRuntime((env) =>
			freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID }, env),
		);
		expect(reasonOf(outside)).toBe("no-tmux-context");
	});
});

describe("optional cwd — cross-repo fresh placement (#73)", () => {
	/** The TARGET session id the argv builder takes since #105 — here the caller's own, which
	 * is what an omitted `placement` resolves to. */
	const TARGET_SESSION = "$0";

	/** Directory fixtures plus a hermetic executable runtime, because `buildFreshCallArgs`
	 * proves the runtime is real before any argv exists. */
	function withCwdFixture<T>(
		run: (fx: { runtime: string; realDir: string; spaceDir: string; filePath: string; tmp: string }) => T,
	): T {
		const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-fresh-call-cwd-"));
		try {
			const realDir = path.join(tmp, "project");
			const spaceDir = path.join(tmp, "with space");
			const filePath = path.join(tmp, "a-file");
			fs.mkdirSync(realDir);
			fs.mkdirSync(spaceDir);
			fs.writeFileSync(filePath, "");
			const binDir = path.join(tmp, "bin");
			fs.mkdirSync(binDir);
			const runtime = path.join(binDir, "pi");
			fs.writeFileSync(runtime, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
			return run({ runtime, realDir, spaceDir, filePath, tmp });
		} finally {
			fs.rmSync(tmp, { recursive: true, force: true });
		}
	}

	it("[QK:FRESHCALL-IDENTITY-SCRUB] every launch scrubs the inherited pi identity carrier at the seam, for EVERY backend — a tmux server started from a shell that exported PI_SESSION_ID hands that value to every window it opens, and the sibling's own MCP child would read the stale pair as its authoritative identity", () => {
		withCwdFixture(({ runtime }) => {
			for (const backend of FRESH_CALL_BACKENDS) {
				const args = buildFreshCallArgs(
					TARGET_SESSION,
					runtime,
					// Provider-qualified so every backend composes, pi-durable included; the model is not under test.
					buildBackendArgs(backend, { prompt: "PROMPT", bootstrapPayload: "PAYLOAD" }, "p/m", {
						HOME: "/home/operator",
					}),
					undefined,
					{ target: GID, nonce: NONCE },
				);
				for (const carrier of ["PI_SESSION_ID=", "PI_AGENT_ID="]) {
					const at = args.indexOf(carrier);
					expect(at, `${backend} scrubs ${carrier}`).toBeGreaterThan(0);
					expect(args[at - 1]).toBe("-e");
					// Before the -t target, so the assignment applies to the window being created.
					expect(at).toBeLessThan(args.indexOf("-t"));
				}
				// A fixed four-variable seam (2 scrub + 2 callback), never a general carrier.
				expect(args.filter((a) => a === "-e")).toHaveLength(4);
			}
		});
	});

	it("[QK:FRESHCALL-CALLBACK-ENV] every launch injects the launcher-computed callback pair as two more -e assignments beside the scrub — the sibling's first action must not retype an address out of prose", () => {
		withCwdFixture(({ runtime }) => {
			const args = buildFreshCallArgs(TARGET_SESSION, runtime, ["PROMPT"], undefined, {
				target: GID,
				nonce: NONCE,
			});
			const targetAt = args.indexOf(`ENTWURF_CALLBACK_TARGET=${GID}`);
			const nonceAt = args.indexOf(`ENTWURF_CALLBACK_NONCE=${NONCE}`);
			expect(targetAt).toBeGreaterThan(0);
			expect(args[targetAt - 1]).toBe("-e");
			expect(nonceAt).toBeGreaterThan(targetAt);
			expect(args[nonceAt - 1]).toBe("-e");
			expect(targetAt).toBeLessThan(args.indexOf("-t"));
			expect(() =>
				buildFreshCallArgs(TARGET_SESSION, runtime, ["PROMPT"], undefined, {
					target: "not-a-gid",
					nonce: NONCE,
				}),
			).toThrow(/malformed/);
		});
	});

	it("[QK:FRESHCALL-CWD-OMITTED-NO-CARRIER] an omitted cwd emits no -c, and the exact empty string means the SAME omit — the argv keeps the pre-#73 shape and the sibling starts in the caller's own directory", () => {
		withCwdFixture(({ runtime }) => {
			const args = buildFreshCallArgs(TARGET_SESSION, runtime, ["PROMPT"], undefined, {
				target: GID,
				nonce: NONCE,
			});
			expect(args).not.toContain("-c");
			expect(buildFreshCallArgs(TARGET_SESSION, runtime, ["PROMPT"], undefined, { target: GID, nonce: NONCE })).toEqual(
				args,
			);
		});
		// "" is an omit, never a classification candidate: with a hermetic runtime on PATH and
		// no tmux, the refusal must be the leaf's no-tmux-context, not cwd-not-absolute.
		const result = withPiRuntime((env) =>
			freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID, cwd: "" }, env),
		);
		expect(reasonOf(result)).toBe("no-tmux-context");
	});

	it("[QK:FRESHCALL-CWD-ARGV] a valid absolute directory reaches tmux as exactly one `-c <dir>` at the resume-symmetric token position — after the -t target, before -P -F", () => {
		withCwdFixture(({ runtime, realDir }) => {
			const args = buildFreshCallArgs(TARGET_SESSION, runtime, ["PROMPT"], realDir, {
				target: GID,
				nonce: NONCE,
			});
			const c = args.indexOf("-c");
			expect(args.slice(0, c)).toEqual([
				"new-window",
				"-d",
				"-a",
				"-e",
				"PI_SESSION_ID=",
				"-e",
				"PI_AGENT_ID=",
				"-e",
				`ENTWURF_CALLBACK_TARGET=${GID}`,
				"-e",
				`ENTWURF_CALLBACK_NONCE=${NONCE}`,
				"-t",
				"$0:{end}",
			]);
			expect(args[c + 1]).toBe(realDir);
			expect(args[c + 2]).toBe("-P");
			expect(args.filter((a) => a === "-c")).toHaveLength(1);
		});
	});

	it("[QK:FRESHCALL-CWD-REFUSED-PREMUTATION] all four cwd refusals are decided BEFORE any mutation — even with no tmux and no runtime on PATH the named reason is the cwd's, so no window can exist by the time it is answered", () => {
		withCwdFixture(({ filePath, tmp }) => {
			const call = (cwd: string): string =>
				reasonOf(freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID, cwd }, {}));
			expect(call("relative/project")).toBe("cwd-not-absolute");
			expect(call(path.join(tmp, "#{pane_id}"))).toBe("cwd-format-token");
			expect(call(path.join(tmp, "deleted-project"))).toBe("cwd-missing");
			expect(call(filePath)).toBe("cwd-not-directory");
		});
	});

	it("a cwd that classification refuses can never be built into argv either — the builder re-checks rather than trusting its caller", () => {
		withCwdFixture(({ runtime, tmp }) => {
			expect(() =>
				buildFreshCallArgs(TARGET_SESSION, runtime, ["PROMPT"], path.join(tmp, "#x"), {
					target: GID,
					nonce: NONCE,
				}),
			).toThrow(/cwd-format-token/);
		});
	});

	it("whitespace stays measured-OK through the fresh consumer: a directory with spaces arrives intact, while a lone space is a real UNTRIMMED value refused as not absolute — nothing repairs a path into a different directory", () => {
		withCwdFixture(({ runtime, spaceDir }) => {
			const args = buildFreshCallArgs(TARGET_SESSION, runtime, ["PROMPT"], spaceDir, {
				target: GID,
				nonce: NONCE,
			});
			expect(args[args.indexOf("-c") + 1]).toBe(spaceDir);
		});
		expect(reasonOf(freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID, cwd: " " }, {}))).toBe(
			"cwd-not-absolute",
		);
	});

	it("[QK:FRESHCALL-CWD-RECEIPT-REQUESTED] the receipt's cwd is the REQUESTED directory only — production freshCall assembles it into the receipt conditionally, and the renderer prints it exactly when the caller supplied one, labeled as a request, never an observed pane path", () => {
		// The production assembly half. freshCall cannot succeed without a real tmux (this repo
		// keeps no fake one), so the wiring that carries the requested cwd into the receipt is a
		// structural contract on the composition body — the renderer below would stay green on a
		// fixture receipt even if production stopped supplying the field.
		expect(MODULE_SRC).toContain(
			"...(chosenCwd === undefined ? {} : { cwd: chosenCwd.value, cwdSource: chosenCwd.source }),",
		);
		const receipt: FreshCallReceipt = {
			serverPid: "1",
			sessionId: "$1",
			windowId: "@1",
			windowIndex: "2",
			paneId: "%1",
			panePid: "3",
			backend: "pi",
			model: PI_MODEL,
			runtimePath: "/usr/bin/pi",
			nonce: NONCE,
		};
		const without = renderFreshCall({ ok: true, receipt });
		expect(without.text).not.toMatch(/cwd:/);
		const withCwd = renderFreshCall({
			ok: true,
			receipt: { ...receipt, cwd: "/repos/other-project", cwdSource: "requested" },
		});
		expect(withCwd.text).toContain("cwd:      /repos/other-project");
		expect(withCwd.text).toMatch(/requested start directory — not an observation/);
	});

	it("[QK:FRESHCALL-CWD-RECEIPT-SOURCE] the receipt NAMES which rule chose the directory — a caller-record directory was not requested by anyone, so reporting it as `requested` would put a fact in the operator's hands under the wrong noun", () => {
		const receipt: FreshCallReceipt = {
			serverPid: "1",
			sessionId: "$1",
			windowId: "@1",
			windowIndex: "2",
			paneId: "%1",
			panePid: "3",
			backend: "codex",
			model: CODEX_MODEL,
			runtimePath: "/usr/bin/codex",
			nonce: NONCE,
		};
		const fromRecord = renderFreshCall({
			ok: true,
			receipt: { ...receipt, cwd: "/repos/gh/agent-config", cwdSource: "codex-caller-record" },
		});
		expect(fromRecord.text).toContain("cwd:      /repos/gh/agent-config");
		expect(fromRecord.text).toMatch(/Codex caller's own record directory/);
		expect(fromRecord.text).not.toMatch(/requested start directory/);
		// ...and the inherited case stays absent rather than being invented into a field: no
		// directory was named, so the receipt reports none even though codex's argv carries one.
		expect(renderFreshCall({ ok: true, receipt }).text).not.toMatch(/cwd:/);
	});

	const SETUP_RECEIPT: FreshCallReceipt = {
		serverPid: "1",
		sessionId: "$1",
		windowId: "@4",
		windowIndex: "2",
		paneId: "%9",
		panePid: "3",
		backend: "pi",
		model: PI_MODEL,
		runtimePath: "/usr/bin/pi",
		nonce: NONCE,
	};

	it("[QK:SETUP-NOTE-FRESH] a pi or Claude Code launch receipt ends with the setup note, naming the window and pane this receipt names and the start directory it prints — and the seat alone when it prints none", () => {
		for (const [backend, model] of [
			["pi", PI_MODEL],
			["claude-code", CLAUDE_MODEL],
		] as const) {
			const withCwd = renderFreshCall({
				ok: true,
				receipt: { ...SETUP_RECEIPT, backend, model, cwd: "/repos/other-project", cwdSource: "requested" },
			}).text;
			expect(
				withCwd.endsWith(
					"and can be read directly.\n" +
						"  setup:    unknown — if nothing arrives, a first-run or setup question may be waiting in window @4 pane %9 (cwd /repos/other-project).\n" +
						"            Read its actual text there before choosing; Entwurf read no vendor settings and answered nothing.",
				),
				backend,
			).toBe(true);
			expect(withCwd.endsWith(setupNote({ seat: "window @4 pane %9", cwd: "/repos/other-project" })), backend).toBe(
				true,
			);
			const without = renderFreshCall({ ok: true, receipt: { ...SETUP_RECEIPT, backend, model } }).text;
			expect(without.endsWith(setupNote({ seat: "window @4 pane %9" })), backend).toBe(true);
			expect(without, backend).not.toMatch(/cwd/);
			expect(without.split("setup:").length, backend).toBe(2);
		}
		// A refusal opened nothing, so it has no seat to point at.
		for (const reason of Object.keys(
			ENTWURF_FRESH_LAUNCH_REJECT_HINTS,
		) as (keyof typeof ENTWURF_FRESH_LAUNCH_REJECT_HINTS)[]) {
			expect(renderFreshCall({ ok: false, reason }).text, reason).not.toContain("setup:");
		}
	});

	it("[QK:SETUP-NOTE-FRESH-BACKENDS] only pi and Claude Code receipts carry the note: a Codex, Copilot, OMP or pi-durable receipt is the bytes it was before the note existed", () => {
		const others = (
			[
				["codex", CODEX_MODEL, "/usr/bin/codex"],
				["copilot", COPILOT_MODEL, "/usr/bin/entwurf"],
				["omp", OMP_MODEL, "/usr/bin/omp"],
				["pi-durable", PI_DURABLE_MODEL, "/usr/bin/entwurf"],
			] as const
		).flatMap(([backend, model, runtimePath]) => {
			const receipt: FreshCallReceipt = { ...SETUP_RECEIPT, backend, model, runtimePath };
			return [
				renderFreshCall({ ok: true, receipt }).text,
				renderFreshCall({ ok: true, receipt: { ...receipt, cwd: "/repos/other-project", cwdSource: "requested" } })
					.text,
			];
		});
		expect(others.length).toBe(8);
		for (const text of others) {
			expect(text).not.toContain("setup:");
			expect(text.endsWith("the window is visible and can be read directly.")).toBe(true);
		}
		// sha256 of those eight texts, joined, as renderFreshCall wrote them at bc772e22.
		expect(createHash("sha256").update(others.join("\n\u0000\n")).digest("hex")).toBe(
			"b5a81012e4da1036ca5e2a27016d3e04160b6bfa6d2e472616dc6369024ec21e",
		);
	});

	it("[QK:FRESHCALL-CALLER-CWD-CODEX] a codex caller's record directory is consulted ONLY when the call requested none, and an explicit request always wins — the record cwd is a more precise name for the SAME caller, never a second authority", () => {
		// The pre-mutation half is observable without tmux: a bad caller directory is refused by
		// the same shared leaf and the same four reasons, which is what proves it reaches the
		// classification at all rather than riding straight to tmux.
		const call = (over: { cwd?: string; callerCwd?: string }): string =>
			reasonOf(
				freshCall({ backend: "codex", model: CODEX_MODEL, task: TASK, callerGardenId: GID, ...over }, { HOME: "/h" }),
			);
		expect(call({ callerCwd: "relative/project" })).toBe("cwd-not-absolute");
		expect(call({ callerCwd: "/nonexistent-caller-record-dir" })).toBe("cwd-missing");
		// An explicit request wins: the REQUESTED value is the one classified, so its own defect
		// is the one reported even when the caller record is perfectly fine.
		expect(call({ cwd: "relative/requested", callerCwd: os.tmpdir() })).toBe("cwd-not-absolute");
		// ...and a usable REQUEST beside an unusable caller record is not refused at all: the
		// record was never classified, because it was never consulted. With a hermetic codex on
		// PATH the refusal past it is the placement leaf's, which is as far as this axis can be
		// decided without a real tmux server — the behavioural oracle for which value reaches
		// `-c` is the composition cell in `check-mux-launch-tmux`, read off `#{pane_current_path}`.
		const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-fresh-call-codex-"));
		try {
			fs.writeFileSync(path.join(runtimeDir, "codex"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
			expect(
				reasonOf(
					freshCall(
						{
							backend: "codex",
							model: CODEX_MODEL,
							task: TASK,
							callerGardenId: GID,
							cwd: os.tmpdir(),
							callerCwd: "/nonexistent-caller-record-dir",
						},
						{ HOME: "/h", PATH: runtimeDir },
					),
				),
			).toBe("no-tmux-context");
		} finally {
			fs.rmSync(runtimeDir, { recursive: true, force: true });
		}
	});

	it("[QK:FRESHCALL-CWD-TMUX-CARRIER-SOURCE] the tmux `-c` carrier is fed by the CHOSEN directory alone — substituting this process's directory for an absent one would put a `-c` on every launch, and the argv four backends have carried since #73 would quietly stop being the one that was measured", () => {
		expect(MODULE_SRC).toContain("const cwd = chosenCwd?.value;");
		expect(MODULE_SRC).toContain('...(cwd === undefined ? [] : ["-c", cwd]),');
	});

	it("[QK:FRESHCALL-CALLER-CWD-PI-ARGV-UNCHANGED] a caller with no record directory keeps the pre-#95 argv byte-for-byte — the empty string is the same omit the request side uses, and an absent caller cwd never becomes this process's directory as a `-c` token", () => {
		// The emptiness rule, read where it is decided: both inputs answer the same two values,
		// so an empty caller cwd can never be classified, refused, or carried.
		expect(MODULE_SRC).toContain(
			'const callerCwd = params.callerCwd === undefined || params.callerCwd === "" ? undefined : params.callerCwd;',
		);
		// The carrier half: tmux gets `-c` only for a chosen directory, and `process.cwd()` is
		// never the source of one. It reaches codex's own `-C` instead, where an omitted flag
		// would mean the app-server's directory rather than the pane's.
		expect(MODULE_SRC).not.toMatch(/-c["'],\s*process\.cwd\(\)/);
		expect(MODULE_SRC).toContain("const cwd = chosenCwd?.value;");
		const empty = withPiRuntime((env) =>
			freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID, callerCwd: "" }, env),
		);
		expect(reasonOf(empty)).toBe("no-tmux-context");
	});
});

describe("optional project seat — cross-session fresh placement (#105)", () => {
	const CALLER_SESSION = "$0";
	const TARGET_SESSION = "$7";

	it("[QK:FRESHCALL-SEAT-NAME-IS-REQUESTED-ONLY] the ONLY named seat is one the caller asked for — every backend with no placement takes no named seat at all", () => {
		// #95 D1 (GLG, 2026-09-16) retired the fourth rule this cell used to hold: an omitted
		// Codex TARGET no longer selects a fixed existing session named `codex`. That room was a
		// workaround for a mapping that did not exist yet; the caller-pane anchor IS that
		// mapping, so keeping it would have left Codex alone answering "where does a sibling
		// open?" differently from every other backend. The 2026-09-12 home acceptance stays in
		// DELIVERY.md as history.
		for (const backend of FRESH_CALL_BACKENDS) {
			expect(selectFreshCallSeat(undefined), backend).toBeNull();
		}
		expect(selectFreshCallSeat({ tmuxSession: "org" })).toEqual({
			tmuxSession: "org",
			source: "requested",
		});
		// The seat selector cannot even SEE the backend or the caller any more, which is what
		// makes "the named seat is exactly what was requested" a property of the signature.
		expect(selectFreshCallSeat.length).toBe(1);
	});

	it("[QK:CODEX-SEAT-FOLLOWS-CALLER-NOT-BACKEND] the anchor branch is gated on WHO IS CALLING, never on what is being opened", () => {
		// The distinction is the whole asymmetry #95 lane B removes, and it is invisible in a
		// single-backend test: a Codex citizen opening a PI sibling must still get its own pane,
		// and a pi citizen opening a CODEX sibling must not try to anchor with no thread id at
		// all. The branch is unreachable without a real tmux server, so the gate is structural;
		// its behavioural oracle is the caller-seat composition cell in `check-mux-launch-tmux`,
		// which drives the real composition with backend `pi` and a Codex caller.
		expect(MODULE_SRC).toContain("params.callerNativeSessionId !== undefined) {");
		// Scoped to the SEAT REGION rather than the whole module, and that scope is the claim: a
		// backend gate is not forbidden here in general — the launch-directory axis is legitimately
		// codex-only, because only codex's argv carries a directory the vendor consents to. What
		// must never come back is a gate INSIDE the seat decision, where it would re-introduce the
		// asymmetry #95 lane B removed.
		const seatRegion = MODULE_SRC.slice(
			MODULE_SRC.indexOf("let anchoredSeat = false;"),
			MODULE_SRC.indexOf("const composition: FreshCallComposition"),
		);
		expect(seatRegion).not.toBe("");
		expect(seatRegion).not.toContain('params.backend === "codex"');
	});

	it("[QK:CODEX-SEAT-PRECEDENCE-ANCHOR-OVER-EXPLICIT] rule 1 beats rule 2 — an explicit seat is never overridden by a resolvable anchor, and the composition re-reads it rather than inferring it", () => {
		expect(selectFreshCallSeat({ tmuxSession: "org" })).toEqual({
			tmuxSession: "org",
			source: "requested",
		});
		// The anchor branch is unreachable without a real tmux server, so the guard itself is a
		// structural assert. Its behavioural oracle is the "an explicit seat still wins over a
		// resolvable anchor" cell in `check-mux-launch-tmux`, which drives the real composition
		// against a real second session. `params.placement` is re-read there ON PURPOSE: deriving
		// it from `seat === undefined` would make "an explicit seat always wins" an invariant a
		// later edit could lose by accident.
		expect(MODULE_SRC).toContain("} else if (params.placement === undefined &&");
		expect(MODULE_SRC).toContain("const anchor = resolveCodexCallerSeat(params.callerNativeSessionId,");
	});

	it("[QK:CODEX-SEAT-COMPOSITION-REJECT-IS-REAL] an anchor refusal is returned VERBATIM and stops the call — it never becomes another reason and never falls through to a session", () => {
		// The leaf's two reasons are the ones the caller sees; renaming or swallowing either
		// would send the operator to the wrong repair for a window that was never opened.
		expect(MODULE_SRC).toContain("if (!anchor.ok) return { ok: false, reason: anchor.reason };");
		// ...and the branch that follows it is the ONLY place the anchor's session is adopted.
		expect(MODULE_SRC).toContain("targetSessionId = anchor.seat.sessionId;");
	});

	it("[QK:CODEX-SEAT-TITLE-BECOMES-DELIVERY-TARGET] the first-turn framing carries the caller's GARDEN id and never the thread id a pane title matched — a forgeable title may not decide who a sibling calls back to", () => {
		// Hard Rule 16, held at the one seam where the two values sit side by side. The thread id
		// reaches placement and stops there; the address the sibling is told to answer is the
		// record-backed garden id the SURFACE supplied.
		// The id reaches the framing through the SHARED input contract (#116 S2-a), so the seam
		// spells it as the normalized value rather than `params.` — the fact being held is which
		// of the two values travels, not where it was destructured.
		expect(MODULE_SRC).toContain("\t\t\tcallerGardenId,\n\t\t\tnonce,");
		expect(MODULE_SRC).not.toContain("params.callerNativeSessionId ?? callerGardenId");
		expect(MODULE_SRC).not.toContain("params.callerNativeSessionId ?? params.callerGardenId");
		// The prompt builder itself takes only the garden id — there is no thread parameter to
		// pass one through, which is what makes the seam above the only place to get it wrong.
		const prompt = buildFreshCallPrompt({
			backend: "codex",
			model: "m",
			task: TASK,
			callerGardenId: GID,
			nonce: NONCE,
		});
		expect(prompt).toContain(GID);
		expect(prompt).not.toContain("01a0a7f9");
	});

	it("[QK:CODEX-SEAT-RECEIPT-INVENTS-A-NAME] an anchored seat reports its SOURCE and no session NAME — the caller's pane was observed, never requested by name", () => {
		const anchored: FreshCallReceipt = {
			serverPid: "1",
			sessionId: "$2",
			windowId: "@9",
			windowIndex: "3",
			paneId: "%9",
			panePid: "3",
			backend: "pi",
			model: PI_MODEL,
			tmuxSessionSource: "codex-title-anchor",
			runtimePath: "/usr/bin/pi",
			nonce: NONCE,
		};
		expect(anchored.tmuxSession).toBeUndefined();
		const text = renderFreshCall({ ok: true, receipt: anchored }).text;
		expect(text).toMatch(/seat:\s+\$2 \(the Codex caller's own pane/);
		expect(text).toContain("an OBSERVED session, not a requested name");
		// Production assembly half: the anchored branch emits the source ALONE, and the named
		// branch keeps emitting both. A receipt that invented a name here would report a seat
		// the caller never asked for.
		expect(MODULE_SRC).toContain('? { tmuxSessionSource: "codex-title-anchor" as const }');
		expect(MODULE_SRC).toContain("{ tmuxSession: selectedSeat.tmuxSession, tmuxSessionSource: selectedSeat.source }");
	});

	it("both anchor refusals are real rejections with their own repair text, and neither falls back to another session", () => {
		for (const reason of ["codex-caller-seat-unresolved", "codex-caller-seat-ambiguous"] as const) {
			const rendered = renderFreshCall({ ok: false, reason });
			expect(rendered.isError).toBe(true);
			expect(rendered.text).toContain(reason);
			expect(rendered.text).toContain("No window was opened.");
			// The hint is the LEAF's, not a second copy — the sentence an operator reads cannot
			// drift from the predicate that produced it.
			expect(rendered.text).toContain(CODEX_CALLER_SEAT_HINT[reason]);
		}
		// The caller-side capability refusal is a THIRD, separate reason: a missing terminal
		// title is repaired by an installer, not by closing a duplicate pane.
		const titleMissing = renderFreshCall({ ok: false, reason: "codex-caller-title-missing" });
		expect(titleMissing.isError).toBe(true);
		expect(titleMissing.text).toContain(CODEX_CALLER_PREFLIGHT_HINT["codex-caller-title-missing"]);
		expect(titleMissing.text).toContain("entwurf install-codex-terminal-title");
	});

	it("[QK:FRESHCALL-CODEX-LAUNCH-CWD-NOTES-NEVER-REFUSES] an unanswered launch directory is a DIAGNOSTIC, never a rejection — the vendor's consent screen is self-repairing for the human this rail opens windows for, so the launch proceeds and says what it saw", () => {
		// The claim with teeth: this reason is not in the reject vocabulary at all. A future edit
		// that turns the note back into a refusal has to come through here, where the cost is
		// written down — one answer at a visible window becomes "no window, go run codex
		// yourself, then call again", and it would have to be right about a decision this process
		// cannot fully see (the vendor merges system, managed and cloud layers around the file the
		// leaf reads).
		// The reject vocabulary is a closed union plus an exhaustive hint map, so "not a reject" is
		// readable straight off the module: neither the type nor the map admits this leaf.
		expect(MODULE_SRC).not.toContain("CodexLaunchCwdPreflightRejectReason");
		expect(MODULE_SRC).not.toContain("...CODEX_LAUNCH_CWD_PREFLIGHT_HINT,");
		// The note itself is wired on two facts. FIRST: the directory named is READ BACK off
		// codex's own `-C` token, so it cannot drift from the thread's start directory or become a
		// second resolution of the inherited default (`FRESHCALL-CWD-CALLER-ONLY` keeps that at
		// exactly one site). The three statements are asserted CONTIGUOUSLY, because the index
		// lookup alone is not the claim: a note that kept `indexOf("-C")` and then asked about
		// `cwd` would report the empty string for the launch that requested no directory — exactly
		// the case where the pane inherits this process's directory and `-C` names it — and point
		// the operator at a directory the thread never starts in.
		expect(MODULE_SRC).toContain(
			[
				'const at = backendArgs.indexOf("-C");',
				'const launchCwd = backendArgs[at + 1] ?? "";',
				"const unanswered = codexLaunchCwdFreshPreflight(env, launchCwd);",
			].join("\n\t\t"),
		);
		// SECOND: it goes to stderr and returns nothing — diagnostics are not control flow
		// (Hard Rule 15), and the very next statement still runs the launch.
		expect(MODULE_SRC).toContain("console.error(");
		expect(MODULE_SRC).not.toMatch(/codexLaunchCwdFreshPreflight[\s\S]{0,400}?return \{ ok: false/);
	});

	/** The leaf's injected seam, answering the way tmux 3.6a was MEASURED to (2026-09-07,
	 * private `-S` servers). This is not a fake tmux standing in for a server: the leaf takes
	 * its runner as a parameter precisely so its decision — grammar, exit code, id parse — is
	 * decidable without one. The real-window axis stays with smoke-mux-fresh-call-live. */
	function runner(answers: { status: number; stdout?: string; stderr?: string }) {
		const calls: string[][] = [];
		return {
			calls,
			run: (args: string[]) => {
				calls.push(args);
				return { status: answers.status, stdout: answers.stdout ?? "", stderr: answers.stderr ?? "" };
			},
		};
	}

	it("[QK:TMUXSESSION-LOOKUP-ENGINE] the seat is resolved by `list-windows -t '=NAME' -F '#{session_id}'` and by nothing else — `-t` performs no format expansion, while the `-f` filter engine was measured to match EVERY session when the name contains a '}', and `display-message` answers rc=0 with empty output for a name that does not exist", () => {
		expect(buildTmuxSessionLookupArgs("org")).toEqual(["list-windows", "-t", "=org", "-F", "#{session_id}"]);
		const engine = runner({ status: 0, stdout: `${TARGET_SESSION}\n${TARGET_SESSION}\n` });
		expect(resolveTmuxSessionId("org", engine.run)).toEqual({ ok: true, sessionId: TARGET_SESSION });
		// Exactly one lookup, and nothing that could mutate: no filter, no probe, no second call.
		expect(engine.calls).toHaveLength(1);
		expect(engine.calls[0]).not.toContain("-f");
		expect(engine.calls[0]?.[0]).toBe("list-windows");
		// An rc=0 answer that is not one native session id is an operational anomaly, never an
		// answer about the session — it is raised rather than laundered into a refusal.
		expect(() => resolveTmuxSessionId("org", runner({ status: 0, stdout: "org\n" }).run)).toThrow(
			/not one native session id/,
		);
		expect(() => resolveTmuxSessionId("org", runner({ status: null as unknown as number }).run)).toThrow(
			/killed by a signal/,
		);
	});

	it("[QK:TMUXSESSION-NAME-GRAMMAR] a name outside this rail's grammar is its OWN refusal, never 'missing' — the two are different repairs. Part of the refused set tmux truly cannot resolve ('a#{x}' is stored as 'a'; '.' and ':' are its pane/window separators inside a target; a name '$0' loses to the id '$0'), and part ('a}b', 'a|b', 'a b', 'a;b', '_a') tmux resolves EXACTLY and this rail declines anyway to keep one narrow grammar — so the reason may not claim they could never be found", () => {
		for (const good of ["org", "a", "0", "a-b_c", "Z9"]) expect(classifyTmuxSessionName(good)).toBeNull();
		for (const bad of ["a#{x}", "a.b", "a:b", "a|b", "a b", "a}b", "$0", "=foo", "-x", "_a", "", "a;b"]) {
			expect(classifyTmuxSessionName(bad), bad).toBe("tmux-session-name-invalid");
		}
		// The hint an operator reads must not give a false cause: it names the unresolvable
		// shapes as such and calls the rest a narrowing, never "could never be found".
		const hint = renderFreshCall({ ok: false, reason: "tmux-session-name-invalid" }).text;
		expect(hint).not.toMatch(/could never be found/);
		expect(hint).toContain("shape this rail addresses");
		// The name check is decided WITHOUT tmux and before it: with no tmux context at all the
		// named reason is still the seat's, so an unresolvable name never reaches a lookup.
		expect(
			reasonOf(
				freshCall(
					{ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID, placement: { tmuxSession: "a.b" } },
					{},
				),
			),
		).toBe("tmux-session-name-invalid");
		// The builder re-checks rather than trusting its caller, same as the cwd builder does.
		expect(() => buildTmuxSessionLookupArgs("a.b")).toThrow(/unresolvable session name/);
	});

	it("[QK:FRESHCALL-PLACEMENT-MISSING-REJECTS] an absent seat is `tmux-session-missing` and NOTHING is created — absence is read from the EXIT CODE (tmux prints its refusal on stderr, not an empty success), the resolution happens BEFORE the window mutation, and there is no fallback to the caller's own session", () => {
		const missing = runner({ status: 1, stderr: "can't find session: org" });
		expect(resolveTmuxSessionId("org", missing.run)).toEqual({ ok: false, reason: "tmux-session-missing" });
		expect(missing.calls).toEqual([["list-windows", "-t", "=org", "-F", "#{session_id}"]]);
		// Ordering half: production resolves the seat before it builds or runs the new-window
		// argv, so a refusal cannot leave a window behind. (freshCall cannot succeed without a
		// real tmux — this repo keeps no fake one — so the ordering is a structural contract on
		// the composition body, the same shape as the cwd receipt assembly above. The oracle
		// INDEPENDENT of this source is the real-tmux seat cell in `check-mux-launch-tmux`,
		// which calls the production freshCall against a private server and reads the refusal
		// plus a byte-identical `list-windows -a` from tmux itself.)
		const resolvedAt = MODULE_SRC.indexOf("const resolved = resolveTmuxSessionId(seat,");
		const mutatedAt = MODULE_SRC.indexOf("const run = runTmux(");
		expect(resolvedAt).toBeGreaterThan(0);
		expect(resolvedAt).toBeLessThan(mutatedAt);
		expect(MODULE_SRC).toContain("if (!resolved.ok) return { ok: false, reason: resolved.reason };");
	});

	it("[QK:FRESHCALL-PLACEMENT-TARGET-ARGV] the RESOLVED target id is what reaches `-t`, and `-d` rides with it — the builder takes a session id rather than the caller's placement, so a cross-session launch cannot silently open in the caller's own session, and without `-d` a window opened into another session was measured to steal that session's focus", () => {
		const args = buildFreshCallArgs(TARGET_SESSION, "/bin/sh", ["PROMPT"], undefined, {
			target: GID,
			nonce: NONCE,
		});
		expect(args[args.indexOf("-t") + 1]).toBe(`${TARGET_SESSION}:{end}`);
		expect(args).not.toContain(`${CALLER_SESSION}:{end}`);
		expect(args[1]).toBe("-d");
		// A name never reaches the argv: only a native id is addressable.
		expect(() => buildFreshCallArgs("org", "/bin/sh", ["PROMPT"], undefined, { target: GID, nonce: NONCE })).toThrow();
	});

	it("[QK:FRESHCALL-PLACEMENT-BACKEND-PARITY] the seat is not a pi capability — every backend in the fixed set gets the SAME grammar refusal, decided before the runtime is resolved and before the copilot/omp capability preflights, and the SAME `-t` target in argv, because the target session and the backend dialect are separate parameters rather than one branch. The cwd axis (#73) already carries this parity; the seat axis landed with every behavioural assertion in this repo written against `pi` alone, which is exactly the shape in which a later backend branch would go unnoticed", () => {
		// Behavioural half: no tmux, no runtime on PATH, no capability units — the grammar check is
		// step one, so the reason must be the seat's for ALL four, not just the one that was tested.
		for (const backend of FRESH_CALL_BACKENDS) {
			expect(
				reasonOf(
					freshCall(
						{ backend, model: PI_MODEL, task: TASK, callerGardenId: GID, placement: { tmuxSession: "a.b" } },
						{},
					),
				),
				backend,
			).toBe("tmux-session-name-invalid");
		}
		// Argv half: the backend only ever becomes the tail after `--`; the resolved target reaches
		// `-t` identically, so no dialect can silently redirect a seated launch to another window.
		for (const backend of FRESH_CALL_BACKENDS) {
			const args = buildFreshCallArgs(
				TARGET_SESSION,
				"/bin/sh",
				buildBackendArgs(backend, { prompt: "PROMPT", bootstrapPayload: "PAYLOAD" }, PI_MODEL),
				undefined,
				{ target: GID, nonce: NONCE },
			);
			expect(args[args.indexOf("-t") + 1], backend).toBe(`${TARGET_SESSION}:{end}`);
			expect(args.indexOf("-t"), backend).toBeLessThan(args.indexOf("--"));
			expect(args, backend).not.toContain(`${CALLER_SESSION}:{end}`);
		}
	});

	it("[QK:FRESHCALL-PLACEMENT-RECEIPT-TARGET] the receipt reports the OBSERVED target session and echoes the REQUESTED name — production assembles `sessionId` from the resolved target rather than copying the caller's, and there is no observed-cwd and no created-session field, because nothing here observes a pane path or creates a session", () => {
		// Production assembly half, structural for the same reason as the cwd receipt above. Its
		// behavioural oracle lives outside this file: `check-mux-launch-tmux`'s seat cell reads
		// `receipt.sessionId === seatId !== callerId` against a real second session.
		expect(MODULE_SRC).toContain("sessionId: targetSessionId,");
		expect(MODULE_SRC).toContain("tmuxSession: selectedSeat.tmuxSession, tmuxSessionSource: selectedSeat.source");
		// No created-session field, because nothing here creates one; the no-observed-cwd half is
		// the module's standing rule, held by FRESHCALL-CWD-RECEIPT-REQUESTED above.
		expect(MODULE_SRC).not.toContain("sessionCreated");
		const receipt: FreshCallReceipt = {
			serverPid: "1",
			sessionId: TARGET_SESSION,
			windowId: "@9",
			windowIndex: "3",
			paneId: "%9",
			panePid: "3",
			backend: "pi",
			model: PI_MODEL,
			runtimePath: "/usr/bin/pi",
			nonce: NONCE,
		};
		const without = renderFreshCall({ ok: true, receipt });
		expect(without.text).not.toMatch(/seat:/);
		const seated = renderFreshCall({
			ok: true,
			receipt: { ...receipt, tmuxSession: "org", tmuxSessionSource: "requested" },
		});
		expect(seated.text).toContain(`seat:     org (requested tmux session, resolved to ${TARGET_SESSION})`);
		expect(seated.text).toContain(`in session ${TARGET_SESSION}`);
		const home = renderFreshCall({
			ok: true,
			receipt: { ...receipt, backend: "codex", tmuxSession: "codex", tmuxSessionSource: "requested" },
		});
		expect(home.text).toContain(`seat:     codex (requested tmux session, resolved to ${TARGET_SESSION})`);
	});

	it("an omitted non-Codex seat keeps the pre-#105 behaviour and stays orthogonal to the cwd — neither input is inferred from the other", () => {
		// No placement for Pi: the composition never asks tmux about a session name at all, so with a
		// hermetic runtime on PATH the refusal is still the placement leaf's own.
		const bare = withPiRuntime((env) =>
			freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID }, env),
		);
		expect(reasonOf(bare)).toBe("no-tmux-context");
		// The two axes are separate parameters and separate classifications: an unusable cwd is
		// still the cwd's reason even when a perfectly good seat is named beside it.
		expect(
			reasonOf(
				freshCall(
					{
						backend: "pi",
						model: PI_MODEL,
						task: TASK,
						callerGardenId: GID,
						cwd: "relative/path",
						placement: { tmuxSession: "org" },
					},
					{},
				),
			),
		).toBe("cwd-not-absolute");
		// And the seat never becomes a cwd source: the module reads no session path format token.
		expect(MODULE_SRC).not.toContain("#{session_path}");
	});
});

describe("the two receipts stay apart", () => {
	it("[QK:FRESHCALL-RECEIPT-WITHOUT-CORRELATION] freshCall answers SYNCHRONOUSLY and its receipt type carries no callback/garden-id/delivered field — the correlation receipt arrives later on the caller's own inbound surface", () => {
		const returned = withPiRuntime((env) =>
			freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID }, env),
		);
		expect(returned).not.toBeInstanceOf(Promise);
		expect(MODULE_SRC).toMatch(/export interface FreshCallReceipt extends WindowHandle \{[^}]*\}/);
		expect(MODULE_SRC).not.toMatch(
			/export interface FreshCallReceipt extends WindowHandle \{[^}]*(callback|gardenId|delivered|siblingId)/,
		);
	});

	const rendered = renderFreshCall({
		ok: true,
		receipt: {
			serverPid: "1",
			sessionId: "$1",
			windowId: "@1",
			windowIndex: "2",
			paneId: "%1",
			panePid: "3",
			backend: "pi",
			model: PI_MODEL,
			runtimePath: "/usr/bin/pi",
			nonce: NONCE,
		},
	});

	it("the success text DENIES delivery in words, so a caller cannot read 'launched' as 'delivered'", () => {
		expect(rendered.isError).toBe(false);
		expect(rendered.text).toMatch(/does NOT mean/);
		expect(rendered.text).toMatch(/LAUNCH receipt/);
	});

	it("the text says nothing is polling and points at the visible window instead", () => {
		expect(rendered.text).toMatch(/Nothing is polling/);
		expect(rendered.text).toMatch(/window is visible/);
	});

	it("no watcher: the module schedules nothing after the mutation — no timer, no loop, nothing awaited", () => {
		// Word-matching would fail on the receipt's own prose ("Nothing is polling for
		// it"), which is the opposite of the defect. Look for the scheduling APIs a
		// watcher would actually need.
		const code = MODULE_SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
		expect(code).not.toMatch(/setTimeout|setInterval|setImmediate|while\s*\(|for\s*\(;;|await\s/);
	});
});

describe("module boundaries (structural contracts, source-text by design)", () => {
	it("the composition itself never reads env or a store for the caller id — it is given one or it refuses", () => {
		expect(MODULE_SRC).not.toMatch(/process\.env\.PI_SESSION_ID|readMetaIdentity|resolveTrustedMetaSender/);
	});

	it("the placement leaf still takes no prompt/command/backend — fresh-call builds its own argv on top of it", () => {
		const leaf = read("pi-extensions/lib/mux-placement.ts");
		expect(leaf.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")).not.toMatch(
			/prompt|task|backend/i,
		);
	});

	it("fresh-call does not import entwurf delivery — it only names the callback tool in prose the sibling reads", () => {
		expect(MODULE_SRC).not.toMatch(/from "\.\/entwurf-/);
	});

	it("[QK:FRESHCALL-CWD-CALLER-ONLY] the caller is the ONLY cwd AUTHORITY — the module imports no store, peers surface or resume record to find a directory, keeps no fallback `-c`, and classifies through the shared classify-tmux-cwd leaf. `process.cwd()` occurs exactly once, as codex's `-C` default, where it DESCRIBES the directory tmux will give a `-c`-less pane instead of choosing one", () => {
		expect(MODULE_SRC).not.toMatch(/meta-session|entwurf-peers|mux-resume-call|readAddressableMetaIdentity/);
		expect(MODULE_SRC).toMatch(/from "\.\/classify-tmux-cwd\.ts"/);
		// The one permitted occurrence, pinned by COUNT and by POSITION. It is the parameter
		// default of the backend-argv builder — above the selection, so it is not a value
		// `freshCall` can select, classify, carry to tmux or assemble into a receipt. A pane
		// opened with no `-c` lands in this process's directory whatever anyone says, so naming
		// it to codex changes no destination; omitting it hands the THREAD to the app-server's
		// directory instead, which is the #95 lane C defect.
		expect(MODULE_SRC.match(/process\.cwd\(\)/g) ?? []).toHaveLength(1);
		expect(MODULE_SRC).toContain("launchCwd: string = process.cwd(),");
		expect(MODULE_SRC.indexOf("process.cwd()")).toBeLessThan(MODULE_SRC.indexOf("const chosenCwd:"));
		// THE OTHER HALF OF THE SAME CLAIM, across the seam #116 S2-a created. The codex argv
		// branch lives in the rail-neutral leaf now, so the authority is only held if that
		// branch takes the directory the RAIL hands it and the leaf names no directory of its
		// own — a `process.cwd()` there would re-resolve the inherited default a second time,
		// behind the rail, and a cross-repo or caller-record cwd would place the pane while the
		// thread opened somewhere else.
		const COMPOSITION_SRC = read("pi-extensions/lib/fresh-call-composition.ts");
		expect(COMPOSITION_SRC).toContain('"-C",\n\t\t\t\tresolveCodexLaunchCwd(),');
		expect(COMPOSITION_SRC).not.toMatch(/process\.cwd\(\)/);
	});
});

describe("pi-durable capability preflight, decided before any window exists (step 9 clauses 2, 3 and 5)", () => {
	/**
	 * Same argument as the omp cells: an executable `entwurf` on PATH, a sandbox HOME and XDG data
	 * home, and NO tmux. A pi-durable reason rather than `no-tmux-context` proves the decision
	 * happened before placement. The carrier is this package's own (#130), so its verdict depends on
	 * the development install, not on anything a cell can place in the environment; the cells use the
	 * preflight reasons that are decided before it (the model, the framed first-input cap) — the
	 * carrier's own refusals are the runtime leaf's and the preflight leaf's tests.
	 */
	function withEntwurfHost<T>(run: (fx: { env: NodeJS.ProcessEnv }) => T): T {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-fresh-pi-durable-"));
		try {
			const bin = path.join(root, "bin");
			fs.mkdirSync(bin, { recursive: true });
			fs.writeFileSync(path.join(bin, "entwurf"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
			const home = path.join(root, "home");
			const xdg = path.join(root, "xdg-data");
			return run({ env: { HOME: home, XDG_DATA_HOME: xdg, PATH: bin } });
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	}
	const call = (env: NodeJS.ProcessEnv, model = "loopback/scripted", task = TASK): FreshCallResult =>
		freshCall({ backend: "pi-durable", model, task, callerGardenId: GID }, env);

	it("[QK:FRESHCALL-PI-DURABLE-PREFLIGHT-PREMUTATION] the pi-durable preflight is answered BEFORE placement — with no tmux at all a task at the generic cap, whose framed first input exceeds the bootstrap payload cap, is refused by its own name, so no window can exist by the time the caller reads it", () => {
		withEntwurfHost((fx) => {
			// At the generic task cap exactly: accepted as a task, but its callback framing pushes the
			// first input over the bootstrap payload cap — a reason only the pi-durable preflight owns.
			expect(reasonOf(call(fx.env, "loopback/scripted", "x".repeat(16_000)))).toBe("pi-durable-first-input-too-long");
		});
	});

	it("[QK:FRESHCALL-PI-DURABLE-MODEL-QUALIFIED] a model with no provider part is refused before the runtime is even asked about", () => {
		withEntwurfHost((fx) => {
			for (const model of ["scripted", "loopback/"]) {
				expect(reasonOf(call(fx.env, model)), model).toBe("pi-durable-model-not-provider-qualified");
			}
		});
	});

	it("a host with no `entwurf` on PATH hears runtime-unresolved first, and a pi launch never hears a pi-durable reason", () => {
		withEntwurfHost((fx) => {
			expect(reasonOf(call({ ...fx.env, PATH: "/nonexistent-path-for-this-cell" }))).toBe("runtime-unresolved");
		});
		const outside = withPiRuntime((env) =>
			freshCall({ backend: "pi", model: PI_MODEL, task: TASK, callerGardenId: GID }, env),
		);
		expect(reasonOf(outside)).toBe("no-tmux-context");
	});
});
