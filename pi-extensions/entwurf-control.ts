/**
 * Session Control Extension — entwurf owned.
 *
 * Ingested from Armin Ronacher's `agent-stuff` (Apache 2.0) —
 *   https://github.com/mitsuhiko/agent-stuff (extensions/control.ts)
 * The AI-summarization `get_summary` command was dropped during ingest so
 * this file no longer depends on `@earendil-works/pi-ai.complete`. Model-routed
 * summarization belongs to consumer skills, not to the entwurf-control
 * protocol surface that entwurf publishes.
 *
 * Why this lives here (not in consumer dotfiles): entwurf's public
 * bridge surface (`mcp/entwurf-bridge.entwurf_v2`, `entwurf_peers`)
 * depends at runtime on pi sessions exposing the v2 control surface and
 * control socket. Bundling it here removes a hidden dependency on a private
 * consumer repo and makes entwurf installable as a public package without
 * extra setup.
 *
 * Enables inter-session communication via Unix domain sockets. When enabled
 * with the `--entwurf-control` flag, each pi session upserts its meta-record and
 * creates a control socket at `~/.pi/entwurf-control/<gardenId>.sock` — the
 * RECORD's garden id, not pi's session id (#50 C2) — that accepts JSON-RPC
 * commands.
 *
 * Features:
 * - Attach this pi session to its meta-record at session_start (#50 C2) and key
 *   the control socket on the record's gardenId.
 * - Maintain the resident control socket used by the v2 live-send path (the
 *   INBOUND half: a send lands here and enters this session through pi.sendMessage).
 * - Hand the Entwurf verbs (`entwurf_v2`, `entwurf_peers`, `entwurf_fresh_call`,
 *   `entwurf_resume_call`, `entwurf_callback`, `entwurf_self`) to Pi's built-in MCP by
 *   registering the compiled entwurf-bridge with the born gardenId as its explicit
 *   identity carrier (#125). The model calls them as `mcp__entwurf_bridge__<verb>`;
 *   there are no native copies (see lib/entwurf-mcp-server.ts).
 *
 * Send-is-throw still applies at the control-socket protocol layer: a `send` RPC
 * ack confirms the receiver enqueued the message (`message_processed` semantics)
 * and does not wait for a peer turn result. Public v1 send surfaces were removed;
 * callers use `entwurf_v2`, whose decider chooses control-socket send / mailbox / native-push.
 *
 * Usage:
 *   pi --entwurf-control      (no id injection: pi owns its id, the record owns
 *                              the address)
 *
 * Addressing is garden-id-only. The garden id comes from this session's
 * meta-record (pi's own session id is the record's `nativeSessionId`, never an
 * address); alias / sessionName surfaces are deliberately not exposed. Use
 * entwurf_peers to discover citizens; pass the gardenId to entwurf_v2. Note that this is independent
 * of agent-config's --session-control extension, which lives under
 * ~/.pi/session-control/ and may keep its own alias surface.
 *
 * Environment:
 *   Sets PI_SESSION_ID / PI_AGENT_ID when enabled, allowing child processes to discover
 *   the current session.
 *
 * RPC Protocol:
 *   Commands are newline-delimited JSON objects with a `type` field:
 *   - { type: "send", message: "...", mode?: "steer"|"follow_up" }
 *   - { type: "get_message" }
 *   - { type: "get_info" }
 *   - { type: "clear", summarize?: boolean }
 *   - { type: "abort" }
 *   - { type: "retire", gardenId: "...", nativeSessionId: "..." } (internal, idle TUI only)
 *   Responses are JSON objects with { type: "response", command, success, data?, error? }
 *   (No event channel — the turn_end subscribe surface was removed with the
 *    Send-is-throw cleanup; see note above.)
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import { existsSync, promises as fs } from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import type { TextContent } from "@earendil-works/pi-ai";
import type {
	ExtensionAPI,
	ExtensionCommandContext,
	ExtensionContext,
	MessageRenderer,
} from "@earendil-works/pi-coding-agent";
import { getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import { Box, Markdown, Spacer, Text } from "@earendil-works/pi-tui";
import { reportEntwurfControlFlag } from "./lib/acp-host-facts.js";
import { lookupAcpSteerSeam } from "./lib/acp-steer-seam.js";
import {
	type CompactionGuard,
	createCompactionGuard,
	noteCompactionBefore,
	noteCompactionTerminal,
} from "./lib/compaction-send-guard.js";
import {
	acceptControlConnection,
	type ControlBinding,
	closeControlConnections,
	endRetireResponse,
	invalidateControlBinding,
	requestControlRetire,
	retireResponseEnvelope,
	startOrRebindControlServer,
} from "./lib/control-retire.js";
import { CONTROL_SOCKET_SUFFIX, controlSocketPathIn, defaultControlSocketDir } from "./lib/control-socket-path.js";
import { deliverControlSend } from "./lib/control-steer.js";
import {
	attachAcceptedSocketDisconnectPolicy,
	formatSenderInfoBlock,
	type RpcCommand,
	type RpcResponse,
} from "./lib/entwurf-control-rpc.js";
import { computeResidentStatusLabel } from "./lib/entwurf-core.js";
import {
	buildEntwurfMcpServerConfig,
	ENTWURF_MCP_SERVER_NAME,
	entwurfBridgeCompiledEntry,
} from "./lib/entwurf-mcp-server.js";
import { readProcWitness } from "./lib/proc-witness.js";
import { probeSocketLiveness, shouldUnlinkOnGc } from "./lib/socket-probe.js";

// The `--entwurf-control` socket protocol (wire types + the newline-JSON client) now lives
// in the ctx-free SSOT `lib/entwurf-control-rpc.ts` so the 5d entwurf_v2 production
// `sendOverSocket` dep can share it without importing this surface file. Re-export
// `SenderEnvelope` to keep this module's public surface unchanged for external importers.
export type { SenderEnvelope } from "./lib/entwurf-control-rpc.js";

const ENTWURF_FLAG = "entwurf-control";
const EMACS_AGENT_SOCKET_FLAG = "emacs-agent-socket";
// Directory SOURCE is this adapter's own policy (HOME-derived); the path GRAMMAR
// comes from the `.js` leaf both runtime lanes can import.
const ENTWURF_DIR = defaultControlSocketDir(os.homedir());
const SESSION_MESSAGE_TYPE = "entwurf-message";
const SENDER_INFO_PATTERN = /<sender_info>[\s\S]*?<\/sender_info>/g;

// ============================================================================
// RPC Types — moved to lib/entwurf-control-rpc.ts (ctx-free SSOT, imported above)
// ============================================================================

// ============================================================================
// Server State
// ============================================================================

interface SocketState {
	server: net.Server | null;
	socketPath: string | null;
	context: ExtensionContext | null;
	binding: ControlBinding | null;
	closing: boolean;
	retireRequested: boolean;
	connections: Set<net.Socket>;
	compaction: CompactionGuard;
}

// The resident's GARDEN ADDRESS (#50 C2) — minted by this session's meta-record at
// session_start, never by pi. One pi process hosts one resident session, so a
// module-level binding is the same scope ENTWURF_DIR already has, and it lets the
// ctx-only surfaces (sender envelope, get_info) report the address without
// re-deriving it from pi's session id — which is now a DIFFERENT string (the record's
// `nativeSessionId`) and must never be published as an address. Null until the record
// is written, and cleared on shutdown.
let residentGardenId: string | null = null;
/** Bumped at every session_shutdown (#151 b1): a refresh that waited across a session
 * replacement must not write this module's state, which now belongs to the new session. */
let sessionEpoch = 0;
/**
 * #151 b3-2: the /renew transition in flight in THIS process, from its K1 until it commits or stops.
 * session_shutdown does not clear it — the switch it starts ends the old session. The guard lets
 * through only the switch that runs inside its permit (AsyncLocalStorage scope of our own
 * ctx.newSession call), and the new runtime's session_start re-binds the same garden only for the
 * reserved `to` with this token. Not an SDK guarantee: see the /renew skill §12.
 */
interface RenewFlight {
	gardenId: string;
	token: string;
	from: string;
	to: string | null;
	permit: { used: boolean };
}
let renewFlight: RenewFlight | null = null;
const renewSwitchScope = new AsyncLocalStorage<{ used: boolean }>();
/**
 * ONE import of the transition module, shared by every caller. Two concurrent first imports through
 * Pi's extension loader (jiti) were measured to hand the second caller a module still being
 * evaluated (a TDZ ReferenceError inside it; the transition harness's concurrent scenario). A failed
 * import is forgotten so a later call tries again.
 */
let renewTransitionModule: Promise<RenewTransitionModule> | null = null;

// ============================================================================
// Utilities
// ============================================================================

const STATUS_KEY = "entwurf-control";

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
	return typeof error === "object" && error !== null && "code" in error;
}

