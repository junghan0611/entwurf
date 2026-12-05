import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { certifyActiveStoreDir, upsertMetaSession } from "./meta-session.ts";
import { birthOpenclawCitizen } from "./openclaw-birth.ts";
import { parseOpenclawCitizensDeclaration } from "./openclaw-citizens.ts";
import {
	admitOpenclawBirth,
	admitOpenclawSend,
	type OpenclawHomePermitState,
	openclawHomePermitPath,
	scanOpenclawHomeSends,
	stageOpenclawHomePhase,
} from "./openclaw-home-permit.ts";
import { type OpenclawRecordView, parseOpenclawClaim, receiveOpenclawClaim } from "./openclaw-send.ts";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const initial: OpenclawHomePermitState = {
	v: 1,
	generation: "00000000-0000-0000-0000-000000000001",
	phase: "open",
	claim: null,
};
const nextGeneration = "00000000-0000-0000-0000-000000000002";
const scope = "test";
let root: string;
let store: string;
let home: string;
let cwd: string;

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "entwurf-home-permit-"));
	store = path.join(root, "meta-sessions");
	home = openclawHomePermitPath(store, scope, "one");
	cwd = root;
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const stateFile = () => path.join(home, "state.json");
const readState = (): OpenclawHomePermitState => JSON.parse(fs.readFileSync(stateFile(), "utf8"));
/** A provisioned Home: its state and the real `sends/` directory outbound claims live in. */
function provision(s = initial) {
	fs.mkdirSync(path.join(home, "sends"), { recursive: true });
	fs.writeFileSync(stateFile(), JSON.stringify(s));
}
// Only the test acts as a co-operating admin. There is no product admin command.
function phase(command: { kind: "begin-close" } | { kind: "finish-close" } | { kind: "reopen"; generation: string }) {
	const lock = path.join(home, "transition");
	fs.mkdirSync(lock);
	try {
		// A close scans `sends/` only after its `closing` is published: the state read here says so.
		const updated = stageOpenclawHomePhase(
			readState(),
			command.kind === "finish-close"
				? { kind: "finish-close", sends: scanOpenclawHomeSends(store, scope, "one") }
				: command,
		);
		const pending = path.join(home, "fixture-write");
		fs.writeFileSync(pending, JSON.stringify(updated), { flag: "wx" });
		fs.renameSync(pending, stateFile());
	} finally {
		fs.rmdirSync(lock);
	}
}

function journal() {
	const listing = certifyActiveStoreDir(store);
	expect(listing.defects).toEqual([]);
	return listing.records.map((r) => r.identity.nativeSessionId).sort();
}

