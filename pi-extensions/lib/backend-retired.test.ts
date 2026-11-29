/**
 * OMP support was removed (2026-11-29) — proven beside the constant and the three entries it closes.
 *
 * What stays: `omp` is still a V3 backend. A store holding omp records certifies, the reader returns
 * them, and nothing here rewrites one. What goes: every route. An omp record is not a delivery
 * target, an omp marker is not a sender, and a bridge an old OMP MCP entry starts does not boot.
 *
 * The fixtures are deliberately the DELIVERABLE shape, not a dead one: the omp citizen carries a
 * receiver marker whose owner is this live test process, and a sender marker keyed to it. At
 * a12ac891 that exact shape was a deliverable self-fetch citizen and a resolvable sender, so a
 * refusal here is the retirement's and not a stale marker's. Each cell runs a control beside it — a
 * Copilot citizen built the same way on the same roots — that must still be delivered to and
 * resolved, which is what shows the fixture can tell the two apart.
 *
 * The dispatch is the production composition (`makeProductionEntwurfV2Deps`) on temp roots, so "no
 * mailbox write" is a digest of the real mailbox tree and "no record write" is the store's bytes.
 * The bridge cell starts the real `start.sh` with a sandbox HOME and a vendor-shaped
 * `PI_CODING_AGENT_DIR`, and reads both directories afterwards.
 *
 * Not claimed: anything about an OMP host itself, an installed OMP unit, or this machine's store.
 */

import { spawnSync } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backendRetired, PRE_PROBE_REJECT_REASONS, RETIRED_BACKENDS } from "./entwurf-v2-contract.ts";
import { makeProductionEntwurfV2Deps } from "./entwurf-v2-production.ts";
import { runEntwurfV2 } from "./entwurf-v2-runner.ts";
import { renderEntwurfV2Result, toDispatchInput } from "./entwurf-v2-surface.ts";
import { FRESH_CALL_BACKENDS } from "./fresh-call-composition.ts";
import { META_SENDER_BACKENDS, resolveTrustedMetaSenderIdentity } from "./meta-sender-identity.ts";
import {
	certifyActiveStoreDir,
	META_CITIZEN_BACKENDS,
	OMP_BRIDGE_PROVENANCE_LABEL,
	OMP_BRIDGE_RETIRED_REASON,
	readMetaIdentityByGardenId,
	retiredOmpBridgeChildRefusal,
	upsertMetaSession,
	writeMetaReceiverMarker,
	writeMetaSenderMarker,
} from "./meta-session.ts";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const START_SH = path.join(REPO, "mcp", "entwurf-bridge", "start.sh");

const ROOT_ENV = [
	"ENTWURF_META_SESSIONS_DIR",
	"ENTWURF_META_SENDERS_DIR",
	"ENTWURF_META_RECEIVERS_DIR",
	"ENTWURF_META_MAILBOX_DIR",
	"PI_CODING_AGENT_DIR",
	"PI_SESSION_ID",
	"PI_AGENT_ID",
	"ENTWURF_META_SENDER_MARKER",
] as const;

let root: string;
let dirs: Record<"agent" | "sessions" | "senders" | "receivers" | "mailbox" | "locks" | "sockets" | "cwd", string>;
let savedEnv: Partial<Record<(typeof ROOT_ENV)[number], string>>;

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-backend-retired-"));
	const agent = path.join(root, "home", ".pi", "agent");
	dirs = {
		agent,
		sessions: path.join(agent, "meta-sessions"),
		senders: path.join(agent, "meta-senders"),
		receivers: path.join(agent, "meta-receivers"),
		mailbox: path.join(agent, "meta-mailbox"),
		locks: path.join(root, "home", ".pi", "entwurf-v2-locks"),
		sockets: path.join(root, "home", ".pi", "entwurf-control"),
		cwd: path.join(root, "project"),
	};
	for (const d of [dirs.cwd, dirs.sockets, dirs.locks]) fs.mkdirSync(d, { recursive: true });
	savedEnv = {};
	for (const key of ROOT_ENV) savedEnv[key] = process.env[key];
	process.env.ENTWURF_META_SESSIONS_DIR = dirs.sessions;
	process.env.ENTWURF_META_SENDERS_DIR = dirs.senders;
	process.env.ENTWURF_META_RECEIVERS_DIR = dirs.receivers;
	process.env.ENTWURF_META_MAILBOX_DIR = dirs.mailbox;
	process.env.PI_CODING_AGENT_DIR = dirs.agent;
	delete process.env.PI_SESSION_ID;
	delete process.env.PI_AGENT_ID;
	delete process.env.ENTWURF_META_SENDER_MARKER;
});

