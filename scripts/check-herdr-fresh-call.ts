/**
 * check-herdr-fresh-call — deterministic gate for the #116 herdr launch rail core
 * (`pi-extensions/lib/herdr-fresh-call.ts`).
 *
 * SCOPE DISCIPLINE, same as its S1 sibling: only what is decidable WITHOUT a herdr binary —
 * argv grammar, the option-G encoding, response parsing, the reject vocabulary, the
 * conditional-close matrix, the receipt shape, and the import fence that keeps the two rails
 * separately deletable. There is no fake herdr executable and no fake server here
 * (`scripts/check-mux-placement.ts:6-9` refuses a fake tmux for the reason that applies twice
 * as hard to a stand-in server: it would agree with whatever we believed the day we wrote it).
 * The real-binary half is an isolated private server, and that is c2.
 *
 * Every JSON literal below is a payload recorded from herdr 0.9.0 — the pane/tab replies on
 * 2026-09-15, the agent_started reply on 2026-09-14. Field sets and shapes are verbatim. Where
 * two replies have to describe the SAME sibling, the coordinates of the start recording are
 * carried into the tab recording, and that splice is stated here rather than implied: a fixture
 * whose two halves named different panes could not test the binding between them at all.
 *
 * Each claim carries its QK token on exactly ONE assertion.
 *
 *   HFC-RAIL-IMPORT-FENCE       the module imports no mux and no entwurf module
 *   HFC-PILOT-CLOSED            a non-pilot backend is a pre-mutation named reject, with no
 *                               tmux fallback anywhere in the module
 *   HFC-TMUX-PLACEMENT-REFUSED  a tmux seat input inside herdr is refused by name, never ignored
 *   HFC-ENCODE-ROUNDTRIP        the encoded argv decodes back to the exact prompt, bytes intact
 *   HFC-ENCODE-NO-CONTROL       the encoded argv carries zero Unicode Cc — including the C1
 *                               block and DEL, which JSON.stringify leaves literal
 *   HFC-ENCODE-MAX-TASK         a maximum public task encodes and stays Cc-free
 *   HFC-CODEX-CWD-NO-FALLBACK   a known Codex caller with no record cwd is refused on the agent-start
 *                               branch — its process directory is never read, no herdr call is made
 *   HFC-PREMUTATION-ONLY        every refusal happens before the first herdr call
 *   HFC-CALLER-WORKSPACE        the caller's workspace comes from herdr's own answer about the
 *                               caller's own pane, never from parsing a pane id, and an
 *                               unusable answer refuses instead of defaulting
 *   HFC-CALLER-PANE-BOUND       that answer must be ABOUT the pane we asked about — a readable
 *                               reply describing another pane is refused by its own name
 *   HFC-TAB-HALVES-AGREE        the tab-create reply's two halves name the same tab and the
 *                               same workspace, and absent is disagreement, not optionality
 *   HFC-CREATE-OUTCOME-HONEST   a failed tab create says whether anything EXISTS, and never
 *                               spells "nothing happened" as an unreclaimed orphan
 *   HFC-TAB-ARGV                the one placement policy — a new tab in the caller's workspace,
 *                               focus left alone, cwd literal, identity scrubbed explicitly
 *   HFC-START-ARGV              backend argv rides after `--`, under the requested kind
 *   HFC-AGENT-NAME-OPAQUE       the herdr agent name is derived from the nonce and is valid
 *                               under herdr's own name rule
 *   HFC-PARSE-STRICT            a payload that is not the measured shape is declined, never
 *                               half-believed
 *   HFC-PANE-ID-OPAQUE          a `pA`-style pane id survives untouched — no decimal parser
 *   HFC-RECEIPT-NO-ADDRESS      the receipt carries no garden id, native session id, screen
 *                               text or herdr view judgement
 *   HFC-CLOSE-WITHIN-GENERATION a close needs id AND terminal match AND no agent session
 *   HFC-CLOSE-REFUSES-OCCUPIED  a pane herdr says an AGENT is in is never closed, whether or not
 *                               anybody has reported that agent's session id
 *   HFC-ORPHAN-NAMED            every failed reclaim names its reason instead of going quiet
 *   HFC-INPUT-PARITY            the caller-facing input contract is the SHARED one, word for word
 *   HFC-CWD-CALLER-DEFAULT      an omitted cwd is sent as the CALLER's directory (process dir, or a
 *                               known Codex caller's record dir), never left to herdr's default
 *   HFC-CWD-EMPTY-IS-OMITTED    `cwd: ""` means "no cwd requested", as it does on the other rail
 *   HFC-CWD-HASH-IS-DATA        a `#` in the start directory is DATA here — the tmux rail's
 *                               format-token refusal is not imported, because its reason is
 *                               false on a rail with no format expansion
 *   HFC-TAB-OCCUPIED            a new tab whose initial pane holds an agent does not get started into
 *   HFC-START-PANE-BINDING      a start that reports a different pane/terminal is a named failure
 *   HFC-WITNESS-SETTLED-BY-READ a start whose reply carries no agent session is SETTLED by
 *                               bounded read-only re-reads of the EXACT agent name, never by a
 *                               listing and never by a keystroke
 *   HFC-WITNESS-ABSENCE-KEEPS   the settle window expiring is a SUCCESSFUL launch carrying an
 *                               `unavailable` witness — it closes nothing. `[측정 oracle
 *                               2026-09-18]` the shape this replaces closed a pane holding a live
 *                               Claude Code child 0.585s after that child wrote its birth record
 *   HFC-WITNESS-DRIFT-VANISHED  a readable reply about a DIFFERENT agent is the one failure this
 *                               stage can name, and only it may reach the reclaim
 *   HFC-START-ARGV-FIDELITY     the echoed argv must be exactly what we asked herdr to compose
 *   HERDR-RUNNER-NONBLOCKING    a herdr call in flight does NOT hold the caller's event loop —
 *                               proved against a REAL child process while a REAL socket round
 *                               trip and a timer are serviced in the same process
 *   HERDR-RUNNER-TIMEOUT-KILLS  the bound kills the child and settles once, and the child is
 *                               observed dead afterwards
 *   HERDR-RUNNER-OUTPUT-BOUNDED a runaway child is cut off at the cap instead of being buffered
 *                               without limit
 */

import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { composeFreshCallFraming } from "../pi-extensions/lib/fresh-call-composition.ts";
import {
	argvMatchesRequest,
	buildHerdrAgentGetArgs,
	buildHerdrAgentStartArgs,
	buildHerdrPaneCloseArgs,
	buildHerdrPaneGetArgs,
	buildHerdrTabCreateArgs,
	classifyHerdrCwd,
	containsControlChar,
	createHerdrRunner,
	decideConditionalClose,
	encodeBirthPrompt,
	HERDR_AGENT_SESSION_POLL_MS,
	HERDR_AGENT_SESSION_SETTLE_MS,
	HERDR_AGENT_START_BACKENDS,
	HERDR_CLI_TIMEOUT_MS,
	HERDR_FRESH_CALL_BACKENDS,
	HERDR_FRESH_CALL_OPENING_LINE,
	HERDR_LAYOUT_LAUNCH_BACKENDS,
	HERDR_MAX_OUTPUT_BYTES,
	HERDR_START_READY_MS,
	HERDR_START_TIMEOUT_MS,
	HERDR_TASK_LITERAL_INSTRUCTION,
	type HerdrClock,
	type HerdrRun,
	herdrAgentNameFromNonce,
	herdrFreshCall,
	parseHerdrAgentStartResponse,
	parseHerdrPaneGetResponse,
	parseHerdrTabCreateResponse,
	readHerdrErrorCode,
	rejectTmuxPlacementInHerdrContext,
	renderHerdrFreshCall,
	type SpawnFn,
} from "../pi-extensions/lib/herdr-fresh-call.ts";

const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MODULE = "pi-extensions/lib/herdr-fresh-call.ts";
const MODULE_SRC = fs.readFileSync(path.join(REPO_DIR, MODULE), "utf8");
/** #157 A-L1: the two pi-durable leaves the herdr layout branch imports, by their import specifier. */
const PI_DURABLE_LEAVES: readonly string[] = ["./pi-durable-fresh-preflight.ts", "./pi-durable-runtime.ts"];

let passed = 0;
function ok(label: string, cond: boolean): void {
	assert.ok(cond, label);
	console.log(`  ok    ${label}`);
	passed++;
}

/** Verbatim `tab create` reply shape, herdr 0.9.0, 2026-09-15 — the new tab AND its initial pane
 * in one reply, which is why this rail never goes looking for "the new one". */
const TAB_OK = JSON.stringify({
	id: "cli:tab:create",
	result: {
		root_pane: {
			agent_status: "unknown",
			cwd: "/home/junghan/repos/gh/entwurf",
			focused: false,
			pane_id: "w7:p7",
			revision: 0,
			tab_id: "w7:t1",
			terminal_id: "term_65b6e1ce2b3db16",
			workspace_id: "w7",
		},
		tab: {
			agent_status: "unknown",
			focused: false,
			label: "1",
			number: 1,
			pane_count: 1,
			tab_id: "w7:t1",
			workspace_id: "w7",
		},
		type: "tab_created",
	},
});

