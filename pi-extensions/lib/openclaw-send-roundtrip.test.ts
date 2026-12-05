/**
 * #160 review O7: the REAL `run.sh openclaw-send` entry, end to end, classified by the REAL plugin.
 *
 * Entry point: SURFACE-IN at the entry the plugin runs. One isolated HOME holds a certified store
 * with an `openclaw` sender record and a live pi-durable target (receiver and sender markers owned
 * by this process), and the scope declaration where the entry reads it. The entry runs under `env -i` with
 * that HOME. The ONLY substitution is the vendor CLI: a stand-in `openclaw` first on PATH answers
 * `sessions.describe` for the declared key (the sender's replyable probe) and logs each call.
 *
 * Oracles: the exit code and the one stdout line, read through `plugins/openclaw/dist/core.js`
 * `classifyEntryResult` (the plugin's own decision), the target's mailbox read raw, and the stand-in
 * log. Cells close the plugin's four determinate codes: 0, 4, 3, 2.
 *
 * Not claimed: a real Gateway, the plugin loaded inside OpenClaw, or `runCommandWithTimeout` itself.
 */
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { classifyEntryResult } from "../../plugins/openclaw/dist/core.js";
import { upsertMetaSession, writeMetaReceiverMarker, writeMetaSenderMarker } from "./meta-session.ts";
import {
	type OpenclawHomePermitState,
	openclawHomePermitPath,
	scanOpenclawHomeSends,
	stageOpenclawHomePhase,
} from "./openclaw-home-permit.ts";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const KEY = "agent:main:s1m1";

let root: string;
let home: string;
let agent: string;
let bin: string;
let log: string;
let decl: string;
let target: string;
let sender: string;

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-send-roundtrip-"));
	home = path.join(root, "home");
	agent = path.join(home, ".pi", "agent");
	const cwd = path.join(home, "project");
	fs.mkdirSync(cwd, { recursive: true });
	const store = path.join(agent, "meta-sessions");
	const nativeSessionId = "1759622499999-6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d";
	target = upsertMetaSession({
		input: { backend: "pi-durable", nativeSessionId, cwd, model: null, transcriptPath: null },
		dir: store,
	}).record.gardenId;
	writeMetaReceiverMarker({
		gardenId: target,
		backend: "pi-durable",
		nativeSessionId,
		ownerPid: process.pid,
		ownerKind: "pi-durable-host",
		armProvenance: "session-start",
		receiversDir: path.join(agent, "meta-receivers"),
	});
	// The durable owner join: a pi-durable-host receiver counts as armed only while the same owner
	// also names this garden as its sender (entwurf-deliverability `receiverOwnerServesGarden`).
	writeMetaSenderMarker({
		backend: "pi-durable",
		gardenId: target,
		nativeSessionId,
		cwd,
		ownerPid: process.pid,
		sendersDir: path.join(agent, "meta-senders"),
	});
	sender = upsertMetaSession({
		input: { backend: "openclaw", nativeSessionId: `openclaw:lab:${KEY}`, cwd, model: null, transcriptPath: null },
		dir: store,
	}).record.gardenId;
	decl = path.join(agent, "openclaw-citizens.json");
	fs.writeFileSync(
		decl,
		JSON.stringify({
			version: 1,
			gateways: [{ scope: "lab", url: "ws://127.0.0.1:18811" }],
			allow: [{ scope: "lab", agentId: "main", sessionKey: KEY }],
		}),
	);
	bin = path.join(root, "bin");
	fs.mkdirSync(bin);
	log = path.join(root, "openclaw.log");
	fs.writeFileSync(
		path.join(bin, "openclaw"),
		[
			"#!/usr/bin/env bash",
			"set -u",
			`printf '%s\\n' "$*" >> '${log}'`,
			'[ "$1 $2 $3" = "gateway call sessions.describe" ] || { echo "stand-in openclaw: unexpected $*" >&2; exit 9; }',
			`printf '%s\\n' '{"session":{"key":"${KEY}"}}'`,
			"",
		].join("\n"),
		{ mode: 0o755 },
	);
});

