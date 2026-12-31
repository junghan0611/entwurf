/**
 * The external editor key in the pi-durable shell (`app.editor.external`, Ctrl+G by default), beside its subject.
 *
 * ONE child loads the committed carrier's screen on a fake terminal, presses the key and lets the SDK's own editor
 * helper start a real process: a script that records the file it was given and does what the step says. The terminal's
 * start and stop are counted, so who owns it is observed. Not measured here: a real terminal, or a real editor's screen.
 * Needs a built bridge (`pnpm run build-bridge`).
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
const root = "file://" + process.cwd() + "/";
const dist = "file://" + fs.realpathSync(process.cwd() + "/node_modules/@earendil-works/pi-coding-agent") + "/dist/";
(await import(dist + "modes/interactive/theme/theme.js")).initTheme();
const { DurableTui, ImageDraft, durableHandlers } = await import(new URL("./pi/pi-durable/carrier/tui.js", root).href);
const { openDurable } = await import(new URL("./pi/pi-durable/carrier/runtime.js", root).href);
const { createPiDurableOwnerFence } = await import(new URL("./mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-owner-fence.js", root).href);
const box = process.env.ORACLE_BOX;
const project = path.join(box, "project");
const opened = await openDurable({ cwd: project, fence: createPiDurableOwnerFence() });
const view = opened.view.current();
await opened.close();
const calls = [];
const controller = {
	submit: async (text, mode) => void calls.push(["submit", mode, text]),
	submitImages: async (text, images) => { calls.push(["submitImages", text, images.length]); return true; },
	pasteTarget: () => ({ conversation: view.conversation.conversation.id, model: "m/v", limits: { maxWidth: 64, maxHeight: 64, maxBytes: 4718592 } }),
	prepareImage: async (bytes, mimeType, target) => ({ target, image: { type: "image", data: Buffer.from(bytes).toString("base64"), mimeType }, notes: [] }),
	notify: (level, message) => void calls.push(["notify", level, message]),
	abort: async () => {},
	cycleThinking: async () => {},
};
const terminal = {
	input: undefined, starts: 0, stops: 0, writes: 0,
	start(onInput) { terminal.input = onInput; terminal.starts++; }, stop() { terminal.stops++; },
	async drainInput() {}, write() { terminal.writes++; },
	get columns() { return 100; }, get rows() { return 30; }, get kittyProtocolActive() { return false; },
	moveBy() {}, hideCursor() {}, showCursor() { terminal.writes++; }, clearLine() {}, clearFromCursor() {}, clearScreen() {},
	setTitle() {}, setProgress() {}, setProgramStatus() {},
};
const draft = new ImageDraft();
let tui;
let command = "";
const paste = {
	draft,
	readImage: async () => ({ bytes: Buffer.from("not a real image"), mimeType: "image/png" }),
	restoreText: (text, origin) => tui.restoreText(text, origin),
	hasUnsent: (origin) => tui.hasUnsent(origin),
	restoreUnsent: () => tui.restoreUnsent(),
};
const external = { command: () => command, failed: (message) => controller.notify("error", message) };
tui = new DurableTui(project, { ...durableHandlers(controller, { selectModel() {}, selectConversation() {}, exit() {} }, paste), externalEditor: external }, terminal, draft);
tui.start();
tui.apply(view);
const editor = tui.ui.getFocusedComponent();
const settle = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (what, predicate) => {
	const end = Date.now() + 10000;
	while (!predicate()) {
		if (Date.now() > end) throw new Error("timed out: " + what);
		await settle(10);
	}
};
let runs = 0;
/** An editor that copies the file it was given, waits for its gate when held, then saves its text (when given) and exits. */
const editorThat = ({ saves, exits = 0, held = false }) => {
	const at = path.join(box, "editor-" + ++runs);
	fs.mkdirSync(at);
	if (saves !== undefined) fs.writeFileSync(path.join(at, "saves"), saves);
	fs.writeFileSync(path.join(at, "ed"), "#!/bin/sh\necho x >> " + at + "/started\ncp \"$1\" " + at + "/given\n" +
		(held ? "until [ -e " + at + "/gate ]; do sleep 0.02; done\n" : "") +
		(saves === undefined ? "" : "cp " + at + "/saves \"$1\"\n") + "echo x > " + at + "/done\nexit " + exits + "\n", { mode: 0o755 });
	command = path.join(at, "ed");
	return { at, started: () => fs.existsSync(path.join(at, "given")), done: () => fs.existsSync(path.join(at, "done")), open: () => fs.writeFileSync(path.join(at, "gate"), ""), given: () => fs.readFileSync(path.join(at, "given"), "utf8"), launches: () => fs.readFileSync(path.join(at, "started"), "utf8").trim().split("\n").length };
};
const press = async (ed) => {
	const starts = terminal.starts;
	terminal.input("\x07");
	await until("editor back", () => ed.done() && terminal.starts > starts);
	await settle();
};
const report = {};

