/**
 * pi-durable image paste — the carrier's screen and its runtime adapter, on the Pi SDK 1.8 set.
 *
 * Two children, each a FILE run as the carrier runs (`node --import <resolver> <file>`, so the SDK's image worker
 * inherits a launch-shaped `execArgv`), with a sandboxed HOME and agent directory, synthetic PNGs made in the child
 * (no clipboard, no screenshot, no host image), and nothing beyond loopback:
 *
 *   screen   the carrier's REAL `DurableTui`, its real `CustomEditor` and the real `durableHandlers`, driven by key
 *            bytes written into a private fake Terminal (Ctrl+V, Enter, Alt+Enter, bracketed paste), over a FAKE
 *            controller and a FAKE clipboard reader whose reads and admissions the oracle holds open and releases.
 *            It proves which keys reach which handler, what the draft keeps, drops and holds, and what the editor
 *            gives back; not the adapter or the wire.
 *   wire     the carrier runtime (`openDurable`) with models whose provider is an HTTP server on 127.0.0.1, declared
 *            through the sandbox's models.json: `pasteTarget` fixes the target, `prepareImage` rechecks it in the
 *            command queue and fits through the SDK's own `fitImage` and pi-images (in its worker, behind a gate the
 *            oracle can hold), `submitImages` rechecks it and admits one input, and the request the provider receives
 *            carries the fitted bytes and type. Its oracle is the request body as the server parsed it.
 *
 * Not measured here: a real clipboard (wl-paste, xclip, the native clipboard) and its own memory, a real terminal
 * emulator's key encoding, a GUI, and a vendor model.
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DURABLE = path.join(ROOT, "pi", "pi-durable");

/** A synthetic RGB PNG of `width` x `height`, and the dimensions an IHDR states; shared by both children. */
const PNG = `
const { deflateSync, crc32 } = await import("node:zlib");
const png = (width, height) => {
	const chunk = (type, data) => {
		const length = Buffer.alloc(4);
		length.writeUInt32BE(data.length);
		const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
		const crc = Buffer.alloc(4);
		crc.writeUInt32BE(crc32(body));
		return Buffer.concat([length, body, crc]);
	};
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header[8] = 8;
	header[9] = 2;
	const row = Buffer.alloc(1 + width * 3);
	for (let x = 0; x < width; x++) {
		row[1 + x * 3] = (x * 7) & 255;
		row[2 + x * 3] = (x * 13) & 255;
		row[3 + x * 3] = 128;
	}
	const raw = Buffer.concat(Array.from({ length: height }, () => row));
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(raw)),
		chunk("IEND", Buffer.alloc(0)),
	]);
};
const dims = (bytes) => ({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) });
`;