async function ensureControlDir(): Promise<void> {
	await fs.mkdir(ENTWURF_DIR, { recursive: true });
}

// On Windows the control address is a named pipe (`\\.\pipe\…`, #78): the kernel owns the
// name and drops it with the last handle, so there is no file to unlink and none to sweep.
const PIPE_ADDRESSED = process.platform === "win32";

async function removeSocket(socketPath: string | null): Promise<void> {
	if (!socketPath || PIPE_ADDRESSED) return;
	try {
		await fs.unlink(socketPath);
	} catch (error) {
		if (isErrnoException(error) && error.code !== "ENOENT") {
			throw error;
		}
	}
}

// Sweep stale `.sock` entries left behind by hard-killed sessions or stale
// alias-era artifacts. Runs once per startControlServer call. We only touch
// entries that are demonstrably dead — a live peer's socket survives.
async function gcStaleSockets(): Promise<void> {
	if (PIPE_ADDRESSED) return;
	let entries: import("node:fs").Dirent[];
	try {
		entries = await fs.readdir(ENTWURF_DIR, { withFileTypes: true });
	} catch (error) {
		if (isErrnoException(error) && error.code === "ENOENT") return;
		throw error;
	}
	for (const entry of entries) {
		if (entry.isSymbolicLink()) {
			// Pre-0.5 alias symlinks (`<name>.alias`) are no longer used.
			// Drop them on encounter so the directory stays clean.
			await fs.unlink(path.join(ENTWURF_DIR, entry.name)).catch(() => {});
			continue;
		}
		if (!entry.name.endsWith(CONTROL_SOCKET_SUFFIX)) continue;
		const fullPath = path.join(ENTWURF_DIR, entry.name);
		// F3: reclaim ONLY a demonstrably dead socket. A timeout / unknown-error
		// probe is indeterminate (a live socket may have stalled under load) and
		// MUST survive the sweep — unlinking it permanently splits that live
		// session's identity. shouldUnlinkOnGc(indeterminate|alive) === false.
		const liveness = await probeSocketLiveness(fullPath);
		if (!shouldUnlinkOnGc(liveness)) continue;
		await fs.unlink(fullPath).catch(() => {});
	}
}

function abbreviateHome(cwd: string | undefined): string {
	if (!cwd) return "(unknown)";
	const home = os.homedir();
	if (cwd === home) return "~";
	if (cwd.startsWith(`${home}${path.sep}`)) return `~${cwd.slice(home.length)}`;
	return cwd;
}

function writeResponse(socket: net.Socket, response: RpcResponse): void {
	try {
		socket.write(`${JSON.stringify(response)}\n`);
	} catch {
		// SYNCHRONOUS throws only — a destroyed stream lands here. This catch CANNOT see an
		// asynchronous stream error: an EPIPE on a peer that hung up arrives as an `error` event,
		// and `attachAcceptedSocketDisconnectPolicy`, installed on every accepted connection in
		// `createServer`, is what carries that half of the contract. Reading this catch as full
		// coverage is what let a late response kill a resident session.
	}
}

function parseCommand(line: string): { command?: RpcCommand; error?: string } {
	try {
		const parsed = JSON.parse(line) as RpcCommand;
		if (!parsed || typeof parsed !== "object") {
			return { error: "Invalid command" };
		}
		if (typeof parsed.type !== "string") {
			return { error: "Missing command type" };
		}
		return { command: parsed };
	} catch (error) {
		return { error: error instanceof Error ? error.message : "Failed to parse command" };
	}
}

// ============================================================================
// Message Extraction
// ============================================================================

interface ExtractedMessage {
	role: "user" | "assistant";
	content: string;
	timestamp: number;
}

function getLastAssistantMessage(ctx: ExtensionContext): ExtractedMessage | undefined {
	const branch = ctx.sessionManager.getBranch();

	for (let i = branch.length - 1; i >= 0; i--) {
		const entry = branch[i];
		if (entry.type === "message") {
			const msg = entry.message;
			if ("role" in msg && msg.role === "assistant") {
				const textParts = msg.content
					.filter((c): c is { type: "text"; text: string } => c.type === "text")
					.map((c) => c.text);
				if (textParts.length > 0) {
					return {
						role: "assistant",
						content: textParts.join("\n"),
						timestamp: msg.timestamp,
					};
				}
			}
		}
	}
	return undefined;
}

function getFirstEntryId(ctx: ExtensionContext): string | undefined {
	const entries = ctx.sessionManager.getEntries();
	if (entries.length === 0) return undefined;
	const root = entries.find((e) => e.parentId === null);
	return root?.id ?? entries[0]?.id;
}

function extractTextContent(content: string | Array<TextContent | { type: string }>): string {
	if (typeof content === "string") return content;
	return content
		.filter((c): c is TextContent => c.type === "text")
		.map((c) => c.text)
		.join("\n");
}

function stripSenderInfo(text: string): string {
	return text.replace(SENDER_INFO_PATTERN, "").trim();
}

// Sender envelope — what the <sender_info> JSON inside an entwurf-message carries.
//
// Addressing is sessionId-only (see header). Envelope fields are display-only —
// they never feed address resolution. The fully attributed shape lets the
// operator immediately see WHO sent (agentId, sessionId), FROM WHERE (cwd),
// and WHEN (timestamp). cwd anchors "which 담당자 is this" to the physical
// workspace rather than a free-form alias. agentId is the single identity
// field ("entwurf/<model>"); different school × model = different agent,
// never split into two fields.
//
// wants_reply is an etiquette marker (default false). It is NOT a transport
// contract — no wait, no polling, no delivery tracking. The sender is saying
// "this is a conversational message, please respond when you can"; the
// receiver renders a small "(wants reply)" badge so the human at either end
// can see it at a glance. Default false because most peer messages are
// notifications/handoffs/forwards — an always-true default would degrade
// into ack spam. The receiving model decides whether to reply based on the
// message itself, not on this flag; the flag only surfaces intent.
//
// Envelope fields (sessionId / agentId / cwd / timestamp) are mandatory at
// send time. A missing envelope field means wiring is broken (no
// PI_AGENT_ID inject from acp-bridge.ts, no PI_SESSION_ID from
// entwurf-control, MCP child detached from pi process.env, …). Crash-loud:
// throw at entwurf_v2, reject at handleCommand("send"). wants_reply is
// not part of the wiring check — its absence just means "no etiquette
// marker", which is the default and not an error. Silent fallback for
// envelope fields is banned — see AGENTS.md Code Principle "Never warn. Throw."
interface SenderInfo {
	sessionId?: string;
	agentId?: string;
	cwd?: string;
	timestamp?: string; // ISO 8601 UTC; rendered in KST
	wants_reply?: boolean;
	origin?: "pi-session" | "external-mcp" | "meta-session";
	replyable?: boolean;
}

function parseSenderInfo(text: string): SenderInfo | null {
	const match = text.match(/<sender_info>([\s\S]*?)<\/sender_info>/);
	if (!match) return null;
	const raw = match[1].trim();
	if (!raw) return null;

	if (raw.startsWith("{")) {
		try {
			const parsed = JSON.parse(raw) as {
				sessionId?: unknown;
				agentId?: unknown;
				cwd?: unknown;
				timestamp?: unknown;
				wants_reply?: unknown;
				origin?: unknown;
				replyable?: unknown;
				// Legacy field — pre-rename transcripts may carry reply_requested
				// in the JSON. Accept as fallback so old payloads still render
				// the badge correctly. Removed from the send-side schema.
				reply_requested?: unknown;
			};
			const pickString = (v: unknown): string | undefined => {
				if (typeof v !== "string") return undefined;
				const t = v.trim();
				return t.length > 0 ? t : undefined;
			};
			const wantsReplyRaw =
				typeof parsed.wants_reply === "boolean"
					? parsed.wants_reply
					: typeof parsed.reply_requested === "boolean"
						? parsed.reply_requested
						: undefined;
			const originRaw = pickString(parsed.origin);
			const info: SenderInfo = {
				sessionId: pickString(parsed.sessionId),
				agentId: pickString(parsed.agentId),
				cwd: pickString(parsed.cwd),
				timestamp: pickString(parsed.timestamp),
				wants_reply: wantsReplyRaw,
				origin:
					originRaw === "pi-session" || originRaw === "external-mcp" || originRaw === "meta-session"
						? originRaw
						: undefined,
				replyable: typeof parsed.replyable === "boolean" ? parsed.replyable : undefined,
			};
			// Return only when at least one field carries a value; otherwise let
			// the caller render the unadorned label rather than a phantom header.
			if (
				info.sessionId ||
				info.agentId ||
				info.cwd ||
				info.timestamp ||
				info.wants_reply !== undefined ||
				info.origin ||
				info.replyable !== undefined
			) {
				return info;
			}
		} catch {
			// Ignore JSON parse errors, fall back to legacy parsing.
		}
	}

	// Legacy: pre-envelope notes left bare "session <uuid>" in the payload.
	// Keep parsing so old transcripts still render the sender id.
	const legacyIdMatch = raw.match(/session\s+([a-f0-9-]{6,})/i);
	if (legacyIdMatch) {
		return { sessionId: legacyIdMatch[1] };
	}

	return null;
}

