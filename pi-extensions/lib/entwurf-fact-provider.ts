/**
 * entwurf-fact-provider — the fact-provider's ASSEMBLY layer (0.11 Stage 0 step
 * 4, slice 4b). Composes the two axes into the listing the MCP `entwurf_peers`
 * surface (slice 4c) renders. Lives in its own module so nothing imports it back
 * (one-way: provider → facts / socket-discovery / meta-session) — no import cycle
 * with `entwurf-facts.ts` (which owns `SocketProbe`/`resolveFactList`).
 *
 *   listAllMetaIdentities → socket-domain gid extraction → scanSocketProbes
 *     → pre-quarantine out-of-domain/socket conflicts → resolveFactList(clean)
 *     → { facts, diagnostics }
 *
 * Two throw-vs-diagnostics policies, kept distinct (GPT힣 C-원칙):
 *   - EXPECTED data corruption → diagnostics, listing survives. A meta-record
 *     parse failure (from listAllMetaIdentities) and a gardenId↔socket address
 *     collision are external-state problems; one must not blind `entwurf_peers`.
 *   - IMPOSSIBLE wiring invariant → throw, NOT swallowed. resolveFactList's
 *     duplicate-identity / unprobed-in-domain throws are assembly BUGS; catching
 *     them here would hide a code defect. We feed resolveFactList only CLEAN
 *     inputs (conflicts pre-removed), so its throw stays the last line of defense
 *     — that is not a re-implementation of the collision rule, it is input
 *     sanitation that leaves the pure-core invariant intact.
 *
 * An out-of-socket-domain record/socket collision quarantines BOTH sides (the
 * PeerFact AND the socket): gardenId is the universal address and a send path
 * first, so surfacing the record alone (as a clean `unsupported` PeerFact) while
 * a same-gid socket exists would be half a lie. Both leave the normal output;
 * one diagnostic carries the fact. (pi + same-gid socket = the normal merge.)
 */

import {
	type FactList,
	isOutOfSocketDomainGardenIdConflict,
	type PeerFact,
	type PeerObserver,
	resolveFactList,
	UNOBSERVED_PEER,
} from "./entwurf-facts.ts";
import { makeObservePeerFacts, readHerdrPlacementIndex } from "./entwurf-peer-observe.ts";
import { isLivenessSupported } from "./entwurf-v2-contract.ts";
import { type HcPlacementIndex, readHcPlacementIndex } from "./hc-placement.ts";
import type { HerdrPlacementIndex } from "./herdr-placement.ts";
import {
	type ActiveStoreEntry,
	FRESH_CUT_PRESCRIPTION,
	listAllMetaIdentities,
	type MetaCitizenBackend,
	type MetaIdentity,
} from "./meta-session.ts";
import type { OwnerProcReads } from "./owner-foreground.ts";
import {
	NO_PI_OWNERS,
	type PiOwnerAsk,
	type PiOwners,
	piOwnerAsks,
	productionPiOwnerPassDeps,
	readPiOwners,
} from "./pi-owner-pass.ts";
import { ambiguateSharedOwnerPlacements } from "./placement-compose.ts";
import { type SocketScanDeps, scanSocketProbes } from "./socket-discovery.ts";
import type { SocketLiveness } from "./socket-probe.ts";
import { readTmuxPlacementIndex, type TmuxPlacementIndex } from "./tmux-placement.ts";

/** A listing-surface problem, surfaced explicitly rather than hidden or thrown.
 * Kind-tagged so the render layer shows provenance; each carries only verbatim
 * facts (never a half-parsed identity). `record-less-socket` (#50 C4) is the
 * demoted socket-only listing: a socket no record claims is a diagnostic
 * state, not a citizen, and its message names the cause + fix. The
 * last three are socket-axis hazards folded from `scanSocketProbes` (slice 4c,
 * Fable 검수): a symlinked socket is a correlation-authority forgery attempt
 * (P1), a malformed `*.sock` name a visible drop (P3), a non-ENOENT dir-read
 * failure asymmetric loss of the socket axis (P2e②). */
export type EntwurfDiagnostic =
	| { kind: "meta-record-read-error"; filename: string; message: string }
	| { kind: "garden-id-socket-conflict"; gardenId: string; backend: MetaCitizenBackend; message: string }
	| { kind: "record-less-socket"; gardenId: string; liveness: SocketLiveness; message: string }
	| { kind: "socket-symlink-rejected"; gardenId: string; message: string }
	| { kind: "malformed-socket-name"; name: string; message: string }
	| { kind: "socket-dir-read-error"; message: string };

/** The #50 C4 demotion messages, one per probed liveness so the F8 aggregation
 * groups same-state sockets into one line. Each names the true cause (no record
 * claims the socket; the record is the sole address authority) and the fix. */
