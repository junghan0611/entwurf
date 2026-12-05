/**
 * Staged Home birth fence. No provision/close/reopen command; an unprovisioned Home is
 * deliberately still on the legacy path. Provision only under offline quiescence of all
 * old and new participants; never remove a provisioned directory to recover a claim.
 * Local filesystem and cooperating writers only. The directory guard is never reclaimed:
 * a dead/unknown owner is not evidence that its commit did not happen.
 */
import { createHash, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { isPlausibleOwnerPid, processStartKey, readStoreRecordFile } from "./meta-session.ts";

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

/** Pure stage model for beside proofs. Not a close API: no declaration/record is touched. */
export function stageOpenclawHomePhase(
	state: OpenclawHomePermitState,
	command: { kind: "begin-close" | "finish-close" } | { kind: "reopen"; generation: string },
): OpenclawHomePermitState {
	switch (command.kind) {
		case "begin-close":
			if (state.phase !== "open") return fail("not-open");
			return { ...state, phase: "closing" };
		case "finish-close":
			if (state.phase !== "closing") return fail("not-closing");
			if (state.claim) return fail(state.claim.kind === "unknown" ? "unknown" : "busy");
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