afterEach(() => {
	for (const key of ROOT_ENV) {
		const value = savedEnv[key];
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
	fs.rmSync(root, { recursive: true, force: true });
});

/** A citizen with a receiver marker owned by this live process — the deliverable self-fetch shape. */
function mintArmed(backend: "omp" | "copilot", nativeSessionId: string): string {
	const gardenId = upsertMetaSession({
		input: { backend, nativeSessionId, cwd: dirs.cwd, model: null, transcriptPath: null },
		dir: dirs.sessions,
	}).record.gardenId;
	writeMetaReceiverMarker({
		gardenId,
		backend,
		nativeSessionId,
		ownerPid: process.pid,
		ownerKind: backend === "omp" ? "omp-host" : "copilot-extension",
		armProvenance: "session-start",
		receiversDir: dirs.receivers,
	});
	return gardenId;
}

/** Every path under `dir` with its content digest; "ABSENT" when it does not exist. */
function treeDigest(dir: string): string {
	if (!fs.existsSync(dir)) return "ABSENT";
	const h = crypto.createHash("sha256");
	const walk = (at: string) => {
		for (const name of fs.readdirSync(at).sort()) {
			const p = path.join(at, name);
			const st = fs.lstatSync(p);
			h.update(`${path.relative(dir, p)}\0${st.isDirectory() ? "d" : "f"}\0`);
			if (st.isDirectory()) walk(p);
			else h.update(fs.readFileSync(p));
		}
	};
	walk(dir);
	return h.digest("hex");
}

function bodies(gardenId: string): string[] {
	const dir = path.join(dirs.mailbox, gardenId);
	return fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith(".msg")) : [];
}

/** The production dispatch on the temp roots, from an anonymous external sender. */
function send(target: string) {
	return runEntwurfV2(
		toDispatchInput({ target, intent: "fire-and-forget", message: "nonce-retired" }),
		makeProductionEntwurfV2Deps({
			senderProvider: () => ({
				sessionId: "external",
				agentId: "control",
				cwd: dirs.cwd,
				timestamp: new Date().toISOString(),
				origin: "external-mcp",
				replyable: false,
			}),
			lockDir: dirs.locks,
			sessionsDir: dirs.sessions,
			mailboxDir: dirs.mailbox,
			controlSocketDir: dirs.sockets,
		}),
	).then(renderEntwurfV2Result);
}