export function recordLessSocketMessage(liveness: SocketLiveness): string {
	switch (liveness) {
		case "alive":
			return (
				"a LIVE control socket no meta-record claims — not an addressable citizen (the record is the " +
				"sole address authority). Restart the pre-record-era resident under the current runtime so " +
				`session_start births its record; if the store predates the current generation, quiesce and ` +
				`archive it with ${FRESH_CUT_PRESCRIPTION}.`
			);
		case "dead":
			return (
				"a stale control socket no meta-record claims — not addressable; a leftover from a hard-killed " +
				"or pre-record-era session (removing it is GC's job, not the listing's)."
			);
		case "indeterminate":
			return (
				"a control socket no meta-record claims and the probe was inconclusive — not addressable; " +
				"re-check once the host is responsive."
			);
	}
}

/**
 * The ONE opt-in seam a human listing uses to ration and order what it shows (#173 P2). It is
 * called once, AFTER the identities are certified and the conflicts quarantined, so it can neither
 * hide a record from certification nor see a quarantined one. `select` names the citizens to
 * observe; `finish` runs once over the resolved rows and returns whatever the surface wants beside
 * them. The rows themselves are untouched: every citizen, the provider's order, every field — only
 * an observation that was not made reads `unobserved`, exactly as with `observationLimit`.
 */
export interface PeerPresentationSelector<T> {
	select(identities: readonly MetaIdentity[]): {
		observe: ReadonlySet<string>;
		finish(peers: readonly PeerFact[]): T;
	};
}

export interface EntwurfFactsResult<T = undefined> {
	facts: FactList;
	diagnostics: EntwurfDiagnostic[];
	/** What the selector's `finish` returned; absent when no selector was given. */
	presentation?: T;
}

export interface EntwurfFactsDeps<T = undefined> {
	/** Meta-store axis: the `.meta.json` entry names + a record reader. */
	/** Store entries WITH their kind (`readActiveStoreEntries`), never bare names: the
	 * listing must be able to refuse a symlinked record without following it. */
	metaEntries: readonly ActiveStoreEntry[];
	readRecord: (filename: string) => string;
	/** Socket axis: injected into scanSocketProbes (controlDir/readdir/probe). */
	socket?: Partial<SocketScanDeps>;
	/** Observation axis (#101): per-citizen receiver + transcript facts. Defaults to the
	 * REAL measurement — the same seam shape `makeProductionEntwurfV2Deps` uses, so a wiring
	 * site cannot drift by passing its own observer (one site, the bridge, since #125), and a
	 * gate still drives the assembly with a fake and no filesystem. */
	observe?: PeerObserver;
	/** Placement axis (#116 S1): the ONE placement-owner read this listing is allowed.
	 * Injected so a gate drives the whole assembly with no herdr binary and no child
	 * process. `undefined` uses the real read; a reader that returns `null` is the
	 * no-herdr host and every row then says `unobserved`. Deliberately a READ, not a
	 * per-citizen lookup: a per-citizen hook would invite one child process per record. */
	readPlacementIndex?: () => HerdrPlacementIndex | null;
	/** hc placement axis (#178): the ONE read of the operator-named Herdr Core this listing is
	 * allowed (`ENTWURF_HC_PLACEMENT_SOCKET`). `undefined` uses the real read; `null` from a reader
	 * is "nobody looked". A placement-config error it throws stops this listing by name. */
	readHcPlacementIndex?: () => Promise<HcPlacementIndex | null>;
	/** tmux placement axis (#178): the ONE pane listing of the lister's own tmux server this listing
	 * is allowed. `undefined` uses the real read; `null` from a reader is "nobody looked". */
	readTmuxPlacementIndex?: () => TmuxPlacementIndex | null;
	/** The reads of an owner's process the tmux owner's foreground join makes (#178 G4). `undefined` reads procfs. */
	ownerProcReads?: OwnerProcReads;
	/** Pi's owner axis (#178 G3): the ONE witness pass this listing is allowed, over the Pis it observes
	 * and the directory its own socket scan read. `undefined` asks each of them once inside one expiry.
	 * Not called when no pid-joined owner holds a seat, nor when the caller brought its own observer. */
	readPiOwners?: (asks: readonly PiOwnerAsk[], dir: string) => Promise<PiOwners>;
	/** Optional presentation budget. Undefined preserves the generic fact provider's full
	 * observation contract; peers surfaces pass their shared render limit. Older machine
	 * payload rows then say `unobserved` rather than fabricating `active` / `exists`. */
	observationLimit?: number;
	/** The opt-in human presentation selector. Undefined is the generic provider, unchanged:
	 * nothing is stat'ed or resolved and every row is observed. Not combinable with
	 * `observationLimit` — both ration the same observations. */
	presentation?: PeerPresentationSelector<T>;
}