afterEach(() => {
	fs.rmSync(root, { recursive: true, force: true });
});

function claim(over: Record<string, unknown> = {}): string {
	return JSON.stringify({
		v: 1,
		scope: "lab",
		agentId: "main",
		sessionKey: KEY,
		target,
		message: "nonce-oc2t",
		wantsReply: true,
		...over,
	});
}

function entryArgs(declArg = decl): string[] {
	return [
		"-i",
		`HOME=${home}`,
		`PATH=${bin}:${path.dirname(process.execPath)}:${process.env.PATH ?? ""}`,
		path.join(REPO, "run.sh"),
		"openclaw-send",
		"--decl",
		declArg,
	];
}

function runEntry(input: string, declArg = decl) {
	const r = spawnSync("env", entryArgs(declArg), { input, encoding: "utf8", timeout: 60_000 });
	return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** The same entry, not waited for: a barrier in the stand-in holds it mid-send. */
function startEntry(input: string): Promise<{ code: number | null; stdout: string; stderr: string }> {
	return new Promise((resolve, reject) => {
		const child = spawn("env", entryArgs(), { timeout: 60_000 });
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", (b) => {
			stdout += b;
		});
		child.stderr.on("data", (b) => {
			stderr += b;
		});
		child.on("error", reject);
		child.on("close", (code) => resolve({ code, stdout, stderr }));
		child.stdin.end(input);
	});
}

function bodies(): string[] {
	const dir = path.join(agent, "meta-mailbox", target);
	return fs.existsSync(dir)
		? fs
				.readdirSync(dir)
				.filter((n) => n.endsWith(".msg"))
				.map((n) => fs.readFileSync(path.join(dir, n), "utf8"))
		: [];
}

/** Every file under the store with its bytes, to prove a refusal changed no record. */
function storeBytes(): Record<string, string> {
	const out: Record<string, string> = {};
	const walk = (d: string) => {
		for (const n of fs.readdirSync(d)) {
			const f = path.join(d, n);
			if (fs.statSync(f).isDirectory()) walk(f);
			else out[path.relative(agent, f)] = fs.readFileSync(f, "utf8");
		}
	};
	walk(path.join(agent, "meta-sessions"));
	return out;
}

const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean) : []);