const SCREEN_ORACLE = String.raw`
${PNG}
const carrier = new URL("./pi/pi-durable/carrier/", "file://" + process.cwd() + "/").href;
// The package's real path, as the carrier resolver loads it: one module instance of the theme for both.
const dist = "file://" + (await import("node:fs")).realpathSync(process.cwd() + "/node_modules/@earendil-works/pi-coding-agent") + "/dist/";
(await import(dist + "modes/interactive/theme/theme.js")).initTheme();
const { DurableTui, ImageDraft, PASTE_LIMITS, durableHandlers, userText } = await import(carrier + "tui.js");
const { openDurable } = await import(carrier + "runtime.js");
const { createPiDurableOwnerFence } = await import(new URL("./mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-owner-fence.js", "file://" + process.cwd() + "/").href);
const project = process.env.ORACLE_PROJECT;
// A real view for the screen to draw: a session opened and closed at once, with no model.
const opened = await openDurable({ cwd: project, fence: createPiDurableOwnerFence() });
const baseView = opened.view.current();
await opened.close();
const ROOT_ID = baseView.conversation.conversation.id;
const OTHER_ID = ROOT_ID + 1;
const viewOf = (id) => ({ ...baseView, conversation: { ...baseView.conversation, conversation: { ...baseView.conversation.conversation, id } } });

const deferred = () => {
	let resolve;
	const promise = new Promise((done) => (resolve = done));
	return { promise, resolve };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 15));
const calls = [];
let shown = ROOT_ID;
let model = "loopback/vision";
const limits = { maxWidth: 64, maxHeight: 64, maxBytes: 4718592 };
let admission;
let fitGate;
const controller = {
	submit: async (text, mode) => void calls.push(["submit", mode, text]),
	toggleTasks: async () => void calls.push(["tasks"]),
	compact: async (instructions) => void calls.push(["compact", instructions ?? ""]),
	abort: async () => {},
	cycleThinking: async () => {},
	pasteTarget: () => {
		if (model === undefined) throw new Error("No model selected");
		return { conversation: shown, model, limits };
	},
	prepareImage: async (bytes, mimeType, target) => {
		calls.push(["prepare", mimeType, bytes.byteLength, target.conversation, target.model]);
		if (fitGate !== undefined) await fitGate.promise;
		return { target, image: { type: "image", data: Buffer.from(bytes).toString("base64"), mimeType }, notes: [] };
	},
	submitImages: (text, images, mode) => {
		calls.push(["submitImages", mode, text, images.length]);
		return admission === undefined ? Promise.resolve(true) : admission();
	},
	notify: (level, message) => void calls.push(["notify", level, message]),
};
const local = { selectModel: () => calls.push(["model"]), selectConversation: () => calls.push(["agents"]), exit() {} };
let clipboard = null;
let gate;
let readError;
const readImage = async () => {
	calls.push(["read"]);
	if (gate !== undefined) await gate.promise;
	if (readError !== undefined) throw readError;
	return clipboard;
};
const fakeTerminal = () => {
	const terminal = {
		input: undefined,
		writes: 0,
		start(onInput) { terminal.input = onInput; },
		stop() {}, async drainInput() {}, write() { terminal.writes++; },
		get columns() { return 100; }, get rows() { return 30; }, get kittyProtocolActive() { return false; },
		moveBy() {}, hideCursor() {}, showCursor() {}, clearLine() {}, clearFromCursor() {}, clearScreen() {},
		setTitle() {}, setProgress() {}, setProgramStatus() {},
	};
	return terminal;
};
const draft = new ImageDraft();
const terminal = fakeTerminal();
let tui;
const handlers = durableHandlers(controller, local, {
	draft,
	readImage,
	restoreText: (text, origin) => tui.restoreText(text, origin),
	hasUnsent: (origin) => tui.hasUnsent(origin),
	restoreUnsent: () => tui.restoreUnsent(),
});
tui = new DurableTui(project, handlers, terminal, draft);
tui.start();
tui.apply(viewOf(ROOT_ID));
const editor = () => tui.ui.getFocusedComponent();
const KEY = { paste: "\x16", enter: "\r", followUp: "\x1b\r" };
const key = (data) => terminal.input(data);
const type = (text) => {
	for (const character of text) key(character);
};
const line = (text, data = KEY.enter) => {
	type(text);
	key(data);
};

const steps = {};
const step = async (name, act) => {
	calls.length = 0;
	await act();
	await settle();
	steps[name] = {
		calls: [...calls],
		waiting: draft.images.length,
		editor: editor().getText(),
		line: draft.describe() ?? null,
		unsent: { root: tui.hasUnsent(ROOT_ID), other: tui.hasUnsent(OTHER_ID) },
	};
};
const image = png(4, 3);
const large = Array.from({ length: 15 }, (_, index) => "large line " + index).join("\n");
let admitted;
const holdAdmission = () => {
	admission = () => {
		admitted = deferred();
		return admitted.promise;
	};
};

await step("pasteEmpty", () => key(KEY.paste));
clipboard = { bytes: image, mimeType: "image/png" };
await step("paste", () => key(KEY.paste));
await step("localCommands", () => {
	for (const text of ["/model", "/tasks", "/agents", "/compact keep X"]) line(text);
});

// A read in flight: a second paste waits for it, and Enter and Alt+Enter keep the line where it is.
gate = deferred();
await step("readInFlight", () => {
	key(KEY.paste);
	key(KEY.paste);
	line("hello");
	key(KEY.followUp);
});
// /unsent is a local command: a read in flight does not hold it.
editor().setText("");
await step("unsentDuringRead", () => line("/unsent"));
editor().setText("hello");
await step("readDone", () => {
	gate.resolve();
	gate = undefined;
});
await step("heldLineSent", () => key(KEY.enter));

// A switch of the shown conversation, /detach and close each let go of a read in flight: it is never fitted.
gate = deferred();
await step("switchBegun", () => key(KEY.paste));
await step("switchDropsRead", () => {
	shown = OTHER_ID;
	tui.apply(viewOf(OTHER_ID));
	gate.resolve();
	gate = undefined;
});
shown = ROOT_ID;
tui.apply(viewOf(ROOT_ID));
gate = deferred();
await step("detachBegun", () => key(KEY.paste));
await step("detachDropsRead", () => {
	line("/detach");
	gate.resolve();
	gate = undefined;
});

// One send at a time: the images are reserved by the first Enter; a second Enter and Alt+Enter keep their line; a
// paste during the admission stays when it is admitted.
await step("pasteForSend", () => key(KEY.paste));
holdAdmission();
await step("firstEnter", () => line("first"));
await step("secondPress", () => {
	line("second");
	key(KEY.followUp);
});
await step("pasteDuringSend", () => key(KEY.paste));
await step("admitted", () => admitted.resolve(true));
admission = undefined;
await step("secondSent", () => key(KEY.enter));

// A refused send gives its line back whole to the editor it was typed in, when that is empty; with something typed
// since, the editor stays as it is and the line waits in that conversation's unsent slot, not in the editor's history,
// which every conversation shares. A rejected send is a refused one. Images stay.
await step("pasteForRefusal", () => key(KEY.paste));
holdAdmission();
await step("refusedEnter", () => line("look"));
await step("refused", () => admitted.resolve(false));
await step("refusedAgain", () => key(KEY.enter));
await step("typedMeanwhile", () => type("typed-meanwhile"));
await step("refusedWithTyped", () => admitted.resolve(false));
editor().setText("");
await step("upAfterKeep", () => key("\x1b[A"));
// Another conversation is untouched by it: its Up recalls nothing of it, its line is sent as typed, and it has nothing
// unsent. Back in the first one, /unsent brings the line back.
await step("detachBeforeOther", () => line("/detach"));
await step("toOther", () => {
	shown = OTHER_ID;
	tui.apply(viewOf(OTHER_ID));
});
await step("upInOther", () => key("\x1b[A"));
await step("lineInOther", () => line("other-line"));
await step("unsentInOther", () => line("/unsent"));
await step("backToRoot", () => {
	shown = ROOT_ID;
	tui.apply(viewOf(ROOT_ID));
});
await step("unsentInRoot", () => line("/unsent"));
await step("pasteForRejected", () => key(KEY.paste));
admission = () => Promise.reject(new Error("controller threw"));
await step("rejected", () => key(KEY.enter));
// A slot is never overwritten: while one line waits, a line goes out with no images, and a second give-back is refused.
editor().setText("typed");
const keptEarlier = tui.restoreText("kept-earlier", ROOT_ID);
editor().setText("");
admission = undefined;
await step("sendWhileKept", () => line("look-again"));
const occupied = { result: tui.restoreText("another", ROOT_ID) };
editor().setText("typed");
occupied.busy = tui.restoreUnsent();
editor().setText("");
await step("unsentEarlier", () => line("/unsent"));
const slot = { keptEarlier, ...occupied };
editor().setText("");
// A large bracketed paste: refused, it comes back whole; typed during a send, it stays a marker and is sent whole.
holdAdmission();
await step("largeRefusedEnter", () => {
	key("\x1b[200~" + large + "\x1b[201~");
	key(KEY.enter);
});
await step("largeRefused", () => admitted.resolve(false));
admission = undefined;
await step("largeRestoredSent", () => key(KEY.enter));
await step("pasteForTyped", () => key(KEY.paste));
holdAdmission();
await step("shortEnter", () => line("short"));
await step("largeTypedDuringSend", () => key("\x1b[200~" + large + "\x1b[201~"));
await step("shortAdmitted", () => admitted.resolve(true));
admission = undefined;
await step("pasteForLarge", () => key(KEY.paste));
await step("largeTypedSent", () => key(KEY.enter));

// During a send, /detach drops nothing and says to run it again, and a switch is refused, by /agents and by the
// draft; a switch in flight holds a line, Enter and Alt+Enter alike, until it is done.
await step("pasteForBlock", () => key(KEY.paste));
holdAdmission();
await step("blockSend", () => line("y"));
await step("detachDuringSend", () => line("/detach"));
await step("agentsDuringSend", () => line("/agents"));
const switchDuringSend = draft.switchTo(async () => void calls.push(["switched"]));
await step("blockAdmitted", () => admitted.resolve(true));
admission = undefined;
const switching = deferred();
const switchStarted = draft.switchTo(() => switching.promise);
await step("lineDuringSwitch", () => {
	line("during-switch");
	key(KEY.followUp);
});
await step("switchDone", () => {
	shown = OTHER_ID;
	tui.apply(viewOf(OTHER_ID));
	switching.resolve();
});
await step("lineAfterSwitch", () => key(KEY.enter));
shown = ROOT_ID;
tui.apply(viewOf(ROOT_ID));
// A line typed in another conversation never lands in this one's editor; it waits there, and comes back there.
const guard = { result: tui.restoreText("from-elsewhere", OTHER_ID), editor: editor().getText() };
await step("guardRecovered", () => {
	shown = OTHER_ID;
	tui.apply(viewOf(OTHER_ID));
	line("/unsent");
});
guard.recovered = editor().getText();
editor().setText("");
shown = ROOT_ID;
tui.apply(viewOf(ROOT_ID));
await step("detachDrops", async () => {
	key(KEY.paste);
	await settle();
	line("/detach");
});

// A slow fit /detach let go of holds up no line.
fitGate = deferred();
await step("slowFitBegun", () => key(KEY.paste));
await step("detachSlowFit", () => line("/detach"));
await step("textAfterDetach", () => line("go"));
await step("slowFitDone", () => {
	fitGate.resolve();
	fitGate = undefined;
});

// Images alone, by Enter and by Alt+Enter.
await step("imageOnlyEnter", () => {
	key(KEY.paste);
	return settle().then(() => key(KEY.enter));
});
await step("imageOnlyFollowUp", () => {
	key(KEY.paste);
	return settle().then(() => key(KEY.followUp));
});

// With nothing pasted, the old routes: /detach and text are ordinary lines, an empty one does nothing.
await step("detachPlain", () => line("/detach"));
await step("textRoutes", () => {
	line("hello");
	line("   ");
	line("later", KEY.followUp);
});
// A bracketed text paste stays a text paste: a short one inline, a large one by its marker, both sent whole.
await step("bracketedShort", () => key("\x1b[200~line one\nline two\x1b[201~"));
await step("bracketedShortSent", () => key(KEY.enter));
await step("bracketedLarge", () => key("\x1b[200~" + large + "\x1b[201~"));
await step("bracketedLargeFollowUp", () => key(KEY.followUp));
await step("bracketedLargeAgain", () => key("\x1b[200~" + large + "\x1b[201~"));
await step("bracketedLargeEnter", () => key(KEY.enter));

// Bounds: after the read, before any copy or fit; the number waiting; their base64 together.
clipboard = { bytes: Buffer.alloc(PASTE_LIMITS.readBytes + 1024 * 1024), mimeType: "image/png" };
await step("readTooLarge", () => key(KEY.paste));
clipboard = { bytes: image, mimeType: "image/png" };
await step("fillToCount", async () => {
	for (let i = 0; i < PASTE_LIMITS.images; i++) {
		key(KEY.paste);
		await settle();
	}
});
await step("overCount", () => key(KEY.paste));
await step("dropCount", () => line("/detach"));
clipboard = { bytes: Buffer.alloc(13 * 1024 * 1024), mimeType: "image/png" };
await step("firstBig", () => key(KEY.paste));
await step("overBytes", () => key(KEY.paste));
await step("dropBig", () => line("/detach"));
clipboard = { bytes: image, mimeType: "image/png" };

// The target: images fitted for one model refuse a paste for another; no model refuses before reading.
await step("pasteForModel", () => key(KEY.paste));
model = "loopback/vision-wide";
await step("otherModel", () => key(KEY.paste));
await step("dropModel", () => line("/detach"));
model = undefined;
await step("noModel", () => key(KEY.paste));
model = "loopback/vision";
readError = new Error("xclip exited with status 1");
await step("readerThrows", () => key(KEY.paste));
readError = undefined;
await step("afterThrow", () => key(KEY.paste));
await step("dropAfterThrow", () => line("/detach"));

// Close with a send and a read in flight: the read is discarded, and the refused send draws and edits nothing.
await step("pasteForClose", () => key(KEY.paste));
holdAdmission();
await step("closeSend", () => line("late"));
gate = deferred();
await step("closeRead", () => key(KEY.paste));
let writesAtStop;
await step("closed", () => {
	draft.close();
	tui.stop();
	writesAtStop = terminal.writes;
	gate.resolve();
	gate = undefined;
	admitted.resolve(false);
});
const writesAfterStop = terminal.writes - writesAtStop;
admission = undefined;
await step("afterClose", () => handlers.pasteImage());

// Without paste wiring the screen is what it was: the paste key does nothing and /detach is an ordinary line.
const bareTerminal = fakeTerminal();
const bare = new DurableTui(project, durableHandlers(controller, local), bareTerminal);
bare.start();
bare.apply(viewOf(ROOT_ID));
calls.length = 0;
bareTerminal.input(KEY.paste);
for (const character of "/detach") bareTerminal.input(character);
bareTerminal.input(KEY.enter);
await settle();
const bareCalls = [...calls];
bare.stop();

const data = image.toString("base64");
console.log(
	JSON.stringify({
		steps,
		bareCalls,
		limits: PASTE_LIMITS,
		large,
		writesAfterStop,
		switchDuringSend: switchDuringSend ?? null,
		switchStarted: switchStarted ?? null,
		guard,
		slot,
		texts: {
			imageOnly: userText([{ type: "image", data: "AAAA", mimeType: "image/png" }]),
			mixed: userText([
				{ type: "text", text: "look" },
				{ type: "image", data: "AAAA", mimeType: "image/png" },
				{ type: "image", data: "AAAA", mimeType: "image/png" },
			]),
			plain: userText("plain"),
		},
		base64Leak: JSON.stringify(steps).includes(data.slice(0, 24)),
	}),
);
process.exit(0);
`;

