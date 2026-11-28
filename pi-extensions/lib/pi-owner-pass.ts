/**
 * pi-owner-pass — which process a live Pi is, for the two pid-joined placement owners (#178 G3).
 *
 * tmux and Herdr Core place a citizen by the pid of its own process. Claude Code and pi-durable name
 * that process in a receiver marker. Pi has no marker: it answers on a control socket. This pass
 * asks each live Pi, once, for the witness it reads about itself (`proc-witness.ts`), and joins that
 * witness to this lister's own procfs before a pid is believed.
 *
 * A VIEW INPUT AND NOTHING ELSE. The result is a detached ReadonlyMap copy of garden id to owner, read by the
 * placement observation of one listing. It grants no placement, liveness or delivery authority,
 * writes no record, and is imported by no send, resume or dispatch path. Only the ids and the
 * witness are read from a reply.
 *
 * EVERY FAILURE IS NO OWNER. An absent witness (a Pi on earlier bytes), a refusal, a stale chapter,
 * a late or missing reply, a namespace or start-tick mismatch, a path that drifted: each leaves the
 * garden out of the map, and the two pid-joined owners then answer `unobserved` for it. A Herdr
 * sighting of the same Pi is a different owner's answer and is untouched.
 *
 * ONE PASS, ONE EXPIRY, counted from the pass's entry. Nothing connects at or after the expiry, the
 * pass's own wait ends at it, a reply that is already late is not validated, and an owner is
 * published only if the clock still reads before the expiry AFTER the reply was validated and joined.
 * No retry. This bounds what the pass asks for and accepts. It is not a hard bound on wall time: a
 * synchronous stall of the host is outside any timer.
 *
 * THE PREMISE IS STATED, NOT CERTIFIED: the lister, the seat index and every marker owner run on one
 * local host and share one pid numbering. The witness joins a Pi to the lister. It does not certify
 * the seat server's numbering, and it does not repair the Claude Code and pi-durable marker joins.
 */

import * as fsp from "node:fs/promises";
import { controlSocketPathIn } from "./control-socket-path.js";
import { sendRpcCommand } from "./entwurf-control-rpc.ts";
import type { SocketProbe } from "./entwurf-facts.ts";
import { isPlausibleOwnerPid, type MetaIdentity } from "./meta-session.ts";
import { type ActiveOwner, type OwnerProcReads, parseOwnerStat, procOwnerReads } from "./owner-foreground.ts";
import type { ProcWitness } from "./proc-witness.ts";
import { inspectControlSocketPath, type TargetSocketInspection } from "./socket-discovery.ts";

/** The whole window in which a reply can be asked for and accepted. */
export const PI_OWNER_PASS_MS = 500;

/** The owners one pass accepted, by garden id. */
export type PiOwners = ReadonlyMap<string, ActiveOwner>;

export const NO_PI_OWNERS: PiOwners = new Map<string, ActiveOwner>();

/** One Pi to ask: its address and the chapter this listing's record snapshot names. */
export interface PiOwnerAsk {
	readonly gardenId: string;
	readonly nativeSessionId: string;
}

/**
 * Who is asked. A clean record of backend `pi` whose socket probed `alive` in this listing, that is
 * not mid-`/renew`, and that this listing observes at all. `observed` is null when every clean row
 * is observed. A dead, indeterminate or symlinked socket did not probe alive, and a record-less
 * socket has no identity here, so none of those is ever asked.
 */
export function piOwnerAsks(
	identities: readonly MetaIdentity[],
	probes: readonly SocketProbe[],
	observed: ReadonlySet<string> | null,
): PiOwnerAsk[] {
	const alive = new Set(probes.filter((p) => p.liveness === "alive").map((p) => p.gardenId));
	return identities
		.filter((i) => i.backend === "pi" && alive.has(i.gardenId))
		.filter((i) => i.renewing === undefined)
		.filter((i) => observed === null || observed.has(i.gardenId))
		.map((i) => ({ gardenId: i.gardenId, nativeSessionId: i.nativeSessionId }));
}

export interface PiOwnerPassDeps {
	platform: string;
	/** The pid the runtime reports for the lister. */
	selfPid: number;
	/** A monotonic clock, in milliseconds. */
	now(): number;
	/** Fires once after `ms`; `cancel` clears it. */
	timer(ms: number): { readonly fired: Promise<void>; cancel(): void };
	inspect(socketPath: string): Promise<TargetSocketInspection>;
	/** One `get_info` round trip, bounded by `timeoutMs`; its socket is closed when `signal` aborts. */
	getInfo(socketPath: string, timeoutMs: number, signal: AbortSignal): Promise<{ success: boolean; data?: unknown }>;
	reads: OwnerProcReads;
}

export const productionPiOwnerPassDeps = (reads: OwnerProcReads = procOwnerReads): PiOwnerPassDeps => ({
	platform: process.platform,
	selfPid: process.pid,
	now: () => performance.now(),
	timer(ms) {
		let handle: NodeJS.Timeout | undefined;
		const fired = new Promise<void>((resolve) => {
			handle = setTimeout(resolve, ms);
		});
		return { fired, cancel: () => clearTimeout(handle) };
	},
	inspect: (socketPath) => inspectControlSocketPath(socketPath, (p) => fsp.lstat(p)),
	getInfo: async (socketPath, timeoutMs, signal) =>
		(await sendRpcCommand(socketPath, { type: "get_info" }, { timeout: timeoutMs, signal })).response,
	reads,
});

