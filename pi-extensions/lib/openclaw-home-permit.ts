/**
 * Staged Home birth fence. No provision/close/reopen command; an unprovisioned Home is
 * deliberately still on the legacy path. Provision only under offline quiescence of all
 * old and new participants; never remove a provisioned directory to recover a claim.
 * Local filesystem and cooperating writers only. The directory guard is never reclaimed:
 * a dead/unknown owner is not evidence that its commit did not happen.
 *
 * Outbound sends (option B): a provisioned Home is `state.json` plus a real `sends/` directory.
 * Each send owns one `sends/<uuid>.json` claim and never takes the transition guard, so sends from
 * one Home stay parallel. A send creates its claim and THEN reads the phase again; a close publishes
 * `closing` and THEN scans `sends/`. With cooperating local writers on one filesystem, at least one
 * of the two sees the other. A send settles only its own file; nothing here deletes a claim it
 * does not own, and an `unknown` claim blocks a close, not a later send.
 */
import { createHash, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { NativePushTargetAdmission } from "./entwurf-v2-decider.ts";
import { isPlausibleOwnerPid, processStartKey, readStoreRecordFile } from "./meta-session.ts";
import { parseOpenclawNativeSessionId } from "./openclaw-citizens.ts";

interface Owner {
	readonly pid: number;
	readonly startKey: string;
	readonly host: string;
}
interface Claim {
	readonly kind: "active" | "unknown";
	readonly token: string;
	readonly owner: Owner;
}
export interface OpenclawHomePermitState {
	readonly v: 1;
	readonly generation: string;
	readonly phase: "open" | "closing" | "closed";
	readonly claim: Claim | null;
}

export interface OpenclawBirthPermit {
	/** Verify the original owner and generation and run the synchronous record commit. */
	commit<T>(effect: () => T): T;
	/** No write attempted, known committed, or an unclassified commit result. */
	settle(outcome: "no-write" | "committed" | "unknown"): void;
}

export class OpenclawHomePermitError extends Error {}
class OpenclawHomePermitPublishError extends OpenclawHomePermitError {}
class OpenclawHomePermitGuardReleaseError extends OpenclawHomePermitError {}
const fail = (reason: string): never => {
	throw new OpenclawHomePermitError(`openclaw-home-permit-${reason}`);
};
const uuid = (value: unknown): value is string =>
	typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const enoent = (err: unknown) => (err as NodeJS.ErrnoException).code === "ENOENT";

function shape(value: unknown, keys: string[]): value is Record<string, unknown> {
	return (
		value !== null &&
		typeof value === "object" &&
		!Array.isArray(value) &&
		Object.keys(value).length === keys.length &&
		keys.every((key) => Object.hasOwn(value, key))
	);
}

function parseState(text: string): OpenclawHomePermitState {
	const value: unknown = JSON.parse(text);
	if (
		!shape(value, ["v", "generation", "phase", "claim"]) ||
		value.v !== 1 ||
		!uuid(value.generation) ||
		(value.phase !== "open" && value.phase !== "closing" && value.phase !== "closed")
	)
		return fail("state-invalid");
	if (value.claim === null) return { v: 1, generation: value.generation, phase: value.phase, claim: null };
	const { claim } = value;
	if (
		value.phase === "closed" ||
		!shape(claim, ["kind", "token", "owner"]) ||
		(claim.kind !== "active" && claim.kind !== "unknown") ||
		!uuid(claim.token) ||
		!shape(claim.owner, ["pid", "startKey", "host"]) ||
		!isPlausibleOwnerPid(claim.owner.pid) ||
		typeof claim.owner.startKey !== "string" ||
		!claim.owner.startKey ||
		typeof claim.owner.host !== "string" ||
		!claim.owner.host
	)
		return fail("state-invalid");
	return {
		v: 1,
		generation: value.generation,
		phase: value.phase,
		claim: {
			kind: claim.kind,
			token: claim.token,
			owner: { pid: claim.owner.pid, startKey: claim.owner.startKey, host: claim.owner.host },
		},
	};
}

/** What a close read from `sends/` after it published `closing` ({@link scanOpenclawHomeSends}). */
export interface OpenclawHomeSendScan {
	readonly active: number;
	readonly unknown: number;
}

/** Pure stage model for beside proofs. Not a close API: no declaration/record is touched. */
export function stageOpenclawHomePhase(
	state: OpenclawHomePermitState,
	command:
		| { kind: "begin-close" }
		| { kind: "finish-close"; sends: OpenclawHomeSendScan }
		| { kind: "reopen"; generation: string },
): OpenclawHomePermitState {
	switch (command.kind) {
		case "begin-close":
			if (state.phase !== "open") return fail("not-open");
			return { ...state, phase: "closing" };
		case "finish-close":
			if (state.phase !== "closing") return fail("not-closing");
			if (state.claim?.kind === "unknown" || command.sends.unknown > 0) return fail("unknown");
			if (state.claim || command.sends.active > 0) return fail("busy");
			return { ...state, phase: "closed" };
		case "reopen":
			if (state.phase !== "closed" || state.claim) return fail("not-closed");
			if (!uuid(command.generation) || command.generation === state.generation) return fail("generation-invalid");
			return { ...state, phase: "open", generation: command.generation };
	}
}

function requireCanonicalDirectory(dir: string): string {
	const canonical = fs.realpathSync(dir);
	if (!fs.lstatSync(canonical).isDirectory()) return fail("store-directory-invalid");
	return canonical;
}

function canonicalStore(store: string): string {
	const absolute = path.resolve(store);
	try {
		// Pin the existing parent first. ENOENT while resolving it is not a first birth.
		const parent = requireCanonicalDirectory(path.dirname(absolute));
		const candidate = path.join(parent, path.basename(absolute));
		try {
			// A dangling store alias is PRESENT. Its failed realpath may not select legacy.
			fs.lstatSync(candidate);
		} catch (err) {
			if (!enoent(err)) throw err;
			// Only an absent final entry under a resolved directory can be the first birth.
			if (requireCanonicalDirectory(path.dirname(absolute)) !== parent) return fail("store-parent-drifted");
			return candidate;
		}
		return requireCanonicalDirectory(candidate);
	} catch (err) {
		if (err instanceof OpenclawHomePermitError) throw err;
		throw new OpenclawHomePermitError("openclaw-home-permit-store-unresolved", { cause: err });
	}
}

/** Same Home across key changes; a different store or (scope, agentId) is independent. */
export function openclawHomePermitPath(store: string, scope: string, agentId: string): string {
	const home = createHash("sha256")
		.update(JSON.stringify([scope, agentId]))
		.digest("hex");
	return path.join(`${canonicalStore(store)}.openclaw-home-permits`, home);
}

function directoryPresent(dir: string): boolean {
	try {
		if (!fs.lstatSync(dir).isDirectory()) return fail("directory-invalid");
		return true;
	} catch (err) {
		if (enoent(err)) return false;
		throw err;
	}
}

function stateAt(file: string): OpenclawHomePermitState {
	try {
		return parseState(readStoreRecordFile(file));
	} catch (err) {
		if (err instanceof OpenclawHomePermitError) throw err;
		throw new OpenclawHomePermitError("openclaw-home-permit-state-unreadable", { cause: err });
	}
}

function writeState(file: string, state: OpenclawHomePermitState): void {
	const temp = `${file}.${randomUUID()}.tmp`;
	try {
		fs.writeFileSync(temp, `${JSON.stringify(state)}\n`, { flag: "wx", mode: 0o600 });
		fs.renameSync(temp, file);
	} catch (error) {
		throw new OpenclawHomePermitPublishError(
			`openclaw-home-permit-state-publish-unknown: transition guard retained; temporary state may remain at ${temp}; do not retry`,
			{ cause: error },
		);
	}
}

function releaseGuard(transaction: string, priorFailure?: { error: unknown }): void {
	try {
		fs.rmdirSync(transaction);
	} catch (error) {
		throw new OpenclawHomePermitGuardReleaseError(
			"openclaw-home-permit-transition-release-unknown: transition guard may remain; do not retry",
			{ cause: priorFailure ? new AggregateError([priorFailure.error, error]) : error },
		);
	}
}

function underGuard<T>(dir: string, run: () => T): T {
	const transaction = path.join(dir, "transition");
	try {
		fs.mkdirSync(transaction, { mode: 0o700 });
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === "EEXIST") return fail("transition-busy-or-unknown");
		throw err;
	}
	let result: T;
	try {
		result = run();
	} catch (error) {
		// A failed publish may leave a temp or a new authoritative row. Retain the guard either way.
		if (!(error instanceof OpenclawHomePermitPublishError)) releaseGuard(transaction, { error });
		throw error;
	}
	releaseGuard(transaction);
	return result;
}

