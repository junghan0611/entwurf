/**
 * hc-app-placement — put a fresh hc sibling in the Herdr App tab right after its caller's (#182).
 * The opt-in App half of an hc fresh call; the launch itself stays `hc-launch.ts`'s.
 *
 * WHAT THE APP DOES ON ITS OWN, AND WHAT IT DOES NOT. Read in herdr-app v0.1.21 and measured once on a
 * test-owned App and core (2026-12-09, App 0.1.21 / Core 0.1.23): a live terminal labelled
 * `herdr.space=<an existing space>` and no `herdr.tab` is adopted into that space as a new tab at its
 * END, whatever tab is selected (`[herdr-app window.rs:6082-6100, model.rs:315-326]`). The App takes
 * no position from a label. Its control socket's `do tab.move {id, index}` moves a tab within its
 * space (`[window.rs:3478-3485, model.rs:202-209]`); the selected tab is the screen's own and does
 * not move with it. So the placement is: label the one write with the caller's space, wait until this
 * App shows THIS launch, move once, read back.
 *
 * THE OPERATOR NAMES THE APP, AND ONLY THE OPERATOR. `ENTWURF_HC_APP_SOCKET=<absolute path>` names one
 * local App control socket (`$HERDR_APP_HOME/herdr-app.sock`). Unset or empty, the App a person
 * connected to the caller's core with `entwurf hc-app connect` decides instead (#183,
 * `hc-app-connection.ts`), and an unseated caller is byte-for-byte the standalone launch. Nothing derives it: not the App's default home, not the caller's
 * env (the App passes its terminals no home, `[herdr-app hc.rs:531]`), not cwd, not a caller argument.
 * A named path that cannot be used refuses the call; it never falls back to a standalone launch.
 *
 * NO OFFICIAL BINDING EXISTS, SO TWO CHECKS STAND IN FOR ONE. The App's `ls` and `status` name no
 * core (`[window.rs:4466-4547]`), and a local terminal address like `t7` means something on every
 * core. Before the write: the caller's own terminal record, from the core that just admitted it,
 * must carry the App's `herdr.space` (and, when it carries `herdr.tab`, that tab is the one), and this
 * App's `ls` must show exactly one tab of that local space holding the caller's terminal — a consistency check
 * over the App's 128-bit random ids (`[model.rs:173-177]`), not a proof. After the write: this App
 * must show a terminal with THIS launch's address AND its freshly minted name. That name was written
 * a moment ago to the core that admitted the caller, so seeing it is the evidence that this App
 * renders that core. Only then is anything moved.
 *
 * ONE APP WRITE, NEVER RESENT, AND THE READBACK DECIDES. Only a tab that holds THIS launch alone is
 * moved: moving a tab moves every pane in it. `tab.move` answers `ok` before the App has stored its
 * layout, and a layout write that loses a race is dropped (`[window.rs:2279-2300, 2378-2382]`); so a
 * reply is not a placement. The tabs are read again, and only a read that shows the same lone tab
 * right after the caller's tab, which still holds the caller, is called adjacent. A listing that
 * arrives after its window closed decides nothing. A refusal, an unknown reply, a stale, shared or
 * ambiguous view is named as it is; nothing is guessed, retried, closed or killed.
 *
 * THE OPERATING PREMISE (GLG, 2026-12-09): this opens a person's path for an agent. While an agent
 * calls a sibling, the person waits and makes or moves no tabs. Nothing here is atomic — `tab.move`
 * takes an id and an absolute index, read a moment earlier — and nothing claims to be: a tab edited
 * between that read and the move can take the move, and a later readback is no proof it did not.
 *
 * WHAT THE APP THEN OWNS (the opt-in contract), for a terminal it adopted. Closing that tab, its pane
 * or its space ends the sibling (herdr-app `--skill`); switching tabs is not closing one. The App
 * turns keep on (`[window.rs:2681-2689]`): if that terminal's holder is lost, the core starts a shell
 * in its place, in its last folder (herdr-core `tests/keep.rs`), which is not the sibling surviving or
 * resuming. A standalone launch has neither. This module does not undo either.
 */

import { lstatSync } from "node:fs";
import path from "node:path";
import { boundHcDiagnostic, createHcSocketCall, type HcSocketCall, type HcSocketOutcome } from "./hc-launch.ts";