// Format a UTC ISO timestamp as `YYYY-MM-DD HH:MM:SS KST`. We avoid pulling
// Intl into the hot render path — it's heavy and locale-fragile — and instead
// compute KST manually (UTC+9, no DST). Returns the raw input unchanged when
// the parse fails so the operator at least sees the original string.
function formatTimestampKst(iso: string | undefined): string | undefined {
	if (!iso) return undefined;
	const ms = Date.parse(iso);
	if (Number.isNaN(ms)) return iso;
	const kst = new Date(ms + 9 * 60 * 60 * 1000);
	const pad = (n: number) => n.toString().padStart(2, "0");
	const y = kst.getUTCFullYear();
	const mo = pad(kst.getUTCMonth() + 1);
	const d = pad(kst.getUTCDate());
	const h = pad(kst.getUTCHours());
	const mi = pad(kst.getUTCMinutes());
	const s = pad(kst.getUTCSeconds());
	return `${y}-${mo}-${d} ${h}:${mi}:${s} KST`;
}

const renderSessionMessage: MessageRenderer = (message, { expanded }, theme) => {
	const rawContent = extractTextContent(message.content);
	const senderInfo = parseSenderInfo(rawContent);
	let text = stripSenderInfo(rawContent);
	if (!text) text = "(no content)";

	if (!expanded) {
		const lines = text.split("\n");
		if (lines.length > 5) {
			text = `${lines.slice(0, 5).join("\n")}\n...`;
		}
	}

	// Build the header lines. Missing envelope fields are rendered as
	// "(unknown ...)" so wiring breaks are visible rather than hidden —
	// transparency over silence.
	//
	// The label is "[entwurf received ⟵]" with a left-pointing arrow so the
	// receiving operator immediately sees the directionality (this is an
	// incoming message). There is no matching box on the sending side: the one
	// that used to be described here had zero producers and was removed (#120 P3).
	// A sender sees a TEXT receipt naming the acceptance boundary
	// (`entwurf-v2-surface.ts`), which is the honest thing to show — a box would
	// claim the message was rendered into someone's transcript, and only the
	// receiver can say that.
	//
	// wants_reply defaults to false (etiquette marker, not protocol contract).
	// We show the badge only when the sender explicitly set it true; an
	// undefined or false value omits the badge entirely. This keeps routine
	// peer messages quiet and reserves the badge for messages where the sender
	// genuinely wants a conversational response back.
	const box = new Box(1, 1, (t) => theme.bg("customMessageBg", t));
	const labelBase = theme.fg("customMessageLabel", `\x1b[1m[entwurf received ⟵]\x1b[22m`);

	if (senderInfo) {
		const kst = formatTimestampKst(senderInfo.timestamp) ?? "(unknown time)";
		const replyBadge = senderInfo.wants_reply === true ? "  (wants reply)" : "";
		const headerLine = `${labelBase} ${theme.fg("dim", `${kst}${replyBadge}`)}`;
		box.addChild(new Text(headerLine, 0, 0));

		const agentId = senderInfo.agentId ?? "(unknown agent)";
		const cwd = senderInfo.cwd ? abbreviateHome(senderInfo.cwd) : "(unknown cwd)";
		const originBadge =
			senderInfo.origin === "external-mcp"
				? "  [external MCP]"
				: senderInfo.origin === "meta-session"
					? "  [meta-session]"
					: "";
		box.addChild(new Text(theme.fg("dim", `from: ${agentId} @ ${cwd}${originBadge}`), 0, 0));

		const sessionId = senderInfo.sessionId ?? "(unknown sessionId)";
		const replyable = senderInfo.replyable === false ? "  (non-replyable)" : "";
		box.addChild(new Text(theme.fg("dim", `sessionId: ${sessionId}${replyable}`), 0, 0));
	} else {
		box.addChild(new Text(labelBase, 0, 0));
	}

	box.addChild(new Spacer(1));
	box.addChild(
		new Markdown(text, 0, 0, getMarkdownTheme(), {
			color: (value: string) => theme.fg("customMessageText", value),
		}),
	);
	return box;
};

// ============================================================================
// Command Handlers
// ============================================================================

async function handleCommand(
	pi: ExtensionAPI,
	state: SocketState,
	command: RpcCommand,
	socket: net.Socket,
	serverBinding: ControlBinding | null,
	listenerIncarnation: string,
): Promise<void> {
	const id = "id" in command && typeof command.id === "string" ? command.id : undefined;
	const respond = (success: boolean, commandName: string, data?: unknown, error?: string) => {
		writeResponse(socket, { type: "response", command: commandName, success, data, error, id });
	};

	// The public core checks caller/self, freshness and target admission, not an operator grant.
	// Attribution is not authorization: an explicit operator request and agent operating policy
	// are required; use host approval where provided/configured. No async gap exists between
	// the receiver's final same-session checks and the SDK void call.
	if (command.type === "retire") {
		const result = requestControlRetire(state, serverBinding, residentGardenId, command);
		endRetireResponse(socket, retireResponseEnvelope(result, id));
		return;
	}

	if (state.closing || state.retireRequested) {
		respond(false, command.type, undefined, "target-closing");
		return;
	}
	const ctx = state.context;
	if (!ctx) {
		respond(false, command.type, undefined, "Session not ready");
		return;
	}

	// Abort
	if (command.type === "abort") {
		ctx.abort();
		respond(true, "abort");
		return;
	}

	// Get last message
	if (command.type === "get_message") {
		const message = getLastAssistantMessage(ctx);
		if (!message) {
			respond(true, "get_message", { message: null });
			return;
		}
		respond(true, "get_message", { message });
		return;
	}

	// Get session metadata (cwd, model, idle) for the control RPC surface.
	if (command.type === "get_info") {
		// Report the GARDEN address (#50 C2) — what a caller passes back to entwurf_v2.
		const sessionId = residentGardenId;
		const modelInfo = ctx.model ? { id: ctx.model.id, provider: ctx.model.provider } : null;
		respond(true, "get_info", {
			sessionId,
			cwd: ctx.cwd,
			model: modelInfo,
			idle: ctx.isIdle(),
			// #151 b3-2: THIS listener's own binding — the native session it was bound to, the
			// process and the listener's incarnation — never a module variable another listener of
			// the same process could have updated (C1.2 step 5 ②, C1-e). No turn is started.
			nativeSessionId: serverBinding?.nativeSessionId ?? null,
			pid: process.pid,
			listenerIncarnation,
			// #178 G3: this process's own procfs coordinates, for a placement view to join. Omitted
			// when they cannot be read; nothing here reads them back.
			procWitness: readProcWitness(),
		});
		return;
	}

	// Clear session
	if (command.type === "clear") {
		if (!ctx.isIdle()) {
			respond(false, "clear", undefined, "Session is busy - wait for turn to complete");
			return;
		}

		const firstEntryId = getFirstEntryId(ctx);
		if (!firstEntryId) {
			respond(false, "clear", undefined, "No entries in session");
			return;
		}

		const currentLeafId = ctx.sessionManager.getLeafId();
		if (currentLeafId === firstEntryId) {
			respond(true, "clear", { cleared: true, alreadyAtRoot: true });
			return;
		}

		if (command.summarize) {
			// Summarization requires navigateTree which we don't have direct access to
			// Return an error for now - the caller should clear without summarize
			// or use a different approach
			respond(false, "clear", undefined, "Clear with summarization not supported via RPC - use summarize=false");
			return;
		}

		// Access internal session manager to rewind (type assertion to access non-readonly methods)
		try {
			const sessionManager = ctx.sessionManager as unknown as { rewindTo(id: string): void };
			sessionManager.rewindTo(firstEntryId);
			respond(true, "clear", { cleared: true, targetId: firstEntryId });
		} catch (error) {
			respond(false, "clear", undefined, error instanceof Error ? error.message : "Clear failed");
		}
		return;
	}

	// Send message
	if (command.type === "send") {
		const message = command.message;
		if (typeof message !== "string" || message.trim().length === 0) {
			respond(false, "send", undefined, "Missing message");
			return;
		}

		// Validate sender envelope when present. All four fields are mandatory —
		// any single absence is a wiring break (no PI_AGENT_ID, no PI_SESSION_ID,
		// detached MCP child, …) and must surface immediately rather than render
		// as "(unknown ...)" on the receiver side. Transparency over silence.
		//
		// When sender is omitted entirely we accept the send (a fallback for
		// non-bridge paths or future surfaces that haven't been migrated yet) but
		// the renderer will just show the bare label — the operator will notice
		// the missing header. The entwurf-bridge entwurf_v2 already throws
		// when its env is incomplete, so the common bridge path never reaches
		// this `sender === undefined` branch.
		const sender = command.sender;
		if (sender !== undefined) {
			const missing: string[] = [];
			if (!sender || typeof sender !== "object") {
				respond(false, "send", undefined, "sender must be an object");
				return;
			}
			if (typeof sender.sessionId !== "string" || sender.sessionId.trim().length === 0) missing.push("sessionId");
			if (typeof sender.agentId !== "string" || sender.agentId.trim().length === 0) missing.push("agentId");
			if (typeof sender.cwd !== "string" || sender.cwd.trim().length === 0) missing.push("cwd");
			if (typeof sender.timestamp !== "string" || sender.timestamp.trim().length === 0) missing.push("timestamp");
			if (missing.length > 0) {
				respond(false, "send", undefined, `sender envelope missing required field(s): ${missing.join(", ")}`);
				return;
			}
		}

		// wants_reply defaults to false (etiquette marker, not transport contract).
		// It surfaces a "(wants reply)" badge on the receiver render so the
		// human/agent at either end sees that the sender wants a conversational
		// response; there is no wait, no poll, no delivery tracking. Most peer
		// messages (notifications, handoff packets, status pings) leave this
		// unset — an always-true default would degrade into ack spam. Whether
		// the receiver actually replies is decided by the message body, not by
		// this flag.
		const wantsReply = typeof command.wants_reply === "boolean" ? command.wants_reply : false;

		// Synthesize <sender_info> JSON at the receiver side. Caller code paths
		// (entwurf-bridge entwurf_v2 — the one caller-side surface since #125)
		// pass the envelope structurally and never touch the message body — the
		// canonical XML-style payload is the shared formatSenderInfoBlock SSOT
		// (#50 C3: this is the ONE renderer since the visible-first cut removed the
		// dormant spawn-resume rail that used to append the same block to a resume
		// prompt — a future VISIBLE resume must render through it, not beside it).
		const senderInfoBlock = sender ? formatSenderInfoBlock(sender, wantsReply) : "";

		const mode = command.mode ?? "steer";
		// #163 S7: the guards, their order and the busy-steer seam live in one module (control-steer);
		// this handler only supplies the facts and the effects. #120 P2's receipt rule is unchanged:
		// the receiver reports the boundary it actually observed.
		await deliverControlSend(
			{ content: message + senderInfoBlock, message, sender, wantsReply, mode },
			{
				isIdle: () => ctx.isIdle(),
				hasAgentSignal: () => ctx.signal !== undefined,
				compaction: state.compaction,
				binding: () => state.binding,
				context: () => state.context,
				closing: () => state.closing || state.retireRequested,
				sessionId: () => ctx.sessionManager.getSessionId(),
				lookupSeam: () => lookupAcpSteerSeam(),
				sendMessage: (m, o) => pi.sendMessage(m, o),
				appendEntry: (t, d) => pi.appendEntry(t, d),
				customType: SESSION_MESSAGE_TYPE,
				now: () => new Date().toISOString(),
				respond: (success, data, error) => respond(success, "send", data, error),
			},
		);
		return;
	}

	// Defensive fallback. After the exhaustive RpcCommand chain above the
	// `command` local is narrowed to `never` at the type level, but at runtime
	// we may still receive a JSON object whose `type` is a string we don't
	// recognise (peer-protocol drift, malformed client). Cast through a
	// runtime-only shape so we still surface the unknown command name.
	const unknownType = (command as unknown as { type?: string }).type ?? "unknown";
	respond(false, unknownType, undefined, `Unsupported command: ${unknownType}`);
}