export function admitOpenclawBirth(store: string, scope: string, agentId: string): OpenclawBirthPermit | null {
	const dir = openclawHomePermitPath(store, scope, agentId);
	if (!directoryPresent(path.dirname(dir)) || !directoryPresent(dir)) return null;
	const file = path.join(dir, "state.json");
	let published = false;
	const ticket = (() => {
		try {
			return underGuard(dir, () => {
				const state = stateAt(file);
				if (state.phase !== "open") return fail(state.phase);
				if (state.claim) return fail(state.claim.kind === "unknown" ? "unknown" : "busy-or-unknown");
				const owner = { pid: process.pid, startKey: processStartKey(process.pid), host: os.hostname() };
				if (!isPlausibleOwnerPid(owner.pid) || !owner.startKey || !owner.host) return fail("owner-unreadable");
				const claim = { kind: "active", owner, token: randomUUID() } as const;
				writeState(file, { ...state, claim });
				published = true;
				return { generation: state.generation, claim };
			});
		} catch (error) {
			if (published && error instanceof OpenclawHomePermitGuardReleaseError) {
				throw new OpenclawHomePermitError(
					"openclaw-home-permit-admission-partial: claim published but transition guard release is unknown; no vendor probe or V3 write attempted; do not retry",
					{ cause: error },
				);
			}
			throw error;
		}
	})();
	function ownedState(): OpenclawHomePermitState {
		const state = stateAt(file);
		if (state.generation !== ticket.generation) return fail("generation-changed");
		const owner = state.claim?.owner;
		if (
			state.claim?.kind !== "active" ||
			state.claim.token !== ticket.claim.token ||
			owner?.pid !== process.pid ||
			owner.host !== os.hostname() ||
			owner.host !== ticket.claim.owner.host ||
			owner.startKey !== processStartKey(process.pid) ||
			owner.startKey !== ticket.claim.owner.startKey
		)
			return fail("owner-changed");
		return state;
	}
	let attempted = false;
	let committed = false;
	return {
		commit(effect) {
			return underGuard(dir, () => {
				ownedState();
				if (attempted) return fail("commit-already-attempted");
				attempted = true;
				const result = effect();
				committed = true;
				return result;
			});
		},
		settle(outcome) {
			underGuard(dir, () => {
				const state = ownedState();
				// A failure while unlocking after the commit is also reported conservatively by the caller.
				if ((outcome === "no-write" && attempted) || (outcome === "committed" && !committed))
					return fail("outcome-mismatch");
				writeState(file, { ...state, claim: outcome === "unknown" ? { ...ticket.claim, kind: "unknown" } : null });
			});
		},
	};
}