export const HC_APP_SOCKET_ENV = "ENTWURF_HC_APP_SOCKET";
export const HC_APP_SPACE_LABEL = "herdr.space";
export const HC_APP_TAB_LABEL = "herdr.tab";

/** The App gives its window 5 s to answer a control line (`[herdr-app control.rs:46]`). */
export const HC_APP_READ_TIMEOUT_MS = 6_000;
/** How long the App may take to show this launch before the placement is called unbound. */
export const HC_APP_BIND_WINDOW_MS = 8_000;
/** How long the readback after the one move may take before it is called unobserved. */
export const HC_APP_SETTLE_WINDOW_MS = 3_000;
export const HC_APP_POLL_MS = 250;
/** What the App's control socket answers when its window took longer than 5 s; the line stays queued. */
export const HC_APP_WINDOW_TIMEOUT_ERROR = "the window did not answer";

/** Why an App-placed fresh call was refused BEFORE the one write. Nothing was created by any of them. */
export type HcAppRejectReason =
	| "hc-app-socket-malformed"
	| "hc-app-endpoint-unavailable"
	| "hc-app-caller-unseated"
	| "hc-app-caller-not-shown"
	| "hc-app-caller-ambiguous";

export type HcAppEndpoint =
	| { readonly mode: "standalone" }
	| { readonly mode: "app"; readonly socketPath: string }
	| {
			readonly mode: "reject";
			readonly reason: "hc-app-socket-malformed" | "hc-app-endpoint-unavailable";
			readonly reported: string;
	  };

/** What the named path is, without following a link. */
export type HcAppSocketProbe = (socketPath: string) => "absent" | "socket" | "other";

export const probeHcAppSocketPath: HcAppSocketProbe = (socketPath) => {
	try {
		return lstatSync(socketPath).isSocket() ? "socket" : "other";
	} catch (error) {
		// Bounded environment probe: only "not there" is absence.
		const code = (error as NodeJS.ErrnoException).code;
		return code === "ENOENT" || code === "ENOTDIR" ? "absent" : "other";
	}
};

export interface HcAppDeps {
	readonly probe: HcAppSocketProbe;
	readonly appSocket: (socketPath: string) => HcSocketCall;
	readonly now: () => number;
	readonly sleep: (ms: number) => Promise<void>;
}