// ============================================================================
// Server Management
// ============================================================================

async function createServer(pi: ExtensionAPI, state: SocketState, socketPath: string): Promise<net.Server> {
	const listenerIncarnation = randomBytes(8).toString("hex");
	const server = net.createServer((socket) => {
		const serverBinding = acceptControlConnection(state, socket);
		// FIRST — before setEncoding, before the data handler, and before any response can be
		// written back. The policy itself (and why this process died without it) lives with the
		// rest of the wire protocol in lib/entwurf-control-rpc.ts.
		attachAcceptedSocketDisconnectPolicy(socket);
		socket.setEncoding("utf8");
		let buffer = "";
		socket.on("data", (chunk) => {
			buffer += chunk;
			let newlineIndex = buffer.indexOf("\n");
			while (newlineIndex !== -1) {
				const line = buffer.slice(0, newlineIndex).trim();
				buffer = buffer.slice(newlineIndex + 1);
				newlineIndex = buffer.indexOf("\n");
				if (!line) continue;

				const parsed = parseCommand(line);
				if (parsed.error) {
					writeResponse(socket, {
						type: "response",
						command: "parse",
						success: false,
						error: `Failed to parse command: ${parsed.error}`,
					});
					continue;
				}

				// handleCommand is async; without explicit catch the rejection floats
				// silently and the client only sees a 5-minute timeout (no response,
				// no jsonl persist trace on the receiver). Surface any handler
				// failure as an explicit error response so callers can distinguish
				// "handler exploded" from "wait timed out". Parallel execution
				// across the same connection is preserved — we do not await —
				// because current RPC commands are single-response operations and
				// do not require strict per-socket serialization. If a future
				// multi-command dependency appears, add an explicit per-socket
				// command queue rather than awaiting in this data handler — awaiting
				// here would serialize subsequent commands on the same socket and
				// tangle teardown ordering during socket close.
				const commandName = parsed.command?.type ?? "unknown";
				void handleCommand(pi, state, parsed.command!, socket, serverBinding, listenerIncarnation).catch((error) => {
					const message = error instanceof Error ? error.message : String(error);
					writeResponse(socket, {
						type: "response",
						command: commandName,
						success: false,
						error: `handler failed: ${message}`,
					});
				});
			}
		});
	});

	// Wait for server to start listening, with error handling
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(socketPath, () => {
			server.removeListener("error", reject);
			resolve();
		});
	});

	return server;
}

// The RPC client `sendRpcCommand` + `RpcClientOptions` now live in
// lib/entwurf-control-rpc.ts (imported above) — see the RPC Types note for why.

async function startControlServer(
	pi: ExtensionAPI,
	state: SocketState,
	ctx: ExtensionContext,
	socketPath: string,
	gardenId: string,
): Promise<void> {
	await startOrRebindControlServer(state, ctx, socketPath, gardenId, {
		prepare: async () => {
			await ensureControlDir();
			await gcStaleSockets();
		},
		stop: () => stopControlServer(state),
		remove: removeSocket,
		create: (address) => createServer(pi, state, address),
	});
}

async function stopControlServer(state: SocketState): Promise<void> {
	invalidateControlBinding(state);
	if (!state.server) {
		await removeSocket(state.socketPath);
		state.socketPath = null;
		return;
	}

	const socketPath = state.socketPath;
	state.socketPath = null;
	await closeControlConnections(state.server, state.connections);
	state.server = null;
	await removeSocket(socketPath);
}

function updateStatus(ctx: ExtensionContext | null, enabled: boolean, gardenId: string | null): void {
	if (!ctx?.hasUI) return;
	if (!enabled || !gardenId) {
		ctx.ui.setStatus(STATUS_KEY, undefined);
		return;
	}
	// Screwdriver (🪛) label, NOT the word "entwurf" — the status label is a UI
	// affordance for the resident session and must not be confused with the
	// `entwurf` session-name tag (the Entwurf resume marker). The GARDEN id shows
	// only once the session file exists (= first assistant turn = model locked);
	// before that it reads `🪛 ready` (model still changeable). See
	// computeResidentStatusLabel.
	const sessionFile = ctx.sessionManager.getSessionFile();
	const sessionFileExists = !!sessionFile && existsSync(sessionFile);
	ctx.ui.setStatus(
		STATUS_KEY,
		ctx.ui.theme.fg("dim", computeResidentStatusLabel({ sessionId: gardenId, sessionFileExists })),
	);
}

// The resident session NAME is pi's (LOCKED PROTOCOL 2, #50 C2). The garden-name
// mirror that used to be set here — `buildGardenSessionName` + the `control` tag,
// the `entwurf`-tag crash, and the v2-resume-marker exemption that authorized it —
// is GONE with the id it mirrored. A name was a second place the address lived; the
// record is the only one now, so there is nothing left to keep in sync and nothing
// to crash over. (The dormant-resume authorization that leaned on the `entwurf` tag
// moved to record existence, and that resume rail has since been withdrawn entirely;
// the record-authoritative remainder lives in resume-launch-identity.ts.)

