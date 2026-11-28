/**
 * pi-owner-pass — a live Pi's owner process for the tmux and Herdr Core placement views (#178 G3).
 *
 * Deterministic. The pass is driven with an injected clock, an injected timer, deferred inspections
 * and replies, and fake procfs reads; the listing-level tests drive the production assembly
 * (`listEntwurfFacts` over the production observer) with the same fakes: no socket, no core, no tmux,
 * no child process, no real timer. The last group alone runs the PRODUCTION deps and the shared RPC
 * client over real unix sockets in a temp dir, against fixture peers this process serves: an offline
 * fixture, not a run between two citizens.
 *
 *   PIOWN-FOREIGN-NS-DECOY       the same pid and tick in another pid numbering is nobody here
 *   PIOWN-MNT-NS                 another mount namespace is nobody here
 *   PIOWN-NS-UNREAD              an unread or empty namespace link is no coordinate
 *   PIOWN-OWN-COORDINATES        a lister whose procfs names another pid for it asks nobody
 *   PIOWN-SELF-LITERAL           the lister reads itself through the literal `self`
 *   PIOWN-LOCAL-PROCESS          the local process under that pid must be the one that answered
 *   PIOWN-SAME-NS-PLACED         everything equal: placed by tmux, and by hc
 *   PIOWN-IDS-MATCH              another garden or another chapter is not this row
 *   PIOWN-NOT-ASKED              renewing, dead, indeterminate, symlinked, quarantined, record-less: no RPC
 *   PIOWN-PATH-THREADED          the RPC goes to the directory the listing's own scan read
 *   PIOWN-PATH-DRIFT             a path that is no longer a plain socket is never connected
 *   PIOWN-DEADLINE-PREFLIGHT     nothing connects at or after the expiry, and the pass never waits past it
 *   PIOWN-DEADLINE-LATE          the clock is read after validation and the join, at publish
 *   PIOWN-DEADLINE-REMAINING     each call gets what is left of the one expiry
 *   PIOWN-DEADLINE-FROM-ENTRY    the budget starts at the pass's entry: the lister's own reads count
 *   PIOWN-DEADLINE-TIMER-REMAINING  the pass's own wait is what is left of the budget, not a new window
 *   PIOWN-DEADLINE-NO-LATE-WORK  a reply that is already late costs no read of the local process
 *   PIOWN-ELIGIBLE-NOT-RENDERED  every observed live Pi is asked, however many a surface draws
 *   PIOWN-NO-SEAT-NO-RPC         no pid-joined seat: no RPC, and the word is unobserved
 *   PIOWN-HERDR-KEPT             a failed witness leaves a Herdr sighting standing
 *   PIOWN-MODEL-FROM-RECORD      nothing but the owner leaves a reply
 *   PIOWN-TMUX-DIRECT            an accepted owner is placed by pane pid
 *   PIOWN-TMUX-FOREGROUND        an accepted owner behind a pane's shell is placed by the foreground join
 *   PIOWN-HC-DIRECT              an accepted owner is placed by terminal pid
 *   PIOWN-PROD-SOCKET-PASS       production deps: one get_info per peer, an early reply accepted, a held socket closed at the expiry
 *   PIOWN-PROD-SIGNAL-CLOSES     production deps: an abort closes a held socket long before its timeout
 *   PIOWN-RPC-SIGNAL-PREABORTED  the shared client connects to nothing on an already-aborted signal, and leaves no handler behind
 */

import { createHash } from "node:crypto";
import * as nodeFs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { controlSocketPathIn } from "./control-socket-path.js";
import { sendRpcCommand } from "./entwurf-control-rpc.ts";
import { type EntwurfFactsDeps, listEntwurfFacts } from "./entwurf-fact-provider.ts";
import { buildHcPlacementIndex } from "./hc-placement.ts";
import { buildPlacementIndex, renderPlacement } from "./herdr-placement.ts";
import { type MetaIdentity, serializeMetaIdentity } from "./meta-session.ts";
import type { OwnerProcReads } from "./owner-foreground.ts";
import {
	PI_OWNER_PASS_MS,
	type PiOwnerAsk,
	type PiOwnerPassDeps,
	piOwnerAsks,
	productionPiOwnerPassDeps,
	readPiOwners,
} from "./pi-owner-pass.ts";
import { readProcWitness } from "./proc-witness.ts";
import type { SocketDirEntry, TargetSocketInspection } from "./socket-discovery.ts";
import type { SocketLiveness } from "./socket-probe.ts";
import { buildTmuxPlacementIndex } from "./tmux-placement.ts";

function ok(label: string, cond: boolean): void {
	expect(cond, label).toBe(true);
}

const DIR = "/injected/sockets";
const LISTER = 9000;
const PI_PID = 4242;
const TICK = 777;
const KEY = `linux:${TICK}`;
const PID_NS = "pid:[4026531836]";
const MNT_NS = "mnt:[4026531841]";
const CORE = { id: "96a4987dcca010b410faac93b2d0607c", name: "oracle" };