export const HC_APP_PRODUCTION_DEPS: HcAppDeps = {
	probe: probeHcAppSocketPath,
	appSocket: (socketPath) => createHcSocketCall(socketPath),
	// Monotonic: the windows below are elapsed budgets, and a wall clock set back would stretch them.
	now: () => performance.now(),
	sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export function resolveHcAppEndpoint(
	env: NodeJS.ProcessEnv,
	probe: HcAppSocketProbe = probeHcAppSocketPath,
): HcAppEndpoint {
	const named = env[HC_APP_SOCKET_ENV] ?? "";
	if (named === "") return { mode: "standalone" };
	if (!path.isAbsolute(named) || named.includes("\0")) {
		return { mode: "reject", reason: "hc-app-socket-malformed", reported: "not an absolute path" };
	}
	const kind = probe(named);
	if (kind !== "socket") {
		return {
			mode: "reject",
			reason: "hc-app-endpoint-unavailable",
			reported: kind === "absent" ? "no such path" : "not a unix socket",
		};
	}
	return { mode: "app", socketPath: named };
}

// ── the App's view ─────────────────────────────────────────────────────────────────────────────

/** One tab of `herdr-app ls`, as far as this module reads it. */
export interface HcAppTab {
	readonly id: string;
	readonly active: boolean;
	readonly terminals: readonly { readonly terminal: string; readonly name: string | null }[];
}

/** One space of `herdr-app ls`. `machine` is null for this machine's own core. */
export interface HcAppSpace {
	readonly id: string;
	readonly machine: string | null;
	readonly tabs: readonly HcAppTab[];
}

export type HcAppWorld = readonly HcAppSpace[];

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readTab(value: unknown): HcAppTab | null {
	if (!isRecord(value) || typeof value.id !== "string" || typeof value.active !== "boolean") return null;
	if (!Array.isArray(value.terminals)) return null;
	const terminals: { terminal: string; name: string | null }[] = [];
	for (const t of value.terminals) {
		if (!isRecord(t) || typeof t.terminal !== "string") return null;
		const name = t.name ?? null;
		if (name !== null && typeof name !== "string") return null;
		terminals.push({ terminal: t.terminal, name });
	}
	return { id: value.id, active: value.active, terminals };
}

/** The reply to `{"ls":true}`, or why it is not one. Any shape this module does not know is not one. */
export function readHcAppWorld(line: string): { ok: true; world: HcAppWorld } | { ok: false; reported: string } {
	let parsed: unknown;
	try {
		parsed = JSON.parse(line);
	} catch {
		return { ok: false, reported: "the reply could not be read" };
	}
	if (isRecord(parsed) && typeof parsed.error === "string") {
		return { ok: false, reported: boundHcDiagnostic(`app: ${parsed.error}`) };
	}
	if (!isRecord(parsed) || !Array.isArray(parsed.spaces)) return { ok: false, reported: "the reply is not a listing" };
	const world: HcAppSpace[] = [];
	for (const s of parsed.spaces) {
		if (!isRecord(s) || typeof s.id !== "string" || !Array.isArray(s.tabs)) {
			return { ok: false, reported: "the reply is not a listing" };
		}
		const machine = s.machine ?? null;
		if (machine !== null && typeof machine !== "string") return { ok: false, reported: "the reply is not a listing" };
		const tabs: HcAppTab[] = [];
		for (const t of s.tabs) {
			const tab = readTab(t);
			if (tab === null) return { ok: false, reported: "the reply is not a listing" };
			tabs.push(tab);
		}
		world.push({ id: s.id, machine, tabs });
	}
	return { ok: true, world };
}

export const HC_APP_LS_PACKET = `${JSON.stringify({ ls: true })}\n`;

export function buildHcAppMovePacket(tab: string, index: number): string {
	return `${JSON.stringify({ do: "tab.move", args: { id: tab, index } })}\n`;
}

function describeOutcome(outcome: Exclude<HcSocketOutcome, { kind: "reply" }>): string {
	return "code" in outcome ? `${outcome.kind}: ${outcome.code}` : outcome.kind;
}

async function readWorld(
	call: HcSocketCall,
	timeoutMs: number,
): Promise<{ ok: true; world: HcAppWorld } | { ok: false; reported: string }> {
	const outcome = await call(HC_APP_LS_PACKET, timeoutMs);
	if (outcome.kind !== "reply") return { ok: false, reported: boundHcDiagnostic(describeOutcome(outcome)) };
	return readHcAppWorld(outcome.line);
}

/** The caller's App seat: its space, as its own core record names it, and its tab, as the App shows it. */
export interface HcAppSeat {
	readonly space: string;
	readonly tab: string;
}

/**
 * What a caller's own core record says of its App seat: `herdr.space`, required, and `herdr.tab` when
 * set. A terminal the App opened carries both (herdr-app `window.rs:2877 @ v0.1.21`); a terminal the
 * App ADOPTED by its space label alone carries no tab label (`[측정 2026-12-09, App 0.1.21]`: the
 * adopted `t4` read `herdr.space` and `where` only), and that is how a sibling this module placed is
 * seated, so it may call again. Empty is unset, as the App reads it (`window.rs:2660-2661`).
 */
export function readHcCallerSeat(
	callerRecord: Readonly<Record<string, unknown>>,
): { readonly space: string; readonly tab: string | null } | null {
	const labels = callerRecord.labels;
	if (!isRecord(labels)) return null;
	const space = labels[HC_APP_SPACE_LABEL];
	const tab = labels[HC_APP_TAB_LABEL];
	if (typeof space !== "string" || space === "") return null;
	if (tab !== undefined && typeof tab !== "string") return null;
	return { space, tab: tab === undefined || tab === "" ? null : tab };
}

/**
 * The caller's tab in this App: exactly one tab of the local space its record names that holds the
 * caller's terminal, and, when the record names a tab too, that tab.
 */
export function locateHcAppCaller(
	world: HcAppWorld,
	seat: { readonly space: string; readonly tab: string | null },
	callerTerminal: string,
):
	| { readonly ok: true; readonly index: number; readonly tab: string }
	| { readonly ok: false; readonly reason: "hc-app-caller-not-shown" | "hc-app-caller-ambiguous" } {
	const hits: { index: number; tab: string }[] = [];
	for (const space of world) {
		if (space.machine !== null || space.id !== seat.space) continue;
		space.tabs.forEach((tab, i) => {
			if ((seat.tab === null || tab.id === seat.tab) && tab.terminals.some((t) => t.terminal === callerTerminal)) {
				hits.push({ index: i + 1, tab: tab.id });
			}
		});
	}
	if (hits.length === 0) return { ok: false, reason: "hc-app-caller-not-shown" };
	if (hits.length > 1) return { ok: false, reason: "hc-app-caller-ambiguous" };
	return { ok: true, ...hits[0] };
}

export type HcAppSighting =
	| { readonly state: "absent" }
	| { readonly state: "ambiguous" }
	| { readonly state: "elsewhere"; readonly space: string; readonly tab: string }
	| { readonly state: "bound"; readonly tab: string; readonly index: number };

/**
 * Does this App show THIS launch? A local tab holding a terminal with both the address the core
 * returned and the name this launch minted. The address alone is any core's `t15`; the name alone is
 * not where it is shown.
 */
export function locateHcAppLaunched(world: HcAppWorld, space: string, terminal: string, name: string): HcAppSighting {
	const hits: { space: string; tab: string; index: number }[] = [];
	for (const s of world) {
		if (s.machine !== null) continue;
		s.tabs.forEach((tab, i) => {
			if (tab.terminals.some((t) => t.terminal === terminal && t.name === name)) {
				hits.push({ space: s.id, tab: tab.id, index: i + 1 });
			}
		});
	}
	if (hits.length === 0) return { state: "absent" };
	if (hits.length > 1) return { state: "ambiguous" };
	const hit = hits[0];
	return hit.space === space ? { state: "bound", tab: hit.tab, index: hit.index } : { state: "elsewhere", ...hit };
}

/**
 * The `tab.move` index (1-based) that puts the launched tab right after the caller's. The App removes
 * the tab first and inserts it at `index - 1`, clamped (`[herdr-app model.rs:202-209]`), so a tab that
 * sits before the caller's takes the caller's own position.
 */
export function hcAppMoveIndex(launchedIndex: number, callerIndex: number): number {
	return launchedIndex < callerIndex ? callerIndex : callerIndex + 1;
}

function selectedTab(world: HcAppWorld, space: string): string | null {
	const s = world.find((x) => x.machine === null && x.id === space);
	return s?.tabs.find((t) => t.active)?.id ?? null;
}

// ── before the write ───────────────────────────────────────────────────────────────────────────

/**
 * The App seat admission: the caller's own core record names the App's space and tab, and the named
 * App shows the caller there. Its only output to the write is the one space label.
 */
export async function admitHcAppCaller(
	input: {
		readonly socketPath: string;
		readonly callerTerminal: string;
		readonly callerRecord: Readonly<Record<string, unknown>>;
	},
	deps: Pick<HcAppDeps, "appSocket">,
): Promise<
	| { readonly ok: true; readonly seat: HcAppSeat; readonly labels: Readonly<Record<string, string>> }
	| { readonly ok: false; readonly reason: HcAppRejectReason; readonly reported?: string }
> {
	const named = readHcCallerSeat(input.callerRecord);
	if (named === null) return { ok: false, reason: "hc-app-caller-unseated" };
	const read = await readWorld(deps.appSocket(input.socketPath), HC_APP_READ_TIMEOUT_MS);
	if (!read.ok) return { ok: false, reason: "hc-app-endpoint-unavailable", reported: read.reported };
	const located = locateHcAppCaller(read.world, named, input.callerTerminal);
	if (!located.ok) return located;
	const seat = { space: named.space, tab: located.tab };
	return { ok: true, seat, labels: { [HC_APP_SPACE_LABEL]: seat.space } };
}

// ── after the write ────────────────────────────────────────────────────────────────────────────

/**
 * What the App was SEEN to do with this launch. Every outcome is a view, read from the App's own
 * listing; none of them is an address or a liveness answer, and none undoes the launch.
 *   adjacent         a read showed this launch alone in its tab, right after the caller's tab, which
 *                    still held the caller (moved, or already there)
 *   unbound          this App did not show this launch's address and name inside the window
 *   elsewhere        it showed it, in another space: nothing was moved
 *   ambiguous        it showed it more than once, or in a layout that repeats a space or tab id:
 *                    nothing was moved
 *   shared-tab       it showed it in a tab that holds other terminals too: nothing was moved, since
 *                    moving the tab moves them
 *   caller-gone      it showed it, but no tab of that space by the caller's id still held the caller:
 *                    nothing was moved
 *   move-not-applied the one move was refused by the App, or never reached it
 *   move-unobserved  the one move was sent (answered ok, or not answered); no read in the window
 *                    showed it adjacent as above
 */
export type HcAppPlacement =
	| {
			readonly outcome: "adjacent";
			readonly moved: boolean;
			readonly tab: string;
			readonly callerTab: string;
			readonly selectedBefore: string | null;
			readonly selectedAfter: string | null;
	  }
	| { readonly outcome: "unbound"; readonly reported?: string }
	| { readonly outcome: "elsewhere"; readonly space: string; readonly tab: string }
	| { readonly outcome: "ambiguous" }
	| { readonly outcome: "shared-tab"; readonly tab: string; readonly terminals: number }
	| { readonly outcome: "caller-gone"; readonly tab: string }
	| { readonly outcome: "move-not-applied"; readonly tab: string; readonly reported: string }
	| {
			readonly outcome: "move-unobserved";
			readonly tab: string;
			readonly reply: "ok" | "unknown";
			readonly reported?: string;
	  };

type MoveReply =
	| { readonly kind: "ok" }
	| { readonly kind: "not-applied"; readonly reported: string }
	| { readonly kind: "unknown"; readonly reported: string };

function classifyMoveReply(outcome: HcSocketOutcome): MoveReply {
	if (outcome.kind === "connect-failed") {
		return { kind: "not-applied", reported: boundHcDiagnostic(describeOutcome(outcome)) };
	}
	if (outcome.kind !== "reply") return { kind: "unknown", reported: boundHcDiagnostic(describeOutcome(outcome)) };
	let parsed: unknown;
	try {
		parsed = JSON.parse(outcome.line);
	} catch {
		return { kind: "unknown", reported: "the reply could not be read" };
	}
	// The App queues a control line before it waits 5 s for its window, and never takes it back; this
	// error means "not answered in time", not "not done" (`[herdr-app control.rs:44-49 @ v0.1.21]`).
	if (isRecord(parsed) && parsed.error === HC_APP_WINDOW_TIMEOUT_ERROR) {
		return { kind: "unknown", reported: boundHcDiagnostic(`app: ${HC_APP_WINDOW_TIMEOUT_ERROR}`) };
	}
	if (isRecord(parsed) && typeof parsed.error === "string") {
		return { kind: "not-applied", reported: boundHcDiagnostic(`app: ${parsed.error}`) };
	}
	return isRecord(parsed) && parsed.ok === true
		? { kind: "ok" }
		: { kind: "unknown", reported: "the reply is not an answer" };
}

/** One listing, judged whole: where this launch is, whether its tab is its own, where the caller is. */
type HcAppView =
	| { readonly kind: "absent" }
	| { readonly kind: "decided"; readonly placement: HcAppPlacement }
	| { readonly kind: "seen"; readonly tab: string; readonly index: number; readonly callerIndex: number };

function viewHcApp(
	world: HcAppWorld,
	input: {
		readonly seat: HcAppSeat;
		readonly callerTerminal: string;
		readonly terminal: string;
		readonly name: string;
	},
): HcAppView {
	const sighting = locateHcAppLaunched(world, input.seat.space, input.terminal, input.name);
	if (sighting.state === "absent") return { kind: "absent" };
	if (sighting.state === "ambiguous") return { kind: "decided", placement: { outcome: "ambiguous" } };
	if (sighting.state === "elsewhere") {
		return { kind: "decided", placement: { outcome: "elsewhere", space: sighting.space, tab: sighting.tab } };
	}
	// One listing, one space and one tab per id: a layout that repeats either is not judged.
	const spaces = world.filter((x) => x.machine === null && x.id === input.seat.space);
	const tabs = spaces.length === 1 ? spaces[0].tabs : [];
	if (spaces.length !== 1 || new Set(tabs.map((t) => t.id)).size !== tabs.length)
		return { kind: "decided", placement: { outcome: "ambiguous" } };
	const own = tabs[sighting.index - 1];
	if (own.terminals.length !== 1) {
		return {
			kind: "decided",
			placement: { outcome: "shared-tab", tab: sighting.tab, terminals: own.terminals.length },
		};
	}
	const callerAt = tabs.findIndex(
		(t) => t.id === input.seat.tab && t.terminals.some((x) => x.terminal === input.callerTerminal),
	);
	if (callerAt === -1) return { kind: "decided", placement: { outcome: "caller-gone", tab: sighting.tab } };
	return { kind: "seen", tab: sighting.tab, index: sighting.index, callerIndex: callerAt + 1 };
}

/**
 * Read until `until` (the deps clock), each read cut to what is left of the window; a listing that
 * arrives after it decides nothing. `judge` returns a value to stop with, or undefined to read again.
 */
async function readUntil<T>(
	call: HcSocketCall,
	deps: Pick<HcAppDeps, "now" | "sleep">,
	until: number,
	judge: (world: HcAppWorld) => T | undefined,
): Promise<{ readonly done: true; readonly value: T } | { readonly done: false; readonly reported?: string }> {
	let reported: string | undefined;
	for (;;) {
		const left = until - deps.now();
		if (left <= 0) return reported === undefined ? { done: false } : { done: false, reported };
		const read = await readWorld(call, Math.min(HC_APP_READ_TIMEOUT_MS, left));
		if (!read.ok) reported = read.reported;
		else if (deps.now() < until) {
			const value = judge(read.world);
			if (value !== undefined) return { done: true, value };
		}
		const wait = Math.min(HC_APP_POLL_MS, until - deps.now());
		if (wait > 0) await deps.sleep(wait);
	}
}

export async function observeHcAppPlacement(
	input: {
		readonly socketPath: string;
		readonly seat: HcAppSeat;
		readonly callerTerminal: string;
		readonly terminal: string;
		readonly name: string;
	},
	deps: Pick<HcAppDeps, "appSocket" | "now" | "sleep">,
): Promise<HcAppPlacement> {
	const call = deps.appSocket(input.socketPath);
	const { space, tab: callerTab } = input.seat;

	// 1. Until this App shows THIS launch. Reads only.
	const bound = await readUntil(call, deps, deps.now() + HC_APP_BIND_WINDOW_MS, (world) => {
		const view = viewHcApp(world, input);
		return view.kind === "absent" ? undefined : { world, view };
	});
	if (!bound.done)
		return bound.reported === undefined ? { outcome: "unbound" } : { outcome: "unbound", reported: bound.reported };
	const { world: first, view } = bound.value;
	if (view.kind !== "seen") return view.kind === "decided" ? view.placement : { outcome: "unbound" };

	// 2. Already right after the caller's tab: nothing to write.
	const selectedBefore = selectedTab(first, space);
	if (view.index === view.callerIndex + 1) {
		return {
			outcome: "adjacent",
			moved: false,
			tab: view.tab,
			callerTab,
			selectedBefore,
			selectedAfter: selectedBefore,
		};
	}

	// 3. The ONE App write, judged on that same listing. Never resent; its reply is not the placement.
	const moveReply = classifyMoveReply(
		await call(buildHcAppMovePacket(view.tab, hcAppMoveIndex(view.index, view.callerIndex)), HC_APP_READ_TIMEOUT_MS),
	);
	if (moveReply.kind === "not-applied") {
		return { outcome: "move-not-applied", tab: view.tab, reported: moveReply.reported };
	}

	// 4. The readback decides: the same lone tab, right after the caller's tab, which still holds the caller.
	const settled = await readUntil(call, deps, deps.now() + HC_APP_SETTLE_WINDOW_MS, (world) => {
		const now = viewHcApp(world, input);
		return now.kind === "seen" && now.tab === view.tab && now.index === now.callerIndex + 1 ? world : undefined;
	});
	if (settled.done) {
		return {
			outcome: "adjacent",
			moved: true,
			tab: view.tab,
			callerTab,
			selectedBefore,
			selectedAfter: selectedTab(settled.value, space),
		};
	}
	const why = moveReply.kind === "unknown" ? moveReply.reported : settled.reported;
	return why === undefined
		? { outcome: "move-unobserved", tab: view.tab, reply: moveReply.kind }
		: { outcome: "move-unobserved", tab: view.tab, reply: moveReply.kind, reported: why };
}