interface SendClaim {
	readonly v: 1;
	readonly kind: "active" | "unknown";
	readonly token: string;
	readonly generation: string;
	readonly owner: Owner;
}

export interface OpenclawSendPermit {
	/**
	 * Settle THIS send's own claim, once: `released` (a known handoff, or nothing was dispatched)
	 * removes it; `unknown` replaces it atomically. A failure leaves its state unsettled (the file
	 * may or may not remain) and is never retried.
	 */
	settle(outcome: "released" | "unknown"): void;
}

/** Beside-proof seam only: runs after this send's claim exists and before the phase is read again. */
export interface OpenclawSendAdmissionSeam {
	readonly afterClaim?: () => void;
}

const SEND_FILE = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.json$/;

function parseSendClaim(text: string, token: string): SendClaim {
	const value: unknown = JSON.parse(text);
	if (
		!shape(value, ["v", "kind", "token", "generation", "owner"]) ||
		value.v !== 1 ||
		(value.kind !== "active" && value.kind !== "unknown") ||
		value.token !== token ||
		!uuid(value.generation) ||
		!shape(value.owner, ["pid", "startKey", "host"]) ||
		!isPlausibleOwnerPid(value.owner.pid) ||
		typeof value.owner.startKey !== "string" ||
		!value.owner.startKey ||
		typeof value.owner.host !== "string" ||
		!value.owner.host
	)
		return fail("send-claim-invalid");
	const { pid, startKey, host } = value.owner;
	return { v: 1, kind: value.kind, token, generation: value.generation, owner: { pid, startKey, host } };
}