function diagnosticSortKey(d: EntwurfDiagnostic): string {
	switch (d.kind) {
		case "meta-record-read-error":
			return `0:${d.filename}`;
		case "garden-id-socket-conflict":
			return `1:${d.gardenId}`;
		case "record-less-socket":
			return `2:${d.gardenId}`;
		case "socket-symlink-rejected":
			return `3:${d.gardenId}`;
		case "malformed-socket-name":
			return `4:${d.name}`;
		case "socket-dir-read-error":
			return "5:";
	}
}

/** The newest `limit` garden ids a bounded surface observes; null when nothing rations observation. */
function rationedGardenIds(identities: readonly MetaIdentity[], limit: number | undefined): ReadonlySet<string> | null {
	if (limit === undefined) return null;
	if (!Number.isSafeInteger(limit) || limit < 0) {
		throw new Error("listEntwurfFacts: observationLimit must be a non-negative safe integer");
	}
	return new Set(
		[...identities]
			.sort((a, b) => (a.gardenId < b.gardenId ? -1 : a.gardenId > b.gardenId ? 1 : 0))
			.slice(Math.max(0, identities.length - limit))
			.map((identity) => identity.gardenId),
	);
}

/**
 * Assemble the facts-only listing. Driven entirely through injected deps, so the gate
 * runs it without a filesystem; slice 4c supplies the real readdir / readFile / probe.
 * The one dep with a REAL default is `observe` (#101) — see its comment: a per-citizen
 * measurement both wiring sites must make identically is safer as one default than as two
 * call-site arguments. Probes are gid + liveness only (#50 C4 — the per-socket get_info
 * enrich left with the socket-only quasi-citizen listing). One per-socket get_info is back for
 * placement alone (#178 G3, `pi-owner-pass.ts`): it reads a live Pi's own process witness and
 * nothing else. `cwd` and `model` still come from the record; receiver, liveness and transcript are
 * their own observations; no column is populated from `get_info`.
 */
