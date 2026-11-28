/**
 * placement-compose — several placement owners, one column (#178).
 *
 * Pure. Each owner (herdr, the lister's tmux server, an operator-named Herdr Core) answers for one
 * citizen with its own `PlacementObservation`; an owner that was not read, or could not look for
 * this citizen, answers `unobserved`. This module folds those answers and holds the meaning of the
 * two blank words:
 *
 *   a place      exactly one owner saw the citizen
 *   ambiguous    any owner said so, or two owners saw it in different places
 *   none         EVERY owner that could hold it was read in this listing and none of them has it
 *   unobserved   anything else — at least one owner did not look
 *
 * `none` therefore still means "read, and not there". A lister that can read only one owner cannot
 * say it, and prints `unobserved`; that is the honest word, and it is the common one.
 *
 * FACTS, NOT VERBS. Nothing here is an address, a liveness answer or an authority, and no send or
 * launch path imports it.
 */

import {
	AMBIGUOUS_PLACEMENT,
	NO_PLACEMENT,
	type PlacementObservation,
	UNOBSERVED_PLACEMENT,
} from "./herdr-placement.ts";

/** A stable key for a sighting, or null for a blank word. Two owners never share a key. */
export function placementLocationKey(placement: PlacementObservation): string | null {
	if (placement.kind === "herdr-pane") return `herdr\0${placement.paneId}`;
	if (placement.kind === "tmux-pane") return `tmux\0${placement.paneId}`;
	if (placement.kind === "hc-terminal") return `hc\0${placement.coreId}\0${placement.terminal}`;
	return null;
}

/** Fold every owner's answer for ONE citizen. `owners` is all the owners that could hold it. */
export function composePlacement(owners: readonly PlacementObservation[]): PlacementObservation {
	let seen: PlacementObservation | null = null;
	let everyOwnerSaysNone = owners.length > 0;
	for (const answer of owners) {
		if (answer.kind === "ambiguous") return AMBIGUOUS_PLACEMENT;
		if (answer.kind !== "none") everyOwnerSaysNone = false;
		if (placementLocationKey(answer) === null) continue;
		if (seen !== null && placementLocationKey(seen) !== placementLocationKey(answer)) return AMBIGUOUS_PLACEMENT;
		seen = answer;
	}
	if (seen !== null) return seen;
	return everyOwnerSaysNone ? NO_PLACEMENT : UNOBSERVED_PLACEMENT;
}

/**
 * The owner-process join both tmux and hc use: a citizen is where the terminal whose own process is
 * its ACTIVE owner is. Claude Code and pi-durable: the two backends whose receiver owner is
 * the citizen's own process, so the pid a terminal or pane reports IS that owner (measured for both on
 * both owners, #178 L-3 and L-9: `claude` and the pi-durable host are each the direct program). Pi has
 * no marker: its owner is the process whose own witness one listing's pass accepted
 * (`pi-owner-pass.ts`, #178 G3), and a Pi with no accepted witness has no owner here. No other
 * backend has a verified owner-pid source, so those rows are never claimed and are not `none` either.
 *
 * `onMiss` is what the owner answers when it was read and no terminal's own process is that owner.
 * The default is `none`. The tmux owner looks once more there, for a citizen started by hand behind
 * the pane's shell (`owner-foreground.ts`); a pid hit is never handed to it.
 */
export const OWNER_PID_PLACEMENT_BACKENDS: readonly string[] = ["claude-code", "pi-durable", "pi"];

export function resolveOwnerPidPlacement<T>(
	index: { readonly byPid: ReadonlyMap<number, T>; readonly ambiguous: ReadonlySet<number> } | null,
	backend: string,
	activeOwnerPid: number | null,
	place: (hit: T) => PlacementObservation,
	onMiss: () => PlacementObservation = () => NO_PLACEMENT,
): PlacementObservation {
	if (index === null) return UNOBSERVED_PLACEMENT;
	if (!OWNER_PID_PLACEMENT_BACKENDS.includes(backend)) return UNOBSERVED_PLACEMENT;
	// No active owner: there is no key to look up, so nothing was measured about this citizen.
	if (activeOwnerPid === null) return UNOBSERVED_PLACEMENT;
	if (index.ambiguous.has(activeOwnerPid)) return AMBIGUOUS_PLACEMENT;
	const hit = index.byPid.get(activeOwnerPid);
	return hit === undefined ? onMiss() : place(hit);
}

/**
 * One terminal runs one process, so two citizens shown in the SAME pid-joined place are two claims
 * on one owner process — and only one of them can be what it serves now. Neither is named: both
 * read `ambiguous`. A second line of defence behind the active-owner rule; herdr panes are joined on
 * a session id, not a pid, and are left alone.
 */
export function ambiguateSharedOwnerPlacements<R extends { readonly placement: PlacementObservation }>(
	rows: readonly R[],
): R[] {
	const claims = new Map<string, number>();
	for (const row of rows) {
		if (row.placement.kind !== "tmux-pane" && row.placement.kind !== "hc-terminal") continue;
		const key = placementLocationKey(row.placement) as string;
		claims.set(key, (claims.get(key) ?? 0) + 1);
	}
	return rows.map((row) => {
		if (row.placement.kind !== "tmux-pane" && row.placement.kind !== "hc-terminal") return row;
		return (claims.get(placementLocationKey(row.placement) as string) ?? 0) > 1
			? { ...row, placement: AMBIGUOUS_PLACEMENT }
			: row;
	});
}