function updateSessionEnv(ctx: ExtensionContext | null, enabled: boolean, gardenId: string | null): void {
	if (!enabled || !gardenId) {
		delete process.env.PI_SESSION_ID;
		delete process.env.PI_AGENT_ID;
		return;
	}
	if (!ctx) return;
	// PI_SESSION_ID carries the GARDEN address, not pi's session id: it is the
	// canonical sender carrier every child MCP process reads back (`entwurf_self`),
	// and an address a peer cannot route to is worse than none.
	process.env.PI_SESSION_ID = gardenId;
	if (ctx.model?.provider && ctx.model?.id) {
		process.env.PI_AGENT_ID = `${ctx.model.provider}/${ctx.model.id}`;
	} else {
		delete process.env.PI_AGENT_ID;
	}
}

/**
 * Hand this born citizen's verbs to Pi's built-in MCP (#125): the compiled entwurf-bridge, with the
 * record gardenId as its EXPLICIT identity carrier. Pi owns the child from here — it spawns it,
 * and closes it on session_shutdown — so there is deliberately no unregister anywhere in this file.
 * Re-registering on the next session_start (/new, resume, reload) replaces this registration with
 * the NEW record's id. A missing compiled entry is a named failure: there is no TypeScript fallback.
 */
function registerEntwurfMcpServer(pi: ExtensionAPI, ctx: ExtensionContext, gardenId: string): void {
	const compiledEntry = entwurfBridgeCompiledEntry(import.meta.dirname);
	if (!existsSync(compiledEntry)) {
		throw new Error(
			`[entwurf-control] compiled entwurf-bridge missing at ${compiledEntry} — build it (\`pnpm run build-bridge\`); ` +
				"the pi session keeps its garden address and control socket but has no Entwurf verbs until then",
		);
	}
	pi.registerMcpServer(
		ENTWURF_MCP_SERVER_NAME,
		buildEntwurfMcpServerConfig({
			gardenId,
			agentId: ctx.model?.provider && ctx.model?.id ? `${ctx.model.provider}/${ctx.model.id}` : undefined,
			compiledEntry,
			nodePath: process.execPath,
		}),
	);
}

// Read a string-valued CLI flag straight from argv. Handles `--flag value` and
// `--flag=value`. Used as the argv fallback for the emacs socket flag because the
// env application runs without a flag-hydration guarantee.
function getStringFlagFromArgv(flagName: string): string | undefined {
	const flag = `--${flagName}`;
	const argv = process.argv.slice(2);
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === flag) {
			const next = argv[i + 1];
			return next && !next.startsWith("--") ? next.trim() || undefined : undefined;
		}
		if (arg.startsWith(`${flag}=`)) {
			return arg.slice(flag.length + 1).trim() || undefined;
		}
	}
	return undefined;
}

// `--emacs-agent-socket <name>` exports PI_EMACS_AGENT_SOCKET so this session's
// own Bash/emacsclient calls (and any child process that inherits this env)
// target the right Emacs server socket — e.g. `emacsclient -s "$PI_EMACS_AGENT_SOCKET"`.
// v2-only revival: the original ACP path injected this into the ACP child's spawn
// env (acp-bridge.ts); with no ACP child on this branch, the consumer IS this pi
// resident, so we set process.env directly — symmetric with updateSessionEnv's
// PI_SESSION_ID/PI_AGENT_ID. Resolved pi.getFlag-first, argv fallback, and applied
// independently of --entwurf-control (the original flag was entwurf-control-agnostic).
function applyEmacsAgentSocketEnv(pi: ExtensionAPI): void {
	const fromFlag = pi.getFlag(EMACS_AGENT_SOCKET_FLAG);
	const socket =
		typeof fromFlag === "string" && fromFlag.trim() ? fromFlag.trim() : getStringFlagFromArgv(EMACS_AGENT_SOCKET_FLAG);
	if (socket) {
		process.env.PI_EMACS_AGENT_SOCKET = socket;
	} else {
		delete process.env.PI_EMACS_AGENT_SOCKET;
	}
}

/**
 * The one-line answer to "I installed entwurf, why is nothing here?" (#116 M3-b3 F).
 *
 * `[관측: GLG, 날것 PC, 2026-09-17]` a herdr plugin install wires this extension into pi at USER
 * scope, so it loads in EVERY pi session on the host — but citizenship is argv-gated on purpose, so
 * a plain `pi` has no garden id, no socket and no tools. From the outside those two facts are
 * indistinguishable from "the install did nothing", and the operator has no reason to guess at a
 * flag nobody showed them. This says it once, at exactly the moment they are looking at the wrong
 * thing.
 *
 * UI ONLY, AND THAT IS THE CONTRACT. The refusal path below writes stderr ALWAYS because a control
 * surface that failed to come up is a durable fault. This is not that: it is an ordinary,
 * deliberate state. Writing it to stderr would put a sentence into every `pi -p …` pipeline and
 * every script on the host to tell a human something no human is reading there.
 *
 * WHETHER TO SPEAK IS NOT DECIDED HERE. It is `decideUncitizenedNotice` in the self-address fence,
 * reached by the same non-literal dynamic import as its sibling — and that placement is a repair,
 * not taste. `[측정 2026-09-17, 독립 검수 + 재현]` while the three conditions were `if`s at this
 * call site and the gate pinned them with a source regex, two mutants walked through green: moving
 * the call into the CITIZEN branch, and deleting the once-latch. A regex sees that a call exists;
 * it cannot see which branch it sits in or how often it fires. So the call is now UNCONDITIONAL and
 * carries `controlEnabled` as a fact — the branch is gone, and what is left is a truth table.
 */
let uncitizenedNoticeShown = false;
async function noticeUncitizenedSession(ctx: ExtensionContext, controlEnabled: boolean): Promise<void> {
	const self = (await import(ENTWURF_SELF_ADDRESS_MODULE)) as unknown as EntwurfSelfAddressModule;
	if (!self.decideUncitizenedNotice({ controlEnabled, hasUI: ctx.hasUI, alreadyShown: uncitizenedNoticeShown })) {
		return;
	}
	uncitizenedNoticeShown = true;
	ctx.ui.notify(
		"🪛 entwurf is installed here, but this session is not a garden citizen — start pi with " +
			"--entwurf-control for a garden id, a control socket and the entwurf tools.",
		"info",
	);
}

// ============================================================================
// Extension Export
// ============================================================================

