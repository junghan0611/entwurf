/**
 * setup-note — the leaf's own text, and where the resume receipts carry it (#178 checkpoint 25).
 *
 * The fresh receipts are pinned beside their renderers (`test/mux-fresh-call.test.ts`,
 * `herdr-layout-fresh-call.test.ts`). The resume renderers take a result object and nothing else, so
 * every arm is rendered here from a hand-built result: no launch, no tmux, no herdr, no core.
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
	type ReceiverObservationReceipt,
	type ResumeObservationReceipt,
	renderVisibleResume,
	type VisibleResumeHcLaunchHandle,
	type VisibleResumeHerdrClaudeLaunchHandle,
	type VisibleResumeHerdrLayoutLaunchHandle,
	type VisibleResumeLaunchFailure,
	type VisibleResumeLaunchHandle,
	type VisibleResumeResult,
	type VisibleResumeTmuxLaunchHandle,
} from "./entwurf-v2-visible-resume.ts";
import { setupNote } from "./setup-note.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LEAF_SRC = fs.readFileSync(path.join(HERE, "setup-note.ts"), "utf8");

const GID = "20260806T183749-145a26";
const CWD = "/home/op/project";
const MARK = "setup:";

const TMUX: VisibleResumeTmuxLaunchHandle = {
	rail: "tmux",
	serverPid: "100",
	sessionId: "$1",
	windowId: "@4",
	windowIndex: "2",
	paneId: "%9",
	panePid: "4242",
	runtimePath: "/usr/bin/pi",
	cwd: CWD,
};
const HERDR: VisibleResumeLaunchHandle = {
	rail: "herdr",
	requestedKind: "pi",
	cwd: CWD,
	herdrAgentName: "entwurf-resume-0123456789abcdef",
	herdrWorkspaceId: "w3",
	herdrTabId: "w3:t7",
	herdrPaneId: "w3:p9",
	herdrTerminalId: "term_9",
};
const HERDR_CLAUDE: VisibleResumeHerdrClaudeLaunchHandle = {
	rail: "herdr-layout-claude",
	runtime: "claude",
	cwd: CWD,
	herdrWorkspaceId: "w3",
	herdrTabId: "w3:t8",
	herdrPaneId: "w3:p11",
	paneChild: { pid: "777" },
};
const HERDR_LAYOUT: VisibleResumeHerdrLayoutLaunchHandle = {
	rail: "herdr-layout",
	runtime: "/opt/entwurf/run.sh",
	cwd: CWD,
	herdrWorkspaceId: "w7",
	herdrTabId: "w7:t1",
	herdrPaneId: "w7:p7",
};
const HC: VisibleResumeHcLaunchHandle = {
	rail: "hc",
	core: { id: "96a4987dcca010b410faac93b2d0607c", name: "oracle" },
	terminal: "t16",
	name: "entwurf-resume-fedcba9876543210",
	pid: "5151",
	runtimePath: "/opt/entwurf/run.sh",
	cwd: CWD,
};

const pi = (
	handle: VisibleResumeLaunchHandle | VisibleResumeHcLaunchHandle,
	kind: ResumeObservationReceipt["kind"],
): VisibleResumeResult => ({
	ok: true,
	launch: { backend: "pi", targetGardenId: GID, sessionFile: "/home/op/s.jsonl", handle },
	observation: { kind, socketPath: "/home/op/s.sock", waitedMs: 30000 },
});
const claude = (
	handle: VisibleResumeTmuxLaunchHandle | VisibleResumeHerdrClaudeLaunchHandle | VisibleResumeHcLaunchHandle,
	observation: ReceiverObservationReceipt,
): VisibleResumeResult => ({
	ok: true,
	launch: { backend: "claude-code", targetGardenId: GID, nativeSessionId: "sess-1", handle },
	observation,
});
const UNSEEN: ReceiverObservationReceipt = { kind: "resume-unobserved", waitedMs: 30000 };
const ARMED: ReceiverObservationReceipt = { kind: "receiver-armed", ownerPid: 4242, waitedMs: 1200 };

/** Every arm that ends in `resume-unobserved`, with the seat its own receipt names. */
const UNOBSERVED: readonly { name: string; result: VisibleResumeResult; seat: string }[] = [
	{ name: "tmux pi", result: pi(TMUX, "resume-unobserved"), seat: "window @4 pane %9" },
	{ name: "tmux claude-code", result: claude(TMUX, UNSEEN), seat: "window @4 pane %9" },
	{ name: "herdr pi", result: pi(HERDR, "resume-unobserved"), seat: "tab w3:t7 pane w3:p9" },
	{ name: "herdr claude-code", result: claude(HERDR_CLAUDE, UNSEEN), seat: "tab w3:t8 pane w3:p11" },
	{ name: "hc pi", result: pi(HC, "resume-unobserved"), seat: "terminal t16" },
	{ name: "hc claude-code", result: claude(HC, UNSEEN), seat: "terminal t16" },
];