const WIRE_ORACLE = String.raw`
${PNG}
const fs = await import("node:fs");
const http = await import("node:http");
const { join } = await import("node:path");
const carrier = new URL("./pi/pi-durable/carrier/", "file://" + process.cwd() + "/").href;
const { openDurable } = await import(carrier + "runtime.js");
const { createPiDurableOwnerFence } = await import(new URL("./mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-owner-fence.js", "file://" + process.cwd() + "/").href);
// What the SDK's image worker threads did, observed through Node's own channel for new workers.
const workers = { online: 0, errors: [], exits: [] };
(await import("node:diagnostics_channel")).subscribe("worker_threads", ({ worker }) => {
	worker.on("online", () => workers.online++);
	worker.on("error", (error) => workers.errors.push(String(error?.message ?? error)));
	worker.on("exit", (code) => workers.exits.push(code));
});
// The SDK's own processor (pi-images, in a worker), behind a gate the oracle holds: a fit begins, then waits for it.
const durableRoot = (await import("node:fs")).realpathSync(process.cwd() + "/node_modules/@earendil-works/pi-durable");
const { createNodePiImages } = await import("file://" + durableRoot + "/dist/images/pi-images/node.js");
const realImages = await createNodePiImages();
let fitHold;
let fitsBegun = 0;
const images = {
	async prepare(bytes, mimeType, limits) {
		fitsBegun++;
		if (fitHold !== undefined) await fitHold.promise;
		return realImages.prepare(bytes, mimeType, limits);
	},
};
const requests = [];
// While set, the provider answers only once it resolves: the conversation stays busy meanwhile.
let hold;
const server = http.createServer((request, response) => {
	let body = "";
	request.on("data", (data) => (body += data));
	request.on("end", async () => {
		requests.push({ method: request.method, url: request.url, body: JSON.parse(body), at: Date.now() });
		if (hold !== undefined) await hold.promise;
		response.writeHead(200, { "content-type": "text/event-stream" });
		const send = (choice, extra = {}) =>
			response.write("data: " + JSON.stringify({ id: "loopback-1", object: "chat.completion.chunk", created: 0, model: "vision", choices: [choice], ...extra }) + "\n\n");
		send({ index: 0, delta: { role: "assistant", content: "LOOPBACK-SEEN" }, finish_reason: null });
		send({ index: 0, delta: {}, finish_reason: "stop" }, { usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } });
		response.end("data: [DONE]\n\n");
	});
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const agentDir = process.env.PI_CODING_AGENT_DIR;
fs.mkdirSync(agentDir, { recursive: true });
fs.writeFileSync(
	join(agentDir, "models.json"),
	JSON.stringify({
		providers: {
			loopback: {
				baseUrl: "http://127.0.0.1:" + server.address().port + "/v1",
				api: "openai-completions",
				apiKey: "pdi-loopback-dummy",
				models: [
					{ id: "vision", input: ["text", "image"], inputLimits: { images: { resize: { maxWidth: 64, maxHeight: 64 } } } },
					{ id: "vision-wide", input: ["text", "image"], inputLimits: { images: { resize: { maxWidth: 128, maxHeight: 128 } } } },
					{ id: "text-only", input: ["text"] },
				],
			},
		},
	}),
);
const waitFor = async (label, predicate) => {
	for (let i = 0; i < 400; i++) {
		if (predicate()) return;
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	throw new Error(label + ": not within 10 s");
};
// The package's real path, as the carrier resolver loads it: one module instance of the theme for both.
const dist = "file://" + (await import("node:fs")).realpathSync(process.cwd() + "/node_modules/@earendil-works/pi-coding-agent") + "/dist/";
(await import(dist + "modes/interactive/theme/theme.js")).initTheme();
const { DurableTui } = await import(carrier + "tui.js");
const strip = (text) => text.replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, "").replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, "");
// What the carrier screen draws for a real view, on a fake terminal: the lines naming images or a queued input.
const screenOf = async (shownView, datas) => {
	let written = "";
	const terminal = {
		start() {}, stop() {}, async drainInput() {}, write(data) { written += data; },
		get columns() { return 100; }, get rows() { return 60; }, get kittyProtocolActive() { return false; },
		moveBy() {}, hideCursor() {}, showCursor() {}, clearLine() {}, clearFromCursor() {}, clearScreen() {},
		setTitle() {}, setProgress() {}, setProgramStatus() {},
	};
	const none = () => {};
	const screen = new DurableTui(process.env.ORACLE_PROJECT, { submit: none, followUp: none, abort: none, exit: none, selectModel: none, cycleThinking: none }, terminal);
	screen.start();
	screen.apply(shownView);
	await new Promise((resolve) => setTimeout(resolve, 80));
	screen.stop();
	const text = strip(written);
	return {
		lines: text.split(/\r?\n|\r/).map((line) => line.trim()).filter((line) => /\{\d+ images?\}|\[(steer|followUp)\]/.test(line)),
		base64: datas.some((data) => text.includes(data.slice(0, 24))),
	};
};
const opened = await openDurable({
	cwd: process.env.ORACLE_PROJECT,
	fence: createPiDurableOwnerFence(),
	model: { provider: "loopback", model: "vision" },
	images,
});
const controller = opened.controller;
const view = () => opened.view.current();
const shown = view().conversation.conversation.id;
const idle = () => !view().conversation.docs["pi.live"]?.run;
const lastUser = () => requests.at(-1).body.messages.filter((message) => message.role === "user").at(-1);
const partsOf = (user) => (Array.isArray(user.content) ? user.content : [{ type: "text", text: user.content }]);
const small = png(4, 3);
const large = png(200, 50);
const report = {};
const target = controller.pasteTarget();
report.target = target;
const deferred = () => {
	let resolve;
	const promise = new Promise((done) => (resolve = done));
	return { promise, resolve };
};
// A large fit by the real processor, no gate: how far the event loop's 10 ms ticks fell behind (observed, not asserted).
const huge = png(4000, 4000);
{
	const start = Date.now();
	let last = start;
	let maxGap = 0;
	const ticker = setInterval(() => {
		const now = Date.now();
		maxGap = Math.max(maxGap, now - last);
		last = now;
	}, 10);
	const pasted = await controller.prepareImage(huge, "image/png", target);
	const end = Date.now();
	clearInterval(ticker);
	report.largeFit = {
		fitMs: end - start,
		maxLoopGapMs: Math.max(maxGap, end - last),
		fitted: pasted === undefined ? null : dims(Buffer.from(pasted.image.data, "base64")),
	};
}
const fitted = async (bytes) => {
	const pasted = await controller.prepareImage(bytes, "image/png", target);
	return pasted === undefined ? undefined : { pasted, dims: dims(Buffer.from(pasted.image.data, "base64")), notes: pasted.notes };
};
const smallPasted = await fitted(small);
const largePasted = await fitted(large);
report.prepared = {
	small: smallPasted && { target: smallPasted.pasted.target, mimeType: smallPasted.pasted.image.mimeType, dims: smallPasted.dims },
	large: largePasted && { target: largePasted.pasted.target, mimeType: largePasted.pasted.image.mimeType, dims: largePasted.dims, notes: largePasted.notes.length },
	shown,
};
// Another conversation as the target: refused in the queue, before anything is fitted or sent.
const elsewhere = { ...target, conversation: shown + 1000 };
const beforeChecks = requests.length;
report.mismatched = {
	prepared: (await controller.prepareImage(small, "image/png", elsewhere)) === undefined,
	sent: await controller.submitImages("WRONG-CONVERSATION", [{ ...smallPasted.pasted, target: elsewhere }], "steer"),
	requests: requests.length - beforeChecks,
};
// The model changes while the paste waits in the queue: the recheck reads the store, not the last view.
const before = controller.pasteTarget();
void controller.setModel({ provider: "loopback", modelId: "vision-wide" });
report.modelChanged = {
	prepared: (await controller.prepareImage(small, "image/png", before)) === undefined,
	sent: await controller.submitImages("WRONG-MODEL", [smallPasted.pasted], "steer"),
	requests: requests.length - beforeChecks,
};
await controller.setModel({ provider: "loopback", modelId: "vision" });
// A fit the processor holds: the command queue is free meanwhile (a model change completes, a line reaches the
// provider), and once released the fit, made for the model before the change, is refused by the recheck after it; the
// draft the paste key filled stays empty.
const { ImageDraft, durableHandlers } = await import(carrier + "tui.js");
const heldDraft = new ImageDraft();
const heldHandlers = durableHandlers(
	controller,
	{ selectModel() {}, selectConversation() {}, exit() {} },
	{
		draft: heldDraft,
		readImage: async () => ({ bytes: small, mimeType: "image/png" }),
		restoreText: () => "stopped",
		hasUnsent: () => false,
		restoreUnsent: () => "stopped",
	},
);
fitHold = deferred();
const begunBefore = fitsBegun;
heldHandlers.pasteImage();
await waitFor("the held fit to begin", () => fitsBegun > begunBefore);
// Each step gets 3 s while the fit is held: "blocked" if it waits for the fit, the oracle going on either way.
const within = (promise) =>
	Promise.race([promise.then(() => "done"), new Promise((resolve) => setTimeout(() => resolve("blocked"), 3000))]);
const modelChange = controller.setModel({ provider: "loopback", modelId: "vision-wide" });
const beforeHeldLine = requests.length;
report.heldFit = { modelChange: await within(modelChange) };
const lineSubmit = controller.submit("WHILE-FIT-HELD", "steer");
report.heldFit.lineSubmit = await within(lineSubmit);
report.heldFit.lineRequest = await within(waitFor("the held-fit line's request", () => requests.length > beforeHeldLine));
report.heldFit.busyWhileHeld = heldDraft.busy;
const noticesBefore = view().notices.length;
fitHold.resolve();
fitHold = undefined;
await modelChange;
await lineSubmit;
await waitFor("the held-fit line's request", () => requests.length > beforeHeldLine);
report.heldFit.lineReached = partsOf(requests[beforeHeldLine].body.messages.filter((message) => message.role === "user").at(-1))
	.map((part) => part.text ?? part.type)
	.join(" ");
await waitFor("the released paste to settle", () => !heldDraft.busy);
await waitFor("its answer", idle);
report.heldFit.modelAfter = controller.pasteTarget().model;
report.heldFit.afterRelease = {
	waiting: heldDraft.images.length,
	busy: heldDraft.busy,
	notices: view().notices.slice(noticesBefore).map(({ message }) => message),
};
await controller.setModel({ provider: "loopback", modelId: "vision" });
const beforeImage = requests.length;
report.admitted = await controller.submitImages("DESCRIBE-THESE", [smallPasted.pasted, largePasted.pasted], "steer");
await waitFor("the image request", () => requests.length > beforeImage);
await waitFor("its answer", idle);
const parts = partsOf(lastUser());
const sentImages = parts.filter((part) => part.type === "image_url").map((part) => part.image_url.url);
const expected = [smallPasted.pasted.image, largePasted.pasted.image].map((image) => "data:" + image.mimeType + ";base64," + image.data);
report.wire = {
	method: requests[beforeImage].method,
	url: requests[beforeImage].url,
	order: parts.map((part) => part.type),
	text: parts.filter((part) => part.type === "text").map((part) => part.text),
	imagesEqualFitted: JSON.stringify(sentImages) === JSON.stringify(expected),
	mimeTypes: sentImages.map((url) => url.slice(5, url.indexOf(";"))),
	signatures: sentImages.map((url) => Buffer.from(url.slice(url.indexOf(",") + 1), "base64").subarray(0, 8).toString("hex")),
	dims: sentImages.map((url) => dims(Buffer.from(url.slice(url.indexOf(",") + 1), "base64"))),
};
const beforeImageOnly = requests.length;
report.imageOnlyAdmitted = await controller.submitImages("", [smallPasted.pasted], "steer");
await waitFor("the image-only request", () => requests.length > beforeImageOnly);
await waitFor("its answer", idle);
const imageOnly = partsOf(lastUser());
report.imageOnly = {
	order: imageOnly.map((part) => part.type),
	equalFitted: imageOnly[0]?.image_url?.url === "data:image/png;base64," + smallPasted.pasted.image.data,
};
// The SDK's busy queue: images alone admitted as a follow-up while a run waits on the provider, shown queued by count,
// then sent as their own user message once the run ends.
const datas = [smallPasted.pasted.image.data, largePasted.pasted.image.data, small.toString("base64"), large.toString("base64")];
hold = (() => {
	let resolve;
	const promise = new Promise((done) => (resolve = done));
	return { promise, resolve };
})();
const beforeBusy = requests.length;
await controller.submit("BUSY-TEXT", "steer");
await waitFor("the busy request", () => requests.length > beforeBusy);
report.busy = { admitted: await controller.submitImages("", [smallPasted.pasted], "followUp") };
await waitFor("the queued input", () => (view().conversation.docs["pi.inbox"]?.items ?? []).length > 0);
report.busy.inbox = view().conversation.docs["pi.inbox"].items.map((item) => ({
	mode: item.mode,
	content: Array.isArray(item.content) ? item.content.map((part) => part.type) : typeof item.content,
}));
report.busy.screen = await screenOf(view(), datas);
const beforeRelease = requests.length;
hold.resolve();
hold = undefined;
await waitFor("the queued request", () => requests.length > beforeRelease);
await waitFor("its answer", idle);
const queued = partsOf(lastUser());
report.busy.wire = {
	order: queued.map((part) => part.type),
	equalFitted: queued[0]?.image_url?.url === "data:image/png;base64," + smallPasted.pasted.image.data,
};
report.history = await screenOf(view(), datas);
await controller.setModel({ provider: "loopback", modelId: "text-only" });
try {
	controller.pasteTarget();
	report.textOnlyTarget = null;
} catch (error) {
	report.textOnlyTarget = error.message;
}
report.textOnlySubmit = await controller.submitImages("NO-IMAGES-HERE", [smallPasted.pasted], "steer");
const beforePlain = requests.length;
await controller.submit("PLAIN-TEXT-MARKER", "steer");
await waitFor("the plain request", () => requests.length > beforePlain);
await waitFor("its answer", idle);
report.plain = { content: lastUser().content };
report.requests = requests.length;
report.workers = workers;
report.notices = view().notices.map(({ level, message }) => ({ level, message }));
report.base64Leak = report.notices.some(({ message }) => datas.some((data) => message.includes(data.slice(0, 24))));
await opened.close();
server.close();
console.log(JSON.stringify(report));
`;

