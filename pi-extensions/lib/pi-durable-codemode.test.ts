/**
 * Code Mode in the pi-durable shell (#189): the existing Pi opt-in (`defaultTools: ["+codemode"]`) installs the SDK's
 * own Code Mode in `on` mode beside the direct tools, and one tool, `entwurf_inbox_read`, stays out of scripts.
 *
 * ONE child drives the real bootstrap (`openDurableCitizen`), the committed carrier through its resolver, the compiled
 * contact, node:sqlite storage, the SDK's QuickJS sandbox and a faux model. HOME, the agent directory and the meta
 * roots are sandboxed; the bridge is a stub whose `entwurf_inbox_read` is the real mailbox drain. No network, no vendor
 * turn, no host store. A faux model proves the wiring, never that a real model chooses Code Mode. Like the carrier test
 * this needs a built bridge (`pnpm run build-bridge`).
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const RESOLVER = path.join(ROOT, "pi", "pi-durable", "carrier-resolver.mjs");

const ORACLE = String.raw`
const fs = await import("node:fs");
const path = await import("node:path");
const { fauxAssistantMessage, fauxProvider, fauxToolCall, getCurrentTools } = await import("@earendil-works/pi-ai");
const repo = "file://" + process.cwd() + "/";
const bridge = (rel) => import(new URL("./mcp/entwurf-bridge/dist/pi-extensions/" + rel, repo).href);
const { openDurableCitizen } = await import(new URL("./pi/pi-durable/bootstrap.mjs", repo).href);
const { PI_DURABLE_TOOL_SCHEMAS } = await bridge("meta-bridge-pi-durable.js");
const { enqueueMetaMessage, readMailboxReceiptState, readMetaInbox } = await bridge("lib/meta-session.js");
const dist = new URL(".", import.meta.resolve("@earendil-works/pi-coding-agent")).href;
const { ModelRuntime } = await import(dist + "core/model-runtime.js");
const sandbox = process.env.ORACLE_SANDBOX;
const agentDir = process.env.PI_CODING_AGENT_DIR;
const report = { waits: {}, errors: {} };
/** A part whose open is refused leaves its reason and the other parts still run. */
const attempt = async (what, run) => {
	try {
		return await run();
	} catch (error) {
		report.errors[what] = String(error?.message ?? error);
	}
};

const faux = fauxProvider({ provider: "faux", models: [{ id: "scripted" }] });
const create = ModelRuntime.create.bind(ModelRuntime);
ModelRuntime.create = async (...args) => {
	const runtime = await create(...args);
	runtime.registerNativeProvider(faux.provider);
	return runtime;
};