function makeCli() {
	const shim = path.join(root, "shim");
	const trace = path.join(root, "vendor.jsonl");
	const release = path.join(root, "release");
	const started = path.join(root, "started");
	const url = "ws://127.0.0.1:1";
	const quote = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;
	const code = path.join(root, "shim.mjs");
	fs.writeFileSync(shim, `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(code)} "$@"\n`, { mode: 0o700 });
	fs.writeFileSync(
		code,
		`import fs from 'node:fs';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
const a=process.argv.slice(2);
assert.deepEqual(a.slice(0,7),['gateway','call','sessions.describe','--json','--expect-url',${JSON.stringify(url)},'--params']);
const {key}=JSON.parse(a[7]);
fs.appendFileSync(${JSON.stringify(trace)}, JSON.stringify(key)+'\\n');
if(key==='agent:one:old'){
	fs.writeFileSync(${JSON.stringify(started)},'');
	for(let i=0;!fs.existsSync(${JSON.stringify(release)});i++){
		assert.ok(i<450,'fixture barrier timeout'); await sleep(10);
	}
}
console.log(JSON.stringify({session:{key,pinned:true}}));
`,
	);
	fs.writeFileSync(
		path.join(root, "openclaw-citizens.json"),
		JSON.stringify({
			version: 1,
			gateways: [{ scope, url, bin: shim }],
			allow: [
				{ scope, agentId: "one", sessionKey: "agent:one:old" },
				{ scope, agentId: "two", sessionKey: "agent:two:main" },
			],
		}),
	);
	function birth(key: string, fault?: "release" | "publish") {
		const preload = path.join(root, "fixture-io-fault.mjs");
		if (fault) {
			const file = JSON.stringify(fault === "release" ? path.join(home, "transition") : stateFile());
			const fn = fault === "release" ? "rmdirSync" : "renameSync";
			const argIndex = fault === "release" ? 0 : 1;
			fs.writeFileSync(
				preload,
				`import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
const real=fs.${fn};
fs.${fn}=(...args)=>{
	if(args[${argIndex}]===${file}) throw Object.assign(new Error('fixture EIO during ${fault}'), {code:'EIO'});
	return real(...args);
};
syncBuiltinESMExports();\n`,
			);
		}
		return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
			const child = spawn(
				process.execPath,
				[
					"--experimental-strip-types",
					...(fault ? ["--import", preload] : []),
					path.join(repo, "scripts/openclaw-birth.ts"),
					"--scope",
					scope,
					"--session-key",
					key,
					"--cwd",
					cwd,
				],
				{
					cwd: root,
					timeout: 7000,
					env: {
						HOME: root,
						XDG_CONFIG_HOME: root,
						XDG_DATA_HOME: root,
						XDG_STATE_HOME: root,
						XDG_CACHE_HOME: root,
						XDG_RUNTIME_DIR: root,
						TMPDIR: root,
						PI_CODING_AGENT_DIR: root,
						ENTWURF_META_SESSIONS_DIR: store,
					},
				},
			);
			let stdout = "",
				stderr = "";
			child.stdout.on("data", (buf) => {
				stdout += buf;
			});
			child.stderr.on("data", (buf) => {
				stderr += buf;
			});
			child.on("error", reject);
			child.on("close", (code) => resolve({ code, stdout, stderr }));
		});
	}
	return {
		birth,
		release: () => {
			fs.writeFileSync(release, "");
		},
		waitForProbe: async () => {
			for (let i = 0; i < 250 && !fs.existsSync(started); i++) await sleep(10);
			expect(fs.existsSync(started)).toBe(true);
		},
		trace: () =>
			fs.existsSync(trace)
				? fs
						.readFileSync(trace, "utf8")
						.trim()
						.split("\n")
						.map((l) => JSON.parse(l))
				: [],
	};
}