type Call = (string | number)[];

interface Step {
	calls: Call[];
	waiting: number;
	editor: string;
	line: string | null;
	unsent: { root: boolean; other: boolean };
}

interface ScreenReport {
	steps: Record<string, Step>;
	bareCalls: Call[];
	limits: { readBytes: number; images: number; draftBytes: number };
	large: string;
	writesAfterStop: number;
	switchDuringSend: string | null;
	switchStarted: string | null;
	guard: { result: string; editor: string; recovered: string };
	slot: { keptEarlier: string; result: string; busy: string };
	texts: { imageOnly: string; mixed: string; plain: string };
	base64Leak: boolean;
}

interface ScreenLines {
	lines: string[];
	base64: boolean;
}

interface Target {
	conversation: number;
	model: string;
	limits: { maxWidth: number; maxHeight: number; maxBytes: number };
}

interface WireReport {
	target: Target;
	prepared: {
		small?: { target: Target; mimeType: string; dims: { width: number; height: number } };
		large?: { target: Target; mimeType: string; dims: { width: number; height: number }; notes: number };
		shown: number;
	};
	mismatched: { prepared: boolean; sent: boolean; requests: number };
	modelChanged: { prepared: boolean; sent: boolean; requests: number };
	heldFit: {
		modelChange: string;
		lineSubmit: string;
		lineRequest: string;
		busyWhileHeld: boolean;
		lineReached: string;
		modelAfter: string;
		afterRelease: { waiting: number; busy: boolean; notices: string[] };
	};
	largeFit: { fitMs: number; maxLoopGapMs: number; fitted: { width: number; height: number } | null };
	workers: { online: number; errors: string[]; exits: number[] };
	admitted: boolean;
	wire: {
		method: string;
		url: string;
		order: string[];
		text: string[];
		imagesEqualFitted: boolean;
		mimeTypes: string[];
		signatures: string[];
		dims: { width: number; height: number }[];
	};
	imageOnlyAdmitted: boolean;
	imageOnly: { order: string[]; equalFitted: boolean };
	busy: {
		admitted: boolean;
		inbox: { mode: string; content: string[] | string }[];
		screen: ScreenLines;
		wire: { order: string[]; equalFitted: boolean };
	};
	history: ScreenLines;
	textOnlyTarget: string | null;
	textOnlySubmit: boolean;
	plain: { content: unknown };
	requests: number;
	notices: { level: string; message: string }[];
	base64Leak: boolean;
}