/** Verbatim `pane get` reply shape, same day. Used for BOTH reads this rail makes: the caller's
 * own pane (where the workspace comes from) and the reclaim's within-generation proof. */
const PANE_OK = JSON.stringify({
	id: "cli:pane:get",
	result: {
		pane: {
			agent_status: "unknown",
			cwd: "/home/junghan/repos/gh/entwurf",
			focused: true,
			pane_id: "w7:p7",
			revision: 1,
			tab_id: "w7:t1",
			terminal_id: "term_65b6e1ce2b3db16",
			workspace_id: "w7",
		},
		type: "pane_info",
	},
});

/** The CALLER's own pane — a different pane in the same workspace, which is the whole point. */
const CALLER_PANE_OK = PANE_OK.replace('"w7:p7"', '"w7:p1"').replace("term_65b6e1ce2b3db16", "term_65b6e1ce2b3db00");

/** Verbatim `agent start` reply for the claude axis, same day. */
const START_OK = JSON.stringify({
	id: "cli:agent:start",
	result: {
		agent: {
			agent: "claude",
			agent_session: {
				agent: "claude",
				kind: "id",
				source: "herdr:claude",
				value: "e3093930-9113-4c3e-b9d0-672803d38fd8",
			},
			agent_status: "idle",
			interactive_ready: true,
			pane_id: "w7:p7",
			tab_id: "w7:t1",
			terminal_id: "term_65b6e1ce2b3db16",
			terminal_title: "✳ Claude Code",
			workspace_id: "w7",
		},
		argv: ["claude"],
		type: "agent_started",
	},
});

/**
 * `herdr agent get <name>` — the read the settle window makes. Shape from `AgentInfo`
 * (`[file:line @ c77af189]` `src/api/schema/agents.rs:187-215`), coordinates spliced to the START
 * recording above so the two replies describe the SAME sibling; a fixture whose halves named
 * different agents could not test the binding between them.
 *
 * Built as a FUNCTION of what herdr has been told so far, because that is the whole subject here:
 * the same agent, same pane, same terminal, with and without a session report.
 */
function agentGetReply(options: {
	session: boolean;
	paneId?: string;
	terminalId?: string;
	agent?: string;
	/** Answer WITHOUT the fields that bind a reply to our pane — a reply we cannot rebind on. */
	omitBinding?: boolean;
}): string {
	return JSON.stringify({
		id: "cli:agent:get",
		result: {
			agent: {
				agent: options.agent ?? "claude",
				...(options.session
					? {
							agent_session: {
								agent: "claude",
								kind: "id",
								source: "herdr:claude",
								value: "e3093930-9113-4c3e-b9d0-672803d38fd8",
							},
						}
					: {}),
				agent_status: "idle",
				interactive_ready: true,
				...(options.omitBinding ? {} : { name: herdrAgentNameFromNonce(NONCE) }),
				pane_id: options.paneId ?? "w7:p7",
				...(options.omitBinding ? {} : { tab_id: "w7:t1" }),
				terminal_id: options.terminalId ?? "term_65b6e1ce2b3db16",
				workspace_id: "w7",
			},
			type: "agent_info",
		},
	});
}

/**
 * The two halves of "this pane is not empty", each on its own.
 *
 * They exist separately because collapsing them is the defect: a pane with an AGENT and no session
 * report is precisely the live Claude Code child the old predicate closed, and a pane with a
 * session and no agent label is how the same predicate used to be the only refusal. Both are
 * derived from the recorded `PANE_OK` so nothing but the contested key differs.
 */
const PANE_WITH_AGENT_ONLY = PANE_OK.replace('"agent_status":"unknown"', '"agent":"claude","agent_status":"idle"');
const PANE_WITH_SESSION_ONLY = PANE_OK.replace(
	'"agent_status":"unknown"',
	'"agent_session":{"agent":"claude","kind":"id","source":"herdr:claude","value":"e3093930-9113-4c3e-b9d0-672803d38fd8"},"agent_status":"unknown"',
);

/** Verbatim failure envelope — measured against a NONEXISTENT pane, so nothing was created. */
const START_ERR = JSON.stringify({
	error: { code: "invalid_agent_argument", message: "agent arguments cannot be encoded safely for the target shell" },
	id: "cli:agent:start",
});

const CALLER = "20260914T174741-2e9ba9";
const NONCE = "mux-fresh-call-0123456789abcdef01234567";
const HERDR_ENV = { HERDR_ENV: "1", HERDR_BIN_PATH: "/home/operator/.local/bin/herdr", HERDR_PANE_ID: "w7:p1" };

type ScriptedReply =
	| { status: number; stdout?: string; stderr?: string }
	| ((args: readonly string[]) => { status: number; stdout?: string; stderr?: string });

/** A runner that records what it was asked and answers from a fixed script. A reply may be a
 * FUNCTION of the request, which is how the start fixture echoes an argv the way herdr does
 * (`src/app/agents.rs:197-199`: canonical executable + our args) instead of a frozen literal
 * that could never drift and therefore could never be checked. */
function scriptedRun(replies: readonly ScriptedReply[]): { run: HerdrRun; calls: string[][] } {
	const calls: string[][] = [];
	let index = 0;
	const run: HerdrRun = (args) => {
		calls.push([...args]);
		const entry = replies[index++] ?? { status: 1 };
		const reply = typeof entry === "function" ? entry(args) : entry;
		// A PROMISE, like the production runner: the rail must await every herdr call, and a
		// fixture that answered synchronously would let a blocking regression stay green here.
		return Promise.resolve({ status: reply.status, stdout: reply.stdout ?? "", stderr: reply.stderr ?? "" });
	};
	return { run, calls };
}

/**
 * A clock the settle window can be driven through without spending it.
 *
 * `sleep` does not wait — it ADVANCES the clock by exactly what it was asked for. So a cell that
 * exhausts the whole 5s window costs nothing in wall time while still walking the same number of
 * polls production would. A gate that slept for real would either be slow or would have to shrink
 * the bound it is testing, and a bound shrunk for a test is a different bound.
 */
function fakeClock(): HerdrClock & { readonly elapsed: () => number } {
	let ms = 1_000_000;
	const start = ms;
	return {
		now: () => ms,
		sleep: (by) => {
			ms += by;
			return Promise.resolve();
		},
		elapsed: () => ms - start,
	};
}

/** herdr's own echo: the canonical executable for the requested kind, then everything after `--`. */
function startReplyEchoingArgv(base: string, executable = "claude"): ScriptedReply {
	return (args) => {
		const parsed = JSON.parse(base) as { result: { argv: string[] } };
		parsed.result.argv = [executable, ...args.slice(args.indexOf("--") + 1)];
		return { status: 0, stdout: JSON.stringify(parsed) };
	};
}

/** Records the calls a refusal should never make. It RETURNS rather than throws: a throw would
 * end the gate with a message carrying no QK token, and a kill that cannot be attributed to its
 * claim is not a kill. */
function neverRun(): { run: HerdrRun; calls: string[][] } {
	const calls: string[][] = [];
	const run: HerdrRun = (args) => {
		calls.push([...args]);
		return Promise.resolve({ status: 1, stdout: "", stderr: "" });
	};
	return { run, calls };
}