/** The provisioned `sends/` directory. Absent, a symlink or not a directory fails closed. */
function sendsAt(dir: string): string {
	const sends = path.join(dir, "sends");
	let stat: fs.Stats;
	try {
		stat = fs.lstatSync(sends);
	} catch (err) {
		if (enoent(err)) return fail("sends-unprovisioned");
		throw new OpenclawHomePermitError("openclaw-home-permit-sends-unreadable", { cause: err });
	}
	if (!stat.isDirectory()) return fail("sends-directory-invalid");
	return sends;
}

/**
 * Admit one send through this Home: outbound from it (the `openclaw-send` entry) or inbound to it (the
 * v2 decider, through {@link admitOpenclawTarget}). Both take the same per-UUID claim. `null` only for
 * an unprovisioned Home (no permit directory), with no write. From a present Home directory on, every
 * missing or unreadable piece throws: it is never read as unprovisioned.
 */
export function admitOpenclawSend(
	store: string,
	scope: string,
	agentId: string,
	seam: OpenclawSendAdmissionSeam = {},
): OpenclawSendPermit | null {
	const home = openclawHomePermitPath(store, scope, agentId);
	if (!directoryPresent(path.dirname(home)) || !directoryPresent(home)) return null;
	const file = path.join(home, "state.json");
	const before = stateAt(file);
	if (before.phase !== "open") return fail(before.phase);
	const sends = sendsAt(home);
	const owner = { pid: process.pid, startKey: processStartKey(process.pid), host: os.hostname() };
	if (!isPlausibleOwnerPid(owner.pid) || !owner.startKey || !owner.host) return fail("owner-unreadable");
	const claim: SendClaim = { v: 1, kind: "active", token: randomUUID(), generation: before.generation, owner };
	const claimFile = path.join(sends, `${claim.token}.json`);
	try {
		fs.writeFileSync(claimFile, `${JSON.stringify(claim)}\n`, { flag: "wx", mode: 0o600 });
	} catch (error) {
		throw new OpenclawHomePermitError(
			`openclaw-home-permit-send-claim-unknown: claim ${claim.token} may remain; nothing was dispatched; do not retry`,
			{ cause: error },
		);
	}
	const withdraw = (refusal: unknown): never => {
		try {
			fs.unlinkSync(claimFile);
		} catch (error) {
			throw new OpenclawHomePermitError(
				`openclaw-home-permit-send-withdraw-unknown: claim ${claim.token} may remain; nothing was dispatched; do not retry`,
				{ cause: new AggregateError([refusal, error]) },
			);
		}
		throw refusal;
	};
	seam.afterClaim?.();
	let after: OpenclawHomePermitState;
	try {
		after = stateAt(file);
	} catch (error) {
		return withdraw(error);
	}
	if (after.generation !== before.generation)
		withdraw(new OpenclawHomePermitError("openclaw-home-permit-generation-changed"));
	if (after.phase !== "open") withdraw(new OpenclawHomePermitError(`openclaw-home-permit-${after.phase}`));
	let settled = false;
	return {
		settle(outcome) {
			if (settled) return fail("send-already-settled");
			settled = true;
			try {
				const current = parseSendClaim(readStoreRecordFile(claimFile), claim.token);
				if (current.kind !== "active" || current.generation !== claim.generation) return fail("send-claim-changed");
				if (outcome === "released") {
					fs.unlinkSync(claimFile);
					return;
				}
				const temp = `${claimFile}.${randomUUID()}.tmp`;
				fs.writeFileSync(temp, `${JSON.stringify({ ...claim, kind: "unknown" })}\n`, { flag: "wx", mode: 0o600 });
				fs.renameSync(temp, claimFile);
			} catch (error) {
				throw new OpenclawHomePermitError(
					`openclaw-home-permit-send-settlement-failed: claim ${claim.token} state unsettled; do not resend`,
					{ cause: error },
				);
			}
		},
	};
}