/** Run one oracle child through the carrier resolver, sandboxed, and parse its one-line report. */
function runOracle<T>(oracle: string, prefix: string): T {
	const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
	try {
		const project = path.join(sandbox, "project");
		fs.mkdirSync(project);
		// A file, not `-e`: a worker thread inherits `execArgv`, and `--input-type` makes Node refuse its file.
		const file = path.join(sandbox, "oracle.mjs");
		fs.writeFileSync(file, oracle);
		const run = spawnSync(process.execPath, ["--import", path.join(DURABLE, "carrier-resolver.mjs"), file], {
			cwd: ROOT,
			encoding: "utf8",
			timeout: 60_000,
			env: {
				PATH: process.env.PATH ?? "",
				HOME: path.join(sandbox, "home"),
				PI_CODING_AGENT_DIR: path.join(sandbox, "home", ".pi", "agent"),
				PI_OFFLINE: "1",
				ORACLE_PROJECT: project,
			},
		});
		expect(run.status, run.stderr).toBe(0);
		return JSON.parse(run.stdout.trim().split("\n").at(-1) ?? "") as T;
	} finally {
		fs.rmSync(sandbox, { recursive: true, force: true });
	}
}

const notices = (step: Step): Call[] => step.calls.filter((call) => call[0] === "notify");
const named = (step: Step, kind: string): Call[] => step.calls.filter((call) => call[0] === kind);
const DROPPED = [
	"notify",
	"info",
	"Paste discarded: the shown conversation changed, the paste was dropped, or the screen closed while the image was read.",
];