describe("staged OpenClaw Home birth permit", () => {
	it("[QK:OPENCLAW-HOME-PERMIT-BIRTH-CLOSING] real birth: closing before admission means zero Gateway probe and zero records", async () => {
		provision();
		phase({ kind: "begin-close" });
		const cli = makeCli();
		const r = await cli.birth("agent:one:old");
		expect(r.code).toBe(1);
		expect(r.stderr).toContain("openclaw-home-permit-closing");
		expect(cli.trace()).toEqual([]);
		expect(fs.existsSync(store)).toBe(false);
		expect(readState().claim).toBeNull();
		phase({ kind: "finish-close" });
		const closed = await cli.birth("agent:one:old");
		expect(closed.code).toBe(1);
		expect(closed.stderr).toContain("openclaw-home-permit-closed");
		expect(cli.trace()).toEqual([]);
		expect(fs.existsSync(store)).toBe(false);
	});

	it("[QK:OPENCLAW-HOME-PERMIT-BIRTH-HELD] real birth holds across describe to disk commit; closing stops a second admission, not an unrelated Home", async () => {
		provision();
		const cli = makeCli();
		const first = cli.birth("agent:one:old");
		try {
			await cli.waitForProbe();
			expect(readState().claim?.kind).toBe("active");
			expect((await cli.birth("agent:one:old")).stderr).toContain("openclaw-home-permit-busy-or-unknown");
			phase({ kind: "begin-close" });
			expect(() => phase({ kind: "finish-close" })).toThrow("openclaw-home-permit-busy");
			expect((await cli.birth("agent:one:old")).stderr).toContain("openclaw-home-permit-closing");
			const neighbour = await cli.birth("agent:two:main");
			expect(neighbour.code, neighbour.stderr).toBe(0);
			expect(journal()).toEqual(["openclaw:test:agent:two:main"]);
			expect(fs.existsSync(openclawHomePermitPath(store, scope, "two"))).toBe(false);
		} finally {
			cli.release();
			await first;
		}
		const r = await first;
		expect(r.code, r.stderr).toBe(0);
		expect(journal()).toEqual(["openclaw:test:agent:one:old", "openclaw:test:agent:two:main"]);
		expect(cli.trace()).toEqual(["agent:one:old", "agent:two:main"]);
		expect(readState()).toMatchObject({ phase: "closing", claim: null });
	});

	it("[QK:OPENCLAW-HOME-PERMIT-BIRTH-UNKNOWN] a commit that writes then throws keeps the old claim unknown even after closing starts", async () => {
		provision();
		const input = { scope, sessionKey: "agent:one:old", cwd };
		await expect(
			birthOpenclawCitizen(input, {
				admit: (s, a) => admitOpenclawBirth(store, s, a),
				readDeclaration: () => ({
					version: 1,
					gateways: [{ scope, url: "ws://127.0.0.1:1" }],
					allow: [{ ...input, agentId: "one" }],
				}),
				listIdentities: () => [],
				probe: async () => ({ status: "alive", deskPin: "pinned" }),
				upsert: (nativeSessionId) => {
					upsertMetaSession({ dir: store, input: { backend: "openclaw", nativeSessionId, cwd } });
					throw new Error("fixture: journal write survived, result lost");
				},
			}),
		).rejects.toThrow("record commit outcome unknown; do not retry");
		expect(journal()).toEqual(["openclaw:test:agent:one:old"]);
		expect(readState().claim?.kind).toBe("unknown");
		expect(() => admitOpenclawBirth(store, scope, "one")).toThrow("openclaw-home-permit-unknown");
		phase({ kind: "begin-close" });
		expect(() => phase({ kind: "finish-close" })).toThrow("openclaw-home-permit-unknown");
		expect(readState().phase).toBe("closing");
	});

	it("[QK:OPENCLAW-HOME-PERMIT-GENERATION] neither dead owner residue nor a stale generation grants a commit", () => {
		provision();
		const first = admitOpenclawBirth(store, scope, "one")!;
		const saved = readState();
		fs.writeFileSync(
			stateFile(),
			JSON.stringify({
				...saved,
				claim: { ...saved.claim, owner: { pid: 99999999, startKey: "linux:1", host: "other" } },
			}),
		);
		expect(() => admitOpenclawBirth(store, scope, "one")).toThrow("openclaw-home-permit-busy-or-unknown");
		expect(() =>
			first.commit(() => {
				throw Error("unexpected effect");
			}),
		).toThrow("openclaw-home-permit-owner-changed");
		fs.writeFileSync(stateFile(), JSON.stringify(saved));
		first.settle("no-write");
		phase({ kind: "begin-close" });
		phase({ kind: "finish-close" });
		expect(() => phase({ kind: "reopen", generation: initial.generation })).toThrow(
			"openclaw-home-permit-generation-invalid",
		);
		phase({ kind: "reopen", generation: nextGeneration });
		expect(() =>
			first.commit(() => {
				throw Error("unexpected effect");
			}),
		).toThrow("openclaw-home-permit-generation-changed");
		expect(readState()).toMatchObject({ phase: "open", generation: nextGeneration, claim: null });
		admitOpenclawBirth(store, scope, "one")!.settle("no-write");
	});

	it("[QK:OPENCLAW-HOME-PERMIT-ADMISSION-PARTIAL] real birth names guard release failure after its sidecar claim was published", async () => {
		provision();
		const cli = makeCli();
		cli.release();
		const r = await cli.birth("agent:one:old", "release");
		expect(r.code).toBe(1);
		expect(r.stdout).toBe("");
		expect(r.stderr).toContain("openclaw-home-permit-admission-partial");
		expect(r.stderr).toContain("claim published but transition guard release is unknown");
		expect(r.stderr).toContain("do not retry");
		expect(r.stderr).toContain("fixture EIO during release");
		expect(cli.trace()).toEqual([]);
		expect(fs.existsSync(store)).toBe(false);
		expect(readState()).toMatchObject({ phase: "open", claim: { kind: "active" } });
		expect(fs.readdirSync(home).sort()).toEqual(["sends", "state.json", "transition"]);
		const next = await cli.birth("agent:one:old");
		expect(next.stderr).toContain("openclaw-home-permit-transition-busy-or-unknown");
		expect(cli.trace()).toEqual([]);
		expect(fs.existsSync(store)).toBe(false);
	});

	it("[QK:OPENCLAW-HOME-PERMIT-PUBLISH-RESIDUE] real birth names failed state publication and retains temp and guard", async () => {
		provision();
		const before = fs.readFileSync(stateFile());
		const cli = makeCli();
		cli.release();
		const r = await cli.birth("agent:one:old", "publish");
		expect(r.code).toBe(1);
		expect(r.stdout).toBe("");
		expect(r.stderr).toContain("openclaw-home-permit-state-publish-unknown");
		expect(r.stderr).toContain("transition guard retained; temporary state may remain");
		expect(r.stderr).toContain("do not retry");
		expect(r.stderr).toContain("fixture EIO during publish");
		expect(cli.trace()).toEqual([]);
		expect(fs.existsSync(store)).toBe(false);
		expect(fs.readFileSync(stateFile())).toEqual(before);
		const residue = fs.readdirSync(home).filter((name) => name.endsWith(".tmp"));
		expect(residue).toHaveLength(1);
		expect(r.stderr).toContain(path.join(home, residue[0]));
		expect(JSON.parse(fs.readFileSync(path.join(home, residue[0]), "utf8"))).toMatchObject({
			claim: { kind: "active" },
		});
		expect(fs.statSync(path.join(home, "transition")).isDirectory()).toBe(true);
		const next = await cli.birth("agent:one:old");
		expect(next.stderr).toContain("openclaw-home-permit-transition-busy-or-unknown");
		expect(cli.trace()).toEqual([]);
		expect(fs.existsSync(store)).toBe(false);
	});

	it("[QK:OPENCLAW-HOME-PERMIT-STORE-UNRESOLVED] real birth refuses a dangling alias without a vendor probe or record write", async () => {
		provision({ ...initial, phase: "closed" });
		fs.mkdirSync(store);
		const canonical = store;
		const alias = path.join(root, "store-alias");
		fs.symlinkSync(canonical, alias, "dir");
		const before = fs.readFileSync(stateFile());
		// The canonical store is temporarily absent, not a pristine Home at the alias name.
		const moved = path.join(root, "temporarily-detached");
		fs.renameSync(canonical, moved);
		store = alias;
		const cli = makeCli();
		cli.release(); // A regression must reach the independent vendor ledger without waiting.
		const result = await cli.birth("agent:one:old");
		expect(result.code).toBe(1);
		expect(result.stderr).toContain("openclaw-home-permit-store-unresolved");
		expect(cli.trace()).toEqual([]);
		expect(fs.readdirSync(moved)).toEqual([]);
		expect(fs.existsSync(canonical)).toBe(false);
		expect(fs.lstatSync(alias).isSymbolicLink()).toBe(true);
		expect(fs.readFileSync(stateFile())).toEqual(before);
		expect(fs.existsSync(`${alias}.openclaw-home-permits`)).toBe(false);
	});

	it("[QK:OPENCLAW-HOME-PERMIT-PROVISIONING] absent is legacy zero-write; partial provisioning or guard residue fails closed", () => {
		expect(admitOpenclawBirth(store, scope, "one")).toBeNull();
		expect(fs.readdirSync(root)).toEqual([]);
		const parentAlias = path.join(root, "parent-alias");
		fs.symlinkSync(root, parentAlias, "dir");
		const firstStore = path.join(parentAlias, path.basename(store));
		expect(openclawHomePermitPath(firstStore, scope, "one")).toBe(home);
		expect(admitOpenclawBirth(firstStore, scope, "one")).toBeNull();
		expect(fs.readdirSync(root)).toEqual(["parent-alias"]);
		expect(() => admitOpenclawBirth(path.join(root, "missing-parent", "store"), scope, "one")).toThrow(
			"openclaw-home-permit-store-unresolved",
		);
		expect(fs.readdirSync(root)).toEqual(["parent-alias"]);
		fs.mkdirSync(home, { recursive: true });
		expect(() => admitOpenclawBirth(store, scope, "one")).toThrow("openclaw-home-permit-state-unreadable");
		provision();
		fs.mkdirSync(store);
		const alias = path.join(root, "same-store");
		fs.symlinkSync(store, alias, "dir");
		fs.mkdirSync(path.join(home, "transition"));
		expect(() => admitOpenclawBirth(alias, scope, "one")).toThrow("openclaw-home-permit-transition-busy-or-unknown");
		expect(readState()).toEqual(initial);
	});
});