describe("O7 surface-in: the real openclaw-send entry, read by the real plugin classifier", () => {
	it("[QK:OPENCLAW-ROUNDTRIP-DISPATCHED] exit 0: one body in the target's mailbox naming the openclaw sender, replyable from the probe", () => {
		const r = runEntry(claim());
		const o = classifyEntryResult(r);
		expect(r.code, `${r.stdout}\n${r.stderr}`).toBe(0);
		expect(o.outcome, JSON.stringify(o)).toBe("dispatched");
		const got = bodies();
		expect(got).toHaveLength(1);
		expect(got[0]).toContain(sender);
		expect(got[0]).toContain("nonce-oc2t");
		expect(calls()).toHaveLength(1);
		expect(calls()[0]).toContain("sessions.describe --json --expect-url ws://127.0.0.1:18811");
	}, 60_000);

	it("[QK:OPENCLAW-ROUNDTRIP-HOME-UNPROVISIONED] exit 0 on an unprovisioned Home: the old receipt keys, and no permit path is created", () => {
		const r = runEntry(claim());
		expect(r.code, `${r.stdout}\n${r.stderr}`).toBe(0);
		expect(Object.keys(JSON.parse(r.stdout))).toEqual(["kind", "isError", "text"]);
		expect(fs.readdirSync(agent).filter((n) => n.includes("openclaw-home-permits"))).toEqual([]);
		expect(bodies()).toHaveLength(1);
	}, 60_000);

	it("[QK:OPENCLAW-ROUNDTRIP-DISPATCH-ERROR] exit 4: an unknown target is dispatched and reported as an error, nothing written", () => {
		const r = runEntry(claim({ target: "20261007T132839-0ddddd" }));
		const o = classifyEntryResult(r);
		expect(r.code, `${r.stdout}\n${r.stderr}`).toBe(4);
		expect(o.outcome).toBe("dispatch-reported-error");
		expect(bodies()).toEqual([]);
	}, 60_000);

	it("[QK:OPENCLAW-ROUNDTRIP-SCOPE-REFUSED] exit 3: a key outside the declaration is refused before any probe or dispatch", () => {
		const r = runEntry(claim({ sessionKey: "agent:main:other" }));
		const o = classifyEntryResult(r);
		expect(r.code, `${r.stdout}\n${r.stderr}`).toBe(3);
		expect(o).toMatchObject({ outcome: "rejected", reason: "openclaw-scope-not-declared" });
		expect(calls()).toEqual([]);
		expect(bodies()).toEqual([]);
	}, 60_000);

	it("[QK:OPENCLAW-CLOSED-DECL-REFUSES-SEND] exit 3: with the last mailbox removed (empty allow) the declared sender is refused by scope and no record changes", () => {
		fs.writeFileSync(
			decl,
			JSON.stringify({ version: 1, gateways: [{ scope: "lab", url: "ws://127.0.0.1:18811" }], allow: [] }),
		);
		const before = storeBytes();
		const r = runEntry(claim());
		const o = classifyEntryResult(r);
		expect(r.code, `${r.stdout}\n${r.stderr}`).toBe(3);
		expect(o).toMatchObject({ outcome: "rejected", reason: "openclaw-scope-not-declared" });
		expect(calls()).toEqual([]);
		expect(bodies()).toEqual([]);
		expect(storeBytes()).toEqual(before);
		expect(Object.keys(before).length).toBeGreaterThan(0);
	}, 60_000);

	it("[QK:OPENCLAW-ROUNDTRIP-WRONG-DECL] exit 2: --decl that is not this host's declaration is invalid before the claim is read", () => {
		const other = path.join(root, "elsewhere.json");
		fs.copyFileSync(decl, other);
		const r = runEntry(claim(), other);
		const o = classifyEntryResult(r);
		expect(r.code, `${r.stdout}\n${r.stderr}`).toBe(2);
		expect(o.outcome).toBe("invalid");
		expect(calls()).toEqual([]);
		expect(bodies()).toEqual([]);
	}, 60_000);
});

