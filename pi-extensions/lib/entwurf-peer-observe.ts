/**
 * entwurf-peer-observe — the IO half of the two OBSERVED peer facts (#101).
 *
 * `entwurf_peers` used to answer a claude-code citizen with `liveness=unsupported` and
 * nothing else, because the control-socket probe genuinely does not apply to a self-fetch
 * backend. Two same-cwd rows — one a live conversation, one an abandoned startup session
 * whose transcript was never written — were therefore byte-identical in the listing, and
 * a caller picking "the newest record in this cwd" (the natural heuristic, and the one the
 * surface encourages) picked the phantom as often as the real one. Both halves of the
 * distinction were already on disk; nothing read them.
 *
 * FACTS, NOT VERBS. `receiver` and `transcript` say what was found, never what to do
 * about it: no `sendable`, no `deliverable`, no transport. The listing stays a listing —
 * dispatch still computes routing at call time from the same underlying markers.
 *
 * THE PLACEMENT AXIS IS MEASURED ONCE, NOT PER CITIZEN (#116 S1). `receiver` and
 * `transcript` are per-citizen filesystem questions; placement is one question asked of
 * one placement owner about every pane it has. So the herdr read happens ABOVE this
 * module (the provider does it once) and arrives here as an already-built index. That
 * is also the anti-watcher shape: one read per listing, no retry, no wait for a pane
 * whose session reference has not landed yet.
 *
 * ONE MEASUREMENT, TWO WORDS. `receiver` is derived from the SAME
 * `resolveMailboxReceiverFacts` composition the v2 dispatch seam and `entwurf_self` use.
 * The surfaces are allowed to phrase it differently — a listing wants an enum, a reject
 * wants a sentence — but they may not disagree, so the enum is a projection of that atom
 * rather than a second opinion about the same markers.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import { resolveMailboxReceiverFacts } from "./entwurf-deliverability.ts";
import type { PeerObservations, ReceiverObservation, TranscriptObservation } from "./entwurf-facts.ts";
import { type HcPlacementIndex, resolveHcPlacement } from "./hc-placement.ts";
import {
	buildPlacementIndex,
	type HerdrPlacementIndex,
	parseHerdrPaneList,
	resolvePlacement,
} from "./herdr-placement.ts";
import {
	type MetaBackend,
	type MetaIdentity,
	metaCapabilityFor,
	metaReceiverMarkerPath,
	readMetaReceiverMarker,
	readMetaSenderMarker,
	requireBackend,
} from "./meta-session.ts";
import { type OwnerProcReads, procOwnerReads, resolveTmuxOwnerPlacement } from "./owner-foreground.ts";
import { NO_PI_OWNERS, type PiOwners } from "./pi-owner-pass.ts";
import { composePlacement } from "./placement-compose.ts";
import type { TmuxPlacementIndex } from "./tmux-placement.ts";

/**
 * The mailbox receiver axis for one citizen.
 *
 * `n/a` is not a failure: a backend with no mailbox (pi's control socket, antigravity's
 * native push) has no receiver marker to be right or wrong about, and printing `none`
 * there would invent a missing thing. The `inactive` / `none` split is what a reader
 * needs to tell "a watch was armed and is no longer valid" from "no watch was ever
 * armed here", so it is taken from the marker FILE's existence rather than from the
 * reader's null — the reader folds absent, corrupt and dead-owner into one null.
 */
function observeReceiver(identity: MetaIdentity): ReceiverState {
	if (metaCapabilityFor(identity.backend).wakeMode !== "self-fetch") {
		return { receiver: "n/a", activeOwnerStartKey: null, activeOwnerPid: null };
	}
	let ownerPid: number | null = null;
	let ownerStartKey: string | null = null;
	const facts = resolveMailboxReceiverFacts(identity, {
		readReceiverMarker: (gardenId: string) => {
			const marker = readMetaReceiverMarker({ gardenId });
			ownerPid = marker === null ? null : marker.ownerPid;
			ownerStartKey = marker === null ? null : marker.ownerStartKey;
			return marker;
		},
		readSenderMarker: (backend: string, ownerPid: number) =>
			readMetaSenderMarker({ backend: requireBackend(backend) as MetaBackend, ownerPid }),
	});
	if (facts.ownerAlive && facts.watchArmed) {
		return { receiver: "active", activeOwnerStartKey: ownerStartKey, activeOwnerPid: ownerPid };
	}
	return {
		receiver: fs.existsSync(metaReceiverMarkerPath(identity.gardenId)) ? "inactive" : "none",
		activeOwnerStartKey: null,
		activeOwnerPid: null,
	};
}

/**
 * The receiver axis and, from the SAME marker read, the process the pid-joined placement owners may
 * look for (#178). `activeOwnerPid` is set only when the receiver is `active` — the owner is alive,
 * is this citizen's, and still serves this garden. A process that switched sessions in place keeps
 * the old garden's marker but no longer serves it; that citizen has no owner here, so no terminal is
 * claimed for it. `activeOwnerStartKey` is that marker's own start key for the same process: the tmux
 * owner's foreground join checks the process against it before it reads anything else about it.
 */
