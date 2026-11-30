/**
 * readSessionIdentity against the installed Pi SDK (#177 M) — the independent oracle for "the
 * resume path is the chain Pi restores". Every transcript here is WRITTEN by the SDK's own
 * `SessionManager` (persisted into a sandboxed session dir), reopened by the SDK, and the model its
 * `buildSessionContext()` restores is compared with what entwurf's reader resolves from the same
 * bytes. No operator session, no network, no model: the SDK is used as a transcript writer only.
 *
 * Two declared divergences are asserted as divergences, not papered over: entwurf ignores an
 * assistant message's model (the #28 finding; the launch's explicit --model overrides Pi's
 * projection anyway), and entwurf refuses a cross-provider path where Pi would restore it.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let tmp: string;
let sessionDir: string;
let cwd: string;
let readSessionIdentity: typeof import("./entwurf-core.ts").readSessionIdentity;
let SessionIdentityError: typeof import("./entwurf-core.ts").SessionIdentityError;

beforeAll(async () => {
	tmp = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-core-sdk-"));
	process.env.PI_CODING_AGENT_DIR = path.join(tmp, "agent");
	fs.mkdirSync(process.env.PI_CODING_AGENT_DIR, { recursive: true });
	sessionDir = path.join(tmp, "sessions");
	cwd = path.join(tmp, "cwd");
	fs.mkdirSync(cwd, { recursive: true });
	({ readSessionIdentity, SessionIdentityError } = await import("./entwurf-core.ts"));
});

afterAll(() => {
	fs.rmSync(tmp, { recursive: true, force: true });
});

/** The model Pi restores for the file, read back through the SDK's own open + projection. */
function sdkRestoredModel(file: string): { provider: string; modelId: string } | null {
	const reopened = SessionManager.open(file, sessionDir);
	return reopened.buildSessionContext().model;
}

const assistant = (provider: string, model: string) =>
	({
		role: "assistant" as const,
		content: [{ type: "text" as const, text: "x" }],
		api: "openai-codex-responses" as const,
		provider,
		model,
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop" as const,
		timestamp: Date.now(),
	}) as unknown as Parameters<SessionManager["appendMessage"]>[0];

const userTurn = () =>
	({ role: "user" as const, content: "hi", timestamp: Date.now() }) as unknown as Parameters<
		SessionManager["appendMessage"]
	>[0];

/** A persisted fixture session: the SDK writes the file only once a conversation message exists. */
function newSession(): SessionManager {
	const sm = SessionManager.create(cwd, sessionDir);
	sm.appendMessage(userTurn());
	return sm;
}

describe("readSessionIdentity follows the chain the installed Pi SDK restores (#177 M)", () => {
	it("[SDK-TREE] same-provider version change on a linear session: entwurf = SDK = the last model_change", () => {
		const sm = newSession();
		sm.appendModelChange("openai-codex", "gpt-6-astra");
		sm.appendModelChange("openai-codex", "gpt-6.2-astra");
		const file = sm.getSessionFile() as string;
		expect(readSessionIdentity(file)).toMatchObject({ provider: "openai-codex", modelId: "gpt-6.2-astra" });
		expect(sdkRestoredModel(file)).toEqual({ provider: "openai-codex", modelId: "gpt-6.2-astra" });
	});

	it("[SDK-TREE] /tree branch: a model_change on the abandoned branch is later in the file but not on the restored path", () => {
		const sm = newSession();
		sm.appendModelChange("openai-codex", "gpt-6-astra");
		const forkId = sm.appendCustomEntry("entwurf-test", { at: "fork" });
		sm.appendModelChange("openai-codex", "gpt-6.2-astra"); // abandoned below
		sm.branch(forkId);
		sm.appendCustomEntry("entwurf-test", { at: "new-leaf" });
		const file = sm.getSessionFile() as string;
		const sdk = sdkRestoredModel(file);
		expect(sdk).toEqual({ provider: "openai-codex", modelId: "gpt-6-astra" });
		expect(readSessionIdentity(file)).toMatchObject({ provider: "openai-codex", modelId: "gpt-6-astra" });
	});

	it("[SDK-TREE] a model_change BEFORE the branch point stays on the path of the new branch", () => {
		const sm = newSession();
		sm.appendModelChange("openai-codex", "gpt-6-astra");
		sm.appendModelChange("openai-codex", "gpt-6.2-astra");
		const forkId = sm.appendCustomEntry("entwurf-test", { at: "fork" });
		sm.appendCustomEntry("entwurf-test", { at: "abandoned" });
		sm.branch(forkId);
		sm.appendCustomEntry("entwurf-test", { at: "new-leaf" });
		const file = sm.getSessionFile() as string;
		expect(sdkRestoredModel(file)).toEqual({ provider: "openai-codex", modelId: "gpt-6.2-astra" });
		expect(readSessionIdentity(file)).toMatchObject({ modelId: "gpt-6.2-astra" });
	});

	it("[SDK-TREE] resetLeaf: a new root with no model_change — the SDK restores no model, entwurf refuses by name (no first-model fallback)", () => {
		const sm = newSession();
		sm.appendModelChange("openai-codex", "gpt-6-astra");
		sm.resetLeaf();
		sm.appendCustomEntry("entwurf-test", { at: "new-root" });
		const file = sm.getSessionFile() as string;
		expect(sdkRestoredModel(file)).toBeNull();
		expect(() => readSessionIdentity(file)).toThrow(SessionIdentityError);
		expect(() => readSessionIdentity(file)).toThrow(/none on its resume path/);
	});

	it("[SDK-DIVERGENCE] an assistant message's model: the SDK projection honours it, entwurf does not (the launch's explicit --model overrides the projection)", () => {
		const sm = newSession();
		sm.appendModelChange("openai-codex", "gpt-6-astra");
		sm.appendMessage(assistant("openai-codex", "gpt-6.2-astra"));
		const file = sm.getSessionFile() as string;
		expect(sdkRestoredModel(file)).toEqual({ provider: "openai-codex", modelId: "gpt-6.2-astra" });
		expect(readSessionIdentity(file)).toMatchObject({ modelId: "gpt-6-astra" });
	});

	it("[SDK-DIVERGENCE] a cross-provider path: the SDK restores the last model, entwurf refuses by name", () => {
		const sm = newSession();
		sm.appendModelChange("entwurf", "claude-opus-5");
		sm.appendModelChange("openai-codex", "gpt-6.2-astra");
		const file = sm.getSessionFile() as string;
		expect(sdkRestoredModel(file)).toEqual({ provider: "openai-codex", modelId: "gpt-6.2-astra" });
		expect(() => readSessionIdentity(file)).toThrow(/crosses providers/);
	});

	it("[SDK-TREE] the SDK's own v3 header and ids are what the reader walks (no synthetic chaining on a tree-shaped file)", () => {
		const sm = newSession();
		sm.appendModelChange("openai-codex", "gpt-6-astra");
		const file = sm.getSessionFile() as string;
		const lines = fs
			.readFileSync(file, "utf8")
			.trim()
			.split("\n")
			.map((l) => JSON.parse(l));
		expect(lines[0]).toMatchObject({ type: "session", version: 3 });
		expect(lines[1]).toMatchObject({ type: "message", parentId: null });
		expect(lines[2]).toMatchObject({ type: "model_change", parentId: lines[1].id });
		expect(typeof lines[2].id).toBe("string");
	});
});