/**
 * The close half's read of `sends/`, for beside proofs: run it only after `closing` is published.
 * Anything but clean claim files (a symlink, a foreign or temporary entry, a partial write, a read
 * error) throws; it is never read as empty. It deletes nothing.
 */
export function scanOpenclawHomeSends(store: string, scope: string, agentId: string): OpenclawHomeSendScan {
	const home = openclawHomePermitPath(store, scope, agentId);
	// The same real-directory checks admission makes: a symlinked permit root or Home is not read.
	if (!directoryPresent(path.dirname(home)) || !directoryPresent(home)) return fail("home-unprovisioned");
	const sends = sendsAt(home);
	let active = 0;
	let unknown = 0;
	try {
		for (const entry of fs.readdirSync(sends, { withFileTypes: true })) {
			const name = SEND_FILE.exec(entry.name);
			if (!name || !entry.isFile()) return fail("sends-entry-invalid");
			const claim = parseSendClaim(readStoreRecordFile(path.join(sends, entry.name)), name[1]);
			if (claim.kind === "active") active++;
			else unknown++;
		}
	} catch (error) {
		if (error instanceof OpenclawHomePermitError) throw error;
		throw new OpenclawHomePermitError("openclaw-home-permit-sends-unreadable", { cause: error });
	}
	return { active, unknown };
}

/**
 * The v2 decider's admission for an `openclaw` TARGET: its Home, named by the record's native id. A
 * refusal (`OpenclawHomePermitError`) becomes `refused` with its own text. Any other throw (an EACCES or
 * EIO looking the Home up) is still before this target's probe and send, so it is `refused` too, keeping
 * its cause; it does not say whether a claim file was left, and nothing here cleans one up.
 * A native id that does not parse names no Home, so nothing can say whether one is provisioned: it is
 * `refused` by name, never `not-provisioned`. Only a Home that is really absent is `not-provisioned`.
 */
export function admitOpenclawTarget(
	store: string,
	nativeSessionId: string,
	seam: OpenclawSendAdmissionSeam = {},
): NativePushTargetAdmission {
	let id: { scope: string; agentId: string };
	try {
		id = parseOpenclawNativeSessionId(nativeSessionId);
	} catch (err) {
		return {
			kind: "refused",
			detail: `openclaw-target-native-id-unparsable: ${err instanceof Error ? err.message : String(err)}`,
		};
	}
	try {
		const permit = admitOpenclawSend(store, id.scope, id.agentId, seam);
		return permit === null ? { kind: "not-provisioned" } : { kind: "admitted", permit };
	} catch (err) {
		if (err instanceof OpenclawHomePermitError) return { kind: "refused", detail: err.message };
		// Any other throw is still before this target's probe and send: a refusal that keeps its cause.
		// It may have come after a claim file was written, so the claim state is not asserted.
		return {
			kind: "refused",
			detail:
				`openclaw-target-home-admission-failed: ${err instanceof Error ? err.message : String(err)} ` +
				"(whether this admission left a claim on that Home is not established; do not resend this message)",
		};
	}
}