describe("the carrier screen's image paste (real DurableTui and CustomEditor on a fake terminal; fake controller and clipboard reader)", () => {
	let report: ScreenReport;
	let steps: Record<string, Step>;
	beforeAll(() => {
		report = runOracle<ScreenReport>(SCREEN_ORACLE, "pi-durable-paste-screen-");
		steps = report.steps;
	}, 90_000);

	it("[QK:PI-DURABLE-PASTE-KEY-ROUTE] Ctrl+V reads one image and fits it for the shown conversation and model; an empty clipboard says so", () => {
		expect(steps.pasteEmpty?.calls).toEqual([["read"], ["notify", "info", "The clipboard holds no image."]]);
		expect(steps.pasteEmpty?.waiting).toBe(0);
		expect(steps.paste?.calls).toEqual([["read"], ["prepare", "image/png", expect.any(Number), 1, "loopback/vision"]]);
		expect(steps.paste?.waiting).toBe(1);
		expect(steps.paste?.line).toBe(
			"1 image attached (image/png 1 KiB): sent with your next message; /detach drops them",
		);
		expect(steps.localCommands?.calls).toEqual([["model"], ["tasks"], ["agents"], ["compact", "keep X"]]);
		expect(steps.localCommands?.waiting).toBe(1);
	});

	it("[QK:PI-DURABLE-PASTE-READ-HOLDS] while a read is in flight a second paste is refused, and Enter and Alt+Enter keep the line in the editor", () => {
		const inFlight = steps.readInFlight as Step;
		expect(named(inFlight, "read")).toHaveLength(1);
		expect(named(inFlight, "prepare")).toHaveLength(0);
		expect(named(inFlight, "submitImages")).toHaveLength(0);
		expect(named(inFlight, "submit")).toHaveLength(0);
		expect(notices(inFlight)).toEqual([
			["notify", "error", "Image not attached: an earlier paste is still being read. Paste again once it is done."],
		]);
		expect(inFlight.editor).toBe("hello");
		expect(inFlight.line).toContain("reading a pasted image; Enter waits, /detach drops it");
		expect(steps.unsentDuringRead).toMatchObject({
			calls: [["notify", "info", "Nothing unsent in this conversation."]],
			editor: "",
		});
		expect(steps.readDone?.waiting).toBe(2);
		expect(steps.readDone?.editor).toBe("hello");
		expect(steps.heldLineSent?.calls).toEqual([["submitImages", "steer", "hello", 2]]);
		expect(steps.heldLineSent?.waiting).toBe(0);
		expect(steps.heldLineSent?.editor).toBe("");
	});

	it("[QK:PI-DURABLE-PASTE-LATE-READ-DROPPED] a switch of the shown conversation, /detach and close let go of a read in flight: it is never fitted", () => {
		expect(steps.switchDropsRead?.calls).toEqual([DROPPED]);
		expect(steps.switchDropsRead?.waiting).toBe(0);
		expect(steps.detachDropsRead?.calls).toEqual([["notify", "info", "Dropped the image being read."], DROPPED]);
		expect(steps.detachDropsRead?.waiting).toBe(0);
		expect(steps.closed).toMatchObject({ calls: [DROPPED], editor: "" });
		expect(report.writesAfterStop).toBe(0);
		expect(steps.afterClose?.calls).toEqual([["notify", "error", "Image not attached: the screen is closing."]]);
	});

	it("[QK:PI-DURABLE-PASTE-ONE-SEND] the first Enter reserves the images; a second Enter and Alt+Enter keep their line; a paste meanwhile stays", () => {
		expect(steps.firstEnter?.calls).toEqual([["submitImages", "steer", "first", 1]]);
		expect(steps.firstEnter?.line).toContain("sending; Enter waits until it is admitted");
		expect(steps.secondPress?.calls).toEqual([]);
		expect(steps.secondPress?.editor).toBe("second");
		expect(steps.pasteDuringSend?.waiting).toBe(2);
		expect(steps.admitted?.calls).toEqual([]);
		expect(steps.admitted?.waiting).toBe(1);
		expect(steps.admitted?.editor).toBe("second");
		expect(steps.secondSent?.calls).toEqual([["submitImages", "steer", "second", 1]]);
		expect(steps.secondSent?.waiting).toBe(0);
	});

	it("[QK:PI-DURABLE-PASTE-REFUSAL-RESTORES] a refused or rejected send gives its line back whole to an empty editor; with something typed since, to its conversation's unsent slot, never merged and never into history", () => {
		expect(steps.refusedEnter?.calls).toEqual([["submitImages", "steer", "look", 1]]);
		expect(steps.refused).toMatchObject({ calls: [], editor: "look", waiting: 1 });
		expect(steps.refusedAgain?.calls).toEqual([["submitImages", "steer", "look", 1]]);
		expect(steps.refusedWithTyped).toMatchObject({
			calls: [
				[
					"notify",
					"info",
					"Your line is kept for the conversation it was typed in: /unsent there, in an empty editor, brings it back.",
				],
			],
			editor: "typed-meanwhile",
			waiting: 1,
			unsent: { root: true, other: false },
		});
		expect(steps.upAfterKeep).toMatchObject({ calls: [], editor: "" });
		expect(steps.rejected).toMatchObject({ calls: [["submitImages", "steer", "look", 1]], editor: "look", waiting: 1 });
		expect(report.guard).toEqual({ result: "kept", editor: "", recovered: "from-elsewhere" });
		expect(notices(steps.detachDrops as Step)).toEqual([["notify", "info", "Dropped 1 pasted image(s)."]]);
		expect(steps.detachDrops?.waiting).toBe(0);
	});

	it("[QK:PI-DURABLE-PASTE-UNSENT-SLOT] a kept line leaves another conversation as it was and comes back only where it was typed, by /unsent; a slot is never overwritten", () => {
		expect(steps.toOther?.unsent).toEqual({ root: true, other: false });
		expect(steps.upInOther).toMatchObject({ calls: [], editor: "" });
		expect(steps.lineInOther).toMatchObject({ calls: [["submit", "steer", "other-line"]], editor: "" });
		expect(steps.unsentInOther).toMatchObject({
			calls: [["notify", "info", "Nothing unsent in this conversation."]],
			editor: "",
			unsent: { root: true, other: false },
		});
		expect(steps.unsentInRoot).toMatchObject({ calls: [], editor: "look", unsent: { root: false, other: false } });
		expect(report.slot).toEqual({ keptEarlier: "kept", result: "occupied", busy: "editor-busy" });
		expect(steps.sendWhileKept).toMatchObject({
			calls: [
				[
					"notify",
					"info",
					"Not sent: an unsent line waits for this conversation. /unsent brings it back; send again after.",
				],
			],
			editor: "look-again",
			waiting: 1,
			unsent: { root: true, other: false },
		});
		expect(steps.unsentEarlier).toMatchObject({
			calls: [],
			editor: "kept-earlier",
			unsent: { root: false, other: false },
		});
		expect(steps.guardRecovered?.unsent).toEqual({ root: false, other: false });
	});

	it("[QK:PI-DURABLE-PASTE-LARGE-BYTES] a large bracketed paste is sent whole after a refusal gave it back, and after it was typed during another send", () => {
		expect(steps.largeRefusedEnter?.calls).toEqual([["submitImages", "steer", report.large, 1]]);
		expect(steps.largeRefused?.editor).toBe(report.large);
		expect(steps.largeRestoredSent?.calls).toEqual([["submitImages", "steer", report.large, 1]]);
		expect(steps.largeTypedDuringSend?.editor).not.toContain("large line 14");
		expect(steps.shortAdmitted?.editor).toBe(steps.largeTypedDuringSend?.editor);
		expect(steps.largeTypedSent?.calls).toEqual([["submitImages", "steer", report.large, 1]]);
		expect(steps.largeTypedSent?.waiting).toBe(0);
	});

	it("[QK:PI-DURABLE-PASTE-NO-SWITCH-IN-SEND] during a send /detach and a switch are refused, saying what to do; a switch in flight holds a line", () => {
		expect(steps.detachDuringSend?.calls).toEqual([
			["notify", "info", "Not dropped: the pasted images are being sent. If that send is refused, run /detach again."],
		]);
		expect(steps.detachDuringSend?.waiting).toBe(1);
		expect(steps.agentsDuringSend?.calls).toEqual([
			[
				"notify",
				"info",
				"Not switched: the pasted images are being sent. Switch once that send is admitted or refused.",
			],
		]);
		expect(report.switchDuringSend).toBe(
			"Not switched: the pasted images are being sent. Switch once that send is admitted or refused.",
		);
		expect(named(steps.blockAdmitted as Step, "switched")).toHaveLength(0);
		expect(report.switchStarted).toBeNull();
		expect(steps.lineDuringSwitch).toMatchObject({ calls: [], editor: "during-switch" });
		expect(steps.lineAfterSwitch?.calls).toEqual([["submit", "steer", "during-switch"]]);
	});

	it("[QK:PI-DURABLE-PASTE-SLOW-FIT-FREE] a slow fit /detach let go of holds up no line, and its late result is discarded", () => {
		expect(steps.slowFitBegun?.calls).toEqual([
			["read"],
			["prepare", "image/png", expect.any(Number), 1, "loopback/vision"],
		]);
		expect(steps.detachSlowFit?.calls).toEqual([["notify", "info", "Dropped the image being read."]]);
		expect(steps.textAfterDetach?.calls).toEqual([["submit", "steer", "go"]]);
		expect(steps.slowFitDone).toMatchObject({ calls: [DROPPED], waiting: 0 });
	});

	it("[QK:PI-DURABLE-PASTE-IMAGE-ONLY] images alone go by Enter as a steer and by Alt+Enter as a follow-up", () => {
		expect(named(steps.imageOnlyEnter as Step, "submitImages")).toEqual([["submitImages", "steer", "", 1]]);
		expect(steps.imageOnlyEnter?.waiting).toBe(0);
		expect(named(steps.imageOnlyFollowUp as Step, "submitImages")).toEqual([["submitImages", "followUp", "", 1]]);
		expect(steps.imageOnlyFollowUp?.waiting).toBe(0);
	});

	it("[QK:PI-DURABLE-PASTE-TEXT-ROUTES] with nothing pasted, /detach and text are ordinary lines and a bracketed text paste is sent whole", () => {
		expect(steps.detachPlain?.calls).toEqual([["submit", "steer", "/detach"]]);
		expect(steps.textRoutes?.calls).toEqual([
			["submit", "steer", "hello"],
			["submit", "followUp", "later"],
		]);
		expect(steps.bracketedShort?.editor).toBe("line one\nline two");
		expect(steps.bracketedShortSent?.calls).toEqual([["submit", "steer", "line one\nline two"]]);
		expect(steps.bracketedLarge?.editor).not.toContain("large line 14");
		expect(steps.bracketedLargeFollowUp?.calls).toEqual([["submit", "followUp", report.large]]);
		expect(steps.bracketedLargeEnter?.calls).toEqual([["submit", "steer", report.large]]);
		expect(report.bareCalls).toEqual([["submit", "steer", "/detach"]]);
	});

	it("[QK:PI-DURABLE-PASTE-BOUNDS] a read over the bound is refused before any fit; the count and base64 total of what waits are bounded", () => {
		expect(steps.readTooLarge?.calls).toEqual([
			["read"],
			["notify", "error", "Image not attached: the clipboard image is 33.0 MiB; the most a paste takes is 32.0 MiB."],
		]);
		expect(steps.fillToCount?.waiting).toBe(report.limits.images);
		expect(steps.overCount?.calls).toEqual([
			[
				"notify",
				"error",
				`Image not attached: ${report.limits.images} images are waiting, the most one message takes here.`,
			],
		]);
		expect(steps.firstBig?.waiting).toBe(1);
		expect(named(steps.overBytes as Step, "prepare")).toHaveLength(1);
		expect(notices(steps.overBytes as Step)).toEqual([
			[
				"notify",
				"error",
				"Image not attached: the waiting images would come to 34.7 MiB; the most is 24.0 MiB. Send or drop (/detach) the ones waiting first.",
			],
		]);
		expect(steps.overBytes?.waiting).toBe(1);
	});

	it("[QK:PI-DURABLE-PASTE-TARGET-FIXED] images fitted for one model refuse a paste for another, no model refuses before reading, and a reader failure is said", () => {
		expect(steps.otherModel?.calls).toEqual([
			[
				"notify",
				"error",
				"Image not attached: the waiting images were fitted for loopback/vision, and the conversation now uses loopback/vision-wide. Drop them with /detach first.",
			],
		]);
		expect(steps.noModel?.calls).toEqual([["notify", "error", "Image not attached: No model selected"]]);
		expect(steps.readerThrows?.calls).toEqual([
			["read"],
			["notify", "error", "Paste failed: xclip exited with status 1"],
		]);
		expect(steps.afterThrow?.waiting).toBe(1);
		expect(report.texts).toEqual({ imageOnly: "{1 image}", mixed: "look {2 images}", plain: "plain" });
		expect(report.base64Leak).toBe(false);
	});
});