export async function listEntwurfFacts<T = undefined>(deps: EntwurfFactsDeps<T>): Promise<EntwurfFactsResult<T>> {
	const diagnostics: EntwurfDiagnostic[] = [];

	// 1. meta-store axis — expected corruption becomes diagnostics, not a throw.
	const { identities, errors } = listAllMetaIdentities(deps.metaEntries, deps.readRecord);
	for (const e of errors) {
		diagnostics.push({ kind: "meta-record-read-error", filename: e.filename, message: e.message });
	}

	// 2. socket axis — probe (dir sockets) ∪ (in-domain citizen canonical paths).
	//    Its three hazards (symlink forgery / malformed name / dir-read error) are
	//    folded into diagnostics here so the listing survives but never lies.
	const socketDomainGids = identities.filter((i) => isLivenessSupported(i.backend)).map((i) => i.gardenId);
	const scan = await scanSocketProbes(socketDomainGids, deps.socket ?? {});
	const probes = scan.probes;
	const socketGids = new Set(probes.map((p) => p.gardenId));
	const symlinkedGids = new Set(scan.symlinkedGardenIds);
	for (const gardenId of scan.symlinkedGardenIds) {
		diagnostics.push({
			kind: "socket-symlink-rejected",
			gardenId,
			message:
				"control socket is a symlink — never probed (it could redirect to another session's listener and forge " +
				"an alive liveness for this gardenId); a citizen owning it is treated as dead (dormant), a record-less one dropped.",
		});
	}
	for (const name of scan.malformedNames) {
		diagnostics.push({
			kind: "malformed-socket-name",
			name,
			message: "control-socket filename is not a garden id — no citizen to correlate to; dropped from the listing.",
		});
	}
	if (scan.dirError !== null) {
		diagnostics.push({
			kind: "socket-dir-read-error",
			message: `control-socket directory unreadable (socket axis incomplete; meta-record citizens still listed): ${scan.dirError}`,
		});
	}

	// 3. Pre-quarantine citizens outside the control-socket capability domain that
	//    collide with a control socket. The predicate is SHARED with v2 dispatch so
	//    listing and dispatch cannot drift. It unions real and symlinked socket gids:
	//    the earlier real-socket-only check let an out-of-domain record survive as a
	//    clean PeerFact beside a forged symlink receiver.
	const conflictGids = new Set<string>();
	for (const id of identities) {
		if (isOutOfSocketDomainGardenIdConflict(id.backend, id.gardenId, socketGids, symlinkedGids)) {
			conflictGids.add(id.gardenId);
			diagnostics.push({
				kind: "garden-id-socket-conflict",
				gardenId: id.gardenId,
				backend: id.backend,
				message:
					`out-of-socket-domain citizen (${id.backend}) shares its gardenId with a control socket ` +
					"(real or symlinked) — address ambiguity; both sides are quarantined from the listing.",
			});
		}
	}

	// 4. resolveFactList over CLEAN inputs only. Its throws (duplicate identity /
	//    unprobed in-domain citizen) are impossible wiring invariants — left to
	//    fire as the last line of defense, never caught here.
	//
	//    A peers surface may bound observation to its SAME newest rendered rows. Receiver
	//    observation can inspect process state and historical Claude markers, so doing it
	//    for every retained record made bounded text grow linearly with history. The generic
	//    provider stays unbounded when no limit is supplied. Either way the full clean
	//    identity/probe arrays reach the core: certification, duplicate detection,
	//    diagnostics, liveness, and the machine payload remain complete. Only an observation
	//    not performed becomes `unobserved`.
	const cleanIdentities = identities.filter((i) => !conflictGids.has(i.gardenId));
	const cleanProbes = probes.filter((p) => !conflictGids.has(p.gardenId));
	// The placement owner is read EXACTLY ONCE per listing, before any row is shaped, and
	// never again for this call. That single read is the anti-watcher rule in code: herdr
	// publishes no "the session reference landed" event, and a retry loop around that gap
	// is the discovery watcher `docs/mux-launch-rail.md` §7 refuses by name.
	// The hc owner (#178) is likewise read once, and not at all when the caller brought its own observer.
	const hcIndex = deps.observe ? null : await (deps.readHcPlacementIndex ?? readHcPlacementIndex)();
	const tmuxIndex = deps.observe ? null : (deps.readTmuxPlacementIndex ?? readTmuxPlacementIndex)();
	const herdrIndex = deps.observe ? null : (deps.readPlacementIndex ?? readHerdrPlacementIndex)();
	// Who is observed at all is settled before any observation is made: Pi's owner pass asks those rows only.
	const observedGardenIds = rationedGardenIds(cleanIdentities, deps.observationLimit);
	if (deps.presentation !== undefined && deps.observationLimit !== undefined) {
		throw new Error("listEntwurfFacts: presentation and observationLimit both ration observation; give one");
	}
	const selection = deps.presentation?.select(cleanIdentities);
	// Pi's owner (#178 G3): one bounded pass, and only when a pid-joined owner holds a seat to join it to.
	const seats = (tmuxIndex?.panes ?? 0) + (hcIndex === null ? 0 : hcIndex.byPid.size + hcIndex.ambiguous.size);
	const piOwners =
		deps.observe || seats === 0
			? NO_PI_OWNERS
			: await (
					deps.readPiOwners ?? ((asks, dir) => readPiOwners(asks, dir, productionPiOwnerPassDeps(deps.ownerProcReads)))
				)(piOwnerAsks(cleanIdentities, cleanProbes, selection?.observe ?? observedGardenIds), scan.dir);
	const observe = deps.observe ?? makeObservePeerFacts(herdrIndex, hcIndex, tmuxIndex, deps.ownerProcReads, piOwners);
	let selectedObserve = observe;
	if (observedGardenIds !== null) {
		selectedObserve = (identity) => (observedGardenIds.has(identity.gardenId) ? observe(identity) : UNOBSERVED_PEER);
	}
	if (selection !== undefined) {
		selectedObserve = (identity) => (selection.observe.has(identity.gardenId) ? observe(identity) : UNOBSERVED_PEER);
	}
	const listed: FactList = resolveFactList(cleanIdentities, cleanProbes, selectedObserve);
	// Two citizens in one pid-joined place are two claims on one owner process: neither is named.
	const facts: FactList = { ...listed, peers: ambiguateSharedOwnerPlacements(listed.peers) };

	// 5. #50 C4 demotion: a record-less socket is a diagnostic, not a listing
	//    section. One diagnostic per socket (subjects aggregate at render, F8);
	//    the message is liveness-keyed so same-state sockets group into one line.
	for (const s of facts.recordLessSockets) {
		diagnostics.push({
			kind: "record-less-socket",
			gardenId: s.gardenId,
			liveness: s.liveness,
			message: recordLessSocketMessage(s.liveness),
		});
	}

	diagnostics.sort((a, b) => {
		const ka = diagnosticSortKey(a);
		const kb = diagnosticSortKey(b);
		return ka < kb ? -1 : ka > kb ? 1 : 0;
	});
	if (selection === undefined) return { facts, diagnostics };
	return { facts, diagnostics, presentation: selection.finish(facts.peers) };
}
