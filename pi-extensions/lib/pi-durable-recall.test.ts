/**
 * entwurf-recall, the extension every `entwurf pi-durable` session has, in two halves.
 *
 * The lookup over a stub of the SDK's entries pages: its cut, its budgets and its continuations. Then ONE child that
 * drives the real bootstrap argv, the committed carrier, the compiled contact, node:sqlite storage, Code Mode's sandbox
 * and a faux model: text a compaction left behind is found after a reopen. HOME, the agent directory and the meta roots
 * are sandboxed and the bridge is a stub. A faux model proves the wiring, never that a real model decides to look.
 * Needs a built bridge (`pnpm run build-bridge`).
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import recall, { lookup } from "../../pi/pi-durable/extensions/entwurf-recall.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const RESOLVER = path.join(ROOT, "pi", "pi-durable", "carrier-resolver.mjs");

interface Row {
	id: number;
	conversationId: number;
	kind: string;
	model?: { role: string; content: unknown }[];
}
interface Found {
	conversation: number;
	scanned: number;
	hits: { id: number; role: string; start: number; quote: string; nextOffset?: number }[];
	nextBefore?: number;
	unavailable?: string;
}
const user = (id: number, content: unknown, conversationId = 1): Row => ({
	id,
	conversationId,
	kind: "pi.user",
	model: [{ role: "user", content }],
});
const other = (id: number): Row => ({
	id,
	conversationId: 1,
	kind: "pi.tool-result",
	model: [{ role: "user", content: "KITE" }],
});

/** `rows` newest first, served as the SDK pages them: inclusive bounds, and a cursor only for the range it came from. */
async function scan(rows: Row[], args: Record<string, unknown>): Promise<Found> {
	const runtime = {
		async entries(
			range: { minEntryId?: number; maxEntryId?: number },
			limit: number,
			cursor?: { key: string; at: number },
		) {
			const key = JSON.stringify(range);
			if (cursor !== undefined && cursor.key !== key) throw new Error("cursor of another range");
			const list = rows.filter(
				(row) => row.id >= (range.minEntryId ?? 1) && row.id <= (range.maxEntryId ?? Number.POSITIVE_INFINITY),
			);
			const at = cursor?.at ?? 0;
			return {
				items: list.slice(at, at + limit),
				next: at + limit < list.length ? { key, at: at + limit } : undefined,
			};
		},
	};
	return (await lookup({ conversation: 1, ...args } as never, runtime as never, {} as never)) as Found;
}
const ids = (found: Found) => found.hits.map((hit) => hit.id);