const OBSERVED: readonly { name: string; result: VisibleResumeResult }[] = [
	{ name: "tmux pi", result: pi(TMUX, "socket-alive") },
	{ name: "tmux claude-code", result: claude(TMUX, ARMED) },
	{ name: "herdr pi", result: pi(HERDR, "socket-alive") },
	{ name: "herdr claude-code", result: claude(HERDR_CLAUDE, ARMED) },
	{ name: "hc pi", result: pi(HC, "socket-alive") },
	{ name: "hc claude-code", result: claude(HC, ARMED) },
];

const PI_DURABLE: readonly VisibleResumeResult[] = [TMUX, HERDR_LAYOUT, HC].flatMap((handle) =>
	(
		[
			{ kind: "adopted", waitedMs: 900 },
			{ kind: "not-yet-adopted", waitedMs: 30000 },
			{ kind: "reservation-lost", waitedMs: 30000 },
			{ kind: "unobserved", reason: "claim-unreadable", detail: "EACCES", waitedMs: 30000 },
		] as const
	).map(
		(observation): VisibleResumeResult => ({
			ok: true,
			launch: {
				backend: "pi-durable",
				targetGardenId: GID,
				cwd: CWD,
				reservation: { generation: "g1", resource: "session/abc", ownerPid: 31337 },
				handle,
			},
			observation,
		}),
	),
);

const failed = (failure: VisibleResumeLaunchFailure): VisibleResumeResult => ({
	ok: false,
	reason: "launch-failed",
	detail: "DETAIL",
	failure,
});
const CREATED = { herdrWorkspaceId: "w3", herdrTabId: "w3:t7", herdrPaneId: "w3:p9", herdrTerminalId: "term_9" };
const CORE = { id: "96a4987dcca010b410faac93b2d0607c", name: "oracle" };

/** Every text that is a refusal or a failed launch. Nothing here was changed by the note. */
const REFUSALS: readonly VisibleResumeResult[] = [
	...(
		[
			"target-invalid",
			"target-backend-unsupported",
			"acp-model-not-curated",
			"target-locked",
			"target-live",
			"target-receiver-absent",
			"target-receiver-corrupt",
			"target-receiver-mismatch",
			"target-receiver-unbound",
			"target-indeterminate",
			"target-address-conflict",
			"launch-refused",
			"target-renew-in-progress",
		] as const
	).map((reason): VisibleResumeResult => ({ ok: false, reason, detail: "DETAIL" })),
	failed({ rail: "herdr", vendorCode: "workspace_not_found", recovery: { outcome: "none" } }),
	failed({ rail: "herdr", recovery: { outcome: "unknown" } }),
	failed({
		rail: "herdr",
		vendorCode: "timeout",
		recovery: { outcome: "closed", paneId: "w3:p9", terminalId: "term_9" },
		created: CREATED,
	}),
	failed({
		rail: "herdr",
		recovery: { outcome: "orphan-unreclaimed", paneId: "w3:p9", reason: "agent-present" },
		created: CREATED,
	}),
	failed({ rail: "herdr-layout", recovery: { outcome: "none" } }),
	failed({ rail: "herdr-layout", vendorCode: "timeout", recovery: { outcome: "unknown" } }),
	failed({ rail: "hc", vendorCode: "bad_request", recovery: { outcome: "none" }, core: CORE }),
	failed({ rail: "hc", recovery: { outcome: "unknown" }, core: CORE }),
	failed({ rail: "hc", recovery: { outcome: "left-open", terminal: "t16" }, core: CORE }),
];