export default function (pi: ExtensionAPI) {
	pi.registerFlag(ENTWURF_FLAG, {
		description: "Enable per-session control socket under ~/.pi/entwurf-control",
		type: "boolean",
	});
	pi.registerFlag(EMACS_AGENT_SOCKET_FLAG, {
		description: "Optional Emacs server socket name for agent Emacs operations (exported as PI_EMACS_AGENT_SOCKET)",
		type: "string",
	});
	const state: SocketState = {
		server: null,
		socketPath: null,
		context: null,
		binding: null,
		// Before session_start, commands refuse target-closing rather than Session not ready.
		closing: true,
		retireRequested: false,
		connections: new Set(),
		compaction: createCompactionGuard(),
	};

	pi.registerMessageRenderer(SESSION_MESSAGE_TYPE, renderSessionMessage);

	// #151 /renew ④-a — a HUMAN-typed command (GLG 2026-11-16 14:23): no agent tool and no peer
	// path reaches it, because control-socket sends arrive as custom messages, which Pi never
	// dispatches as slash commands. The decisions live in lib/renew-command.ts (behind the same
	// non-literal import fence as the birth seam); this handler only performs the one effect each
	// call returns. A confirm that matches all the way is carried out by runRenewTransitionEffect
	// below (#151 b3-2); the records are written only by lib/renew-transition.ts through the writer.
	let renewCommand: RenewCommandLike | null = null;
	pi.registerCommand("renew", {
		description:
			"#151: close this chapter and go on under the same garden id (/renew · /renew confirm [sha8] · /renew outline)",
		handler: async (args, ctx) => {
			if (renewCommand === null) {
				const mod = (await import(RENEW_COMMAND_MODULE)) as unknown as RenewCommandModule;
				renewCommand = mod.createRenewCommand({ residentGardenId: () => residentGardenId });
			}
			const effect = renewCommand.handle(args, {
				nativeSessionId: ctx.sessionManager.getSessionId(),
				branch: ctx.sessionManager.getBranch(),
				isIdle: ctx.isIdle(),
			});
			// pi.sendMessage hands the message to Pi and reports its own failures through Pi's error
			// channel (pi-coding-agent 1.5.2 agent-session.js:2861-2867); its settling is NOT an
			// acknowledgement that the message was appended or that a turn started.
			if (effect.kind === "entry") {
				await pi.sendMessage(effect.message, { triggerTurn: true });
				return;
			}
			if (effect.kind === "outline") {
				// A lookup, not a turn: the agent reads it on its next turn.
				await pi.sendMessage(effect.message, { triggerTurn: false });
				if (ctx.hasUI) ctx.ui.notify(effect.notice, "info");
				else process.stderr.write(`${effect.notice}\n`);
				return;
			}
			if (effect.kind === "show") {
				// A show that could not be shown must not leave a binding a later confirm could use.
				try {
					if (ctx.hasUI) ctx.ui.notify(effect.notice, "info");
					else process.stderr.write(`${effect.notice}\n`);
				} catch (err) {
					renewCommand.reset();
					throw err;
				}
				return;
			}
			if (effect.kind === "transition") {
				await runRenewTransitionEffect(effect, ctx);
				return;
			}
			if (ctx.hasUI) ctx.ui.notify(effect.notice, "warning");
			else process.stderr.write(`${effect.notice}\n`);
			if (effect.note) await pi.sendMessage(effect.note, { triggerTurn: false });
		},
	});

	/**
	 * #151 b3-2: carry out a confirmed transition (lib/renew-transition.ts owns the order). What this
	 * adapter supplies: the in-flight state the guard reads, `ctx.newSession` run inside the permit's
	 * AsyncLocalStorage scope, and a no-turn get_info of the garden's own control listener. The old
	 * ctx is stale once the switch happens, so the result is said on stderr and on the live context.
	 */
	const runRenewTransitionEffect = async (
		effect: Extract<RenewCommandEffectLike, { kind: "transition" }>,
		ctx: ExtensionCommandContext,
	): Promise<void> => {
		renewTransitionModule ??= (import(RENEW_TRANSITION_MODULE) as unknown as Promise<RenewTransitionModule>).catch(
			(err: unknown) => {
				renewTransitionModule = null;
				throw err;
			},
		);
		const mod = await renewTransitionModule;
		// From here to `renewFlight = flight` is ONE synchronous section, after the last await before
		// the claim: of two effects that both got this far, one claims the flight and the other is
		// refused without touching it (SOL b3-2-d residual 1).
		if (renewFlight !== null) {
			const line = `🪛 /renew refused (renew-flight-exists): garden ${renewFlight.gardenId} already has a /renew attempt held in this Pi`;
			process.stderr.write(`[entwurf-control] ${line}\n`);
			if (ctx.hasUI) ctx.ui.notify(line, "warning");
			return;
		}
		const gardenId = effect.chapter.gardenId;
		const socketPath = controlSocketPathIn(ENTWURF_DIR, gardenId);
		const flight: RenewFlight = {
			gardenId,
			token: randomBytes(16).toString("hex"),
			from: effect.chapter.nativeSessionId,
			to: null,
			permit: { used: false },
		};
		const probeListener = () => mod.probeControlListener(socketPath);
		renewFlight = flight;
		let outcome: RenewTransitionOutcomeLike | null = null;
		try {
			outcome = await mod.runRenewTransition({
				gardenId,
				token: flight.token,
				from: flight.from,
				body: effect.body,
				fullSha: effect.fullSha,
				recheck: () =>
					effect.recheck({
						nativeSessionId: ctx.sessionManager.getSessionId(),
						branch: ctx.sessionManager.getBranch(),
						isIdle: ctx.isIdle(),
					}),
				switchSession: (hooks) =>
					renewSwitchScope.run(flight.permit, () =>
						ctx.newSession({
							setup: hooks.setup as unknown as (sm: unknown) => Promise<void>,
							withSession: hooks.withSession as unknown as (c: unknown) => Promise<void>,
						} as Parameters<ExtensionCommandContext["newSession"]>[0]),
					),
				probeListener,
				permitUsed: () => flight.permit.used,
				oldSessionId: () => {
					try {
						return ctx.sessionManager.getSessionId();
					} catch {
						return null; // a stale ctx: the old session is gone
					}
				},
				onReserved: (to) => {
					flight.to = to;
				},
			});
		} finally {
			// The function ending is not the record's transition ending. The flight goes only when the
			// record is settled: committed, refused before K1, or a confirmed clear. Otherwise it stays —
			// the guard keeps refusing switches and session_start keeps refusing other natives — but its
			// permit is closed, so nothing can ever pass on it again.
			const settled =
				outcome !== null &&
				(outcome.kind === "committed" || outcome.kind === "refused" || (outcome.kind === "stopped" && outcome.cleared));
			if (settled && renewFlight === flight) renewFlight = null;
			else flight.permit.used = true;
		}
		if (outcome === null) return;
		const held = renewFlight === flight;
		const notes = outcome.notes.length > 0 ? ` [${outcome.notes.join("; ")}]` : "";
		const line =
			outcome.kind === "committed"
				? `🪛 /renew: garden ${gardenId} goes on in a new chapter (${outcome.to}); ${outcome.protection}`
				: outcome.kind === "refused"
					? `🪛 /renew refused (${outcome.code}): ${outcome.detail}`
					: `🪛 /renew stopped (${outcome.code}): ${outcome.detail} — record: ${JSON.stringify(outcome.record)}${outcome.cleared ? " (K1 mark cleared)" : ""}`;
		// A held attempt is THIS Pi's local state, apart from what the record says (shown above).
		const heldNote = held
			? " — this Pi still holds the attempt (local, not the record): it refuses /new, /resume and /fork and gives no address to another session until a person restarts this Pi"
			: "";
		const said = `${line}${notes}${heldNote}`;
		try {
			process.stderr.write(`[entwurf-control] ${said}\n`);
		} catch {
			// the result is also on the live context below
		}
		try {
			const live = state.context;
			if (live?.hasUI) live.ui.notify(said, outcome.kind === "committed" ? "info" : "warning");
		} catch {
			// stderr already carries it
		}
	};

	// #151 b3 admission (contracts C1.4c D2·D3, C1.4e D2, C1.4j): before Pi opens a target or
	// replaces the runtime, a switch or fork that would leave a garden mid-/renew, or reopen a closed
	// or reserved chapter, is cancelled. Pi carries on after a THROWING before-handler (runner.js
	// 821-846), so every outcome here is a returned value: any error is a cancel, and a failing
	// diagnostic never undoes it. This is not an SDK-wide guarantee — see the /renew skill §12.
	// Two scopes, kept apart: the RESIDENT garden's mid-/renew mark is read only when this Pi has a
	// resident garden (flag on and birth done) — a Pi without one does not certify the store on
	// /new or /fork; the TARGET protection of a resume or import reads the certified store in every
	// Pi that loads this extension, whatever its flag, because it guards the closed and reserved
	// chapters themselves.
	type Admission = { cancel: false } | { cancel: true; code: string; detail: string };
	const decideAdmission = async (
		kind: "switch" | "fork",
		event: { reason?: string; targetSessionFile?: string },
	): Promise<Admission> => {
		const flight = renewFlight;
		if (flight !== null) {
			// Only the switch our own /renew started passes, once: it runs inside the permit's scope.
			if (
				kind === "switch" &&
				event.reason === "new" &&
				renewSwitchScope.getStore() === flight.permit &&
				!flight.permit.used
			) {
				flight.permit.used = true;
				return { cancel: false };
			}
			return {
				cancel: true,
				code: "renew-switch-not-admitted",
				detail: `this Pi holds a /renew attempt for garden ${flight.gardenId} (local state, apart from the record); only that renew's own switch passes`,
			};
		}
		const mod = (await import(RENEW_ADMISSION_MODULE)) as unknown as RenewAdmissionModule;
		const gardenId = residentGardenId;
		if (gardenId !== null && mod.isRenewing(gardenId)) {
			return {
				cancel: true,
				code: "renew-in-progress",
				detail: `garden ${gardenId} is mid-/renew; a session ${kind} now would leave it`,
			};
		}
		if (kind === "switch" && event.reason === "resume" && typeof event.targetSessionFile === "string") {
			const verdict = mod.classifySwitchTarget(event.targetSessionFile);
			if (verdict.kind === "cancel") return { cancel: true, code: verdict.code, detail: verdict.detail };
		}
		return { cancel: false };
	};
	const admit = async (
		kind: "switch" | "fork",
		event: { reason?: string; targetSessionFile?: string },
		ctx: ExtensionContext,
	): Promise<{ cancel: true } | undefined> => {
		let verdict: Admission;
		try {
			verdict = await decideAdmission(kind, event);
		} catch (err) {
			verdict = {
				cancel: true,
				code: "renew-admission-error",
				detail: err instanceof Error ? err.message : String(err),
			};
		}
		if (!verdict.cancel) return undefined;
		const line = `🪛 session ${kind} cancelled (${verdict.code}): ${verdict.detail}`;
		try {
			process.stderr.write(`[entwurf-control] ${line}\n`);
		} catch {
			// a broken diagnostic channel never undoes the cancel (C1.4c D3)
		}
		try {
			if (ctx.hasUI) ctx.ui.notify(line, "warning");
		} catch (notifyErr) {
			// The cancel is the returned value, not this notice; the notice's own failure is said once.
			try {
				process.stderr.write(
					`[entwurf-control] notice of a cancelled session ${kind} failed: ${notifyErr instanceof Error ? notifyErr.message : String(notifyErr)}\n`,
				);
			} catch {
				// both channels failed: the cancel below still stands
			}
		}
		return { cancel: true };
	};
	pi.on("session_before_switch", (event, ctx) => admit("switch", event, ctx));
	// A fork event carries no reason or target ({entryId, position}); it is judged by the garden only.
	pi.on("session_before_fork", (_event, ctx) => admit("fork", {}, ctx));

	// The in-process mint refusals (`/new`, `/fork`, `/clone`, RPC new_session) are
	// GONE with the id grammar they defended (#50 C2). They existed because pi mints a
	// uuidv7 for an in-process session and the garden guard hard-exited on a non-garden
	// id — so a routine `/new` would have killed the whole pi process. Neither half is
	// true any more: pi's id is now just `nativeSessionId`, and a fresh in-process
	// session simply attaches as a new citizen at its session_start. `/gnew` went with
	// them (there is nothing left for it to pre-create), and pi's own `/new` / `/resume`
	// are pi's again — LOCKED PROTOCOL 2.

	/**
	 * Establish this session's garden ADDRESS (record upsert) and stand its socket up
	 * on that address. The record decides create-vs-attach on `(backend:"pi",
	 * nativeSessionId)`, so a reload/resume of the same pi session re-attaches to the
	 * SAME gardenId — the address does not move under peers that already hold it.
	 *
	 * A failure here is fatal to the control surface, never cosmetic: no address means
	 * no routable socket, so refuse the server, leak nothing into PI_SESSION_ID, and say
	 * why. This replaces the garden-id hard exit — the failing condition changed from
	 * "the launcher didn't inject an id" to "the store could not give this session an
	 * address", which is a real infrastructure fault (unreadable store, duplicate native
	 * id) rather than a launch-style mismatch. A store the live schema cannot read lands
	 * here naming the fresh-cut command — the honest reading of "this host has not cut
	 * its generation yet".
	 */
	const refreshServer = async (ctx: ExtensionContext) => {
		// --emacs-agent-socket is independent of --entwurf-control: export it
		// before the control-server branch so an Emacs frontend works even in a
		// non-control session.
		applyEmacsAgentSocketEnv(pi);
		const enabled = pi.getFlag(ENTWURF_FLAG) === true;
		// #171 decision 18: the parsed flag, for the ACP backend. Pi scopes getFlag to this extension, and a
		// raw argv scan would read `pi -- --entwurf-control` (a prompt) as the flag.
		reportEntwurfControlFlag(enabled);
		await noticeUncitizenedSession(ctx, enabled);
		if (!enabled) {
			await stopControlServer(state);
			residentGardenId = null;
			updateStatus(ctx, false, null);
			updateSessionEnv(ctx, false, null);
			return;
		}
		let birth: PiCitizenBirth;
		try {
			const flight = renewFlight;
			const native = ctx.sessionManager.getSessionId();
			if (flight !== null && (flight.to === null || native !== flight.to)) {
				// A session start while a /renew is in flight that is NOT its reserved next chapter: no
				// address, and never an ordinary birth — a new garden here would hide what went wrong.
				throw new Error(
					`renew-flight-session-mismatch: garden ${flight.gardenId} is mid-/renew (reserved ${flight.to ?? "nothing yet"}); session ${native} gets no address`,
				);
			}
			if (flight !== null && flight.to !== null && native === flight.to) {
				// #151 b3-2: the new chapter of an in-flight /renew re-binds the SAME garden, with no
				// upsert, and only when the record reserves this native id under this renew's token.
				// Anything else refuses the address — never a new birthday for a reserved id.
				const adm = (await import(RENEW_ADMISSION_MODULE)) as unknown as RenewAdmissionModule;
				if (!adm.isRenewRebind(flight.gardenId, native, flight.token)) {
					throw new Error(
						`/renew re-bind refused: garden ${flight.gardenId} does not reserve ${native} under this renew`,
					);
				}
				birth = {
					gardenId: flight.gardenId,
					action: "attach",
					recordPath: "",
					socketPath: controlSocketPathIn(ENTWURF_DIR, flight.gardenId),
					armLockRelease: null,
				};
			} else {
				birth = await birthResident(residentBirthInput(ctx), "bounded");
			}
		} catch (err) {
			const reason = err instanceof Error ? err.message : String(err);
			// stderr ALWAYS: the TUI may swallow a notify, and this is the durable
			// record of why the control surface refused to come up.
			process.stderr.write(`[entwurf-control] no garden address for this session: ${reason}\n`);
			if (ctx.hasUI) ctx.ui.notify(`🪛 no garden address: ${reason}`, "error");
			await stopControlServer(state);
			residentGardenId = null;
			updateStatus(ctx, false, null);
			updateSessionEnv(ctx, false, null);
			return;
		}
		reportArmLockRelease(birth, "session_start");
		residentGardenId = birth.gardenId;
		// An unreadable record can no longer be skipped: the strict upsert throws
		// before writing, so a dirty store lands in the catch above — loud stderr
		// naming the fresh-cut command, control server refused. There is no mixed
		// store to warn about; the store is either clean or this session has no
		// address.
		await startControlServer(pi, state, ctx, birth.socketPath, birth.gardenId);
		// Identity before UI (#125): the carrier env and the MCP registration that carries the
		// born gardenId are both made before any status rendering, so a visual failure can never
		// leave a born citizen without its identity carrier or its verbs.
		updateSessionEnv(ctx, true, birth.gardenId);
		registerEntwurfMcpServer(pi, ctx, birth.gardenId);
		updateStatus(ctx, true, birth.gardenId);
	};

	/** Upsert the record for the CURRENT pi session. Reached through the non-literal
	 * dynamic import fence (the seam lives in the `.ts`-extension lane). */
	/** What a birth reads from ctx, read SYNCHRONOUSLY before any wait (#151 b1): a refresh
	 * that waits (module import, lock) and then reads ctx could find another session there and
	 * write as it — the event's own native id must be the one the record lock and the renew
	 * boundary judge. */
	const residentBirthInput = (ctx: ExtensionContext): ResidentBirthInput => {
		// getSessionFile() names the path pi WILL use, whether or not anything is on
		// disk yet — pi writes the file only at the first assistant turn. Recording
		// the path before the file exists plants a phantom resume target that later
		// masks the precise "no turn yet" resume refusal (F7), so only a transcript
		// that is actually on disk is recorded.
		const sessionFile = ctx.sessionManager.getSessionFile();
		const transcriptPath = sessionFile && existsSync(sessionFile) ? sessionFile : undefined;
		const model = ctx.model?.provider && ctx.model?.id ? `${ctx.model.provider}/${ctx.model.id}` : undefined;
		return {
			nativeSessionId: ctx.sessionManager.getSessionId(),
			cwd: ctx.cwd || process.cwd(),
			// undefined KEEPS a recorded value: a fresh start must not clear a known transcript.
			model,
			transcriptPath,
		};
	};

	/** Upsert the record for the captured session. Reached through the non-literal dynamic import
	 * fence (the seam lives in the `.ts`-extension lane). */
	const birthResident = async (input: ResidentBirthInput, armLockWait: "bounded" | "once"): Promise<PiCitizenBirth> => {
		const mod = (await import(PI_CITIZEN_BIRTH_MODULE)) as unknown as PiCitizenBirthModule;
		return mod.birthPiCitizen({ ...input, controlSocketDir: ENTWURF_DIR, armLockWait });
	};

	// session_start is the unified post-event for the whole session lifecycle
	// in pi-coding-agent 0.70.x: it fires with reason "startup" | "reload" |
	// "new" | "resume" | "fork", which covers the original session_switch and
	// session_fork cases that earlier pi versions exposed as separate events.
	// Previous code subscribed to "session_switch" and "session_fork" — those
	// names do not exist in the current ExtensionAPI typing, so the handlers
	// were dead. The typecheck-exclude on this file kept that decay invisible.
	// Don't reintroduce them without first confirming the events exist.
	pi.on("session_start", async (_event, ctx) => {
		noteCompactionTerminal(state.compaction);
		await refreshServer(ctx);
	});

	pi.on("session_before_compact", () => {
		noteCompactionBefore(state.compaction);
	});
	pi.on("session_compact", () => {
		noteCompactionTerminal(state.compaction);
	});
	pi.on("session_compact_failed", () => {
		noteCompactionTerminal(state.compaction);
	});

	// The #50 C2 cut removed the old pre-event guards that policed pi's own session id:
	// `/new`, `/fork`, `/clone` and RPC session replacement are pi's own again, and each
	// replacement fires session_start, which attaches the new pi session to its own record
	// — the socket simply rebinds to the new address. The before-switch / before-fork
	// handlers registered above are a different thing: the #151 /renew lineage admission.

	pi.on("session_shutdown", async () => {
		// #171 decision 18: take the flag report back first, before anything here can await or throw. After a
		// /reload that no longer loads this extension, nobody would overwrite a `true` left on globalThis.
		reportEntwurfControlFlag(undefined);
		const previousContext = state.context;
		invalidateControlBinding(state);
		residentGardenId = null;
		sessionEpoch++;
		// #151 C1.3b: a show binding never outlives the session it was made in.
		renewCommand?.reset();
		noteCompactionTerminal(state.compaction);
		updateStatus(previousContext, false, null);
		updateSessionEnv(previousContext, false, null);
		await stopControlServer(state);
	});

	// A model switched mid-session changes what this citizen's sends say about it (#190), and the
	// record is where the bridge and `entwurf peer-facts` both read that. Waiting for turn_end would
	// label the whole first turn on the new model with the old one. The address does not move, and a
	// session that holds none is not given one here.
	pi.on("model_select", async (_event, ctx) => {
		if (pi.getFlag(ENTWURF_FLAG) !== true || residentGardenId === null) return;
		updateSessionEnv(ctx, true, residentGardenId);
		await refreshRecord(ctx, "model_select refresh");
	});

	// turn_end refreshes the RECORD, not a name (#50 C2). pi writes the session file
	// at the first assistant turn, so this is where `transcriptPath` (the resume target)
	// becomes known, and where a model_select refresh that was skipped is caught up — an idempotent
	// attach on the same `nativeSessionId`, so the gardenId never moves. It also
	// flips the 🪛 label from `ready` to the garden id (the file exists).
	// This is NOT a send/delivery channel — send-is-throw still holds; it never sends.
	pi.on("turn_end", async (_event, ctx) => {
		if (pi.getFlag(ENTWURF_FLAG) !== true) return;
		await refreshRecord(ctx, "turn_end refresh");
	});

	const refreshRecord = async (ctx: ExtensionContext, where: string): Promise<void> => {
		const epoch = sessionEpoch;
		const input = residentBirthInput(ctx);
		let birth: PiCitizenBirth;
		try {
			// One attempt at the record-arm lock: a refresh may skip, an address may not (#151 b1).
			birth = await birthResident(input, "once");
		} catch (err) {
			// The address already exists (session_start established it); a failed
			// refresh must not take the live socket down mid-session. Report and keep
			// serving on the address we hold. A busy record-arm lock is the one named
			// skip; every other failure is reported as the failure it is.
			const message = err instanceof Error ? err.message : String(err);
			process.stderr.write(
				isRecordArmLockBusy(err)
					? `[entwurf-control] record-arm lock busy — this refresh skipped: ${message}\n`
					: `[entwurf-control] meta-record refresh failed: ${message}\n`,
			);
			if (epoch === sessionEpoch) updateStatus(ctx, true, residentGardenId);
			return;
		}
		reportArmLockRelease(birth, where);
		if (epoch !== sessionEpoch) return;
		residentGardenId = birth.gardenId;
		updateStatus(ctx, true, birth.gardenId);
	};
}