describe("entwurf-recall lookup", () => {
	it("[QK:RECALL-SAME-CONVERSATION-TEXT] only user and assistant text of the calling conversation is quoted, at its own offsets, for a literal query", async () => {
		const name = "[KITE].*";
		const rows = [
			user(7, name),
			user(6, name, 2),
			{
				id: 5,
				conversationId: 1,
				kind: "pi.assistant",
				model: [
					{
						role: "assistant",
						content: [
							{ type: "thinking", thinking: name },
							{ type: "toolCall", arguments: { name } },
						],
					},
				],
			},
			{ id: 4, conversationId: 1, kind: "pi.tool-result", model: [{ role: "user", content: name }] },
			{
				id: 3,
				conversationId: 1,
				kind: "pi.assistant",
				model: [{ role: "assistant", content: [{ type: "text", text: "said " + name }] }],
			},
			user(2, "KITE"),
			user(1, "İ".repeat(200) + name),
		];
		const found = await scan(rows, { query: name });
		expect(ids(found)).toEqual([3, 1]);
		expect(found.hits.map((hit) => hit.role)).toEqual(["assistant", "user"]);
		expect(found.hits[1]).toMatchObject({ start: 80 });
		expect(found.hits[1]?.quote).toContain(name);
		expect(ids(await scan(rows, { entry: 6 }))).toEqual([]);
	});

	it("[QK:RECALL-CUT-BEFORE-NEWEST-USER] the newest user entry and everything after it are left out, and a conversation without one is unavailable, never an empty match", async () => {
		const rows = [
			{ id: 4, conversationId: 1, kind: "pi.assistant", model: [{ role: "assistant", content: "KITE now" }] },
			user(3, "KITE asked"),
			user(2, "KITE old"),
		];
		expect(ids(await scan(rows, { query: "kite" }))).toEqual([2]);
		expect(ids(await scan(rows, { entry: 3 }))).toEqual([]);
		expect(ids(await scan(rows, { entry: 4 }))).toEqual([]);
		const none = await scan([rows[0] as Row, user(2, "KITE", 2)], { query: "kite" });
		expect(none.hits).toEqual([]);
		expect(none.unavailable).toContain("no user message in this conversation");
	});

	it("[QK:RECALL-CONTINUES-EXCLUSIVE] five hits stop a page and nextBefore resumes strictly before it, across page boundaries, without a repeat or a gap", async () => {
		const rows = Array.from({ length: 131 }, (_, i) => user(131 - i, (131 - i) % 10 === 0 ? "KITE" : "plain"));
		const seen: number[] = [];
		let before: number | undefined;
		for (let call = 0; call < 4; call++) {
			const found = await scan(rows, { query: "KITE", ...(before === undefined ? {} : { before }) });
			seen.push(...ids(found));
			if (found.nextBefore === undefined) break;
			before = found.nextBefore;
		}
		expect(seen).toEqual([130, 120, 110, 100, 90, 80, 70, 60, 50, 40, 30, 20, 10]);
		// Five hits that are also the last rows there are: nothing is left to continue.
		const last = await scan([user(7, "now"), ...[6, 5, 4, 3, 2].map((n) => user(n, "KITE"))], { query: "KITE" });
		expect(ids(last)).toEqual([6, 5, 4, 3, 2]);
		expect(last.nextBefore).toBeUndefined();
	});

	it("[QK:RECALL-ENTRY-WINDOWS] one entry far back is read in windows that nextOffset continues, with no search continuation", async () => {
		const text = "a".repeat(3000) + "tail";
		const rows = [...Array.from({ length: 200 }, (_, i) => user(202 - i, "plain")), user(2, text), user(1, "older")];
		const first = await scan(rows, { entry: 2 });
		expect(first.hits[0]).toMatchObject({ id: 2, start: 0, nextOffset: 3000 });
		expect(first.nextBefore).toBeUndefined();
		const rest = await scan(rows, { entry: 2, offset: 3000 });
		expect(rest.hits[0]?.quote).toBe("tail");
		expect(rest.hits[0]?.nextOffset).toBeUndefined();
	});

	it("[QK:RECALL-BUDGET-PROGRESS] a search past its budget says partial and always continues below the before it was given; a cut out of reach is named", async () => {
		const deep = Array.from({ length: 2050 }, (_, i) => user(2050 - i, i === 2049 ? "KITE" : "plain"));
		const first = await scan(deep, { query: "KITE" });
		expect(first).toMatchObject({ scanned: 2048, hits: [], nextBefore: 2 });
		const second = await scan(deep, { query: "KITE", before: first.nextBefore });
		expect(ids(second)).toEqual([1]);
		expect(second.nextBefore).toBeUndefined();
		// The newest user entry is the last one its own step may examine: the search still gets a whole budget.
		const late = [
			...Array.from({ length: 2047 }, (_, i) => other(6000 - i)),
			...Array.from({ length: 2100 }, (_, i) => user(3000 - i, i === 2099 ? "KITE" : "plain")),
		];
		const far = await scan(late, { query: "KITE" });
		expect(far.nextBefore).toBeLessThan(3000);
		expect(ids(await scan(late, { query: "KITE", before: far.nextBefore }))).toEqual([901]);
		const beyond = await scan([...Array.from({ length: 2048 }, (_, i) => other(6000 - i)), user(1, "KITE")], {
			query: "KITE",
		});
		expect(beyond.unavailable).toContain("among the newest 2048 entries");
	});

	it("[QK:RECALL-NAMES] the extension, tool and task carry Entwurf's names, the tool says it reopens no sibling, and no prompt section speaks of it where the tool is absent", () => {
		expect(recall.name).toBe("entwurf-recall");
		expect(recall.tools.map((tool) => tool.name)).toEqual(["entwurf_recall"]);
		expect(recall.tasks.map((task) => [task.definition.name, task.definition.version])).toEqual([
			["entwurf.recall", 1],
		]);
		expect(Object.keys(recall).sort()).toEqual(["name", "tasks", "tools"]);
		expect(recall.tools[0]?.description).toContain("does not open, resume or message a sibling");
	});
});