describe("the carrier runtime's image adapter, observed on a loopback provider (synthetic PNGs, SDK 1.8 set)", () => {
	let report: WireReport;
	beforeAll(() => {
		report = runOracle<WireReport>(WIRE_ORACLE, "pi-durable-paste-wire-");
	}, 90_000);

	it("[QK:PI-DURABLE-PASTE-FIT] the target is the shown conversation, its model and limits; a small image keeps its size, a large one fits them", () => {
		expect(report.target).toEqual({
			conversation: report.prepared.shown,
			model: "loopback/vision",
			limits: { maxWidth: 64, maxHeight: 64, maxBytes: expect.any(Number) },
		});
		expect(report.prepared.small).toEqual({
			target: report.target,
			mimeType: "image/png",
			dims: { width: 4, height: 3 },
		});
		expect(report.prepared.large?.target).toEqual(report.target);
		expect(report.prepared.large?.dims.width).toBeLessThanOrEqual(64);
		expect(report.prepared.large?.dims.height).toBeLessThanOrEqual(64);
		// Started as the carrier starts (`node --import <resolver> <file>`), the SDK's worker came up and failed nothing.
		expect(report.workers.online).toBeGreaterThanOrEqual(1);
		expect(report.workers.errors).toEqual([]);
		expect(report.largeFit.fitted?.width).toBeLessThanOrEqual(64);
		console.log(`[paste] large fit, real processor (observation): ${JSON.stringify(report.largeFit)}`);
	});

	it("[QK:PI-DURABLE-PASTE-QUEUE-RECHECK] another conversation, or a model changed while the paste waited in the queue, is refused before anything is sent", () => {
		expect(report.mismatched).toEqual({ prepared: true, sent: false, requests: 0 });
		expect(report.modelChanged).toEqual({ prepared: true, sent: false, requests: 0 });
		expect(report.notices.some(({ message }) => message.includes("and conversation"))).toBe(true);
		expect(
			report.notices.filter(({ message }) =>
				message.includes("fitted for loopback/vision, and the conversation now uses loopback/vision-wide"),
			),
		).toHaveLength(3);
	});

	it("[QK:PI-DURABLE-PASTE-WIRE] an admitted input reaches the provider as its text then the fitted images, bytes and type unchanged; images alone as images only", () => {
		expect(report.admitted).toBe(true);
		expect(report.wire.method).toBe("POST");
		expect(report.wire.url).toBe("/v1/chat/completions");
		expect(report.wire.order).toEqual(["text", "image_url", "image_url"]);
		expect(report.wire.text).toEqual(["DESCRIBE-THESE"]);
		expect(report.wire.imagesEqualFitted).toBe(true);
		expect(report.wire.mimeTypes).toEqual(["image/png", "image/png"]);
		expect(report.wire.signatures).toEqual(["89504e470d0a1a0a", "89504e470d0a1a0a"]);
		expect(report.wire.dims[0]).toEqual({ width: 4, height: 3 });
		expect(report.wire.dims[1]?.width).toBeLessThanOrEqual(64);
		expect(report.imageOnlyAdmitted).toBe(true);
		expect(report.imageOnly).toEqual({ order: ["image_url"], equalFitted: true });
	});

	it("[QK:PI-DURABLE-PASTE-FIT-OUTSIDE-QUEUE] while the processor holds a fit, a model change and a line complete; released, the fit made for the old model is refused and the draft stays empty", () => {
		expect(report.heldFit).toEqual({
			modelChange: "done",
			lineSubmit: "done",
			lineRequest: "done",
			busyWhileHeld: true,
			lineReached: "WHILE-FIT-HELD",
			modelAfter: "loopback/vision-wide",
			afterRelease: {
				waiting: 0,
				busy: false,
				notices: [
					"Image not attached: the images were fitted for loopback/vision, and the conversation now uses loopback/vision-wide with its own limits. Drop them with /detach and paste them again",
				],
			},
		});
	});

	it("[QK:PI-DURABLE-PASTE-BUSY-QUEUE] images alone, admitted while a run waits, are queued and shown by count, then sent as images only; history shows them by count", () => {
		expect(report.busy.admitted).toBe(true);
		expect(report.busy.inbox).toEqual([{ mode: "followUp", content: ["image"] }]);
		expect(report.busy.screen.lines).toContain("[followUp] {1 image}");
		expect(report.busy.screen.base64).toBe(false);
		expect(report.busy.wire).toEqual({ order: ["image_url"], equalFitted: true });
		expect(report.history.lines.some((line) => line.includes("{1 image}"))).toBe(true);
		expect(report.history.base64).toBe(false);
	});

	it("[QK:PI-DURABLE-PASTE-TEXT-MODEL] a model that takes no images refuses the paste target and the send, by name; plain text goes as it went", () => {
		expect(report.textOnlyTarget).toBe("loopback/text-only takes no images. Select another model with /model");
		expect(report.textOnlySubmit).toBe(false);
		expect(report.notices.some(({ message }) => message.includes("text-only takes no images"))).toBe(true);
		expect(report.plain.content).toBe("PLAIN-TEXT-MARKER");
		expect(report.requests).toBe(6);
		expect(report.base64Leak).toBe(false);
	});
});