describe("provisioned sender Home: the real entry admits, holds and settles its own claim", () => {
	const PEER_KEY = "agent:peer:main";
	let peer: string;
	let store: string;
	let permit: string;
	const flag = (name: string) => path.join(root, name);
	const stateFile = () => path.join(permit, "state.json");
	const readState = (): OpenclawHomePermitState => JSON.parse(fs.readFileSync(stateFile(), "utf8"));
	const scan = () => scanOpenclawHomeSends(store, "lab", "main");
	/** The test is the only co-operating admin; a close scans only after `closing` is published. */
	function stage(kind: "begin-close" | "finish-close") {
		const next = stageOpenclawHomePhase(readState(), kind === "finish-close" ? { kind, sends: scan() } : { kind });
		const pending = path.join(permit, "fixture-publish");
		fs.writeFileSync(pending, JSON.stringify(next), { flag: "wx" });
		fs.renameSync(pending, stateFile());
	}
	const accepted = () =>
		fs.existsSync(flag("accepted.jsonl")) ? fs.readFileSync(flag("accepted.jsonl"), "utf8").trim().split("\n") : [];
	async function entered(n: number) {
		for (let i = 0; i < 1000; i++) {
			if (fs.readdirSync(root).filter((f) => f.startsWith("entered-")).length >= n) return;
			await sleep(10);
		}
		throw new Error(`test: ${n} held describe(s) never entered`);
	}
	const receiptOf = (r: { stdout: string }) => JSON.parse(r.stdout);

	beforeEach(() => {
		store = path.join(agent, "meta-sessions");
		peer = upsertMetaSession({
			input: {
				backend: "openclaw",
				nativeSessionId: `openclaw:lab:${PEER_KEY}`,
				cwd: path.join(home, "project"),
				model: null,
				transcriptPath: null,
			},
			dir: store,
		}).record.gardenId;
		fs.writeFileSync(
			decl,
			JSON.stringify({
				version: 1,
				gateways: [{ scope: "lab", url: "ws://127.0.0.1:18811" }],
				allow: [
					{ scope: "lab", agentId: "main", sessionKey: KEY },
					{ scope: "lab", agentId: "peer", sessionKey: PEER_KEY },
				],
			}),
		);
		// The stand-in: logs every call; holds the SENDER's describe while `hold` exists; records each
		// chat.send in an accept ledger and drops its ACK while `drop-ack` exists.
		const code = path.join(root, "stand-in.mjs");
		fs.writeFileSync(
			code,
			`import fs from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
const at=(n)=>${JSON.stringify(root)}+'/'+n;
const a=process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, a.join(' ')+'\\n');
const p=JSON.parse(a[7]);
if(a[2]==='sessions.describe'){
	if(p.key===${JSON.stringify(KEY)}&&fs.existsSync(at('hold'))){
		fs.writeFileSync(at('entered-'+process.pid),'');
		for(let i=0;!fs.existsSync(at('release'));i++){ if(i>1000) process.exit(7); await sleep(10); }
	}
	console.log(JSON.stringify({session:{key:p.key}}));
}else if(a[2]==='chat.send'){
	fs.appendFileSync(at('accepted.jsonl'), JSON.stringify({key:p.sessionKey,message:p.message})+'\\n');
	if(fs.existsSync(at('drop-ack'))){ process.stderr.write('stand-in: ACK dropped after accept\\n'); process.exit(1); }
	console.log(JSON.stringify({status:'started'}));
}else{ process.stderr.write('stand-in: unexpected '+a[2]+'\\n'); process.exit(9); }
`,
		);
		const quote = (v: string) => `'${v.replaceAll("'", "'\\''")}'`;
		fs.writeFileSync(path.join(bin, "openclaw"), `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(code)} "$@"\n`, {
			mode: 0o755,
		});
		permit = openclawHomePermitPath(store, "lab", "main");
		fs.mkdirSync(path.join(permit, "sends"), { recursive: true });
		fs.writeFileSync(
			stateFile(),
			JSON.stringify({ v: 1, generation: "00000000-0000-4000-8000-000000000001", phase: "open", claim: null }),
		);
	});

	it("[QK:OPENCLAW-ROUNDTRIP-HOME-HELD] the claim is held across the sender describe: a close reads busy, the send lands once, then the close completes and a later send is refused before any probe", async () => {
		fs.writeFileSync(flag("hold"), "");
		const running = startEntry(claim());
		try {
			await entered(1);
			expect(scan()).toEqual({ active: 1, unknown: 0 });
			expect(bodies()).toEqual([]);
			stage("begin-close");
			expect(() => stage("finish-close")).toThrow("openclaw-home-permit-busy");
		} finally {
			fs.writeFileSync(flag("release"), "");
		}
		const r = await running;
		expect(r.code, `${r.stdout}\n${r.stderr}`).toBe(0);
		expect(classifyEntryResult(r).outcome).toBe("dispatched");
		expect(receiptOf(r)).toMatchObject({ handoff: "accepted", homePermit: "released" });
		expect(bodies()).toHaveLength(1);
		expect(scan()).toEqual({ active: 0, unknown: 0 });
		stage("finish-close");
		expect(readState().phase).toBe("closed");
		const probes = calls().length;
		const late = runEntry(claim({ message: "after-close" }));
		expect(late.code, `${late.stdout}\n${late.stderr}`).toBe(3);
		expect(classifyEntryResult(late)).toMatchObject({ outcome: "rejected", reason: "openclaw-home-not-admitted" });
		expect(calls()).toHaveLength(probes);
		expect(bodies()).toHaveLength(1);
	}, 60_000);

	it("[QK:OPENCLAW-ROUNDTRIP-HOME-ACK-LOST] a lost ACK stays unknown on the Home with do-not-resend in the shown text; a later separate send lands once without replaying it; the close reads unknown", async () => {
		fs.writeFileSync(flag("drop-ack"), "");
		const lost = runEntry(claim({ target: peer, message: "ack-lost" }));
		expect(lost.code, `${lost.stdout}\n${lost.stderr}`).toBe(4);
		expect(classifyEntryResult(lost)).toMatchObject({
			outcome: "dispatch-reported-error",
			text: expect.stringContaining("do not resend"),
		});
		expect(receiptOf(lost)).toMatchObject({ handoff: "unknown", homePermit: "unknown" });
		expect(accepted()).toHaveLength(1);
		expect(scan()).toEqual({ active: 0, unknown: 1 });
		fs.rmSync(flag("drop-ack"));
		const later = runEntry(claim({ message: "separate" }));
		expect(later.code, `${later.stdout}\n${later.stderr}`).toBe(0);
		expect(receiptOf(later)).toMatchObject({ handoff: "accepted", homePermit: "released" });
		expect(bodies()).toHaveLength(1);
		expect(accepted()).toHaveLength(1);
		expect(scan()).toEqual({ active: 0, unknown: 1 });
		stage("begin-close");
		expect(() => stage("finish-close")).toThrow("openclaw-home-permit-unknown");
	}, 60_000);

	it("[QK:OPENCLAW-ROUNDTRIP-HOME-PARALLEL] two sends from one Home are admitted together and both land", async () => {
		fs.writeFileSync(flag("hold"), "");
		const both = [startEntry(claim({ message: "first" })), startEntry(claim({ message: "second" }))];
		try {
			await entered(2);
			expect(scan()).toEqual({ active: 2, unknown: 0 });
		} finally {
			fs.writeFileSync(flag("release"), "");
		}
		for (const r of await Promise.all(both)) {
			expect(r.code, `${r.stdout}\n${r.stderr}`).toBe(0);
			expect(receiptOf(r)).toMatchObject({ handoff: "accepted", homePermit: "released" });
		}
		expect(bodies()).toHaveLength(2);
		expect(scan()).toEqual({ active: 0, unknown: 0 });
	}, 60_000);

	it("[QK:OPENCLAW-ROUNDTRIP-HOME-SETTLE-FAILED] a settlement that fails after delivery keeps the delivered receipt and exit and says do-not-resend; here its claim remains active and blocks the close", async () => {
		fs.writeFileSync(flag("hold"), "");
		const running = startEntry(claim());
		try {
			await entered(1);
			fs.chmodSync(path.join(permit, "sends"), 0o500);
		} finally {
			fs.writeFileSync(flag("release"), "");
		}
		const r = await running;
		fs.chmodSync(path.join(permit, "sends"), 0o700);
		expect(r.code, `${r.stdout}\n${r.stderr}`).toBe(0);
		expect(classifyEntryResult(r)).toMatchObject({
			outcome: "dispatched",
			text: expect.stringMatching(/Home permit settlement failed[\s\S]*do not resend/),
		});
		expect(receiptOf(r)).toMatchObject({ handoff: "accepted", homePermit: "settlement-failed" });
		expect(bodies()).toHaveLength(1);
		expect(scan()).toEqual({ active: 1, unknown: 0 });
		stage("begin-close");
		expect(() => stage("finish-close")).toThrow("openclaw-home-permit-busy");
	}, 60_000);
});