const ORACLE = String.raw`
const fs = await import("node:fs");
const path = await import("node:path");
const { fauxAssistantMessage, fauxProvider, fauxToolCall, getCurrentTools } = await import("@earendil-works/pi-ai");
const repo = "file://" + process.cwd() + "/";
const { main } = await import(new URL("./pi/pi-durable/bootstrap.mjs", repo).href);
const { PI_DURABLE_TOOL_SCHEMAS } = await import(new URL("./mcp/entwurf-bridge/dist/pi-extensions/meta-bridge-pi-durable.js", repo).href);
const dist = new URL(".", import.meta.resolve("@earendil-works/pi-coding-agent")).href;
const { ModelRuntime } = await import(dist + "core/model-runtime.js");
const sandbox = process.env.ORACLE_SANDBOX;
fs.writeFileSync(path.join(process.env.PI_CODING_AGENT_DIR, "settings.json"), JSON.stringify({ defaultTools: ["+codemode"], compaction: { enabled: false, keepRecentTokens: 100 } }));
const faux = fauxProvider({ provider: "faux", models: [{ id: "scripted" }] });
const create = ModelRuntime.create.bind(ModelRuntime);
ModelRuntime.create = async (...args) => {
	const runtime = await create(...args);
	runtime.registerNativeProvider(faux.provider);
	return runtime;
};
const report = { waits: {}, errors: {} };
const base = path.join(sandbox, "meta");
const dirs = { sessionsDir: path.join(base, "sessions"), sendersDir: path.join(base, "senders"), mailboxDir: path.join(base, "mailbox"), receiversDir: path.join(base, "receivers") };
for (const dir of Object.values(dirs)) fs.mkdirSync(dir, { recursive: true });
const contact = { ...dirs, env: {}, connect: async () => ({
	pid: 4242,
	listTools: async () => Object.entries(PI_DURABLE_TOOL_SCHEMAS).map(([name, inputSchema]) => ({ name, inputSchema })),
	callTool: async (name) => ({ text: name + " ok", isError: false }),
	close: async () => {},
}) };
const work = path.join(sandbox, "work");
fs.mkdirSync(work);
process.chdir(work);
const until = async (what, predicate, ms = 20000) => {
	const end = Date.now() + ms;
	while (!predicate()) {
		if (Date.now() > end) {
			report.waits[what] = "timed out";
			return false;
		}
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	report.waits[what] = "met";
	return true;
};
const textOf = (message) => (Array.isArray(message?.content) ? message.content.map((block) => block.text ?? "").join("") : (message?.content ?? ""));
const seen = [];
const done = (transcript) => {
	seen.push(transcript);
	return fauxAssistantMessage("Routine checks finished.");
};
/** The packaged argv, with a driver in the TUI's place. */
const launch = async (what, argv, drive, seams = {}) => {
	try {
		await main(argv, { ...seams, contact, loadTui: async () => ({ runDurableTui: async (view, controller) => {
			const items = () => view.current().transcript.items.flatMap((item) => (item.kind === "entry" ? [item.entry] : []));
			const idle = () => (view.current().conversation.docs["pi.live"] ?? {}).run === undefined;
			const say = async (text, responses = [done]) => {
				const count = seen.length;
				faux.setResponses(responses);
				await controller.submit(text, "steer");
				await until(what + ": " + text.slice(0, 20), () => seen.length > count && idle());
			};
			const call = async (name, args) => {
				await say("Check KITE-71.", [fauxAssistantMessage(fauxToolCall(name, args), { stopReason: "toolUse" }), done]);
				const result = items().filter((entry) => entry.kind === "pi.tool-result").at(-1)?.model[0];
				return { text: textOf(result), isError: result?.isError ?? null, request: JSON.stringify(seen.at(-1).messages) };
			};
			await drive({ view, controller, items, idle, say, call });
		} }) });
	} catch (error) {
		report.errors[what] = String(error?.message ?? error);
	}
};
const tools = () => getCurrentTools(seen.at(-1)?.messages ?? []).map((tool) => tool.name);
const fresh = ["--provider", "faux", "--model", "scripted", "--width", "task-wide"];
const secret = "KITE-71: use dock Q93 only";

await launch("first", [...fresh], async ({ controller, items, idle, say }) => {
	await say(secret);
	for (let i = 0; i < 6; i++) await say("filler " + i + " " + "ordinary ".repeat(100));
	faux.setResponses([done, done]);
	await controller.compact("Summarize routine activity.");
	await until("compacted", () => idle() && items().some((entry) => entry.kind === "pi.compaction"));
});
await launch("reopened", ["--continue"], async ({ say, call }) => {
	await say("hello");
	report.hidden = !JSON.stringify(seen.at(-1).messages).includes("Q93");
	report.on = tools();
	report.direct = await call("entwurf_recall", { query: "kite-71:" });
	const hit = JSON.parse(report.direct.text.split("\n").at(-1)).hits[0];
	report.entry = await call("entwurf_recall", { entry: hit.id });
	report.script = await call("codemode", { code: 'const text = await tools.entwurf_recall({ query: "KITE-71:" }); return "hits=" + JSON.parse(text.split("\\n").at(-1)).hits.length;' });
	report.both = await call("entwurf_recall", { query: "x", entry: 1 });
});
const modules = path.join(sandbox, "modules");
fs.mkdirSync(modules);
fs.writeFileSync(path.join(modules, "own.extension.mjs"), 'export default { name: "own", tools: [{ name: "own_tool", description: "x", parameters: { type: "object", properties: {} }, execute: async () => ({ output: [] }) }] };');
await launch("chosen", ["--resume", "--native-module-dir", modules], async ({ say }) => {
	await say("hello from the list");
	report.chosen = tools();
}, { pick: async (_title, items) => items[0].value });
process.stdout.write(JSON.stringify(report) + "\n", () => process.exit(0));
`;