/** sha256 of the texts above, joined, as the renderer wrote them at bc772e22 — before the note existed. */
const REFUSALS_SHA256_AT_BC772E22 = "85ef8ac05232a5f5b5e85c656a76f5bf45b17f851c125184afe5f585001c74fc";

const text = (result: VisibleResumeResult): string => renderVisibleResume(result, { actor: null }).text;

describe("the setup note's own text (#178)", () => {
	it("[QK:SETUP-NOTE-SAYS-MAY] the note says a question MAY be waiting and that the state is unknown: it never says one is waiting, and it names no kind of question", () => {
		const note = setupNote({ seat: "window @4 pane %9", cwd: CWD });
		expect(note).toBe(
			"\n  setup:    unknown — if nothing arrives, a first-run or setup question may be waiting in window @4 pane %9 (cwd /home/op/project).\n" +
				"            Read its actual text there before choosing; Entwurf read no vendor settings and answered nothing.",
		);
		expect(note).toContain("may be waiting");
		expect(note).not.toMatch(/\bis waiting\b/);
		expect(note).not.toMatch(/trust|import|sign[- ]?in|log[- ]?in|onboarding|permission/i);
	});

	it("[QK:SETUP-NOTE-NO-ANSWER-SHAPE] the builder takes the seat and the cwd and nothing else, and its text offers no flag, no key and no second process to open", () => {
		const base = setupNote({ seat: "terminal t16", cwd: CWD });
		const extra = { seat: "terminal t16", cwd: CWD, approve: true, backend: "pi", answer: "y" };
		expect(setupNote.length).toBe(1);
		expect(setupNote(extra)).toBe(base);
		expect(base).not.toMatch(/--approve|--no-approve|(^|\s)-a(\s|$)|--dangerously|--yolo/);
		expect(base).not.toMatch(/\b(open|run|start|launch)\b[^.\n]*\b(pi|claude)\b/i);
		expect(base).not.toMatch(/press|enter\b|type\s+y/i);
	});

	it("[QK:SETUP-NOTE-NO-CWD] a receipt that prints no start directory names the seat alone: no cwd clause, and no directory derived from anywhere", () => {
		const note = setupNote({ seat: "window @4 pane %9" });
		expect(note).toContain("may be waiting in window @4 pane %9.\n");
		expect(note).not.toMatch(/cwd|undefined/);
	});

	it("[QK:SETUP-NOTE-TWO-LINES] a line break or another control character in the seat or the cwd is printed as a visible escape, so the note stays two lines; ordinary text, spaces and Korean are kept as they are", () => {
		const note = setupNote({ seat: "tab w3:t7\rpane w3:p9", cwd: "/home/op/새 폴더/a\nb\tc\u001b[2Jd\u2028e" });
		expect(note.split("\n").length).toBe(3); // the leading newline, then exactly two lines
		expect(note).toContain("tab w3:t7\\rpane w3:p9 (cwd /home/op/새 폴더/a\\nb\\tc\\u001b[2Jd\\u2028e).");
		for (const raw of ["\r", "\t", "\u001b", "\u2028"]) expect(note.includes(raw)).toBe(false);
	});

	it("[QK:SETUP-NOTE-NO-IO] the leaf imports nothing, and rendering the note opens no file, reads no link and lists no directory", () => {
		// The module text is the stronger half: with no import and no require, the leaf has no way to reach a file.
		expect(LEAF_SRC).not.toMatch(/^\s*import\s/m);
		expect(LEAF_SRC).not.toMatch(/\brequire\s*\(|\bimport\s*\(|process\.|globalThis/);
		const names = [
			"readFileSync",
			"openSync",
			"readlinkSync",
			"readdirSync",
			"statSync",
			"lstatSync",
			"existsSync",
		] as const;
		const spies = names.map((name) => vi.spyOn(fs, name));
		syncBuiltinESMExports();
		try {
			setupNote({ seat: "terminal t16", cwd: CWD });
			setupNote({ seat: "terminal t16" });
			for (const spy of spies) expect(spy).not.toHaveBeenCalled();
		} finally {
			for (const spy of spies) spy.mockRestore();
			syncBuiltinESMExports();
		}
	});
});

describe("the setup note on same-id resume receipts (#178)", () => {
	it("[QK:SETUP-NOTE-RESUME-UNOBSERVED] every resume-unobserved arm (tmux, Herdr, Herdr Core × pi, Claude Code) ends with the note, naming that receipt's own seat and requested start cwd", () => {
		for (const arm of UNOBSERVED) {
			const rendered = text(arm.result);
			expect(rendered, arm.name).toContain("OBSERVATION receipt: resume-unobserved");
			expect(rendered.endsWith(setupNote({ seat: arm.seat, cwd: CWD })), arm.name).toBe(true);
			expect(rendered.split(MARK).length, arm.name).toBe(2);
		}
	});

	it("[QK:SETUP-NOTE-RESUME-OBSERVED-CLEAN] an observed arm keeps its existing receipt and carries no note: no setup state is inferred from a socket that answered or a receiver that re-armed", () => {
		for (const arm of OBSERVED) expect(text(arm.result), arm.name).not.toContain(MARK);
		// The two other silent Claude Code arms are outside the note's scope and stay as they were.
		const unreadable: ReceiverObservationReceipt = { kind: "record-unreadable", cause: "EACCES", waitedMs: 5 };
		const unread: ReceiverObservationReceipt = { kind: "pane-process-unread", cause: "no child", waitedMs: 0 };
		for (const result of [
			claude(TMUX, unreadable),
			claude(HC, unreadable),
			claude(HC, unread),
			claude(HERDR_CLAUDE, unreadable),
			claude(HERDR_CLAUDE, unread),
		]) {
			expect(text(result)).not.toContain(MARK);
		}
	});

	it("[QK:SETUP-NOTE-NOT-PI-DURABLE] a pi-durable resume receipt carries no note on any rail and in any observation, the unadopted and unobserved ones included", () => {
		expect(PI_DURABLE.length).toBe(12);
		for (const result of PI_DURABLE) {
			const rendered = text(result);
			expect(rendered).toContain("backend:  pi-durable");
			expect(rendered).not.toContain(MARK);
		}
	});

	it("[QK:SETUP-NOTE-REFUSALS-UNCHANGED] every refusal and every failed launch renders the bytes it rendered before the note existed", () => {
		const texts = REFUSALS.map(text);
		for (const t of texts) expect(t).not.toContain(MARK);
		// #186 replaced two curated ids in the one refusal that lists them. That row names the current ids and no
		// retired one; it alone is read back to the ids of bc772e22, and every other byte is still bc772e22's.
		const listing = texts.filter((t) => t.includes("claude-opus-5-6") || t.includes("claude-sonnet-5-6"));
		expect(listing).toHaveLength(1);
		expect(listing[0]).toContain("claude-sonnet-5-6");
		expect(listing[0]).toContain("claude-opus-5-6");
		for (const t of texts) expect(t).not.toMatch(/claude-(opus|sonnet)-5-5/);
		const asThen = texts
			.map((t) => (t === listing[0] ? t.replace(/claude-(opus|sonnet)-5-6/g, "claude-$1-5-5") : t))
			.join("\n\u0000\n");
		expect(createHash("sha256").update(asThen).digest("hex")).toBe(REFUSALS_SHA256_AT_BC772E22);
	});
});