// ============================================================================
// Fence seams
// ============================================================================
// entwurf-self-address.ts is a `.ts`-extension fence lib, so this root-tsc emit surface reaches
// it through a NON-LITERAL dynamic import behind a local interface (a static `.ts` import would be
// TS5097). Only the not-a-citizen notice decision is consumed here; a pi sender's replyability is
// the bridge's to compute now that the verbs live there (#125).
const ENTWURF_SELF_ADDRESS_MODULE = "./lib/entwurf-self-address.ts";
// The #50 C2 attach seam. Same fence, same reason: it is a lib→lib VALUE importer
// (upsertMetaSession) carrying an explicit `.ts` extension, which the emit-capable
// root program cannot resolve — so it is reached by a NON-LITERAL dynamic import.
const PI_CITIZEN_BIRTH_MODULE = "./lib/pi-citizen-birth.ts";

/** The birth result this surface consumes. Mirrors `lib/pi-citizen-birth.ts`'s
 * `PiCitizenBirth` — the local contract that keeps the fence out of root tsc. */
interface PiCitizenBirth {
	gardenId: string;
	action: "create" | "attach";
	recordPath: string;
	socketPath: string;
	armLockRelease: "released" | "not-owned" | "absent" | null;
}

/** A record-arm lock that was gone or someone else's at release: the write happened, but its
 * exclusion is not proven. Said by name; nothing is removed or retried (#151 b1). */