describe("staged OpenClaw Home outbound send claims (option B)", () => {
	const sendsDir = () => path.join(home, "sends");
	const claims = () => fs.readdirSync(sendsDir()).sort();
	const scan = () => scanOpenclawHomeSends(store, scope, "one");
	const admit = (afterClaim?: () => void) => admitOpenclawSend(store, scope, "one", { afterClaim });
	const publish = (s: OpenclawHomePermitState) => {
		const pending = path.join(home, "fixture-publish");
		fs.writeFileSync(pending, JSON.stringify(s), { flag: "wx" });
		fs.renameSync(pending, stateFile());
	};

	it("[QK:OPENCLAW-HOME-SEND-UNPROVISIONED] no Home directory admits nothing and writes nothing; a present Home missing a piece fails closed, never legacy", () => {
		fs.mkdirSync(store);
		expect(admit()).toBeNull();
		expect(fs.readdirSync(root)).toEqual(["meta-sessions"]);
		fs.mkdirSync(path.dirname(home));
		expect(admit()).toBeNull();
		fs.mkdirSync(home);
		expect(() => admit()).toThrow("openclaw-home-permit-state-unreadable");
		fs.writeFileSync(stateFile(), JSON.stringify(initial));
		expect(() => admit()).toThrow("openclaw-home-permit-sends-unprovisioned");
		fs.symlinkSync(root, sendsDir(), "dir");
		expect(() => admit()).toThrow("openclaw-home-permit-sends-directory-invalid");
		expect(fs.readdirSync(home).sort()).toEqual(["sends", "state.json"]);
	});

	it("[QK:OPENCLAW-HOME-SEND-PARALLEL] sends from one Home hold claims side by side, with no guard; a close is busy until both settle", () => {
		provision();
		const a = admit()!;
		const b = admit()!;
		expect(claims()).toHaveLength(2);
		expect(fs.existsSync(path.join(home, "transition"))).toBe(false);
		expect(scan()).toEqual({ active: 2, unknown: 0 });
		phase({ kind: "begin-close" });
		expect(() => phase({ kind: "finish-close" })).toThrow("openclaw-home-permit-busy");
		expect(() => admit()).toThrow("openclaw-home-permit-closing");
		a.settle("released");
		expect(() => phase({ kind: "finish-close" })).toThrow("openclaw-home-permit-busy");
		b.settle("released");
		expect(claims()).toEqual([]);
		phase({ kind: "finish-close" });
		expect(readState().phase).toBe("closed");
		expect(() => admit()).toThrow("openclaw-home-permit-closed");
	});

	it("[QK:OPENCLAW-HOME-SEND-CLOSE-RACE] both orders around a close: closing first refuses before any claim; a claim first is seen by the close scan and the late send refuses itself on the re-read", () => {
		provision();
		let seen: unknown;
		expect(() =>
			admit(() => {
				// The close publishes `closing` after this claim exists, then scans.
				phase({ kind: "begin-close" });
				seen = scan();
				expect(() => phase({ kind: "finish-close" })).toThrow("openclaw-home-permit-busy");
			}),
		).toThrow("openclaw-home-permit-closing");
		expect(seen).toEqual({ active: 1, unknown: 0 });
		expect(claims()).toEqual([]);
		phase({ kind: "finish-close" });
		expect(readState().phase).toBe("closed");
		fs.rmSync(home, { recursive: true });
		provision();
		phase({ kind: "begin-close" });
		let entered = false;
		expect(() =>
			admit(() => {
				entered = true;
			}),
		).toThrow("openclaw-home-permit-closing");
		expect(entered).toBe(false);
		expect(claims()).toEqual([]);
	});

	it("[QK:OPENCLAW-HOME-SEND-RECHECK-FAIL-CLOSED] state missing, partial or regenerated between the two reads refuses and withdraws only this claim; never read as unprovisioned", () => {
		provision();
		const keep = admit()!;
		const kept = claims();
		const cells: [() => void, string][] = [
			[() => fs.rmSync(stateFile()), "openclaw-home-permit-state-unreadable"],
			[() => fs.writeFileSync(stateFile(), '{"v":1,'), "openclaw-home-permit-state-unreadable"],
			[() => publish({ ...initial, generation: nextGeneration }), "openclaw-home-permit-generation-changed"],
		];
		for (const [between, refusal] of cells) {
			expect(() => admit(between)).toThrow(refusal);
			expect(claims()).toEqual(kept);
			fs.rmSync(stateFile(), { force: true });
			publish(initial);
		}
		keep.settle("released");
		expect(claims()).toEqual([]);
	});

	it("[QK:OPENCLAW-HOME-SEND-UNKNOWN-KEPT] an unknown settlement stays after a later send succeeds, blocks the close, and settles once", () => {
		provision();
		const lost = admit()!;
		const later = admit()!;
		lost.settle("unknown");
		expect(() => lost.settle("released")).toThrow("openclaw-home-permit-send-already-settled");
		later.settle("released");
		const left = claims();
		expect(left).toHaveLength(1);
		expect(JSON.parse(fs.readFileSync(path.join(sendsDir(), left[0]), "utf8"))).toMatchObject({ kind: "unknown" });
		const another = admit()!;
		another.settle("released");
		expect(scan()).toEqual({ active: 0, unknown: 1 });
		phase({ kind: "begin-close" });
		expect(() => phase({ kind: "finish-close" })).toThrow("openclaw-home-permit-unknown");
		expect(claims()).toEqual(left);
	});

	it("[QK:OPENCLAW-HOME-SEND-SCAN-FAIL-CLOSED] a close scan never reads a symlink, a foreign, temporary, partial or mismatched entry, or a read error as empty, and deletes nothing", () => {
		provision();
		const token = "00000000-0000-4000-8000-0000000000aa";
		const owner = { pid: process.pid, startKey: "linux:1", host: "h" };
		const good = { v: 1, kind: "active", token, generation: initial.generation, owner };
		const cells: [string, () => void, string][] = [
			["foreign", () => fs.writeFileSync(path.join(sendsDir(), "note.txt"), "x"), "sends-entry-invalid"],
			[
				"temporary",
				() => fs.writeFileSync(path.join(sendsDir(), `${token}.json.${token}.tmp`), "{}"),
				"sends-entry-invalid",
			],
			["partial", () => fs.writeFileSync(path.join(sendsDir(), `${token}.json`), ""), "sends-unreadable"],
			[
				"mismatched",
				() =>
					fs.writeFileSync(
						path.join(sendsDir(), `${token}.json`),
						JSON.stringify({ ...good, token: "00000000-0000-4000-8000-0000000000bb" }),
					),
				"send-claim-invalid",
			],
			["directory", () => fs.mkdirSync(path.join(sendsDir(), `${token}.json`)), "sends-entry-invalid"],
			[
				"symlink entry",
				() => {
					const real = path.join(root, "elsewhere.json");
					fs.writeFileSync(real, JSON.stringify(good));
					fs.symlinkSync(real, path.join(sendsDir(), `${token}.json`));
				},
				"sends-entry-invalid",
			],
			[
				"symlinked sends",
				() => {
					fs.rmSync(sendsDir(), { recursive: true });
					fs.mkdirSync(path.join(root, "other-sends"));
					fs.symlinkSync(path.join(root, "other-sends"), sendsDir(), "dir");
				},
				"sends-directory-invalid",
			],
			["unreadable", () => fs.chmodSync(sendsDir(), 0o000), "sends-unreadable"],
		];
		for (const [name, plant, refusal] of cells) {
			fs.rmSync(sendsDir(), { recursive: true, force: true });
			fs.mkdirSync(sendsDir());
			plant();
			const before = fs.lstatSync(sendsDir()).isSymbolicLink() ? "symlink" : "dir";
			try {
				expect(() => scan(), name).toThrow(refusal);
			} finally {
				if (before === "dir") fs.chmodSync(sendsDir(), 0o700);
			}
			if (before === "dir") expect(fs.readdirSync(sendsDir()).length, name).toBe(name === "unreadable" ? 0 : 1);
		}
		fs.rmSync(sendsDir(), { recursive: true, force: true });
		fs.mkdirSync(sendsDir());
		fs.writeFileSync(path.join(sendsDir(), `${token}.json`), JSON.stringify(good));
		expect(scan()).toEqual({ active: 1, unknown: 0 });
	});
});