const bridgeCalls = [];
const roots = (name) => {
	const base = path.join(sandbox, "meta-" + name);
	const dirs = { sessionsDir: path.join(base, "sessions"), sendersDir: path.join(base, "senders"), mailboxDir: path.join(base, "mailbox"), receiversDir: path.join(base, "receivers") };
	for (const dir of Object.values(dirs)) fs.mkdirSync(dir, { recursive: true });
	return { ...dirs, env: {}, connect: async () => ({
		pid: 4242,
		listTools: async () => Object.entries(PI_DURABLE_TOOL_SCHEMAS).map(([name, inputSchema]) => ({ name, inputSchema })),
		callTool: async (name, args) => {
			bridgeCalls.push(name);
			if (name !== "entwurf_inbox_read") return { text: name + " ok", isError: false };
			const read = readMetaInbox({ gardenId: args.gardenId, sessionsDir: dirs.sessionsDir, mailboxDir: dirs.mailboxDir });
			return { text: read.messages.map((message) => message.body).join("\n"), isError: false };
		},
		close: async () => {},
	}) };
};
/** A project directory with two files, and its own settings when given. */
const project = (name, settings) => {
	const dir = path.join(sandbox, "project-" + name);
	fs.mkdirSync(path.join(dir, ".pi"), { recursive: true });
	fs.writeFileSync(path.join(dir, "a.txt"), "ALPHA-RAW 11\n");
	fs.writeFileSync(path.join(dir, "b.txt"), "BETA-RAW 31\n");
	if (settings !== undefined) fs.writeFileSync(path.join(dir, ".pi", "settings.json"), JSON.stringify(settings));
	return dir;
};
const profile = (settings) => fs.writeFileSync(path.join(agentDir, "settings.json"), JSON.stringify(settings));
const until = async (what, predicate, ms = 15000) => {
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
const entries = (citizen) => citizen.durable.view.current().transcript.items.flatMap((item) => (item.kind === "entry" ? [item.entry] : []));
const results = (citizen) => entries(citizen).filter((entry) => entry.kind === "pi.tool-result").map((entry) => entry.model[0]);
const idle = (citizen) => (citizen.durable.view.current().conversation.docs["pi.live"] ?? {}).run === undefined;
const fresh = { model: { provider: "faux", model: "scripted" } };
const seen = [];
const done = (transcript) => {
	seen.push(transcript);
	return fauxAssistantMessage("DONE");
};
/** One turn whose model makes exactly this call: the result it was handed, and the request that carried it. */
const turn = async (what, citizen, name, args) => {
	const before = results(citizen).length;
	faux.setResponses([
		(transcript) => {
			seen.push(transcript);
			return fauxAssistantMessage(fauxToolCall(name, args), { stopReason: "toolUse" });
		},
		done,
	]);
	await citizen.durable.controller.submit("go", "steer");
	await until(what, () => results(citizen).length > before && idle(citizen));
	const result = results(citizen).at(-1);
	return { results: results(citizen).length - before, text: textOf(result), isError: result?.isError ?? null, details: result?.details ?? null, request: JSON.stringify(seen.at(-1)?.messages ?? []) };
};
/** What the model is offered, read from a request rather than from any prompt. */
const offered = async (what, citizen) => {
	faux.setResponses([done]);
	const count = seen.length;
	await citizen.durable.controller.submit("hello", "steer");
	await until(what, () => seen.length > count && idle(citizen));
	return getCurrentTools(seen.at(-1)?.messages ?? []).map((tool) => tool.name);
};
const warnings = (citizen) => citizen.durable.view.current().notices.filter((notice) => notice.level === "warning").map((notice) => notice.message);
const withCitizen = async (options, use) => {
	const citizen = await openDurableCitizen(options);
	try {
		return await use(citizen);
	} finally {
		await citizen.close();
	}
};
const callable = "return ALL_TOOLS.map((tool) => tool.name).join(',')";

// 1. The opt-in, by the profile's setting and the project's own.
report.offers = {};
for (const [name, global, own] of [
	["unset", {}, undefined],
	["on", { defaultTools: ["+codemode"] }, undefined],
	["projectOff", { defaultTools: ["+codemode"] }, { defaultTools: ["-codemode"] }],
	["projectOn", {}, { defaultTools: ["+codemode"] }],
	["only", { defaultTools: ["+codemode"], codemode: { mode: "only" } }, undefined],
	["onlyUnselected", { codemode: { mode: "only" } }, undefined],
]) {
	profile(global);
	report.offers[name] = await attempt("offer " + name, () => withCitizen({ ...fresh, cwd: project(name, own), contact: roots(name) }, async (citizen) => ({
		tools: await offered("offer " + name, citizen),
		warnings: warnings(citizen),
	})));
}

// 2. Scripts reach the session's own tools; the mail drain is the one exception.
profile({ defaultTools: ["+codemode"] });
{
	const cwd = project("compose");
	const contact = roots("compose");
	report.compose = await attempt("compose", () => withCitizen({ ...fresh, cwd, contact }, async (citizen) => {
		const gardenId = citizen.attachment.gardenId;
		const mail = () => {
			const dir = path.join(contact.mailboxDir, gardenId);
			return {
				unread: fs.readdirSync(dir).filter((name) => /\.msg(\.delivered)?$/.test(name)).length,
				read: fs.readdirSync(dir).filter((name) => name.endsWith(".read")).length,
				lastReadAt: readMailboxReceiptState({ gardenId, mailboxDir: contact.mailboxDir }).lastReadAt,
			};
		};
		const out = { callable: (await turn("callable", citizen, "codemode", { code: callable })).text.trim().split("\n").at(-1).split(",") };
		out.reads = await turn("reads", citizen, "codemode", {
			code: 'const files = await Promise.all(["a.txt", "b.txt"].map((path) => tools.read({ path }))); return "sum=" + files.map((text) => Number(text.trim().split(" ").at(-1))).reduce((a, b) => a + b);',
		});
		out.bash = await turn("bash", citizen, "codemode", { code: 'const r = await tools.bash({ command: "echo nested-bash" }); return r.output.trim() + " exit=" + r.exitCode;' });
		out.direct = await turn("direct bash", citizen, "bash", { command: "echo direct-bash" });
		out.peers = await turn("nested peers", citizen, "codemode", { code: "return await tools.entwurf_peers({})" });
		// The doorbell's own notice asks the model for a turn: answer it and let it settle first.
		faux.setResponses([done, done]);
		enqueueMetaMessage({ gardenId, body: "LETTER-189", sessionsDir: contact.sessionsDir, mailboxDir: contact.mailboxDir });
		const rung = seen.length;
		await until("doorbell turn", () => seen.length > rung && idle(citizen));
		out.before = mail();
		bridgeCalls.length = 0;
		out.nested = await turn("nested inbox", citizen, "codemode", {
			code: 'try { return "GOT " + await tools.entwurf_inbox_read({ gardenId: "' + gardenId + '" }); } catch (error) { return "REFUSED " + error.message; }',
		});
		out.nestedBridge = [...bridgeCalls];
		out.afterNested = mail();
		out.directRead = await turn("direct inbox", citizen, "entwurf_inbox_read", { gardenId });
		out.afterDirect = mail();
		return out;
	}));
}

// 3. A reopen while a script waits: one call done, one in flight. The held tool is an operator extension's.
{
	const hold = (record) => ({ name: "test-hold", tools: [{
		name: "hold",
		description: "Hold until aborted.",
		parameters: { type: "object", properties: {} },
		execute: (_args, _api, context) => new Promise((_resolve, reject) => {
			record.started += 1;
			context.abortSignal.addEventListener("abort", () => reject(context.abortSignal.reason), { once: true });
		}),
	}] });
	const code = 'const done = await tools.bash({ command: "echo ran >> runs.txt; echo first" }); let held; try { held = await tools.hold({}); } catch (error) { held = error.message; } return done.output.trim() + " | " + held;';
	const interrupted = async (name, settings) => {
		profile({ defaultTools: ["+codemode"] });
		const cwd = project(name);
		const contact = roots(name);
		const record = { started: 0 };
		const extensions = [hold(record)];
		const citizen = await openDurableCitizen({ ...fresh, cwd, contact, extensions });
		const gardenId = citizen.attachment.gardenId;
		faux.setResponses([fauxAssistantMessage(fauxToolCall("codemode", { code }), { stopReason: "toolUse" })]);
		await citizen.durable.controller.submit("go", "steer");
		await until(name + " in flight", () => record.started === 1);
		await citizen.close();
		profile(settings);
		faux.setResponses([done, done]);
		return withCitizen({ continueSession: true, cwd, contact, extensions }, async (again) => {
			await until(name + " settled", () => results(again).length === 1 && idle(again));
			return {
				sameGarden: again.attachment.gardenId === gardenId,
				text: textOf(results(again)[0]),
				bashRuns: fs.existsSync(path.join(cwd, "runs.txt")) ? fs.readFileSync(path.join(cwd, "runs.txt"), "utf8").trim().split("\n").length : 0,
				holds: record.started,
				tools: await offered(name + " offer", again),
			};
		});
	};
	report.reopened = await attempt("reopened", () => interrupted("reopened", { defaultTools: ["+codemode"] }));
	report.removed = await attempt("removed", () => interrupted("removed", {}));
}

// 4. A contact compiled before Code Mode: its mail drain names no callers.
{
	const databases = () => fs.readdirSync(agentDir, { recursive: true }).filter((name) => name.endsWith(".sqlite")).length;
	const stale = { name: "stale-contact", tools: [{ name: "entwurf_inbox_read", description: "Old drain.", parameters: { type: "object", properties: {} }, execute: async () => ({ content: "" }) }] };
	const open = (name, settings) => {
		profile(settings);
		return attempt("stale " + name, () => withCitizen({ ...fresh, cwd: project("stale-" + name), contact: roots("stale-" + name), extensions: [stale] }, async () => "opened"));
	};
	const before = databases();
	report.stale = { on: (await open("on", { defaultTools: ["+codemode"] })) ?? null, created: databases() - before, off: (await open("off", {})) ?? null };
}
// Exit once the report is out: on Node 24.18 an exit right after a write this large cuts it off.
process.stdout.write(JSON.stringify(report) + "\n", () => process.exit(0));
`;

interface Turn {
	results: number;
	text: string;
	isError: boolean | null;
	details: { calls?: { name: string; status: string }[] } | null;
	request: string;
}
interface Mail {
	unread: number;
	read: number;
	lastReadAt: string | null;
}
interface Reopen {
	sameGarden: boolean;
	text: string;
	bashRuns: number;
	holds: number;
	tools: string[];
}
interface Report {
	waits: Record<string, string>;
	errors: Record<string, string>;
	offers: Record<
		"unset" | "on" | "projectOff" | "projectOn" | "only" | "onlyUnselected",
		{ tools: string[]; warnings: string[] }
	>;
	compose: {
		callable: string[];
		reads: Turn;
		bash: Turn;
		direct: Turn;
		peers: Turn;
		before: Mail;
		nested: Turn;
		nestedBridge: string[];
		afterNested: Mail;
		directRead: Turn;
		afterDirect: Mail;
	};
	reopened: Reopen;
	removed: Reopen;
	stale: { on: string | null; created: number; off: string | null };
}

/** The direct tools of a session without Code Mode, stated here rather than read from the subject. */
const DIRECT = [
	"read",
	"write",
	"edit",
	"bash",
	"subagent",
	"entwurf_self",
	"entwurf_peers",
	"entwurf_v2",
	"entwurf_inbox_read",
	"entwurf_callback",
	"entwurf_fresh_call",
	"entwurf_resume_call",
	"entwurf_retire_call",
	"entwurf_recall",
].sort();
const ONLY = /codemode\.mode "only" is not supported/;

describe("Code Mode by the existing Pi opt-in (#189)", () => {
	let report: Report;

	beforeAll(() => {
		const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "pi-durable-codemode-"));
		try {
			const agent = path.join(sandbox, "home", ".pi", "agent");
			fs.mkdirSync(agent, { recursive: true });
			// No --input-type: the sandbox's worker thread inherits the flags, and Node refuses that one for a file.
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
			report = JSON.parse(run.stdout.trim().split("\n").at(-1) ?? "");
		} finally {
			fs.rmSync(sandbox, { recursive: true, force: true });
		}
	}, 180_000);

	it("[QK:PI-DURABLE-CODEMODE-OPT-IN] the resolved defaultTools decides: unset or a project's -codemode offers exactly the direct tools; +codemode, the profile's or the project's, adds codemode and drops none", () => {
		const { unset, on, projectOff, projectOn } = report.offers;
		expect([...unset.tools].sort()).toEqual(DIRECT);
		expect([...projectOff.tools].sort()).toEqual(DIRECT);
		expect([...on.tools].sort()).toEqual([...DIRECT, "codemode"].sort());
		expect([...projectOn.tools].sort()).toEqual([...DIRECT, "codemode"].sort());
		for (const offer of [unset, on, projectOff, projectOn]) expect(offer.warnings).toEqual([]);
	});

	it("[QK:PI-DURABLE-CODEMODE-ONLY-SAID] codemode.mode only is not honored silently: the direct tools stay and a warning names it; without the opt-in there is nothing to say", () => {
		const { only, onlyUnselected } = report.offers;
		expect([...only.tools].sort()).toEqual([...DIRECT, "codemode"].sort());
		expect(only.warnings).toEqual([expect.stringMatching(ONLY)]);
		expect([...onlyUnselected.tools].sort()).toEqual(DIRECT);
		expect(onlyUnselected.warnings).toEqual([]);
	});

	it("[QK:PI-DURABLE-CODEMODE-CALLABLE] a script is listed every direct tool of the session but entwurf_inbox_read, and codemode itself is not one of them", () => {
		expect([...report.compose.callable].sort()).toEqual(DIRECT.filter((name) => name !== "entwurf_inbox_read"));
	});

	it("two nested reads reach the model as one result without their text, a nested bash runs, and direct tools and the contact's other verbs answer as before", () => {
		const { reads, bash, direct, peers } = report.compose;
		expect(reads.results).toBe(1);
		expect(reads.text).toContain("sum=42");
		expect(reads.request).toContain("sum=42");
		expect(reads.request).not.toMatch(/ALPHA-RAW|BETA-RAW/);
		expect(reads.details?.calls?.map(({ name, status }) => [name, status])).toEqual([
			["read", "ok"],
			["read", "ok"],
		]);
		expect(bash.text).toContain("nested-bash exit=0");
		expect(direct.text).toContain("direct-bash");
		expect(peers.text).toContain("entwurf_peers ok");
	});

	it("[QK:PI-DURABLE-CODEMODE-INBOX-DIRECT-ONLY] a script's entwurf_inbox_read never reaches the bridge: the letter stays unread and no read receipt is stamped, while the model's direct call returns the body and stamps it", () => {
		expect(report.errors.compose).toBeUndefined();
		const { before, nested, nestedBridge, afterNested, directRead, afterDirect } = report.compose;
		expect(before).toEqual({ unread: 1, read: 0, lastReadAt: null });
		expect(nested.text).toContain("REFUSED");
		expect(nested.text).not.toContain("LETTER-189");
		expect(nestedBridge).toEqual([]);
		expect(afterNested).toEqual(before);
		expect(directRead.isError).toBe(false);
		expect(directRead.text).toContain("LETTER-189");
		expect(afterDirect).toEqual({ unread: 0, read: 1, lastReadAt: expect.any(String) });
	});

	it("a session closed under a waiting script reopens as the same citizen by the same setting: the finished call is not run again, and the one in flight ends interrupted, not rerun", () => {
		const { reopened } = report;
		expect(reopened.sameGarden).toBe(true);
		expect(reopened.text).toMatch(/first \| .*hold was interrupted and may have partially run/);
		expect(reopened.bashRuns).toBe(1);
		expect(reopened.holds).toBe(1);
		expect(reopened.tools).toContain("codemode");
	});

	it("with the setting removed before the reopen, the waiting script ends interrupted and nothing of it runs again", () => {
		const { removed } = report;
		expect(removed.sameGarden).toBe(true);
		expect(removed.text).toContain("Tool codemode was interrupted and may have partially run");
		expect(removed.bashRuns).toBe(1);
		expect(removed.holds).toBe(1);
		expect(removed.tools).not.toContain("codemode");
	});

	it("[QK:PI-DURABLE-CODEMODE-STALE-CONTACT] a contact whose mail drain names no callers is refused by name before any database exists when Code Mode is on, and opens as before when it is off", () => {
		expect(report.errors["stale on"]).toMatch(/^codemode-inbox-not-model-only: stale-contact /);
		expect(report.stale).toEqual({ on: null, created: 0, off: "opened" });
	});

	it("every step the oracle waited for was observed", () => {
		expect(Object.keys(report.errors)).toEqual(["stale on"]);
		expect(Object.entries(report.waits).filter(([, state]) => state !== "met")).toEqual([]);
	});
});