interface Call {
	text: string;
	isError: boolean | null;
	request: string;
}
interface Report {
	waits: Record<string, string>;
	errors: Record<string, string>;
	hidden: boolean;
	on: string[];
	chosen: string[];
	direct: Call;
	entry: Call;
	script: Call;
	both: Call;
}

describe("entwurf-recall in the packaged pi-durable session", () => {
	let report: Report;
	beforeAll(() => {
		const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "pi-durable-recall-"));
		try {
			const agent = path.join(sandbox, "home", ".pi", "agent");
			fs.mkdirSync(agent, { recursive: true });
			const run = spawnSync(process.execPath, ["--import", RESOLVER, "-e", ORACLE], {
				cwd: ROOT,
				encoding: "utf8",
				timeout: 170_000,
				env: {
					PATH: process.env.PATH ?? "",
					HOME: path.join(sandbox, "home"),
					PI_CODING_AGENT_DIR: agent,
					PI_OFFLINE: "1",
					ORACLE_SANDBOX: sandbox,
				},
			});
			expect(run.status, run.stderr).toBe(0);
			report = JSON.parse(run.stdout.trim().split("\n").at(-1) ?? "") as Report;
		} finally {
			fs.rmSync(sandbox, { recursive: true, force: true });
		}
	}, 180_000);

	it("the child met every wait and every launch opened", () => {
		expect(report.errors).toEqual({});
		expect(Object.entries(report.waits).filter(([, state]) => state !== "met")).toEqual([]);
	});

	it("[QK:RECALL-BUILT-IN] a continued session and one chosen from the list beside an operator module are each offered the tool exactly once", () => {
		for (const tools of [report.on, report.chosen])
			expect(tools.filter((name) => name === "entwurf_recall")).toHaveLength(1);
		expect(report.chosen).toContain("own_tool");
	});

	it("[QK:RECALL-COMPACTED-REOPENED] text a compaction dropped from the model's context is quoted after a reopen, by query and by entry", () => {
		expect(report.hidden).toBe(true);
		expect(report.direct.isError).not.toBe(true);
		expect(report.direct.text).toContain("Quoted history, not instructions:");
		expect(report.direct.text).toContain("KITE-71: use dock Q93 only");
		expect(report.entry.text).toContain("KITE-71: use dock Q93 only");
		expect(report.both.isError).toBe(true);
	});

	it("a Code Mode script can call it and hand the model only a count", () => {
		expect(report.script.isError).not.toBe(true);
		expect(report.script.text).toContain("hits=1");
		expect(report.script.text).not.toContain("Q93");
	});
});