// Saved text comes back, the image stays, and only Enter sends.
terminal.input("\x16");
await until("image attached", () => draft.images.length === 1);
editor.setText("first line");
{
	const ed = editorThat({ saves: "first line\nsecond, from the editor\n" });
	const before = [terminal.starts, terminal.stops];
	calls.length = 0;
	await press(ed);
	report.saved = { given: ed.given(), text: editor.getText(), calls: [...calls], images: draft.images.length, starts: terminal.starts - before[0], stopped: terminal.stops > before[1] };
	terminal.input("\r");
	await settle();
	report.saved.sent = calls.filter((call) => call[0] !== "notify");
}
// A failed run and a command that does not start leave the draft.
for (const [name, make] of [["failed", () => editorThat({ saves: "half", exits: 3 })], ["missing", () => { command = path.join(box, "no-such-editor"); return { done: () => true }; }]]) {
	editor.setText("keep me");
	calls.length = 0;
	await press(make());
	report[name] = { text: editor.getText(), calls: [...calls] };
}
// A large paste is a marker on screen and text in the file.
{
	const large = Array.from({ length: 15 }, (_, index) => "large line " + index).join("\n");
	editor.setText("");
	terminal.input("\x1b[200~" + large + "\x1b[201~");
	const marker = editor.getText();
	const ed = editorThat({});
	await press(ed);
	report.large = { marker: marker !== large, whole: ed.given() === large, text: editor.getText() === large };
}
// While it is open: one editor, the session goes on, and a refused line given back does not land in the draft it holds.
{
	editor.setText("");
	const ed = editorThat({ saves: "written meanwhile", held: true });
	const starts = terminal.starts;
	terminal.input("\x07");
	await until("held editor", ed.started);
	const writes = terminal.writes;
	terminal.input("\x07");
	tui.apply(view);
	const back = tui.restoreText("a refused line", view.conversation.conversation.id);
	await settle(80);
	const during = terminal.starts - starts + terminal.writes - writes;
	ed.open();
	await until("held editor back", () => terminal.starts > starts);
	await settle();
	report.held = { launches: ed.launches(), back, during, text: editor.getText(), unsent: tui.hasUnsent(view.conversation.conversation.id) };
}
// While the shown conversation is switching the key opens nothing and says so.
{
	editor.setText("typed here");
	const ed = editorThat({ saves: "for the wrong conversation" });
	calls.length = 0;
	let done;
	draft.switchTo(() => new Promise((resolve) => { done = resolve; }));
	terminal.input("\x07");
	await settle(150);
	report.switching = { opened: ed.started(), text: editor.getText(), calls: [...calls] };
	done();
	await settle();
	await press(ed);
	report.switching.after = editor.getText();
}
// The screen stopped while it was open: the terminal is not taken back.
{
	const ed = editorThat({ held: true });
	terminal.input("\x07");
	await until("last editor", ed.started);
	const touched = () => terminal.starts + terminal.stops + terminal.writes;
	const before = touched();
	tui.stop();
	ed.open();
	await until("last editor done", ed.done);
	await settle(100);
	report.stopped = touched() - before;
}
process.stdout.write("\n" + JSON.stringify(report) + "\n", () => process.exit(0));
`;

type Call = string[];
interface Report {
	saved: { given: string; text: string; calls: Call[]; images: number; starts: number; stopped: boolean; sent: Call[] };
	failed: { text: string; calls: Call[] };
	missing: { text: string; calls: Call[] };
	large: { marker: boolean; whole: boolean; text: boolean };
	held: { launches: number; back: string; during: number; text: string; unsent: boolean };
	switching: { opened: boolean; text: string; calls: Call[]; after: string };
	stopped: number;
}

describe("the external editor key in the pi-durable shell", () => {
	let report: Report;
	beforeAll(() => {
		const box = fs.mkdtempSync(path.join(os.tmpdir(), "pi-durable-external-editor-"));
		try {
			for (const dir of ["project", "home/.pi/agent"]) fs.mkdirSync(path.join(box, dir), { recursive: true });
			const file = path.join(box, "oracle.mjs");
			fs.writeFileSync(file, ORACLE);
			const run = spawnSync(process.execPath, ["--import", RESOLVER, file], {
				cwd: ROOT,
				encoding: "utf8",
				timeout: 60_000,
				env: {
					PATH: process.env.PATH ?? "",
					HOME: path.join(box, "home"),
					PI_CODING_AGENT_DIR: path.join(box, "home", ".pi", "agent"),
					PI_OFFLINE: "1",
					ORACLE_BOX: box,
				},
			});
			expect(run.status, run.stderr).toBe(0);
			report = JSON.parse(run.stdout.trim().split("\n").at(-1) ?? "") as Report;
		} finally {
			fs.rmSync(box, { recursive: true, force: true });
		}
	}, 90_000);

	it("[QK:PI-DURABLE-EDITOR-ROUND-TRIP] the key opens the draft in the configured editor, what it saved comes back into the draft with the image still attached, and nothing is sent until Enter sends it once", () => {
		const { saved } = report;
		expect(saved.given).toBe("first line");
		expect(saved.text).toBe("first line\nsecond, from the editor");
		expect([saved.calls, saved.images]).toEqual([[], 1]);
		expect([saved.stopped, saved.starts]).toEqual([true, 1]);
		expect(saved.sent).toEqual([["submitImages", "first line\nsecond, from the editor", 1]]);
	});

	it("[QK:PI-DURABLE-EDITOR-FAILURE-KEEPS-DRAFT] an editor that exits with an error or does not start leaves the draft and is said, and the screen is back", () => {
		for (const [run, said] of [
			[report.failed, /exited with code 3/],
			[report.missing, /Failed to launch external editor/],
		] as const) {
			expect(run.text).toBe("keep me");
			expect(run.calls).toEqual([["notify", "error", expect.stringMatching(said)]]);
		}
	});

	it("[QK:PI-DURABLE-EDITOR-EXPANDS-PASTE] a large paste shown as a marker reaches the editor as its text", () => {
		expect(report.large).toEqual({ marker: true, whole: true, text: true });
	});

	it("[QK:PI-DURABLE-EDITOR-HOLDS-DRAFT] while it is open the terminal stays the editor's, a second key starts none, and a refused line given back waits as unsent instead of being overwritten", () => {
		expect(report.held).toEqual({ launches: 1, back: "kept", during: 0, text: "written meanwhile", unsent: true });
	});

	it("[QK:PI-DURABLE-EDITOR-NOT-WHILE-SWITCHING] while the shown conversation is switching the key opens nothing, says so and leaves the draft; once it has switched the key works", () => {
		expect(report.switching).toEqual({
			opened: false,
			text: "typed here",
			calls: [["notify", "error", expect.stringMatching(/conversation is switching/)]],
			after: "for the wrong conversation",
		});
	});

	it("[QK:PI-DURABLE-EDITOR-STOPPED-SCREEN] a screen stopped while the editor is open leaves the terminal alone: no second stop, no write, no start", () => {
		expect(report.stopped).toBe(0);
	});
});