function reportArmLockRelease(birth: PiCitizenBirth, where: string): void {
	if (birth.armLockRelease === null || birth.armLockRelease === "released") return;
	process.stderr.write(
		`[entwurf-control] ${where}: the record for garden ${birth.gardenId} was written, but its record-arm lock was ` +
			`${birth.armLockRelease} at release — this write's exclusion is not proven\n`,
	);
}

/** The session facts a birth reads from ctx — captured before any wait (#151 b1). */
interface ResidentBirthInput {
	nativeSessionId: string;
	cwd: string;
	model?: string;
	transcriptPath?: string;
}

interface PiCitizenBirthModule {
	birthPiCitizen(input: {
		nativeSessionId: string;
		cwd: string;
		model?: string | null;
		transcriptPath?: string | null;
		sessionsDir?: string;
		controlSocketDir: string;
		armLockWait?: "bounded" | "once";
	}): PiCitizenBirth;
}

/** Mirrors lib/pi-citizen-birth.ts's `RecordArmLockBusyError` — matched by its code, since the
 * class lives behind the fence. */
function isRecordArmLockBusy(err: unknown): boolean {
	return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "record-arm-lock-busy";
}

// #151 /renew ④-a. Same fence, same reason: lib/renew-command.ts is a lib→lib VALUE importer
// (readAddressableMetaIdentity, the front-gate functions) with explicit `.ts`-extension imports.
const RENEW_COMMAND_MODULE = "./lib/renew-command.ts";
// #151 b3 admission. Same fence, same reason: lib/renew-admission.ts reads the certified store and
// a target's header through `.ts`-extension imports.
const RENEW_ADMISSION_MODULE = "./lib/renew-admission.ts";

/** Mirrors lib/renew-admission.ts — the local contract for the fence. */
interface RenewAdmissionModule {
	classifySwitchTarget(targetFile: string): { kind: "pass" } | { kind: "cancel"; code: string; detail: string };
	isRenewing(gardenId: string): boolean;
	isRenewRebind(gardenId: string, nativeSessionId: string, token: string): boolean;
}

/** Mirrors lib/renew-command.ts's custom message and effect — the local contract for the fence. */
interface RenewCustomMessageLike {
	customType: string;
	content: string;
	display: true;
	details: Record<string, unknown>;
}
type RenewCommandEffectLike =
	| { kind: "entry"; message: RenewCustomMessageLike }
	| { kind: "show"; notice: string }
	| { kind: "outline"; message: RenewCustomMessageLike; notice: string }
	| { kind: "refused"; reason: string; notice: string; note: RenewCustomMessageLike | null }
	| {
			kind: "transition";
			chapter: { gardenId: string; nativeSessionId: string };
			body: string;
			fullSha: string;
			recheck: (io: { nativeSessionId: string; branch: readonly unknown[]; isIdle: boolean }) => undefined;
	  };
interface RenewCommandLike {
	handle(
		args: string,
		io: { nativeSessionId: string; branch: readonly unknown[]; isIdle: boolean },
	): RenewCommandEffectLike;
	reset(): void;
}
// #151 b3-2. Same fence: lib/renew-transition.ts imports the writer and the v2 lock.
const RENEW_TRANSITION_MODULE = "./lib/renew-transition.ts";
interface RenewListenerIdentityLike {
	gardenId: string | null;
	nativeSessionId: string | null;
	pid: number | null;
	listenerIncarnation: string | null;
}
type RenewTransitionOutcomeLike =
	| { kind: "committed"; to: string; protection: string; notes: string[] }
	| { kind: "refused"; code: string; detail: string; notes: string[] }
	| { kind: "stopped"; code: string; detail: string; record: unknown; cleared: boolean; notes: string[] };
interface RenewTransitionModule {
	probeControlListener(socketPath: string): Promise<RenewListenerIdentityLike | null>;
	runRenewTransition(input: {
		gardenId: string;
		token: string;
		from: string;
		body: string;
		fullSha: string;
		recheck: () => undefined;
		switchSession: (hooks: {
			setup: (sm: never) => Promise<void>;
			withSession: (ctx2: never) => Promise<void>;
		}) => Promise<{ cancelled: boolean }>;
		probeListener: () => Promise<RenewListenerIdentityLike | null>;
		permitUsed: () => boolean;
		oldSessionId: () => string | null;
		onReserved: (to: string) => void;
	}): Promise<RenewTransitionOutcomeLike>;
}
interface RenewCommandModule {
	createRenewCommand(deps: { residentGardenId: () => string | null }): RenewCommandLike;
}

interface EntwurfSelfAddressModule {
	decideUncitizenedNotice: (facts: { controlEnabled: boolean; hasUI: boolean; alreadyShown: boolean }) => boolean;
}