const native = (n: number): string => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, "0")}`;
function identity(tag: string, n: number, over: Partial<MetaIdentity> = {}): MetaIdentity {
	return {
		schemaVersion: 3,
		gardenId: `20261129T000000-${tag}`,
		backend: "pi",
		nativeSessionId: native(n),
		cwd: "/record/cwd",
		model: "record/model",
		transcriptPath: null,
		createdAt: "2026-11-29T00:00:00.000Z",
		recordUpdatedAt: "2026-11-29T00:00:00.000Z",
		attachIncarnation: null,
		...over,
	};
}
const PI = identity("aaaaaa", 1);
const ASK: PiOwnerAsk = { gardenId: PI.gardenId, nativeSessionId: PI.nativeSessionId };

interface Proc {
	pgrp?: number;
	session?: number;
	tty?: number;
	tpgid?: number;
	start?: number;
	pidNs?: string | null;
	mntNs?: string | null;
}
const statText = (pid: number, p: Proc): string =>
	`${pid} (node (x) y) S 1 ${p.pgrp ?? pid} ${p.session ?? pid} ${p.tty ?? 0} ${p.tpgid ?? -1} ${"0 ".repeat(13)}${p.start ?? TICK} 0 0\n`;

/** Fake procfs. `self` is the lister unless `self` is overridden; every read is recorded. */
function procfs(
	procs: Record<number, Proc>,
	self: { pid?: number; pidNs?: string | null; mntNs?: string | null } = {},
) {
	const statCalls: (number | "self")[] = [];
	const nsCalls: string[] = [];
	const selfPid = self.pid ?? LISTER;
	const reads: OwnerProcReads = {
		readStat(pid) {
			statCalls.push(pid);
			if (pid === "self") return statText(selfPid, {});
			const p = procs[pid];
			return p === undefined ? null : statText(pid, p);
		},
		readNamespace(pid, name) {
			nsCalls.push(`${pid}/${name}`);
			const fallback = name === "pid" ? PID_NS : MNT_NS;
			if (pid === "self")
				return (name === "pid" ? self.pidNs : self.mntNs) === undefined
					? fallback
					: ((name === "pid" ? self.pidNs : self.mntNs) ?? null);
			const p = procs[pid];
			if (p === undefined) return null;
			const named = name === "pid" ? p.pidNs : p.mntNs;
			return named === undefined ? fallback : named;
		},
	};
	return { reads, statCalls, nsCalls };
}

interface Deferred<T> {
	promise: Promise<T>;
	resolve(value: T): void;
	reject(error: Error): void;
}
function deferred<T>(): Deferred<T> {
	let resolve!: (value: T) => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}
/** Let every already-resolved continuation run. */
const settle = async (): Promise<void> => {
	for (let i = 0; i < 20; i++) await Promise.resolve();
};

type Reply = { success: boolean; data?: unknown };
/** A reply every field of which is right, and whose cwd, model and idle are NOT the record's. */
function reply(gid = PI.gardenId, over: Record<string, unknown> = {}, witness: Record<string, unknown> = {}): Reply {
	return {
		success: true,
		data: {
			sessionId: gid,
			cwd: "/reply/cwd",
			model: { id: "reply-model", provider: "reply" },
			idle: false,
			nativeSessionId: PI.nativeSessionId,
			pid: PI_PID,
			listenerIncarnation: "i1",
			procWitness: { pid: PI_PID, startKey: KEY, pidNs: PID_NS, mntNs: MNT_NS, ...witness },
			...over,
		},
	};
}

interface World {
	deps: PiOwnerPassDeps;
	clock: { t: number };
	fire(): void;
	timerCancelled(): boolean;
	timerMs: number[];
	inspected: string[];
	asked: { socketPath: string; timeoutMs: number; signal: AbortSignal }[];
}
function world(o: {
	reads: OwnerProcReads;
	replies?: (socketPath: string) => Reply | Promise<Reply>;
	inspect?: (socketPath: string) => TargetSocketInspection | Promise<TargetSocketInspection>;
	platform?: string;
}): World {
	const clock = { t: 1000 };
	const timer = deferred<void>();
	let cancelled = false;
	const inspected: string[] = [];
	const asked: World["asked"] = [];
	const timerMs: number[] = [];
	return {
		clock,
		fire: () => timer.resolve(),
		timerCancelled: () => cancelled,
		timerMs,
		inspected,
		asked,
		deps: {
			platform: o.platform ?? "linux",
			selfPid: LISTER,
			now: () => clock.t,
			timer: (ms) => {
				timerMs.push(ms);
				return {
					fired: timer.promise,
					cancel: () => {
						cancelled = true;
					},
				};
			},
			inspect: async (socketPath) => {
				inspected.push(socketPath);
				return o.inspect ? await o.inspect(socketPath) : { kind: "socket-file", socketPath };
			},
			getInfo: async (socketPath, timeoutMs, signal) => {
				asked.push({ socketPath, timeoutMs, signal });
				return o.replies ? await o.replies(socketPath) : reply();
			},
			reads: o.reads,
		},
	};
}
const HERE = () => procfs({ [PI_PID]: {} });
const owners = async (w: World, asks: readonly PiOwnerAsk[] = [ASK]) => [...(await readPiOwners(asks, DIR, w.deps))];

describe("the pass: who a reply proves", () => {
	test("[QK:PIOWN-MNT-NS] only the mount namespace differs: nobody", async () => {
		const same = world({ reads: HERE().reads });
		ok(
			"everything equal is accepted",
			JSON.stringify(await owners(same)) === JSON.stringify([[PI.gardenId, { pid: PI_PID, startKey: KEY }]]),
		);
		const w = world({ reads: HERE().reads, replies: () => reply(PI.gardenId, {}, { mntNs: "mnt:[4026539999]" }) });
		ok("a witness in another mount namespace adds no owner", (await owners(w)).length === 0);
		ok("it was asked exactly once", w.asked.length === 1);
	});

	test("[QK:PIOWN-NS-UNREAD] an unread lister link asks nobody, and an empty witness link is no witness", async () => {
		for (const self of [{ pidNs: null }, { mntNs: null }]) {
			const w = world({ reads: procfs({ [PI_PID]: {} }, self).reads });
			ok(`lister ${JSON.stringify(self)}: no owner`, (await owners(w)).length === 0);
			ok(`lister ${JSON.stringify(self)}: no RPC`, w.asked.length === 0 && w.inspected.length === 0);
		}
		// An unread lister link and an unread local link are two nulls: that is not agreement.
		const bothNull = world({ reads: procfs({ [PI_PID]: { pidNs: null } }, { pidNs: null }).reads });
		ok("null is not equal to null", (await owners(bothNull)).length === 0 && bothNull.asked.length === 0);
		for (const witness of [{ pidNs: "" }, { mntNs: "" }, { pidNs: null }, { mntNs: 7 }]) {
			const w = world({ reads: HERE().reads, replies: () => reply(PI.gardenId, {}, witness) });
			ok(`witness ${JSON.stringify(witness)}: no owner`, (await owners(w)).length === 0);
		}
	});

	test("[QK:PIOWN-OWN-COORDINATES] a lister whose procfs names another pid for it has no pass result", async () => {
		const w = world({ reads: procfs({ [PI_PID]: {} }, { pid: LISTER + 1 }).reads });
		ok("no owner", (await owners(w)).length === 0);
		ok("and nobody was asked", w.asked.length === 0 && w.inspected.length === 0);
	});

	test("[QK:PIOWN-SELF-LITERAL] the lister reads its own stat and namespaces through the literal self", async () => {
		// The lister's numeric pid is readable here too, so only the argument tells the two reads apart.
		const fs = procfs({ [PI_PID]: {}, [LISTER]: {} });
		const w = world({ reads: fs.reads });
		ok("accepted", (await owners(w)).length === 1);
		ok("the own stat was read as self", fs.statCalls.includes("self"));
		ok("the lister's numeric pid was never read", !fs.statCalls.includes(LISTER));
		ok("the own namespaces were read as self", fs.nsCalls.includes("self/pid") && fs.nsCalls.includes("self/mnt"));
		ok("and never by number", !fs.nsCalls.some((call) => call.startsWith(`${LISTER}/`)));
	});

	test("[QK:PIOWN-LOCAL-PROCESS] the local process under that pid has another tick or another namespace: nobody", async () => {
		const cases: Record<string, Record<number, Proc>> = {
			"another start tick": { [PI_PID]: { start: TICK + 1 } },
			"another pid namespace": { [PI_PID]: { pidNs: "pid:[4026539999]" } },
			"another mount namespace": { [PI_PID]: { mntNs: "mnt:[4026539999]" } },
			"an unread namespace": { [PI_PID]: { pidNs: null } },
			"no such process": {},
		};
		for (const [label, procs] of Object.entries(cases)) {
			const w = world({ reads: procfs(procs).reads });
			ok(`${label}: no owner`, (await owners(w)).length === 0);
			ok(`${label}: asked once`, w.asked.length === 1);
		}
	});

	test("[QK:PIOWN-IDS-MATCH] another garden or another chapter of this listing's snapshot is not this row", async () => {
		const wrongGarden = world({ reads: HERE().reads, replies: () => reply("20261129T000000-zzzzzz") });
		ok("another garden: no owner", (await owners(wrongGarden)).length === 0);
		const wrongChapter = world({
			reads: HERE().reads,
			replies: () => reply(PI.gardenId, { nativeSessionId: native(99) }),
		});
		ok("another chapter: no owner", (await owners(wrongChapter)).length === 0);
		const refused = world({ reads: HERE().reads, replies: () => ({ ...reply(), success: false }) });
		ok("a refusal: no owner", (await owners(refused)).length === 0);
		for (const [label, over, witness] of [
			["a Pi on earlier bytes, with no witness", { procWitness: undefined }, {}],
			["a witness pid that is not the reply's pid", { pid: PI_PID + 1 }, {}],
			["a witness pid of 1", { pid: 1 }, { pid: 1 }],
			["a start key that is not a Linux tick", {}, { startKey: "ps:Mon Nov 29" }],
		] as const) {
			const w = world({ reads: HERE().reads, replies: () => reply(PI.gardenId, over, witness) });
			ok(`${label}: no owner`, (await owners(w)).length === 0);
		}
	});

	test("[QK:PIOWN-MODEL-FROM-RECORD] an owner carries the pid and the start key and nothing else of the reply", async () => {
		const w = world({ reads: HERE().reads });
		const [[, owner]] = await owners(w);
		ok(
			"exactly two fields leave the reply",
			Object.keys(owner as object)
				.sort()
				.join() === "pid,startKey",
		);
		const listed = await listing({ tmux: () => buildTmuxPlacementIndex([pane(PI_PID)]) }, { reads: HERE().reads });
		const row = listed.facts.peers.find((p) => p.gardenId === PI.gardenId);
		ok("the listed model is the record's", row?.model === "record/model");
		ok("the listed cwd is the record's", row?.cwd === "/record/cwd");
		ok(
			"nothing the reply said of cwd, model or idle is in any listed row",
			!JSON.stringify(listed.facts).includes("reply"),
		);
	});
});

describe("the pass: the path it asks", () => {
	test("[QK:PIOWN-PATH-DRIFT] a path that is a symlink, not a socket, or gone at RPC time is never connected", async () => {
		const drifts: TargetSocketInspection[] = [
			{ kind: "address-conflict", socketPath: "x", reason: "symlink" },
			{ kind: "address-conflict", socketPath: "x", reason: "not-socket" },
			{ kind: "absent", socketPath: "x" },
			{ kind: "indeterminate", socketPath: "x", error: "EACCES" },
		];
		for (const drift of drifts) {
			const w = world({ reads: HERE().reads, inspect: () => drift });
			ok(`${drift.kind}: no owner`, (await owners(w)).length === 0);
			ok(`${drift.kind}: inspected once, never connected`, w.inspected.length === 1 && w.asked.length === 0);
		}
		const thrown = world({
			reads: HERE().reads,
			inspect: () => {
				throw new Error("lstat failed");
			},
		});
		ok(
			"an inspection that throws: no owner, never connected",
			(await owners(thrown)).length === 0 && thrown.asked.length === 0,
		);
	});
});

describe("the pass: one expiry", () => {
	const B = identity("bbbbbb", 2);
	const C = identity("cccccc", 3);
	const D = identity("dddddd", 4);
	const ask = (i: MetaIdentity): PiOwnerAsk => ({ gardenId: i.gardenId, nativeSessionId: i.nativeSessionId });
	const pathOf = (i: MetaIdentity) => controlSocketPathIn(DIR, i.gardenId);
	const replyFor = (i: MetaIdentity) => reply(i.gardenId, { nativeSessionId: i.nativeSessionId });

	test("[QK:PIOWN-DEADLINE-PREFLIGHT] nothing connects at or after the expiry, and the pass resolves at it without waiting", async () => {
		const slowInspect = deferred<TargetSocketInspection>();
		const silent = deferred<Reply>();
		const edgeInspect = deferred<TargetSocketInspection>();
		const w = world({
			reads: HERE().reads,
			inspect: (p) =>
				p === pathOf(B)
					? slowInspect.promise
					: p === pathOf(D)
						? edgeInspect.promise
						: { kind: "socket-file", socketPath: p },
			replies: (p) => (p === pathOf(C) ? silent.promise : replyFor(p === pathOf(B) ? B : p === pathOf(D) ? D : PI)),
		});
		const pass = readPiOwners([ASK, ask(B), ask(C), ask(D)], DIR, w.deps);
		await settle();
		ok("(a) the early row and the silent row were asked, the two pending preflights were not", w.asked.length === 2);

		// (e) The clock reaches the expiry while D's preflight is out, and the timer has not fired yet.
		w.clock.t = 1000 + PI_OWNER_PASS_MS;
		edgeInspect.resolve({ kind: "socket-file", socketPath: pathOf(D) });
		await settle();
		ok(
			"(e) no connection starts with nothing left of the expiry",
			!w.asked.some((call) => call.socketPath === pathOf(D)),
		);
		ok(
			"every connection that did start had a strictly positive timeout",
			w.asked.every((call) => call.timeoutMs > 0),
		);

		// (d) The expiry fires: the pass resolves though B's preflight and C's reply are still out.
		w.fire();
		const result = await pass;
		ok("(a) the early row is accepted", result.get(PI.gardenId)?.pid === PI_PID);
		ok("(d) only the early row is in the map", result.size === 1);
		ok(
			"(c) the silent call is destroyed at the expiry",
			w.asked.every((call) => call.signal.aborted),
		);
		ok("the pass's own timer is cleared", w.timerCancelled());

		// (b) B's preflight completes late: it never connects and writes nothing.
		slowInspect.resolve({ kind: "socket-file", socketPath: pathOf(B) });
		silent.resolve(replyFor(C));
		await settle();
		ok("(b) the late preflight never connects", !w.asked.some((call) => call.socketPath === pathOf(B)));
		ok("(b) and nothing is written after the pass resolved", result.size === 1 && !result.has(C.gardenId));
	});

	test("[QK:PIOWN-DEADLINE-LATE] a valid reply whose validation and join end after the expiry adds no owner", async () => {
		// The clock passes the expiry INSIDE the join: reading the local process is what takes the time.
		const fs = HERE();
		const w = world({ reads: fs.reads });
		const slow: OwnerProcReads = {
			readStat(pid) {
				if (pid === PI_PID) w.clock.t = 1000 + PI_OWNER_PASS_MS;
				return fs.reads.readStat(pid);
			},
			readNamespace: fs.reads.readNamespace,
		};
		w.deps.reads = slow;
		ok("asked in time, valid, joined, and still no owner", (await owners(w)).length === 0);
		ok("it was asked, with time left", w.asked.length === 1 && w.asked[0]?.timeoutMs === PI_OWNER_PASS_MS);
	});

	test("[QK:PIOWN-DEADLINE-REMAINING] a call started after a delay gets what is left of the one expiry", async () => {
		const w = world({
			reads: HERE().reads,
			inspect: (p) => {
				w.clock.t += 120;
				return { kind: "socket-file", socketPath: p };
			},
		});
		ok("accepted", (await owners(w)).length === 1);
		ok(`the call got 500 - 120 (got ${w.asked[0]?.timeoutMs})`, w.asked[0]?.timeoutMs === PI_OWNER_PASS_MS - 120);
	});

	/** A world whose lister takes `ms` to read its own stat. */
	const slowSelf = (ms: number): World => {
		const fs = HERE();
		const w = world({ reads: fs.reads });
		w.deps.reads = {
			readStat(pid) {
				if (pid === "self") w.clock.t += ms;
				return fs.reads.readStat(pid);
			},
			readNamespace: fs.reads.readNamespace,
		};
		return w;
	};

	test("[QK:PIOWN-DEADLINE-FROM-ENTRY] the budget starts at the pass's entry, so the lister's own reads are part of it", async () => {
		const w = slowSelf(30);
		ok("accepted", (await owners(w)).length === 1);
		ok(`the call got 500 - 30 (got ${w.asked[0]?.timeoutMs})`, w.asked[0]?.timeoutMs === PI_OWNER_PASS_MS - 30);
		const spent = slowSelf(PI_OWNER_PASS_MS);
		ok("a lister whose own reads took the whole budget asks nobody", (await owners(spent)).length === 0);
		ok(
			"no inspection, no RPC, no timer",
			spent.inspected.length === 0 && spent.asked.length === 0 && spent.timerMs.length === 0,
		);
	});

	test("[QK:PIOWN-DEADLINE-TIMER-REMAINING] the pass's own wait is what is left of the budget, not a new window", async () => {
		const w = slowSelf(30);
		await owners(w);
		ok(`one timer, of 500 - 30 (got ${w.timerMs.join()})`, w.timerMs.join() === String(PI_OWNER_PASS_MS - 30));
		ok("and it is cleared when the pass ends early", w.timerCancelled());
	});

	test("[QK:PIOWN-DEADLINE-NO-LATE-WORK] a reply that arrives after the expiry, before the timer fires, costs no read of the local process", async () => {
		const late = deferred<Reply>();
		const fs = HERE();
		const w = world({ reads: fs.reads, replies: () => late.promise });
		const pass = readPiOwners([ASK], DIR, w.deps);
		await settle();
		ok("asked in time", w.asked.length === 1);
		// The clock is past the expiry; the timer's own continuation has not run yet.
		w.clock.t = 1000 + PI_OWNER_PASS_MS + 1;
		late.resolve(reply());
		const result = await pass;
		ok("no owner", result.size === 0);
		ok(`the local process was never read (stat reads: ${fs.statCalls.join()})`, !fs.statCalls.includes(PI_PID));
		ok("nor its namespaces", !fs.nsCalls.some((call) => call.startsWith(`${PI_PID}/`)));
	});
});

// ── inside one listing ───────────────────────────────────────────────────────────────────────────

const pane = (pid: number, paneId = "%7") => ({ pid, paneId, window: "3", session: "work", serverPid: 50, tty: null });

interface ListingOver {
	identities?: MetaIdentity[];
	sockets?: SocketDirEntry[];
	probe?: (socketPath: string) => SocketLiveness;
	tmux?: EntwurfFactsDeps["readTmuxPlacementIndex"];
	hc?: EntwurfFactsDeps["readHcPlacementIndex"];
	herdr?: EntwurfFactsDeps["readPlacementIndex"];
	presentation?: EntwurfFactsDeps<unknown>["presentation"];
	observationLimit?: number;
	ownerProcReads?: OwnerProcReads;
}
/** The production assembly over fakes; `pass` is the world the Pi owner pass runs in. */
async function listing(over: ListingOver, pass: Parameters<typeof world>[0], seen: { world?: World } = {}) {
	const identities = over.identities ?? [PI];
	const store: Record<string, string> = Object.fromEntries(
		identities.map((i) => [`${i.gardenId}.meta.json`, serializeMetaIdentity(i)]),
	);
	const w = world(pass);
	seen.world = w;
	return await listEntwurfFacts<unknown>({
		metaEntries: Object.keys(store).map((filename) => ({ filename, regularFile: true })),
		readRecord: (f: string) => {
			const v = store[f];
			if (v === undefined) throw new Error(`ENOENT: ${f}`);
			return v;
		},
		socket: {
			dir: DIR,
			readdir: async () => over.sockets ?? [],
			probe: async (p) => (over.probe ? over.probe(p) : "alive"),
		},
		readPlacementIndex: over.herdr ?? (() => buildPlacementIndex([])),
		readTmuxPlacementIndex: over.tmux ?? (() => buildTmuxPlacementIndex([])),
		readHcPlacementIndex: over.hc ?? (async () => buildHcPlacementIndex(CORE, [])),
		ownerProcReads: over.ownerProcReads ?? pass.reads,
		presentation: over.presentation,
		observationLimit: over.observationLimit,
		readPiOwners: (asks, dir) => readPiOwners(asks, dir, w.deps),
	});
}
function placeOf(listed: Awaited<ReturnType<typeof listing>>, i: MetaIdentity = PI): string {
	const row = listed.facts.peers.find((p) => p.gardenId === i.gardenId);
	if (row === undefined) throw new Error(`no row for ${i.gardenId}: ${JSON.stringify(listed.diagnostics)}`);
	return renderPlacement(row.placement);
}
const TMUX_HAS_PI = () => buildTmuxPlacementIndex([pane(PI_PID)]);
const HC_HAS_PI = async () => buildHcPlacementIndex(CORE, [{ terminal: "t1d", pid: PI_PID }]);

describe("Pi's owner inside one listing", () => {
	test("[QK:PIOWN-FOREIGN-NS-DECOY] the same garden, chapter, pid and tick from another pid numbering claims no pane and no terminal", async () => {
		// One variable: the responder's pid namespace. The local process at that pid is a pane's own
		// process and a terminal's own process, with the same tick, in the lister's namespaces.
		const foreign = () => reply(PI.gardenId, {}, { pidNs: "pid:[4026539999]" });
		for (const seat of [{ tmux: TMUX_HAS_PI }, { hc: HC_HAS_PI }, { tmux: TMUX_HAS_PI, hc: HC_HAS_PI }]) {
			const seen: { world?: World } = {};
			const listed = await listing(seat, { reads: HERE().reads, replies: foreign }, seen);
			ok(`${Object.keys(seat).join("+")}: the Pi is unobserved`, placeOf(listed) === "unobserved");
			ok(
				`${Object.keys(seat).join("+")}: no row holds a tmux or hc place`,
				listed.facts.peers.every((p) => p.placement.kind !== "tmux-pane" && p.placement.kind !== "hc-terminal"),
			);
			ok("it was asked exactly once", seen.world?.asked.length === 1);
		}
	});

	test("[QK:PIOWN-SAME-NS-PLACED] everything equal: tmux places it by pane, and hc by terminal", async () => {
		ok("tmux", placeOf(await listing({ tmux: TMUX_HAS_PI }, { reads: HERE().reads })) === "tmux work:3");
		ok("hc", placeOf(await listing({ hc: HC_HAS_PI }, { reads: HERE().reads })) === "hc oracle/t1d");
	});

	test("[QK:PIOWN-TMUX-DIRECT] an accepted owner that is a pane's own process is placed in that pane", async () => {
		const listed = await listing({ tmux: TMUX_HAS_PI }, { reads: HERE().reads });
		ok(`placed by pane pid (got ${placeOf(listed)})`, placeOf(listed) === "tmux work:3");
		const elsewhere = await listing(
			{ tmux: () => buildTmuxPlacementIndex([pane(PI_PID + 1)]) },
			{ reads: HERE().reads },
		);
		ok("a valid owner no pane runs or leads is a positively read empty seat", placeOf(elsewhere) !== "tmux work:3");
	});

	test("[QK:PIOWN-TMUX-FOREGROUND] an accepted owner typed at a pane's shell is placed by the foreground join", async () => {
		// The pane's own process is the shell 100 on pts/9; the Pi leads that tty's foreground job.
		const dev = (major: number, minor: number): number => (minor & 0xff) | (major << 8) | ((minor & ~0xff) << 12);
		const fs = procfs({ [PI_PID]: { pgrp: PI_PID, session: 100, tty: dev(136, 9), tpgid: PI_PID }, 50: {} });
		const tmux = () =>
			buildTmuxPlacementIndex(
				[{ pid: 100, paneId: "%6", window: "1", session: "entwurf", serverPid: 50, tty: "/dev/pts/9" }],
				(ttyPath) => `136:${ttyPath.slice("/dev/pts/".length)}`,
			);
		const listed = await listing({ tmux }, { reads: fs.reads });
		ok(
			`placed in the pane whose foreground job it leads (got ${placeOf(listed)})`,
			placeOf(listed) === "tmux entwurf:1",
		);
	});

	test("[QK:PIOWN-HC-DIRECT] an accepted owner that is a terminal's own process is placed in that terminal", async () => {
		const listed = await listing({ hc: HC_HAS_PI }, { reads: HERE().reads });
		ok(`placed by terminal pid (got ${placeOf(listed)})`, placeOf(listed) === "hc oracle/t1d");
	});

	test("[QK:PIOWN-HERDR-KEPT] a failed witness beside an official Herdr sighting of that Pi leaves the Herdr place", async () => {
		const herdr = () =>
			buildPlacementIndex([
				{
					paneId: "w1:p2",
					agent: "pi",
					sessionSource: "herdr:pi",
					sessionKind: "path",
					sessionValue: `/sessions/2026-11-29_${PI.nativeSessionId}.jsonl`,
				},
			]);
		const seen: { world?: World } = {};
		const listed = await listing(
			{ herdr, tmux: TMUX_HAS_PI },
			{ reads: HERE().reads, replies: () => reply(PI.gardenId, { procWitness: undefined }) },
			seen,
		);
		ok("the witness was asked for and failed", seen.world?.asked.length === 1);
		ok(`the Herdr place stands (got ${placeOf(listed)})`, placeOf(listed) === "herdr w1:p2");
	});

	test("[QK:PIOWN-NO-SEAT-NO-RPC] no pid-joined owner holds a seat: nobody is asked, and the word is unobserved", async () => {
		const seen: { world?: World } = {};
		const listed = await listing({}, { reads: HERE().reads }, seen);
		ok("no RPC and no inspection", seen.world?.asked.length === 0 && seen.world?.inspected.length === 0);
		ok(`unobserved, not none (got ${placeOf(listed)})`, placeOf(listed) === "unobserved");
		const unread = await listing({ tmux: () => null, hc: async () => null }, { reads: HERE().reads }, seen);
		ok("unread owners: nobody is asked either", seen.world?.asked.length === 0 && placeOf(unread) === "unobserved");
	});

	test("[QK:PIOWN-PATH-THREADED] the RPC goes to the directory the listing's own scan read", async () => {
		const seen: { world?: World } = {};
		await listing({ tmux: TMUX_HAS_PI }, { reads: HERE().reads }, seen);
		const expected = controlSocketPathIn(DIR, PI.gardenId);
		ok(`inspected there (got ${seen.world?.inspected.join()})`, seen.world?.inspected.join() === expected);
		ok(
			`asked there (got ${seen.world?.asked.map((call) => call.socketPath).join()})`,
			seen.world?.asked[0]?.socketPath === expected,
		);
	});

	test("[QK:PIOWN-NOT-ASKED] a renewing, dead, indeterminate, symlinked, quarantined or record-less socket is never asked", async () => {
		const RENEWING = identity("bbbbbb", 2, {
			renewing: {
				from: native(2),
				to: native(22),
				token: "c".repeat(32),
				outlineSha: createHash("sha256").update("an agreed outline", "utf8").digest("hex"),
				outline: "an agreed outline",
				owner: { pid: 4343, startKey: "linux:123456" },
				startedAt: "2026-11-29T01:00:00.000Z",
			},
		});
		const DEAD = identity("cccccc", 3);
		const INDETERMINATE = identity("dddddd", 4);
		const SYMLINKED = identity("eeeeee", 5);
		// A Claude Code record sharing its garden id with a live control socket: both sides are quarantined.
		const QUARANTINED = identity("ffffff", 6, { backend: "claude-code" });
		const RECORDLESS = "20261129T000000-999999";
		const sock = (gid: string, isSymbolicLink = false): SocketDirEntry => ({ name: `${gid}.sock`, isSymbolicLink });
		const seen: { world?: World } = {};
		const listed = await listing(
			{
				identities: [PI, RENEWING, DEAD, INDETERMINATE, SYMLINKED, QUARANTINED],
				sockets: [sock(PI.gardenId), sock(SYMLINKED.gardenId, true), sock(QUARANTINED.gardenId), sock(RECORDLESS)],
				probe: (p) =>
					p === controlSocketPathIn(DIR, DEAD.gardenId)
						? "dead"
						: p === controlSocketPathIn(DIR, INDETERMINATE.gardenId)
							? "indeterminate"
							: "alive",
				tmux: TMUX_HAS_PI,
			},
			{ reads: HERE().reads },
			seen,
		);
		const askedPaths = seen.world?.asked.map((call) => call.socketPath) ?? [];
		ok(
			`only the one live, settled Pi is asked (got ${askedPaths.join()})`,
			askedPaths.join() === controlSocketPathIn(DIR, PI.gardenId),
		);
		ok("and only it was inspected", seen.world?.inspected.length === 1);
		ok("that Pi is placed", placeOf(listed) === "tmux work:3");
		for (const other of [RENEWING, DEAD, INDETERMINATE, SYMLINKED]) {
			ok(`${other.gardenId} holds no pid-joined place`, placeOf(listed, other) !== "tmux work:3");
		}
		// The same rule as a pure function of the listing's own inputs.
		const probes = [PI, RENEWING, DEAD].map((i) => ({
			gardenId: i.gardenId,
			liveness: i === DEAD ? ("dead" as const) : ("alive" as const),
		}));
		ok(
			"the renewing row is not in the asks",
			piOwnerAsks([PI, RENEWING, DEAD], probes, null)
				.map((a) => a.gardenId)
				.join() === PI.gardenId,
		);
	});

	test("[QK:PIOWN-ELIGIBLE-NOT-RENDERED] every observed live Pi is asked, however few of them a surface goes on to draw", async () => {
		const many = Array.from({ length: 40 }, (_, n) => identity(String(n).padStart(6, "0"), 100 + n));
		const drawn = many.slice(0, 5).map((i) => i.gardenId);
		const seen: { world?: World } = {};
		const listed = await listing(
			{
				identities: many,
				tmux: TMUX_HAS_PI,
				presentation: {
					select: (ids) => ({
						observe: new Set(ids.map((i) => i.gardenId)),
						finish: (peers) => peers.filter((p) => drawn.includes(p.gardenId)).map((p) => p.gardenId),
					}),
				},
			},
			{ reads: HERE().reads },
			seen,
		);
		ok(`all forty were asked (got ${seen.world?.asked.length})`, seen.world?.asked.length === 40);
		ok(
			"what the surface draws is what its selector said",
			JSON.stringify(listed.presentation) === JSON.stringify(drawn),
		);
		// A row a bounded listing does not observe is not asked either: the newest `limit` ids, and no others.
		const three = many.slice(0, 3);
		const newest = controlSocketPathIn(DIR, (three[2] as MetaIdentity).gardenId);
		await listing({ identities: three, tmux: TMUX_HAS_PI, observationLimit: 1 }, { reads: HERE().reads }, seen);
		ok(
			`limit 1: only the newest id is asked (got ${seen.world?.asked.map((call) => call.socketPath).join()})`,
			seen.world?.asked.map((call) => call.socketPath).join() === newest,
		);
		await listing({ identities: three, tmux: TMUX_HAS_PI, observationLimit: 0 }, { reads: HERE().reads }, seen);
		ok("limit 0: nobody is asked", seen.world?.asked.length === 0 && seen.world?.inspected.length === 0);
		// A row the selector does not observe is not asked.
		const few = await listing(
			{
				identities: many,
				tmux: TMUX_HAS_PI,
				presentation: { select: () => ({ observe: new Set(drawn), finish: () => null }) },
			},
			{ reads: HERE().reads },
			seen,
		);
		ok(
			`five observed, five asked (got ${seen.world?.asked.length})`,
			seen.world?.asked.length === 5 && few.facts.peers.length === 40,
		);
	});
});

// ── the production deps, over real unix sockets ──────────────────────────────────────────────────

const sleep = (ms: number): Promise<"pending"> => new Promise((resolve) => setTimeout(() => resolve("pending"), ms));

interface Peer {
	gardenId: string;
	socketPath: string;
	connections: number;
	requests: unknown[];
	/** Resolves when the first connection this peer accepted has closed. */
	closed: Promise<"closed">;
	stop(): Promise<void>;
}
/** A fixture listener at a garden's control-socket path: it answers `get_info` as this process, or holds the line. */
async function peer(dir: string, tag: string, behave: "answer" | "hold"): Promise<Peer> {
	const gardenId = `20261129T000000-${tag}`;
	const socketPath = controlSocketPathIn(dir, gardenId);
	const sockets = new Set<net.Socket>();
	const closed = deferred<"closed">();
	const p: Peer = {
		gardenId,
		socketPath,
		connections: 0,
		requests: [],
		closed: closed.promise,
		stop: async () => {
			for (const socket of sockets) socket.destroy();
			await new Promise<void>((resolve) => server.close(() => resolve()));
		},
	};
	const server = net.createServer((socket) => {
		p.connections++;
		sockets.add(socket);
		socket.setEncoding("utf8");
		socket.on("error", () => {});
		socket.on("close", () => closed.resolve("closed"));
		let buffer = "";
		socket.on("data", (chunk) => {
			buffer += chunk;
			for (let at = buffer.indexOf("\n"); at !== -1; at = buffer.indexOf("\n")) {
				const request = JSON.parse(buffer.slice(0, at)) as { type: string };
				buffer = buffer.slice(at + 1);
				p.requests.push(request);
				if (behave === "hold") continue;
				const data = {
					sessionId: gardenId,
					nativeSessionId: native(1),
					pid: process.pid,
					procWitness: readProcWitness(),
				};
				socket.write(`${JSON.stringify({ type: "response", command: request.type, success: true, data })}\n`);
			}
		});
	});
	await new Promise<void>((resolve) => server.listen(socketPath, () => resolve()));
	return p;
}

describe.skipIf(process.platform === "win32")("the production deps over real unix sockets", () => {
	const stops: (() => Promise<void> | void)[] = [];
	afterEach(async () => {
		for (const stop of stops.splice(0)) await stop();
	});
	// Short on purpose: a unix socket path has a ~107-byte ceiling.
	const tmp = (): string => {
		const dir = nodeFs.mkdtempSync(path.join(os.tmpdir(), "po-"));
		stops.push(() => nodeFs.rmSync(dir, { recursive: true, force: true }));
		return dir;
	};
	const serve = async (dir: string, tag: string, behave: "answer" | "hold"): Promise<Peer> => {
		const p = await peer(dir, tag, behave);
		stops.unshift(p.stop);
		return p;
	};
	const askOf = (p: Peer): PiOwnerAsk => ({ gardenId: p.gardenId, nativeSessionId: native(1) });

	test("[QK:PIOWN-PROD-SOCKET-PASS] one get_info per peer, the early valid reply accepted, and the held socket closed at the expiry", async () => {
		const dir = tmp();
		const answers = await serve(dir, "aaaaaa", "answer");
		const holds = await serve(dir, "bbbbbb", "hold");
		const started = performance.now();
		const result = await readPiOwners([askOf(answers), askOf(holds)], dir, productionPiOwnerPassDeps());
		const elapsed = performance.now() - started;
		if (process.platform !== "linux") {
			// No pid-join owner for Pi here: nobody is asked.
			ok("off Linux: no owner, no connection", result.size === 0 && answers.connections + holds.connections === 0);
			return;
		}
		ok("the peer that answered is accepted, as this very process", result.get(answers.gardenId)?.pid === process.pid);
		ok("the peer that held the line adds no owner", result.size === 1);
		for (const p of [answers, holds]) {
			ok(
				`${p.gardenId} got exactly one request, a get_info (got ${JSON.stringify(p.requests)})`,
				JSON.stringify(p.requests) === JSON.stringify([{ type: "get_info" }]),
			);
			ok(`${p.gardenId} got exactly one connection`, p.connections === 1);
		}
		ok(
			`the pass ended at its expiry, not before and not long after (${Math.round(elapsed)} ms)`,
			elapsed >= 450 && elapsed < 3000,
		);
		ok("the held socket is closed", (await Promise.race([holds.closed, sleep(1000)])) === "closed");
	});

	test("[QK:PIOWN-PROD-SIGNAL-CLOSES] an abort closes a held socket long before the call's own timeout", async () => {
		const dir = tmp();
		const holds = await serve(dir, "cccccc", "hold");
		const abort = new AbortController();
		const call = productionPiOwnerPassDeps()
			.getInfo(holds.socketPath, 30_000, abort.signal)
			.then(
				() => "answered" as const,
				() => "rejected" as const,
			);
		ok("the peer has the request, and no answer is coming", (await Promise.race([call, sleep(150)])) === "pending");
		ok("one get_info reached it", JSON.stringify(holds.requests) === JSON.stringify([{ type: "get_info" }]));
		abort.abort();
		ok("the call is rejected at once", (await Promise.race([call, sleep(1500)])) === "rejected");
		ok("and the socket is closed", (await Promise.race([holds.closed, sleep(1000)])) === "closed");
	});

	test("[QK:PIOWN-RPC-SIGNAL-PREABORTED] an already-aborted signal connects to nothing, and a finished call leaves no handler on its signal", async () => {
		const dir = tmp();
		const answers = await serve(dir, "dddddd", "answer");
		const gone = new AbortController();
		gone.abort();
		await expect(
			sendRpcCommand(answers.socketPath, { type: "get_info" }, { timeout: 1000, signal: gone.signal }),
		).rejects.toThrow("aborted");
		await sleep(100);
		ok("the peer saw no connection", answers.connections === 0);

		// A signal that outlives its calls: one that resolves and one that is rejected.
		const live = new AbortController();
		const added = vi.spyOn(live.signal, "addEventListener");
		const removed = vi.spyOn(live.signal, "removeEventListener");
		const fine = await sendRpcCommand(answers.socketPath, { type: "get_info" }, { timeout: 1000, signal: live.signal });
		ok("a call with a live signal still answers", fine.response.success === true);
		await expect(
			sendRpcCommand(
				controlSocketPathIn(dir, "20261129T000000-eeeeee"),
				{ type: "get_info" },
				{ timeout: 1000, signal: live.signal },
			),
		).rejects.toThrow();
		ok(
			"each call added one abort handler",
			added.mock.calls.length === 2 && added.mock.calls.every(([type]) => type === "abort"),
		);
		ok(
			"and each took its own handler off again",
			removed.mock.calls.length === 2 &&
				removed.mock.calls.every(([type, handler], n) => type === "abort" && handler === added.mock.calls[n]?.[1]),
		);
	});
});