describe("OMP is a retired backend: its records are read, and no route reaches or leaves one", () => {
	it("[QK:OMP-RETIRED-STORE-READABLE] a store holding an omp record certifies and the record reads back as omp — retirement is not a store cut", () => {
		const omp = mintArmed("omp", "0198f000-0000-7000-8000-000000000001");
		mintArmed("copilot", "0198f000-0000-7000-8000-000000000002");
		expect((META_CITIZEN_BACKENDS as readonly string[]).includes("omp")).toBe(true);
		expect(certifyActiveStoreDir(dirs.sessions).dir).toBe(dirs.sessions);
		const identity = readMetaIdentityByGardenId(omp, dirs.sessions);
		expect({ backend: identity.backend, gardenId: identity.gardenId }).toEqual({ backend: "omp", gardenId: omp });
	});

	it("[QK:OMP-RETIRED-V2-NO-ROUTE] v2 to an omp record whose receiver marker names a live owner refuses backend-retired with the mailbox tree, the store and the marker untouched — while the same shape under Copilot is delivered", async () => {
		const omp = mintArmed("omp", "0198f000-0000-7000-8000-000000000001");
		const copilot = mintArmed("copilot", "0198f000-0000-7000-8000-000000000002");
		const before = {
			mailbox: treeDigest(dirs.mailbox),
			store: treeDigest(dirs.sessions),
			receivers: treeDigest(dirs.receivers),
			locks: treeDigest(dirs.locks),
		};
		const refused = await send(omp);
		const after = {
			mailbox: treeDigest(dirs.mailbox),
			store: treeDigest(dirs.sessions),
			receivers: treeDigest(dirs.receivers),
			locks: treeDigest(dirs.locks),
		};
		const control = await send(copilot);

		expect({
			refusedIsError: refused.isError,
			namesReason: refused.text.includes("backend-retired"),
			namesAnotherOutcome: /mailbox-undeliverable|mailbox-enqueued|dormant-fire-forget-unsupported/.test(refused.text),
			unchanged: after,
			ompBodies: bodies(omp),
			controlIsError: control.isError,
			controlBodies: bodies(copilot).length,
		}).toEqual({
			refusedIsError: true,
			namesReason: true,
			namesAnotherOutcome: false,
			unchanged: before,
			ompBodies: [],
			controlIsError: false,
			controlBodies: 1,
		});
		expect((PRE_PROBE_REJECT_REASONS as readonly string[]).includes("backend-retired")).toBe(true);
	});

	it("[QK:OMP-RETIRED-SENDER-NO-IDENTITY] an omp sender marker for a live owner resolves to no sender through the pid scan or the explicit marker path — while a Copilot marker handed over the same way does", () => {
		const ompNative = "0198f000-0000-7000-8000-000000000001";
		const copilotNative = "0198f000-0000-7000-8000-000000000002";
		const omp = mintArmed("omp", ompNative);
		const copilot = mintArmed("copilot", copilotNative);
		const ompMarker = writeMetaSenderMarker({
			backend: "omp",
			gardenId: omp,
			nativeSessionId: ompNative,
			cwd: dirs.cwd,
			ownerPid: process.pid,
			sendersDir: dirs.senders,
		});
		const explicit = path.join(root, "explicit-sender");
		const copilotMarker = writeMetaSenderMarker({
			backend: "copilot",
			gardenId: copilot,
			nativeSessionId: copilotNative,
			cwd: dirs.cwd,
			ownerPid: process.pid,
			sendersDir: explicit,
		});

		expect({
			markerOnDisk: fs.existsSync(ompMarker),
			scan: resolveTrustedMetaSenderIdentity({ ownerPids: [process.pid], sendersDir: dirs.senders }),
			explicit: resolveTrustedMetaSenderIdentity({ markerPath: ompMarker }),
			control: resolveTrustedMetaSenderIdentity({ markerPath: copilotMarker })?.identity.gardenId,
		}).toEqual({ markerOnDisk: true, scan: null, explicit: null, control: copilot });
		for (const backend of RETIRED_BACKENDS) {
			expect((META_SENDER_BACKENDS as readonly string[]).includes(backend), backend).toBe(false);
			expect((FRESH_CALL_BACKENDS as readonly string[]).includes(backend), backend).toBe(false);
		}
		expect(backendRetired("omp")).toBe(true);
		expect(backendRetired("copilot")).toBe(false);
	});

	it("[QK:OMP-RETIRED-BRIDGE-CHILD-NO-ROOT] a bridge started under the OMP entry label exits omp-backend-retired before it resolves a root: nothing is created under the vendor directory or HOME — while another label on the same environment boots", () => {
		const home = path.join(root, "bridge-home");
		const vendor = path.join(root, "vendor-agent");
		fs.mkdirSync(home);
		fs.mkdirSync(vendor);
		const env = (label: string): NodeJS.ProcessEnv => ({
			HOME: home,
			PATH: process.env.PATH,
			PI_CODING_AGENT_DIR: vendor,
			ENTWURF_BRIDGE_EXTERNAL_AGENT_ID: label,
		});
		const handshake =
			`${JSON.stringify({
				jsonrpc: "2.0",
				id: 1,
				method: "initialize",
				params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "retired-gate", version: "0" } },
			})}\n` + `${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`;

		const retired = spawnSync(START_SH, [], {
			env: env(OMP_BRIDGE_PROVENANCE_LABEL),
			input: handshake,
			timeout: 20_000,
		});
		const left = { home: fs.readdirSync(home), vendor: fs.readdirSync(vendor) };
		const control = spawnSync(START_SH, [], { env: env("external-mcp/other"), input: handshake, timeout: 20_000 });

		expect({
			status: retired.status,
			stdout: retired.stdout.toString(),
			namesReason: retired.stderr.toString().includes(`[entwurf-bridge] fatal: ${OMP_BRIDGE_RETIRED_REASON}:`),
			left,
			controlAnswered: control.stdout.toString().includes('"id":2'),
		}).toEqual({ status: 1, stdout: "", namesReason: true, left: { home: [], vendor: [] }, controlAnswered: true });

		// The predicate is exact equality on the raw label: nothing near it selects the refusal.
		for (const label of [undefined, "", "external-mcp/omp ", " external-mcp/omp", "external-mcp/OMP", "codex"]) {
			expect(retiredOmpBridgeChildRefusal({ ENTWURF_BRIDGE_EXTERNAL_AGENT_ID: label }), String(label)).toBeNull();
		}
	});
});