async function main(): Promise<void> {
	console.log("[check-herdr-fresh-call]");

	// ── the fence ────────────────────────────────────────────────────────────────────────
	const code = MODULE_SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
	const specifiers = [...MODULE_SRC.matchAll(/^import\s[^;]*?from\s+"([^"]+)";$/gm)].map((m) => m[1]);
	ok(
		"[QK:HFC-RAIL-IMPORT-FENCE] the herdr rail imports only node builtins, the neutral composition leaf, the callback-env pair, the dependency-free rails DECLARATION leaf, and the two pi-durable preflight/runtime leaves whose own imports are node builtins or each other — one mux or entwurf import here would re-couple the two rails and make either one undeletable",
		specifiers.length > 0 &&
			specifiers.every(
				(s) =>
					s.startsWith("node:") ||
					s === "./fresh-call-composition.ts" ||
					s === "./callback-env.ts" ||
					// #116 A7 — the ONE place the backend tuple and the per-backend model syntax
					// example are written, shared with the status pane and the install narration.
					// It imports nothing itself, so admitting it couples this rail to a constant
					// rather than to another rail; the mux/entwurf ban below is untouched.
					s === "../../scripts/herdr-rails.mjs" ||
					// #157 A-L1 — the herdr layout branch runs pi-durable's own unit/carrier/SDK
					// preflight and package-layout probe. Admitted as LEAVES only: their own imports
					// are checked below, so neither can carry a mux or entwurf import in transitively.
					PI_DURABLE_LEAVES.includes(s) ||
					// #178 — the setup note a launch receipt ends with. Admitted as a leaf that imports
					// NOTHING (checked below), so it couples this rail to two lines of text and to no rail.
					s === "./setup-note.ts",
			) &&
			!/^import\s/m.test(fs.readFileSync(path.join(REPO_DIR, "pi-extensions/lib/setup-note.ts"), "utf8")) &&
			PI_DURABLE_LEAVES.every((leaf) =>
				[
					...fs
						.readFileSync(path.join(REPO_DIR, "pi-extensions/lib", leaf), "utf8")
						.matchAll(/^import\s[^;]*?from\s+"([^"]+)";$/gm),
				].every((m) => m[1].startsWith("node:") || PI_DURABLE_LEAVES.includes(m[1])),
			) &&
			!/from\s+"\.\/(mux-|entwurf-)/.test(code),
	);
	// tmux is NAMED in this module, and only in one place: the refusal of a tmux seat input.
	// That is the opposite of a fallback, so the guard pins WHERE the word may appear rather
	// than banning it — a banned word would have pushed the refusal into silence.
	// The reject-hint table is caller-facing prose whose JOB is to explain the tmux-seat refusal,
	// so it is excluded from the scan the same way comments are: what must not contain tmux is the
	// launch path, not the sentence telling an operator why their seat was refused.
	const hintTable = code.slice(code.indexOf("const HERDR_REJECT_HINT"), code.indexOf("function renderRecovery"));
	const tmuxLines = code
		.replace(hintTable, "")
		.split("\n")
		.filter((line) => /tmux/i.test(line));
	ok(
		"[QK:HFC-PILOT-CLOSED] the agent-start set is exactly pi + claude-code, the layout set exactly pi-durable (#157 A-L1), and the admitted aggregate exactly their union in that order — and tmux appears in this module ONLY as the refusal of a tmux seat, never as a fallback launch",
		HERDR_AGENT_START_BACKENDS.length === 2 &&
			HERDR_AGENT_START_BACKENDS.includes("pi") &&
			HERDR_AGENT_START_BACKENDS.includes("claude-code") &&
			HERDR_LAYOUT_LAUNCH_BACKENDS.length === 1 &&
			HERDR_LAYOUT_LAUNCH_BACKENDS[0] === "pi-durable" &&
			JSON.stringify(HERDR_FRESH_CALL_BACKENDS) === JSON.stringify(["pi", "claude-code", "pi-durable"]) &&
			tmuxLines.length > 0 &&
			tmuxLines.every((line) => /tmux-rejected|tmuxSession|rejectTmuxPlacementInHerdrContext|tmuxPlacement/.test(line)),
	);

	// ── option G encoding ────────────────────────────────────────────────────────────────
	// An encoder that refuses and an encoder that throws are the same thing to a caller: no
	// faithful argv. Both land on the claim's own assertion rather than ending the gate with
	// an unattributable stack.
	//
	// WHAT MOVED HERE (#116, 2026-09-17). The whole first turn used to be one JSON literal behind
	// "follow the decoded instructions", and `[GLG 직접, 날것 PC]` a Sonnet 5 sibling refused exactly
	// that shape. Now the FRAMING is folded to one line as prose and only the operator's TASK is a
	// literal, so the round-trip claim is about the task — which is the half that actually carries
	// bytes somebody wrote — while the framing gets its own claim about surviving the fold verbatim.
	const FRAMING = composeFreshCallFraming({
		backend: "claude-code",
		model: "claude-sonnet-5-5",
		callerGardenId: "20260101T010101-aaaaaa",
		nonce: "mux-fresh-call-deadbeefdeadbeefdeadbeef",
		openingLine: HERDR_FRESH_CALL_OPENING_LINE,
	});
	const decodeOrNull = (task: string): string | null => {
		try {
			const result = encodeBirthPrompt(FRAMING, task);
			if (!result.ok) return null;
			const at = result.argv.indexOf(HERDR_TASK_LITERAL_INSTRUCTION);
			if (at === -1) return null;
			const decoded: unknown = JSON.parse(result.argv.slice(at + HERDR_TASK_LITERAL_INSTRUCTION.length));
			return typeof decoded === "string" ? decoded : null;
		} catch {
			return null;
		}
	};
	const argvOrNull = (task: string): string | null => {
		try {
			const result = encodeBirthPrompt(FRAMING, task);
			return result.ok ? result.argv : null;
		} catch {
			return null;
		}
	};

	const multiline = 'line one\nline two\ttabbed\n"quoted" and \\backslash\n한글 — em dash';
	ok(
		"[QK:HFC-ENCODE-ROUNDTRIP] the operator's TASK decodes back byte for byte — every newline, tab, quote, backslash and non-ASCII character, with no trim and no normalisation",
		decodeOrNull(multiline) === multiline,
	);
	const plainArgv = argvOrNull("do the thing");
	ok(
		"[QK:HFC-FRAMING-IS-PROSE] the framing rides as PLAIN PROSE folded onto one line — every composed sentence survives the fold verbatim and in order, and nothing asks the sibling to decode its instructions",
		plainArgv !== null &&
			FRAMING.filter((line) => line.length > 0).every((line) => plainArgv.includes(line)) &&
			FRAMING.filter((line) => line.length > 0).reduce<{ ok: boolean; at: number }>(
				(acc, line) => {
					const at = plainArgv.indexOf(line, acc.at);
					return { ok: acc.ok && at >= acc.at, at: at + line.length };
				},
				{ ok: true, at: 0 },
			).ok &&
			!/decoded instructions|as if they were this message/i.test(plainArgv) &&
			!/Do not inspect environment variables/i.test(plainArgv),
	);
	const c1Task = "head\u0085middle\u009fdel\u007ftail";
	const c1Argv = argvOrNull(c1Task);
	ok(
		"[QK:HFC-ENCODE-NO-CONTROL] the whole argv carries zero Unicode Cc — JSON.stringify leaves DEL and the C1 block LITERAL, and herdr refuses an argument containing any of them",
		containsControlChar(c1Task) && c1Argv !== null && !containsControlChar(c1Argv) && decodeOrNull(c1Task) === c1Task,
	);
	// A control character in the FRAMING is the rail's own input, not the caller's — it is refused
	// rather than escaped, because the framing is prose and an escape would be read as text.
	ok(
		"[QK:HFC-FRAMING-CONTROL-REFUSED] a control character in the rail's own framing is a named refusal, never silently escaped into the prose a sibling reads",
		(() => {
			const bad = encodeBirthPrompt([...FRAMING, "tail\u0007bell"], "task");
			return !bad.ok && bad.reason === "herdr-argv-control-character";
		})(),
	);
	// 16000 is the public task cap the delivery surface mirrors; the worst case is every
	// character needing a six-byte \uXXXX escape.
	const maxTask = "\n한\u009f".repeat(5333) + "a";
	const maxArgv = argvOrNull(maxTask);
	ok(
		"[QK:HFC-ENCODE-MAX-TASK] a maximum-length public task encodes, stays Cc-free and still round-trips — the escape pass has no length cliff",
		maxTask.length === 16000 && maxArgv !== null && !containsControlChar(maxArgv) && decodeOrNull(maxTask) === maxTask,
	);

	// ── argv grammar ─────────────────────────────────────────────────────────────────────
	// Pure builders are checked before full launch paths so a framing mutant is attributed to
	// its own contract rather than making an earlier integration success cell fail first.
	const tabCallback = {
		target: "20260101T010101-aaaaaa",
		nonce: "mux-fresh-call-deadbeefdeadbeefdeadbeef",
	};
	const tabArgs = buildHerdrTabCreateArgs({ workspaceId: "w7", cwd: "/repo/dir", callback: tabCallback });
	// The SPECIFIC claim runs before the umbrella one. `ok` throws, so the first red assertion is
	// the only one a mutant run ever prints: with the exact-argv cell first, the callback-pair
	// mutant died on the whole-argv claim below and never reached its own — a WRONG-REASON that
	// qualification is exactly there to catch. Order is the fix; both cells keep their subject,
	// and the argv cell keeps its own mutant, which drops `--no-focus` and this cell cannot see.
	ok(
		"[QK:HFC-CALLBACK-ENV] the launcher-computed callback pair rides as two more --env assignments beside the scrub",
		tabArgs.includes("ENTWURF_CALLBACK_TARGET=20260101T010101-aaaaaa") &&
			tabArgs.includes("ENTWURF_CALLBACK_NONCE=mux-fresh-call-deadbeefdeadbeefdeadbeef"),
	);
	ok(
		"[QK:HFC-TAB-ARGV] one placement policy — a NEW TAB in the caller's own workspace, named explicitly so herdr cannot default it to the focused one, focus left alone, cwd carried literally, and BOTH identity carriers scrubbed by explicit repeated --env",
		tabArgs.join(" ") ===
			"tab create --workspace w7 --no-focus --cwd /repo/dir --env PI_SESSION_ID= --env PI_AGENT_ID= --env ENTWURF_CALLBACK_TARGET=20260101T010101-aaaaaa --env ENTWURF_CALLBACK_NONCE=mux-fresh-call-deadbeefdeadbeefdeadbeef",
	);
	ok(
		"a cwd-free tab create omits --cwd entirely rather than sending an empty value, and the rail adds no layout axis of its own — no label, no ratio, no direction",
		!buildHerdrTabCreateArgs({ workspaceId: "w7", callback: tabCallback }).includes("--cwd") &&
			!tabArgs.includes("--label") &&
			!tabArgs.includes("--ratio") &&
			!tabArgs.includes("--direction"),
	);
	const startArgs = buildHerdrAgentStartArgs({
		agentName: "entwurf-abc",
		kind: "claude",
		paneId: "w7:pA",
		backendArgs: ["PROMPT", "--model=opus"],
	});
	// `[측정 2026-09-17, oracle, LIVE]` this flag was missing and herdr used its own 30s default: a
	// cold Claude Code start outran it, and a healthy sibling came back as `herdr: timeout` over an
	// unreclaimed pane. The two bounds must also stay ordered — herdr has to expire FIRST, or our
	// process kill lands instead and the named reason is lost.
	//
	// Asserted BEFORE the exact-argv cell below: that cell spells the whole command out, so it
	// would fail first on a missing flag and take this claim's attribution with it.
	ok(
		"[QK:HFC-START-READY-BOUND] the start carries an EXPLICIT readiness timeout, and it expires before our own process bound so herdr's named answer is the one we report",
		// Deliberately NOT asserting where `--` sits: that separator is HFC-START-ARGV's claim, and
		// reading it here would make a mutant of THAT contract fail on THIS token.
		startArgs.includes("--timeout") &&
			startArgs[startArgs.indexOf("--timeout") + 1] === String(HERDR_START_READY_MS) &&
			HERDR_START_READY_MS < HERDR_START_TIMEOUT_MS,
	);
	ok(
		"[QK:HFC-START-ARGV] the backend's own argv rides after `--`, under the REQUESTED kind and the initial pane of the tab just created",
		startArgs.join(" ") ===
			`agent start entwurf-abc --kind claude --pane w7:pA --timeout ${HERDR_START_READY_MS} -- PROMPT --model=opus`,
	);
	ok(
		"pane get and pane close take a POSITIONAL pane id — measured: `--pane` is a usage error on both",
		buildHerdrPaneGetArgs("w7:pA").join(" ") === "pane get w7:pA" &&
			buildHerdrPaneCloseArgs("w7:pA").join(" ") === "pane close w7:pA",
	);

	// ── refusals happen before anything exists ───────────────────────────────────────────
	ok(
		'[QK:HFC-TMUX-PLACEMENT-REFUSED] ANY defined placement object is refused by name — `{}` and `{tmuxSession:""}` too, because reading the member instead of the object would give a caller who asked for a seat and mistyped it a default-placed sibling under a green receipt',
		rejectTmuxPlacementInHerdrContext({ tmuxSession: "org" }) === "herdr-placement-tmux-rejected" &&
			rejectTmuxPlacementInHerdrContext({}) === "herdr-placement-tmux-rejected" &&
			rejectTmuxPlacementInHerdrContext({ tmuxSession: "" }) === "herdr-placement-tmux-rejected" &&
			rejectTmuxPlacementInHerdrContext(undefined) === null,
	);
	const base = { backend: "pi", model: "openai-codex/gpt-5.6-sol", task: "do it", callerGardenId: CALLER } as const;
	// #157 A-L1x: placed BEFORE the pre-mutation loop on purpose — `ok` throws at the first failure, and
	// a fallback in the shared cwd chooser must be named by THIS claim. The loop's own Codex row below is
	// kept; without this cell it would see the same defect first, as a herdr call.
	ok(
		"[QK:HFC-CODEX-CWD-NO-FALLBACK] an agent-start call from a known Codex caller whose record carries no cwd — absent or empty — and with no cwd requested is refused as `codex-caller-cwd-unavailable` with this process's directory (the app-server's) never read and the herdr CLI never invoked, never opened wherever this process happens to be",
		await (async () => {
			const processDir = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-herdr-codex."));
			let processCwdReads = 0;
			const callerProcessCwd = (): string => {
				processCwdReads += 1;
				return processDir;
			};
			const variants: Parameters<typeof herdrFreshCall>[0][] = [
				{ ...base, callerIsCodex: true },
				{ ...base, callerIsCodex: true, callerCwd: "" },
			];
			try {
				for (const params of variants) {
					const { run, calls } = neverRun();
					const result = await herdrFreshCall(params, run, HERDR_ENV, NONCE, undefined, { callerProcessCwd });
					if (result.ok || result.reason !== "codex-caller-cwd-unavailable" || calls.length !== 0) return false;
				}
				return processCwdReads === 0;
			} catch {
				// A throw here must still end the gate on THIS claim's token, never before it.
				return false;
			} finally {
				fs.rmSync(processDir, { recursive: true, force: true });
			}
		})(),
	);
	const refusals: [string, Parameters<typeof herdrFreshCall>[0], NodeJS.ProcessEnv, string][] = [
		["herdr-context-missing", { ...base }, {}, "herdr-context-missing"],
		["caller pane", { ...base }, { HERDR_ENV: "1", HERDR_BIN_PATH: "/x/herdr" }, "herdr-caller-pane-missing"],
		["backend", { ...base, backend: "codex" }, HERDR_ENV, "herdr-backend-unsupported"],
		["tmux seat", { ...base, placement: { tmuxSession: "org" } }, HERDR_ENV, "herdr-placement-tmux-rejected"],
		["cwd", { ...base, cwd: "relative/dir" }, HERDR_ENV, "cwd-not-absolute"],
		// #157 A-L1x: an agent-start call with no cwd from a known Codex caller whose record has none —
		// refused before any herdr call, never sent to this process's (the app-server's) directory.
		["codex caller, no record cwd", { ...base, callerIsCodex: true }, HERDR_ENV, "codex-caller-cwd-unavailable"],
	];
	// The five INPUT reasons are owned by HFC-INPUT-PARITY below, which asserts both their
	// words and that they too reach no CLI. Splitting them keeps each mutant attributable: a
	// defect in "nothing runs yet" and a defect in "which word" are different repairs.
	let everyRefusalPreMutation = true;
	for (const [, params, env, expected] of refusals) {
		const { run, calls } = neverRun();
		const result = await herdrFreshCall(params, run, env, NONCE);
		if (result.ok || result.reason !== expected || calls.length !== 0) everyRefusalPreMutation = false;
	}
	ok(
		"[QK:HFC-PREMUTATION-ONLY] the rail-shaped refusals — context, caller pane, backend, tmux seat, cwd, a Codex caller with no record cwd — are decided with the herdr CLI never invoked, so a refused call leaves no tab behind",
		everyRefusalPreMutation,
	);

	// ── where the sibling is placed comes from herdr, not from a pane id's shape ─────────
	ok(
		"[QK:HFC-CALLER-PANE-BOUND] the caller pane-get answer must be ABOUT the pane we asked about — a readable reply describing a DIFFERENT pane is refused by its own name rather than folded into `unparsable`, because its workspace is not evidence about this caller and believing it is the same silent relocation, arriving through the read instead of through an omitted --workspace",
		await (async () => {
			const { run, calls } = scriptedRun([{ status: 0, stdout: PANE_OK }]);
			const drifted = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE);
			return (
				!drifted.ok &&
				drifted.reason === "herdr-caller-pane-drift" &&
				calls.length === 1 &&
				calls[0].join(" ") === "pane get w7:p1"
			);
		})(),
	);

	ok(
		"[QK:HFC-CALLER-WORKSPACE] the new tab's workspace is read from herdr's OWN answer about the caller's own pane — and when that answer is unusable the call REFUSES, because omitting --workspace still succeeds and puts the sibling in whatever workspace happens to be focused",
		await (async () => {
			const cases: [ScriptedReply, string][] = [
				[
					{ status: 1, stderr: '{"error":{"code":"pane_not_found"},"id":"cli:pane:get"}' },
					"herdr-caller-pane-get-failed",
				],
				[{ status: 0, stdout: "usage: herdr pane get <pane_id>" }, "herdr-caller-pane-unparsable"],
				[
					{ status: 0, stdout: CALLER_PANE_OK.replace(',"workspace_id":"w7"', "").replace('"workspace_id":"w7",', "") },
					"herdr-caller-workspace-missing",
				],
			];
			for (const [reply, expected] of cases) {
				const { run, calls } = scriptedRun([reply]);
				const result = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE);
				// Exactly ONE herdr call, and it is the read. Nothing was created to reclaim, which
				// is why these are refusals and not launch failures.
				if (result.ok || result.reason !== expected) return false;
				if (calls.length !== 1 || calls.join(" ") !== "pane,get,w7:p1") return false;
			}
			// And on the happy path the workspace herdr reported is the one --workspace carries.
			const { run, calls } = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 0, stdout: TAB_OK },
				startReplyEchoingArgv(START_OK),
			]);
			const okResult = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE);
			return (
				okResult.ok &&
				calls[0].join(" ") === "pane get w7:p1" &&
				calls[1].slice(0, 4).join(" ") === "tab create --workspace w7" &&
				okResult.receipt.herdrWorkspaceId === "w7"
			);
		})(),
	);

	const name = herdrAgentNameFromNonce(NONCE);
	ok(
		"[QK:HFC-AGENT-NAME-OPAQUE] the herdr agent name is derived from the per-call nonce, valid under herdr's own [a-z][a-z0-9_-]{0,31} rule, and discloses no role, title or address",
		/^[a-z][a-z0-9_-]{0,31}$/.test(name) &&
			name === herdrAgentNameFromNonce(NONCE) &&
			name !== herdrAgentNameFromNonce(`${NONCE}x`) &&
			!name.includes(CALLER),
	);

	// ── parsing ──────────────────────────────────────────────────────────────────────────
	const tab = parseHerdrTabCreateResponse(TAB_OK);
	ok(
		"[QK:HFC-PARSE-STRICT] a payload missing any coordinate a launch needs is DECLINED whole — a half-read reply is how a launch starts believing a coordinate it never got",
		tab !== null &&
			tab.tabId === "w7:t1" &&
			tab.workspaceId === "w7" &&
			tab.rootPane.paneId === "w7:p7" &&
			tab.rootPane.terminalId === "term_65b6e1ce2b3db16" &&
			parseHerdrTabCreateResponse('{"id":"cli:tab:create","result":{"root_pane":{"pane_id":"w7:p7"}}}') === null &&
			// An EMPTY coordinate is not a coordinate. A present-but-blank field reads as
			// "herdr answered" to a `typeof` check alone, and would travel into the receipt as
			// a terminal id no conditional close could ever match.
			parseHerdrTabCreateResponse(TAB_OK.replace("term_65b6e1ce2b3db16", "")) === null &&
			parseHerdrTabCreateResponse(TAB_OK.replace('"w7:p7"', '""')) === null &&
			// The tab half, held to the same standard as the pane half.
			parseHerdrTabCreateResponse(TAB_OK.replace(/"tab_id":"w7:t1","workspace_id":"w7"\}/, '"tab_id":"w7:t1"}')) ===
				null &&
			parseHerdrTabCreateResponse(
				TAB_OK.replace('"tab_id":"w7:t1","workspace_id":"w7"}', '"tab_id":"","workspace_id":"w7"}'),
			) === null &&
			parseHerdrTabCreateResponse("usage: herdr tab create [OPTIONS]") === null &&
			parseHerdrTabCreateResponse("") === null &&
			parseHerdrPaneGetResponse(PANE_OK)?.paneId === "w7:p7" &&
			parseHerdrPaneGetResponse("") === null,
	);
	const started = parseHerdrAgentStartResponse(START_OK);
	ok(
		"the agent_started reply yields the same pane facts, and agent_session is read as PRESENCE only",
		started !== null && started.pane.paneId === "w7:p7" && started.pane.hasAgentSession === true,
	);
	ok(
		"[QK:HFC-TAB-HALVES-AGREE] the tab-create reply's two halves must name the SAME tab and the SAME workspace, and both must SAY so — absent is disagreement, not optionality, because a reply that names a tab only once cannot be checked against itself and assembling it is how a launch starts in one tab while the receipt names another",
		parseHerdrTabCreateResponse(TAB_OK) !== null &&
			// root_pane says one tab, tab says another.
			parseHerdrTabCreateResponse(
				TAB_OK.replace('"tab_id":"w7:t1","terminal_id"', '"tab_id":"w7:t9","terminal_id"'),
			) === null &&
			// …and the same for the workspace, in BOTH directions of disagreement.
			parseHerdrTabCreateResponse(
				TAB_OK.replace(
					'"terminal_id":"term_65b6e1ce2b3db16","workspace_id":"w7"',
					'"terminal_id":"term_65b6e1ce2b3db16","workspace_id":"w9"',
				),
			) === null &&
			// ABSENT on the root pane is not "optional", it is disagreement: a reply that names a
			// tab only once cannot be checked against itself, and believing it is how a launch
			// starts in one tab while the receipt names another.
			parseHerdrTabCreateResponse(TAB_OK.replace('"tab_id":"w7:t1","terminal_id"', '"terminal_id"')) === null &&
			parseHerdrTabCreateResponse(
				TAB_OK.replace(
					'"terminal_id":"term_65b6e1ce2b3db16","workspace_id":"w7"',
					'"terminal_id":"term_65b6e1ce2b3db16"',
				),
			) === null,
	);

	const opaque = parseHerdrTabCreateResponse(TAB_OK.replace('"w7:p7"', '"w7:pA"'));
	ok(
		"[QK:HFC-PANE-ID-OPAQUE] a `pA`-style pane id survives byte-identical — measured: the tenth pane is `w7:pA`, not `w7:p10`, so any decimal parser is already wrong, and this rail reads the workspace out of herdr's reply rather than off the front of an id",
		opaque !== null && opaque.rootPane.paneId === "w7:pA",
	);
	ok(
		"herdr's own error code is quoted out of its envelope rather than retyped into a vocabulary of ours that would go stale",
		readHerdrErrorCode(START_ERR) === "invalid_agent_argument" &&
			readHerdrErrorCode("usage: herdr agent start") === undefined,
	);

	// ── the launch, and what its receipt may say ─────────────────────────────────────────
	const { run, calls } = scriptedRun([
		{ status: 0, stdout: CALLER_PANE_OK },
		{ status: 0, stdout: TAB_OK },
		startReplyEchoingArgv(START_OK),
	]);
	const launched = await herdrFreshCall({ ...base, backend: "claude-code", model: "opus" }, run, HERDR_ENV, NONCE);
	const receipt = launched.ok ? launched.receipt : null;
	const receiptText = JSON.stringify(receipt ?? {});
	ok(
		"[QK:HFC-RECEIPT-NO-ADDRESS] the launch receipt carries the view and what was requested — and no garden id, no native session id, no screen text and none of herdr's own readiness judgements",
		receipt !== null &&
			receipt.herdrTabId === "w7:t1" &&
			receipt.herdrWorkspaceId === "w7" &&
			receipt.herdrPaneId === "w7:p7" &&
			receipt.herdrTerminalId === "term_65b6e1ce2b3db16" &&
			receipt.requestedKind === "claude" &&
			receipt.nonce === NONCE &&
			!("gardenId" in receipt) &&
			!("nativeSessionId" in receipt) &&
			!receiptText.includes("e3093930-9113-4c3e-b9d0-672803d38fd8") &&
			!receiptText.includes("interactive_ready") &&
			!receiptText.includes("agent_status") &&
			!receiptText.includes("Claude Code"),
	);
	ok(
		"the launch is one read and exactly two mutations — caller pane get, tab create, agent start — with the encoded one-line prompt as the first backend argument",
		calls.length === 3 &&
			calls[0].join(" ") === "pane get w7:p1" &&
			calls[1][1] === "create" &&
			calls[2][1] === "start" &&
			calls[2][calls[2].indexOf("--") + 1].startsWith(HERDR_FRESH_CALL_OPENING_LINE) &&
			calls[2][calls[2].indexOf("--") + 1].includes(HERDR_TASK_LITERAL_INSTRUCTION) &&
			!containsControlChar(calls[2][calls[2].indexOf("--") + 1]),
	);

	// ── conditional close ────────────────────────────────────────────────────────────────
	const created = { paneId: "w7:p7", terminalId: "term_65b6e1ce2b3db16" };
	const same = parseHerdrPaneGetResponse(PANE_OK);
	ok(
		"[QK:HFC-CLOSE-WITHIN-GENERATION] a close needs the SAME pane id AND the same terminal AND no agent session — measured: a server restart returns the same pane ids on different terminals, so a bare pane id is not authority to close anything",
		decideConditionalClose(created, same, false).close === true &&
			decideConditionalClose(
				created,
				parseHerdrPaneGetResponse(PANE_OK.replace("term_65b6e1ce2b3db16", "term_other")),
				false,
			).close === false &&
			decideConditionalClose(created, parseHerdrPaneGetResponse(PANE_OK.replace('"w7:p7"', '"w7:p9"')), false).close ===
				false,
	);
	ok(
		"[QK:HFC-CLOSE-REFUSES-OCCUPIED] a pane herdr says an AGENT is in is never closed, whether or not anybody has reported that agent's session id — `[측정 oracle 2026-09-18]` the predicate that read only the session id closed a pane holding a booted Claude Code child, because on that rail the id arrives through a separate hook the child makes AFTER it starts",
		decideConditionalClose(created, parseHerdrPaneGetResponse(PANE_WITH_AGENT_ONLY), false).close === false &&
			// The two facts are independent, and the occupancy one is the one that has to hold on
			// its own: a pane with an agent and NO session is exactly the live child that was killed.
			parseHerdrPaneGetResponse(PANE_WITH_AGENT_ONLY)?.hasAgentSession === false &&
			parseHerdrPaneGetResponse(PANE_WITH_AGENT_ONLY)?.agent === "claude" &&
			// And an empty pane is still closable, so this is a narrowing rather than a disabling.
			decideConditionalClose(created, same, false).close === true,
	);
	const matrix: [ReturnType<typeof decideConditionalClose>, string][] = [
		[decideConditionalClose(created, null, true), "pane-get-failed"],
		[decideConditionalClose(created, null, false), "pane-get-unparsable"],
		[
			decideConditionalClose(created, parseHerdrPaneGetResponse(PANE_OK.replace('"w7:p7"', '"w7:p9"')), false),
			"pane-id-mismatch",
		],
		[
			decideConditionalClose(
				created,
				parseHerdrPaneGetResponse(PANE_OK.replace("term_65b6e1ce2b3db16", "term_other")),
				false,
			),
			"terminal-id-mismatch",
		],
		[
			decideConditionalClose(created, parseHerdrPaneGetResponse(PANE_WITH_SESSION_ONLY), false),
			"agent-session-present",
		],
		[decideConditionalClose(created, parseHerdrPaneGetResponse(PANE_WITH_AGENT_ONLY), false), "agent-present"],
	];
	ok(
		"[QK:HFC-ORPHAN-NAMED] every way the proof can fail has its OWN name — get failed, unreadable, wrong pane, wrong terminal, an agent in the pane, someone else's session — because the operator's next move differs for each",
		matrix.every(([decision, reason]) => decision.close === false && decision.reason === reason) &&
			new Set(matrix.map(([, reason]) => reason)).size === 6,
	);

	const failing = scriptedRun([
		{ status: 0, stdout: CALLER_PANE_OK },
		{ status: 0, stdout: TAB_OK },
		{ status: 1, stderr: START_ERR },
		{ status: 0, stdout: PANE_OK },
		{ status: 0 },
	]);
	const failed = await herdrFreshCall(
		{ ...base, backend: "claude-code", model: "opus" },
		failing.run,
		HERDR_ENV,
		NONCE,
	);
	ok(
		"a start that fails after the tab was created reclaims the pane conditionally, quotes herdr's own error code, and reports the reclaim in the same breath — and the close is the PANE we own, never `tab close`, which takes a bare tab id and would take a stranger's pane with it",
		!failed.ok &&
			failed.reason === "herdr-agent-start-failed" &&
			"herdrErrorCode" in failed &&
			failed.herdrErrorCode === "invalid_agent_argument" &&
			"recovery" in failed &&
			failed.recovery.outcome === "closed" &&
			failing.calls.length === 5 &&
			failing.calls[4].join(" ") === "pane close w7:p7" &&
			!failing.calls.some((call) => call[0] === "tab" && call[1] === "close"),
	);
	ok(
		"[QK:HFC-CREATE-OUTCOME-HONEST] a failed tab create reports whether anything EXISTS, and the header never claims more than the recovery knows — herdr's OWN error envelope means it declined before making a tab (`none`), while a nonzero status with no envelope is OUR bound cutting the call off and a tab MAY be sitting there (`unknown`), as is a reply we could not read",
		await (async () => {
			// herdr declined by name: envelope present, quoted, nothing created.
			const declined = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{
					status: 1,
					stderr: '{"error":{"code":"workspace_not_found","message":"workspace w7 not found"},"id":"cli:tab:create"}',
				},
			]);
			const none = await herdrFreshCall({ ...base, backend: "claude-code" }, declined.run, HERDR_ENV, NONCE);
			if (none.ok || none.reason !== "herdr-tab-create-failed") return false;
			if (!("recovery" in none) || none.recovery.outcome !== "none") return false;
			if (!("herdrErrorCode" in none) || none.herdrErrorCode !== "workspace_not_found") return false;
			// No close was attempted for something that does not exist.
			if (declined.calls.length !== 2) return false;
			const noneText = renderHerdrFreshCall(none).text;
			if (!noneText.includes("recovery: none") || noneText.includes("orphan-unreclaimed")) return false;
			// The header must not say the tab was created when the hint says it was not.
			if (noneText.includes("failed after the tab was created")) return false;

			// OUR bound, not herdr's answer: the production runner reports a timeout/kill as the
			// same nonzero status with a PLAIN-TEXT stderr. A tab may exist.
			const cutOff = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 1, stderr: "herdr tab create --workspace w7: no exit status (timeout 30000ms or signal null)" },
			]);
			const unknown = await herdrFreshCall({ ...base, backend: "claude-code" }, cutOff.run, HERDR_ENV, NONCE);
			if (unknown.ok || unknown.reason !== "herdr-tab-create-failed") return false;
			if (!("recovery" in unknown) || unknown.recovery.outcome !== "unknown") return false;
			if ("herdrErrorCode" in unknown && unknown.herdrErrorCode !== undefined) return false;
			const unknownText = renderHerdrFreshCall(unknown).text;
			if (!unknownText.includes("UNKNOWN") || unknownText.includes("orphan-unreclaimed")) return false;

			// A readable status-0 reply we could not parse is the same honesty: may exist.
			const garbled = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 0, stdout: '{"id":"cli:tab:create","result":{"tab":{"tab_id":"w7:t1"}}}' },
			]);
			const unread = await herdrFreshCall({ ...base, backend: "claude-code" }, garbled.run, HERDR_ENV, NONCE);
			return (
				!unread.ok &&
				unread.reason === "herdr-tab-create-unparsable" &&
				"recovery" in unread &&
				unread.recovery.outcome === "unknown" &&
				garbled.calls.length === 2
			);
		})(),
	);

	const stubborn = scriptedRun([
		{ status: 0, stdout: CALLER_PANE_OK },
		{ status: 0, stdout: TAB_OK },
		{ status: 1, stderr: START_ERR },
		{ status: 0, stdout: PANE_OK.replace("term_65b6e1ce2b3db16", "term_other") },
	]);
	const orphaned = await herdrFreshCall(
		{ ...base, backend: "claude-code", model: "opus" },
		stubborn.run,
		HERDR_ENV,
		NONCE,
	);
	ok(
		"when the proof does not hold the pane is LEFT ALONE and named — four calls, no close of any kind attempted",
		!orphaned.ok &&
			"recovery" in orphaned &&
			orphaned.recovery.outcome === "orphan-unreclaimed" &&
			orphaned.recovery.reason === "terminal-id-mismatch" &&
			stubborn.calls.length === 4 &&
			!stubborn.calls.some((call) => call[1] === "close"),
	);

	// ── the amendment cells: input parity and post-create binding ───────────────────────
	ok(
		"[QK:HFC-INPUT-PARITY] the input contract is the SHARED one — same five words, same order, same trimming as the tmux rail — so a caller does not learn a different vocabulary by being inside herdr",
		(await (async () => {
			const cases: [Parameters<typeof herdrFreshCall>[0], string][] = [
				[{ ...base, callerGardenId: null }, "caller-identity-unavailable"],
				[{ ...base, model: "   " }, "model-empty"],
				[{ ...base, model: "bad model" }, "model-invalid"],
				[{ ...base, task: "\t\n " }, "task-empty"],
				[{ ...base, task: "x".repeat(16001) }, "task-too-long"],
			];
			for (const [params, expected] of cases) {
				const { run, calls } = neverRun();
				const result = await herdrFreshCall(params, run, HERDR_ENV, NONCE);
				// The words AND the silence: an input refusal must also leave no pane behind.
				if (result.ok || result.reason !== expected || calls.length !== 0) return false;
			}
			return true;
		})()) &&
			(await (async () => {
				// The cap is the boundary, not a vibe: exactly at it the call proceeds to herdr.
				const { run, calls } = scriptedRun([
					{ status: 0, stdout: CALLER_PANE_OK },
					{ status: 0, stdout: TAB_OK },
					startReplyEchoingArgv(START_OK),
				]);
				const atCap = await herdrFreshCall(
					{ ...base, backend: "claude-code", task: "x".repeat(16000) },
					run,
					HERDR_ENV,
					NONCE,
				);
				return atCap.ok && calls.length === 3;
			})()),
	);
	ok(
		"[QK:HFC-CWD-HASH-IS-DATA] a `#` in the start directory is DATA on this rail — the tmux leaf refuses it because tmux format-expands a `-c` value and a `#(\u2026)` was observed EXECUTING, while herdr clones `--cwd` into the request untouched, so importing that refusal would be borrowed authority with a stated reason that is false here",
		await (async () => {
			// A real directory, because the classifier's other two answers are existence facts and
			// a fixture that did not exist would pass for the wrong reason.
			const hashDir = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-herdr-hash."));
			const withHash = path.join(hashDir, "#(date)");
			fs.mkdirSync(withHash);
			try {
				const { run, calls } = scriptedRun([
					{ status: 0, stdout: CALLER_PANE_OK },
					{ status: 0, stdout: TAB_OK },
					startReplyEchoingArgv(START_OK),
				]);
				const result = await herdrFreshCall({ ...base, backend: "claude-code", cwd: withHash }, run, HERDR_ENV, NONCE);
				return (
					classifyHerdrCwd(withHash) === null &&
					result.ok &&
					// It reaches herdr as the literal it is — unquoted, untrimmed, unexpanded.
					calls[1].includes("--cwd") &&
					calls[1][calls[1].indexOf("--cwd") + 1] === withHash &&
					result.receipt.cwd === withHash
				);
			} finally {
				fs.rmSync(hashDir, { recursive: true, force: true });
			}
		})(),
	);
	// Placed BEFORE the empty-cwd cell on purpose: `ok` throws at the first failure, and a tab create
	// that drops the caller default must be named by THIS claim, not by the older one below.
	ok(
		"[QK:HFC-CWD-CALLER-DEFAULT] an agent-start call with no cwd starts the sibling where the CALLER is, sent explicitly as `--cwd` (#157 A-L1x) — this process's own directory for an ordinary caller, a known Codex caller's RECORD directory with its process directory (the app-server's) never read, and a requested directory exactly as given — never herdr's own default, which is not a fact about the caller",
		await (async () => {
			const root = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-herdr-cwd."));
			const processDir = path.join(root, "process");
			const recordDir = path.join(root, "record");
			const requestedDir = path.join(root, "requested");
			for (const dir of [processDir, recordDir, requestedDir]) fs.mkdirSync(dir);
			const neverRead = (): string => {
				throw new Error("a Codex caller's process directory was read");
			};
			const rows: [Parameters<typeof herdrFreshCall>[0], () => string, string, string, string][] = [
				[
					{ ...base, backend: "claude-code" },
					() => processDir,
					processDir,
					"caller-process",
					"this agent's own process directory",
				],
				[
					{ ...base, backend: "claude-code", callerIsCodex: true, callerCwd: recordDir },
					neverRead,
					recordDir,
					"codex-caller-record",
					"this Codex caller's own record directory",
				],
				[
					{ ...base, backend: "claude-code", cwd: requestedDir },
					() => processDir,
					requestedDir,
					"requested",
					"the requested start directory",
				],
			];
			try {
				for (const [params, callerProcessCwd, dir, source, sourceText] of rows) {
					const { run, calls } = scriptedRun([
						{ status: 0, stdout: CALLER_PANE_OK },
						{ status: 0, stdout: TAB_OK },
						startReplyEchoingArgv(START_OK),
					]);
					const result = await herdrFreshCall(params, run, HERDR_ENV, NONCE, undefined, { callerProcessCwd });
					if (!result.ok) return false;
					const at = calls[1].indexOf("--cwd");
					if (at === -1 || calls[1][at + 1] !== dir) return false;
					if (result.receipt.cwd !== dir || result.receipt.cwdSource !== source) return false;
					const text = renderHerdrFreshCall(result).text;
					if (!text.includes(`  cwd:      ${dir} (${sourceText}, sent explicitly — not an observation)\n`))
						return false;
				}
				return true;
			} finally {
				fs.rmSync(root, { recursive: true, force: true });
			}
		})(),
	);
	ok(
		'[QK:HFC-CWD-EMPTY-IS-OMITTED] an empty cwd means OMITTED, exactly as the public verb has always meant it — reading it as a path made a documented no-op into an invalid-directory refusal; since #157 A-L1x omitted means the caller\'s own directory, sent explicitly, so `""` and no cwd produce the same tab create',
		await (async () => {
			const processDir = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-herdr-empty."));
			try {
				const variants: Parameters<typeof herdrFreshCall>[0][] = [
					{ ...base, backend: "claude-code", cwd: "" },
					{ ...base, backend: "claude-code" },
				];
				const tabCreates: string[][] = [];
				for (const params of variants) {
					const { run, calls } = scriptedRun([
						{ status: 0, stdout: CALLER_PANE_OK },
						{ status: 0, stdout: TAB_OK },
						startReplyEchoingArgv(START_OK),
					]);
					const result = await herdrFreshCall(params, run, HERDR_ENV, NONCE, undefined, {
						callerProcessCwd: () => processDir,
					});
					if (!result.ok || result.receipt.cwd !== processDir || result.receipt.cwdSource !== "caller-process")
						return false;
					tabCreates.push(calls[1]);
				}
				const at = tabCreates[0].indexOf("--cwd");
				return (
					JSON.stringify(tabCreates[0]) === JSON.stringify(tabCreates[1]) &&
					at !== -1 &&
					tabCreates[0][at + 1] === processDir
				);
			} finally {
				fs.rmSync(processDir, { recursive: true, force: true });
			}
		})(),
	);
	ok(
		"[QK:HFC-TAB-OCCUPIED] a brand-new tab whose initial pane came back holding an agent does NOT get started into — it is named, and the reclaim that follows correctly refuses to close somebody else's pane",
		await (async () => {
			const agent = JSON.parse(START_OK).result.agent;
			const occupiedTab = JSON.stringify({
				id: "cli:tab:create",
				result: { root_pane: agent, tab: { tab_id: "w7:t1", workspace_id: "w7" }, type: "tab_created" },
			});
			const occupiedPane = JSON.stringify({ id: "cli:pane:get", result: { pane: agent, type: "pane_info" } });
			const { run, calls } = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 0, stdout: occupiedTab },
				{ status: 0, stdout: occupiedPane },
			]);
			const result = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE);
			return (
				!result.ok &&
				result.reason === "herdr-tab-root-pane-occupied" &&
				"recovery" in result &&
				result.recovery.outcome === "orphan-unreclaimed" &&
				// OCCUPANCY is what refuses here, and it is the stronger of the two facts: this
				// stranger's pane would be refused even if nobody had reported their session id.
				result.recovery.reason === "agent-present" &&
				!calls.some((call) => call[1] === "start")
			);
		})(),
	);
	ok(
		"[QK:HFC-START-PANE-BINDING] a start reporting a pane, terminal OR TAB that is not the one we created is a NAMED failure, not a success — the whole point of this placement policy is which tab the sibling is in — and the reclaim still runs from the tab-create receipt",
		await (async () => {
			const drifts = [
				START_OK.replace('"w7:p7"', '"w7:p9"'),
				START_OK.replace("term_65b6e1ce2b3db16", "term_other"),
				START_OK.replace('"w7:t1"', '"w7:t9"'),
			];
			for (const drifted of drifts) {
				const { run, calls } = scriptedRun([
					{ status: 0, stdout: CALLER_PANE_OK },
					{ status: 0, stdout: TAB_OK },
					startReplyEchoingArgv(drifted),
					{ status: 0, stdout: PANE_OK },
					{ status: 0 },
				]);
				const result = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE);
				if (result.ok || result.reason !== "herdr-agent-start-pane-drift") return false;
				if (calls[3].join(" ") !== "pane get w7:p7" || calls[4].join(" ") !== "pane close w7:p7") return false;
			}
			return true;
		})(),
	);
	const witnessless = (): string => {
		const parsed = JSON.parse(START_OK);
		parsed.result.agent.agent_session = null;
		return JSON.stringify(parsed);
	};
	ok(
		"[QK:HFC-WITNESS-SETTLED-BY-READ] a start reply with no agent session is SETTLED by re-reading, not judged on the spot — the rail asks `agent get <the exact name it started>` (never a listing, never a keystroke) and a session that arrives on a later read makes the launch a success that reports what the wait cost",
		await (async () => {
			const clock = fakeClock();
			const { run, calls } = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 0, stdout: TAB_OK },
				startReplyEchoingArgv(witnessless()),
				{ status: 0, stdout: agentGetReply({ session: false }) },
				{ status: 0, stdout: agentGetReply({ session: true }) },
			]);
			const result = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE, clock);
			const reads = calls.filter((call) => call[0] === "agent" && call[1] === "get");
			return (
				result.ok &&
				result.receipt.witness?.state === "reported" &&
				result.receipt.witness?.reads === 2 &&
				result.receipt.witness?.settleMs === 2 * HERDR_AGENT_SESSION_POLL_MS &&
				reads.length === 2 &&
				// EXACT NAME, both times. A listing would make us pick "the one that looks like
				// ours" out of every agent on the server — the guess this rail refuses.
				reads.every(
					(call) => JSON.stringify(call) === JSON.stringify(buildHerdrAgentGetArgs(herdrAgentNameFromNonce(NONCE))),
				) &&
				!calls.some((call) => call[0] === "pane" && call[1] === "close")
			);
		})(),
	);
	ok(
		"[QK:HFC-WITNESS-ABSENCE-KEEPS] the settle window EXPIRING is a successful launch carrying an `unavailable` witness, and it closes nothing — the session id comes from the child's own one-shot reporter, so `nobody told herdr` never becomes `nobody is there`, and the shape this replaces closed a pane holding a live Claude Code child 0.585s after that child had written its own birth record",
		await (async () => {
			const clock = fakeClock();
			const silent: ScriptedReply = { status: 0, stdout: agentGetReply({ session: false }) };
			const { run, calls } = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 0, stdout: TAB_OK },
				startReplyEchoingArgv(witnessless()),
				...Array.from({ length: 200 }, () => silent),
			]);
			const result = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE, clock);
			const expectedReads = HERDR_AGENT_SESSION_SETTLE_MS / HERDR_AGENT_SESSION_POLL_MS;
			return (
				result.ok &&
				result.receipt.witness?.state === "unavailable" &&
				result.receipt.witness?.settleMs === HERDR_AGENT_SESSION_SETTLE_MS &&
				result.receipt.witness?.reads === expectedReads &&
				// The whole point: nothing was closed, and the window is bounded rather than open.
				!calls.some((call) => call[0] === "pane" && call[1] === "close") &&
				clock.elapsed() === HERDR_AGENT_SESSION_SETTLE_MS &&
				// And the operator is TOLD, in the receipt, rather than left to infer it.
				renderHerdrFreshCall(result).text.includes("unavailable after") &&
				!renderHerdrFreshCall(result).isError
			);
		})(),
	);
	ok(
		"[QK:HFC-WITNESS-UNREAD-SAYS-NOTHING] an expiry in which NO read was ever readable is its own word — `unobserved`, not `unavailable` — and the receipt then asserts nothing about the sibling: the sentence that says herdr still showed the agent in our pane belongs only to the branch where a readable reply actually said so, and it closes nothing either way",
		await (async () => {
			const clock = fakeClock();
			const blind: ScriptedReply = { status: 1, stderr: "boom" };
			const { run, calls } = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 0, stdout: TAB_OK },
				startReplyEchoingArgv(witnessless()),
				...Array.from({ length: 200 }, () => blind),
			]);
			const result = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE, clock);
			if (!result.ok) return false;
			const text = renderHerdrFreshCall(result).text;
			return (
				result.receipt.witness?.state === "unobserved" &&
				result.receipt.witness?.settleMs === HERDR_AGENT_SESSION_SETTLE_MS &&
				text.includes("unobserved after") &&
				text.includes("says nothing about whether the sibling is running") &&
				// THE DEFECT THIS CELL OWNS: a receipt that never got a readable answer used to
				// borrow the other branch's sentence and assert current liveness.
				!text.includes("herdr DID still show this agent") &&
				!calls.some((call) => call[0] === "pane" && call[1] === "close")
			);
		})(),
	);
	ok(
		"[QK:HFC-WITNESS-BINDING-COMPLETE] a readable reply that OMITS tab, name or kind cannot carry the exact-rebinding claim, so it is not a witness — the wait keeps polling and expires `unobserved` rather than counting a half-bound answer as having seen our sibling, and it is not treated as drift either, because a field that is absent disagrees with nothing",
		await (async () => {
			const clock = fakeClock();
			const halfBound: ScriptedReply = { status: 0, stdout: agentGetReply({ session: true, omitBinding: true }) };
			const { run, calls } = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 0, stdout: TAB_OK },
				startReplyEchoingArgv(witnessless()),
				...Array.from({ length: 200 }, () => halfBound),
			]);
			const result = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE, clock);
			return (
				result.ok &&
				result.receipt.witness?.state === "unobserved" &&
				!calls.some((call) => call[0] === "pane" && call[1] === "close")
			);
		})(),
	);
	ok(
		"[QK:HFC-WITNESS-DRIFT-VANISHED] the one failure this stage can name is a READABLE reply about a different agent — a reply we could not read only costs a poll, because herdr answers a missing agent and a socket that blinked with the same exit status and this module cannot tell them apart",
		await (async () => {
			const clock = fakeClock();
			const { run, calls } = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 0, stdout: TAB_OK },
				startReplyEchoingArgv(witnessless()),
				// Unreadable, then failed: neither is evidence that the agent is gone.
				{ status: 0, stdout: "not json" },
				{ status: 1, stderr: "boom" },
				// Readable, and about a pane that is not the one we opened.
				{ status: 0, stdout: agentGetReply({ session: true, paneId: "w7:p9" }) },
				{ status: 0, stdout: PANE_OK },
				{ status: 0 },
			]);
			const drifted = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE, clock);
			return (
				!drifted.ok &&
				drifted.reason === "herdr-agent-start-vanished" &&
				calls.filter((call) => call[0] === "agent" && call[1] === "get").length === 3
			);
		})(),
	);
	ok(
		"[QK:HFC-START-ARGV-FIDELITY] the echoed argv must be the canonical executable plus EXACTLY the argv we passed after `--` — a sibling started with a different framing is one we did not compose, and nothing downstream would ever reveal it",
		await (async () => {
			const composed = JSON.parse(START_OK);
			const { run, calls } = scriptedRun([
				{ status: 0, stdout: CALLER_PANE_OK },
				{ status: 0, stdout: TAB_OK },
				{
					status: 0,
					stdout: JSON.stringify({
						...composed,
						result: { ...composed.result, argv: ["claude", "SOMETHING-ELSE"] },
					}),
				},
				{ status: 0, stdout: PANE_OK },
				{ status: 0 },
			]);
			const drift = await herdrFreshCall({ ...base, backend: "claude-code" }, run, HERDR_ENV, NONCE);
			const passed = calls[2].slice(calls[2].indexOf("--") + 1);
			return (
				!drift.ok &&
				drift.reason === "herdr-agent-start-argv-drift" &&
				argvMatchesRequest(["claude", ...passed], "claude-code", passed) &&
				!argvMatchesRequest(["claude"], "claude-code", passed) &&
				!argvMatchesRequest(null, "claude-code", passed) &&
				!argvMatchesRequest(["pi", ...passed], "claude-code", passed)
			);
		})(),
	);

	// ── the scheduling cells: the runner must not hold the caller's event loop ───────────
	// `[측정 2026-09-14, C4 첫 LIVE]` the child's FIRST act is a callback onto the caller's control
	// socket, and on this rail the caller is inside `agent start` when it arrives. A synchronous
	// child wait made that callback unreadable until the wait ended. These cells drive the REAL
	// production runner with a REAL child process (`node`, not a herdr stand-in) and watch what the
	// same process manages to do while it is in flight. "The function says async" proves nothing
	// and is not asserted anywhere below.
	{
		// A real unix socket, so the thing being serviced mid-call is actual IO, not a timer alone.
		const socketDir = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-runner-"));
		const socketPath = path.join(socketDir, "s.sock");
		const server = net.createServer((socket) => socket.end("pong\n"));
		await new Promise<void>((resolve) => server.listen(socketPath, resolve));
		const spawned: ChildProcess[] = [];
		const recordingSpawn: SpawnFn = (bin, args, opts) => {
			const child = spawn(bin, args, opts);
			spawned.push(child);
			return child as unknown as ReturnType<SpawnFn>;
		};
		try {
			// ── NONBLOCKING ──────────────────────────────────────────────────────────────
			{
				const run = createHerdrRunner(process.execPath, process.env, recordingSpawn);
				const started = Date.now();
				let timerFiredAt: number | null = null;
				let socketAnsweredAt: number | null = null;
				setTimeout(() => {
					timerFiredAt = Date.now();
				}, 20);
				const socketDone = new Promise<void>((resolve) => {
					const client = net.createConnection(socketPath, () => {
						client.on("data", () => {
							socketAnsweredAt = Date.now();
							client.end();
							resolve();
						});
					});
				});
				// ~1.2s of real child, chosen so both observations must land WHILE it runs.
				const result = await run(["-e", "setTimeout(() => process.stdout.write('done'), 1200)"]);
				const resolvedAt = Date.now();
				await socketDone;
				ok(
					"[QK:HERDR-RUNNER-NONBLOCKING] while a real herdr child is in flight the caller's loop keeps serving: a 20ms timer and a real unix-socket round trip BOTH completed before the call resolved, and the timer's latency stayed bounded — a synchronous child wait is exactly what made the C4 sibling's first callback unreadable" +
						` — child=${resolvedAt - started}ms timer=${timerFiredAt === null ? "never" : timerFiredAt - started}ms socket=${socketAnsweredAt === null ? "never" : socketAnsweredAt - started}ms`,
					result.status === 0 &&
						result.stdout === "done" &&
						timerFiredAt !== null &&
						socketAnsweredAt !== null &&
						timerFiredAt < resolvedAt &&
						socketAnsweredAt < resolvedAt &&
						timerFiredAt - started < 600,
				);
			}

			// ── TIMEOUT KILLS ────────────────────────────────────────────────────────────
			{
				// The bounds are injected ONLY to reach the kill inside a gate's patience; the
				// numbers production runs under are the exported constants, asserted below.
				const run = createHerdrRunner(process.execPath, process.env, recordingSpawn, {
					startMs: 150,
					cliMs: 150,
					maxOutputBytes: HERDR_MAX_OUTPUT_BYTES,
				});
				const before = spawned.length;
				const result = await run(["-e", "setTimeout(() => {}, 60000)"]);
				const child = spawned[before];
				// The child must be GONE, not merely abandoned: a bound that stops waiting while
				// the child keeps a pane is a bound we only claimed to have.
				let alive = true;
				for (let i = 0; i < 100 && alive; i++) {
					await new Promise<void>((resolve) => setTimeout(resolve, 10));
					try {
						process.kill(child!.pid!, 0);
					} catch {
						alive = false;
					}
				}
				ok(
					"[QK:HERDR-RUNNER-TIMEOUT-KILLS] a child that outlives its bound is KILLED and the call settles once with the no-exit-status shape — a bound that only stops waiting leaves the child holding a pane we just reported gone" +
						` — status=${result.status} stderr=${JSON.stringify(result.stderr)} alive=${alive}`,
					result.status === 1 &&
						result.stderr.includes("no exit status (timeout 150ms") &&
						alive === false &&
						// The production bounds themselves are untouched by the seam.
						HERDR_START_TIMEOUT_MS === 300_000 &&
						HERDR_CLI_TIMEOUT_MS === 30_000,
				);
			}

			// ── OUTPUT BOUNDED ───────────────────────────────────────────────────────────
			{
				const run = createHerdrRunner(process.execPath, process.env, recordingSpawn, {
					startMs: 5_000,
					cliMs: 5_000,
					maxOutputBytes: 64 * 1024,
				});
				const result = await run([
					"-e",
					"const chunk='x'.repeat(64*1024); for (let i=0;i<64;i++) process.stdout.write(chunk); setTimeout(()=>{}, 30000);",
				]);
				ok(
					"[QK:HERDR-RUNNER-OUTPUT-BOUNDED] a runaway child is cut off AT the cap and reported as a failure, never buffered without limit or truncated into a parse we would believe" +
						` — status=${result.status} stdout=${result.stdout.length}B stderr=${JSON.stringify(result.stderr.slice(0, 120))}`,
					result.status === 1 &&
						result.stdout === "" &&
						result.stderr.includes(`output exceeded ${64 * 1024} bytes`) &&
						HERDR_MAX_OUTPUT_BYTES === 8 * 1024 * 1024,
				);
			}
		} finally {
			for (const child of spawned) child.kill("SIGKILL");
			await new Promise<void>((resolve) => server.close(() => resolve()));
			fs.rmSync(socketDir, { recursive: true, force: true });
		}
	}

	console.log(`\n[check-herdr-fresh-call] ${passed} assertions ok`);
}

await main();