describe("staged OpenClaw Home outbound send: identity under the claim and the close scan's own path", () => {
	it("[QK:OPENCLAW-SEND-REJOIN-AFTER-ADMIT] a join from before the admission cannot carry its old address under a new generation's claim: refused before any describe or dispatch, own claim released", async () => {
		provision();
		const decl = parseOpenclawCitizensDeclaration(
			JSON.stringify({
				version: 1,
				gateways: [{ scope, url: "ws://127.0.0.1:1" }],
				allow: [{ scope, agentId: "one", sessionKey: "agent:one:old" }],
			}),
		);
		const old: OpenclawRecordView = {
			gardenId: "20261205T120000-0a0a0a",
			backend: "openclaw",
			nativeSessionId: "openclaw:test:agent:one:old",
			cwd,
		};
		const send = parseOpenclawClaim(
			JSON.stringify({
				v: 1,
				scope,
				agentId: "one",
				sessionKey: "agent:one:old",
				target: "20261015T085719-9fc008",
				message: "m",
				wantsReply: false,
			}),
		);
		const cells: { pause: () => OpenclawRecordView[]; reason: string; detail: RegExp }[] = [
			{
				// Paused before admission: the old Home closes, its record is withdrawn, a new
				// generation opens and the same key is born again under a new garden id.
				pause: () => {
					phase({ kind: "begin-close" });
					phase({ kind: "finish-close" });
					phase({ kind: "reopen", generation: nextGeneration });
					return [{ ...old, gardenId: "20261205T130000-0b0b0b" }];
				},
				reason: "openclaw-home-not-admitted",
				detail: /20261205T120000-0a0a0a → 20261205T130000-0b0b0b/,
			},
			{ pause: () => [], reason: "openclaw-sender-not-citizen", detail: /no record carries/ },
		];
		for (const cell of cells) {
			let listed: readonly OpenclawRecordView[] = [old];
			const effects: string[] = [];
			const r = await receiveOpenclawClaim(send, decl, {
				listIdentities: () => {
					effects.push("list");
					return listed;
				},
				admit: (s, a) => {
					listed = cell.pause();
					return admitOpenclawSend(store, s, a);
				},
				replyable: async () => {
					effects.push("describe");
					return true;
				},
				dispatch: async () => {
					effects.push("dispatch");
					throw new Error("test: no dispatch expected");
				},
			});
			expect(r, cell.reason).toMatchObject({
				kind: "rejected",
				reason: cell.reason,
				detail: expect.stringMatching(cell.detail),
			});
			expect(effects, cell.reason).toEqual(["list", "list"]);
			expect(scanOpenclawHomeSends(store, scope, "one"), cell.reason).toEqual({ active: 0, unknown: 0 });
		}
		expect(readState()).toMatchObject({ phase: "open", generation: nextGeneration });
	});

	it("[QK:OPENCLAW-HOME-SEND-SCAN-HOME-VALIDATED] the close scan validates the permit root and Home as real directories, like admission: absent or symlinked is not ready, never empty", () => {
		expect(() => scanOpenclawHomeSends(store, scope, "one")).toThrow("openclaw-home-permit-home-unprovisioned");
		const permits = path.dirname(home);
		const aside = (from: string, to: string) => {
			fs.renameSync(from, to);
			fs.symlinkSync(to, from, "dir");
		};
		provision();
		aside(home, path.join(root, "real-home"));
		expect(() => scanOpenclawHomeSends(store, scope, "one")).toThrow("openclaw-home-permit-directory-invalid");
		expect(() => admitOpenclawSend(store, scope, "one")).toThrow("openclaw-home-permit-directory-invalid");
		fs.unlinkSync(home);
		fs.renameSync(path.join(root, "real-home"), home);
		expect(scanOpenclawHomeSends(store, scope, "one")).toEqual({ active: 0, unknown: 0 });
		aside(permits, path.join(root, "real-permits"));
		expect(() => scanOpenclawHomeSends(store, scope, "one")).toThrow("openclaw-home-permit-directory-invalid");
		expect(() => admitOpenclawSend(store, scope, "one")).toThrow("openclaw-home-permit-directory-invalid");
		expect(fs.readdirSync(path.join(root, "real-permits", path.basename(home), "sends"))).toEqual([]);
	});
});