interface ReceiverState {
	readonly receiver: ReceiverObservation;
	readonly activeOwnerStartKey: string | null;
	readonly activeOwnerPid: number | null;
}

/**
 * Does the recorded transcript exist? A record is minted at SessionStart, but a harness
 * that writes its transcript lazily (Claude Code writes on the first turn) leaves a
 * citizen with no conversation behind it until someone actually says something. The PATH
 * stays private — only its existence crosses to the listing.
 */
function observeTranscript(identity: MetaIdentity): TranscriptObservation {
	try {
		// A record with no recorded transcript path has nothing to stat — that is the same
		// observable state as a path that is not there, and neither is an `exists` claim.
		return identity.transcriptPath && fs.existsSync(identity.transcriptPath) ? "exists" : "absent";
	} catch {
		// A transcript we cannot stat is not a transcript we can claim exists.
		return "absent";
	}
}

/** How long the one placement read may take before we stop waiting for it. A listing
 * must not hang on a placement owner: the column is a convenience and `unobserved` is
 * a complete answer. */
const HERDR_READ_TIMEOUT_MS = 2000;

/**
 * Read the placement owner ONCE, or decline to.
 *
 * TWO ENV FACTS DECIDE, AND BOTH ARE HERDR'S OWN (measured, herdr 0.9.0). `HERDR_ENV=1`
 * is how herdr tells a process it is running inside herdr, and `HERDR_BIN_PATH` is the
 * invocation path herdr's own plugin contract tells callers to use. Neither is
 * discovered: if herdr did not put them in this process's environment we are not inside
 * herdr and we make no claim. There is no path guess, no socket scan, and no PATH
 * lookup — this must stay as explicit as Hard Rule 6 wants configuration to be.
 *
 * EVERY FAILURE IS `null`, NEVER AN EMPTY INDEX. A missing binary, a timeout, a nonzero
 * exit or a payload we cannot parse all mean nobody measured. An empty index would say
 * something much stronger — "herdr was read and has none of your citizens" — about a
 * read that did not happen.
 */
export function readHerdrPlacementIndex(env: NodeJS.ProcessEnv = process.env): HerdrPlacementIndex | null {
	if (env.HERDR_ENV !== "1") return null;
	const bin = env.HERDR_BIN_PATH;
	if (typeof bin !== "string" || bin.length === 0) return null;
	let stdout: string;
	try {
		stdout = execFileSync(bin, ["pane", "list"], {
			encoding: "utf8",
			timeout: HERDR_READ_TIMEOUT_MS,
			stdio: ["ignore", "pipe", "ignore"],
		});
	} catch {
		// Bounded environment probe: a placement owner that did not answer is a citizen
		// column that reads `unobserved`, not a listing that fails.
		return null;
	}
	const rows = parseHerdrPaneList(stdout);
	return rows === null ? null : buildPlacementIndex(rows);
}

/**
 * Build the production observer over an already-resolved placement index.
 *
 * `null` means no placement owner was read on this host — every citizen then reads
 * `unobserved`, which is the only honest answer when nobody looked. It is NOT `none`:
 * that word is reserved for a herdr that WAS read and does not have this citizen.
 *
 * `piOwners` is one listing's accepted Pi owners (#178 G3). A Pi that is not in it has no owner for
 * the two pid-joined owners, which then answer `unobserved`; what herdr saw of it is still its place.
 */
export function makeObservePeerFacts(
	placementIndex: HerdrPlacementIndex | null,
	hcPlacementIndex: HcPlacementIndex | null = null,
	tmuxPlacementIndex: TmuxPlacementIndex | null = null,
	ownerReads: OwnerProcReads = procOwnerReads,
	piOwners: PiOwners = NO_PI_OWNERS,
) {
	return (identity: MetaIdentity): PeerObservations => {
		const { receiver, activeOwnerPid, activeOwnerStartKey } = observeReceiver(identity);
		const markerOwner = activeOwnerPid === null ? null : { pid: activeOwnerPid, startKey: activeOwnerStartKey };
		// Pi has no receiver marker. Its owner is the one this listing's witness pass accepted, or nobody.
		const piOwner = piOwners.get(identity.gardenId) ?? null;
		const tmuxOwner = identity.backend === "pi" ? piOwner : markerOwner;
		const hcOwnerPid = tmuxOwner === null ? null : tmuxOwner.pid;
		return {
			receiver,
			transcript: observeTranscript(identity),
			// Three owners can hold a citizen; each answers for itself and the fold decides the word.
			placement: composePlacement([
				resolvePlacement(placementIndex, identity),
				resolveTmuxOwnerPlacement(tmuxPlacementIndex, identity.backend, tmuxOwner, ownerReads),
				resolveHcPlacement(hcPlacementIndex, identity.backend, hcOwnerPid),
			]),
		};
	};
}

/** The production observer with no placement owner read — the shape every caller that
 * has not resolved an index gets, and the default on a host with no herdr. */
export function observePeerFacts(identity: MetaIdentity): PeerObservations {
	return makeObservePeerFacts(null)(identity);
}