/** The first field of a `/proc/<pid>/stat` text: the pid procfs itself names. */
function statPid(text: string | null): number | null {
	if (text === null) return null;
	const pid = Number(text.slice(0, text.indexOf(" ")));
	return Number.isSafeInteger(pid) ? pid : null;
}

interface ListerCoordinates {
	readonly pidNs: string;
	readonly mntNs: string;
}

/** The lister's own coordinates, read through the literal `self`; null when it cannot speak from this procfs. */
function listerCoordinates(deps: PiOwnerPassDeps): ListerCoordinates | null {
	if (statPid(deps.reads.readStat("self")) !== deps.selfPid) return null;
	const pidNs = deps.reads.readNamespace("self", "pid");
	const mntNs = deps.reads.readNamespace("self", "mnt");
	// An unread link is no coordinate: nothing can be compared with it, and it never equals another unread one.
	if (pidNs === null || mntNs === null) return null;
	return { pidNs, mntNs };
}

const nonEmpty = (v: unknown): v is string => typeof v === "string" && v !== "";

/** A reply's witness when it is well formed and names the pid the reply itself names; else null. */
function witnessFrom(data: Record<string, unknown>): ProcWitness | null {
	const w = data.procWitness;
	if (typeof w !== "object" || w === null) return null;
	const { pid, startKey, pidNs, mntNs } = w as Record<string, unknown>;
	if (!isPlausibleOwnerPid(pid) || pid !== data.pid) return null;
	if (typeof startKey !== "string" || !/^linux:\d+$/.test(startKey)) return null;
	if (!nonEmpty(pidNs) || !nonEmpty(mntNs)) return null;
	return { pid, startKey, pidNs, mntNs };
}

/** The owner a reply proves in THIS lister's numbering, or null. Reads the ids and the witness, nothing else. */
function ownerFrom(
	reply: { success: boolean; data?: unknown },
	ask: PiOwnerAsk,
	lister: ListerCoordinates,
	reads: OwnerProcReads,
): ActiveOwner | null {
	if (reply.success !== true || typeof reply.data !== "object" || reply.data === null) return null;
	const data = reply.data as Record<string, unknown>;
	if (data.sessionId !== ask.gardenId) return null;
	// The chapter of this listing's record snapshot: a listener still bound to an earlier one is not this row.
	if (data.nativeSessionId !== ask.nativeSessionId) return null;
	const witness = witnessFrom(data);
	if (witness === null) return null;
	// The same number in another pid numbering is another process.
	if (witness.pidNs !== lister.pidNs) return null;
	if (witness.mntNs !== lister.mntNs) return null;
	// And the process this lister reads under that number must be the one that answered.
	const local = parseOwnerStat(reads.readStat(witness.pid));
	if (local === null || `linux:${local.starttime}` !== witness.startKey) return null;
	const localPidNs = reads.readNamespace(witness.pid, "pid");
	const localMntNs = reads.readNamespace(witness.pid, "mnt");
	if (localPidNs !== lister.pidNs || localMntNs !== lister.mntNs) return null;
	return { pid: witness.pid, startKey: witness.startKey };
}

/**
 * Ask every listed Pi once, inside one expiry, and return the owners that were accepted in time.
 * `dir` is the directory the listing's own socket scan read: the path asked is built from it, and
 * is inspected again right before the connect.
 */
export async function readPiOwners(
	asks: readonly PiOwnerAsk[],
	dir: string,
	deps: PiOwnerPassDeps = productionPiOwnerPassDeps(),
): Promise<PiOwners> {
	if (deps.platform !== "linux" || asks.length === 0) return NO_PI_OWNERS;
	// The budget starts here: the lister's own reads below are part of what the pass costs.
	const expiry = deps.now() + PI_OWNER_PASS_MS;
	const lister = listerCoordinates(deps);
	if (lister === null) return NO_PI_OWNERS;
	const budget = expiry - deps.now();
	if (budget <= 0) return NO_PI_OWNERS;

	const owners = new Map<string, ActiveOwner>();
	const abort = new AbortController();
	let closed = false;

	const askOne = async (ask: PiOwnerAsk): Promise<void> => {
		if (deps.now() >= expiry) return;
		const socketPath = controlSocketPathIn(dir, ask.gardenId);
		let inspection: TargetSocketInspection;
		try {
			inspection = await deps.inspect(socketPath);
		} catch {
			return; // an inspection that failed is a path nobody may connect to
		}
		if (closed) return;
		// A symlink, a non-socket or an absent path since the scan: never connected.
		if (inspection.kind !== "socket-file") return;
		const remaining = expiry - deps.now();
		if (remaining <= 0) return;
		let reply: { success: boolean; data?: unknown };
		try {
			reply = await deps.getInfo(socketPath, remaining, abort.signal);
		} catch {
			return; // no answer, a timeout or a destroyed call is no owner
		}
		// A reply that is already late is not worth its procfs reads: nothing it proves could be published.
		if (closed || deps.now() >= expiry) return;
		const owner = ownerFrom(reply, ask, lister, deps.reads);
		if (owner === null) return;
		// The acceptance boundary: validated, joined, and only then timed.
		const publishedAt = deps.now();
		if (publishedAt >= expiry) return;
		owners.set(ask.gardenId, owner);
	};

	const timer = deps.timer(budget);
	try {
		await Promise.race([Promise.all(asks.map(askOne)), timer.fired]);
	} finally {
		// The pass is over, however it ended: nothing it left pending may connect, write or wait.
		closed = true;
		timer.cancel();
		abort.abort();
	}
	// A copy: a completion that arrives after this line has nothing of the caller's to write into.
	return new Map(owners);
}
