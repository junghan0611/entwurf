/**
 * hc-app-placement — the opt-in Herdr App placement of an hc fresh call (#182), proven beside the module.
 *
 * Deterministic. The App is a scripted table of replies in call order; an UNSCRIPTED request fails the
 * test, so a read or a move that happens when it should not have is a failure. The clock is a counter
 * that only `sleep` advances. The two listings below are the App's own `ls` replies RECORDED on a
 * test-owned App 0.1.21 / Core 0.1.23 on 2026-12-09 (oracle): `ADOPTED` right after a labelled
 * terminal `t4` named `n182` was adopted at the end of `[A,B,C]` with B selected, and `MOVED` after
 * `tab.move {id:"adopt:tb:t4", index:2}`. The move-index oracle is an independent re-statement of the
 * App's `move_tab` (herdr-app model.rs:202-209: remove, then insert at `index - 1`, clamped).
 *
 *   HCA-ENDPOINT-EXPLICIT       only ENTWURF_HC_APP_SOCKET names the App; unset is standalone; nothing is derived
 *   HCA-LISTING-SHAPE           the recorded listing reads; an App error, junk or an unknown shape does not
 *   HCA-CALLER-SEAT-TUPLE       the space label, the tab label when set, and one local tab holding the caller
 *   HCA-BIND-BY-THIS-LAUNCH     this launch is seen only by its address AND its minted name, in a local space
 *   HCA-MOVE-INDEX-ORACLE       the index puts the tab right after the caller's from every start position
 *   HCA-ADMISSION-LABELS        a seated, shown caller yields exactly the space label; else a named refusal
 *   HCA-ONE-MOVE-AFTER-BIND     nothing moves before this launch is seen; at most one move, never resent
 *   HCA-READBACK-DECIDES        a move reply is not a placement; only a read that shows adjacency is one
 *   HCA-SHARED-TAB-NOT-MOVED    a tab that holds other terminals too is never moved, beside the caller or not
 *   HCA-SEAT-RECHECKED          the caller's tab must still hold the caller, before the write and in the readback
 *   HCA-PHASE-DEADLINE          each read is cut to its window's remainder; a listing after the window decides nothing
 *   HCA-APP-TIMEOUT-UNKNOWN     the App's own "window did not answer" is not a refusal: the move may run, so read back
 *   HCA-MONOTONIC-CLOCK         the windows are elapsed time: production reads a monotonic clock, not the wall clock
 *   HCA-DUPLICATE-IDS-AMBIGUOUS a listing that repeats a space or tab id is not judged: nothing moves, nothing throws
 *   HCA-NO-OTHER-WRITE          the module asks the App for a listing and one tab.move, and nothing else
 */

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
	admitHcAppCaller,
	buildHcAppMovePacket,
	HC_APP_BIND_WINDOW_MS,
	HC_APP_LS_PACKET,
	HC_APP_POLL_MS,
	HC_APP_PRODUCTION_DEPS,
	HC_APP_READ_TIMEOUT_MS,
	HC_APP_SETTLE_WINDOW_MS,
	HC_APP_SOCKET_ENV,
	type HcAppDeps,
	type HcAppSocketProbe,
	hcAppMoveIndex,
	locateHcAppCaller,
	locateHcAppLaunched,
	observeHcAppPlacement,
	readHcAppWorld,
	readHcCallerSeat,
	resolveHcAppEndpoint,
} from "./hc-app-placement.ts";
import type { HcSocketOutcome } from "./hc-launch.ts";

const ADOPTED = `{"spaces":[{"id":"sp463edd3a1e9ca369222bcda4309b3c1c","name":"t182","folder":"/var/tmp/hc182.Vj6C/home","machine":null,"active":true,"tabs":[{"id":"tb31c6346aaeb5d4c4bbb54c7c4e75e9de","name":"A","active":false,"settled":false,"terminals":[{"terminal":"t1","pane":"p4f5c0c83fa48353f19dd725431147582","status":null,"app":null,"name":null,"sub_agents":[]}]},{"id":"tb2b67a562af7d3f03351c8a4426bc7756","name":"B","active":true,"settled":false,"terminals":[{"terminal":"t2","pane":"p20647fd951e2a6b610cb96722d0fa0e1","status":null,"app":null,"name":null,"sub_agents":[]}]},{"id":"tb1a005b8118941607e2346a6f205a4ca7","name":"C","active":false,"settled":false,"terminals":[{"terminal":"t3","pane":"pe673732d3220b24b4271521b0b15475b","status":null,"app":null,"name":null,"sub_agents":[]}]},{"id":"adopt:tb:t4","name":"4","active":false,"settled":false,"terminals":[{"terminal":"t4","pane":"adopt:p:t4","status":null,"app":null,"name":"n182","sub_agents":[]}]}]}],"recent":[]}`;
const MOVED = `{"spaces":[{"id":"sp463edd3a1e9ca369222bcda4309b3c1c","name":"t182","folder":"/var/tmp/hc182.Vj6C/home","machine":null,"active":true,"tabs":[{"id":"tb31c6346aaeb5d4c4bbb54c7c4e75e9de","name":"A","active":false,"settled":false,"terminals":[{"terminal":"t1","pane":"p4f5c0c83fa48353f19dd725431147582","status":null,"app":null,"name":null,"sub_agents":[]}]},{"id":"adopt:tb:t4","name":"2","active":false,"settled":false,"terminals":[{"terminal":"t4","pane":"adopt:p:t4","status":null,"app":null,"name":"n182","sub_agents":[]}]},{"id":"tb2b67a562af7d3f03351c8a4426bc7756","name":"B","active":true,"settled":false,"terminals":[{"terminal":"t2","pane":"p20647fd951e2a6b610cb96722d0fa0e1","status":null,"app":null,"name":null,"sub_agents":[]}]},{"id":"tb1a005b8118941607e2346a6f205a4ca7","name":"C","active":false,"settled":false,"terminals":[{"terminal":"t3","pane":"pe673732d3220b24b4271521b0b15475b","status":null,"app":null,"name":null,"sub_agents":[]}]}]}],"recent":[]}`;

const SP = "sp463edd3a1e9ca369222bcda4309b3c1c";
const TAB_A = "tb31c6346aaeb5d4c4bbb54c7c4e75e9de";
const TAB_B = "tb2b67a562af7d3f03351c8a4426bc7756";
const TAB_N = "adopt:tb:t4";
const SEAT = { space: SP, tab: TAB_A };
const APP_SOCKET = "/run/user/1000/herdr-app-test/herdr-app.sock";

/** The recorded listing as an object, before anything was adopted, and edited copies of it. */
type Listing = {
	spaces: {
		id: string;
		machine: string | null;
		tabs: { id: string; active: boolean; terminals: { terminal: string; name: string | null }[] }[];
	}[];
};
const adopted = (): Listing => JSON.parse(ADOPTED) as Listing;
const beforeAdoption = (): Listing => {
	const l = adopted();
	l.spaces[0].tabs = l.spaces[0].tabs.filter((t) => t.id !== TAB_N);
	return l;
};
const line = (value: unknown): HcSocketOutcome => ({
	kind: "reply",
	line: typeof value === "string" ? value : JSON.stringify(value),
});

type AppReply = HcSocketOutcome | ((request: string, at: { advance: (ms: number) => void }) => HcSocketOutcome);

/**
 * A scripted App: replies in order, a request past the script throws. Time moves in sleep, and in a
 * reply that says it took long (`advance`). Each request's timeout is recorded.
 */
function app(replies: AppReply[]): { deps: HcAppDeps; requests: string[]; paths: string[]; timeouts: number[] } {
	const requests: string[] = [];
	const paths: string[] = [];
	const timeouts: number[] = [];
	let clock = 0;
	const deps: HcAppDeps = {
		probe: () => {
			throw new Error("probe reached");
		},
		appSocket: (socketPath) => {
			paths.push(socketPath);
			return async (request, timeoutMs) => {
				const next = replies[requests.length];
				requests.push(request);
				timeouts.push(timeoutMs);
				if (next === undefined) throw new Error(`unscripted App request: ${request.trim()}`);
				return typeof next === "function"
					? next(request, {
							advance: (ms) => {
								clock += ms;
							},
						})
					: next;
			};
		},
		now: () => clock,
		sleep: async (ms) => {
			clock += ms;
		},
	};
	return { deps, requests, paths, timeouts };
}

/** The App's move_tab, restated: remove the tab, insert it at index - 1, clamped to the end. */
function appMoveTab(tabs: readonly string[], id: string, index: number): string[] {
	const out = [...tabs];
	const from = out.indexOf(id);
	const [tab] = out.splice(from, 1);
	out.splice(Math.min(Math.max(index - 1, 0), out.length), 0, tab);
	return out;
}

const moves = (requests: string[]) => requests.filter((r) => r.includes('"tab.move"'));
const observeInput = { socketPath: APP_SOCKET, seat: SEAT, callerTerminal: "t1", terminal: "t4", name: "n182" };

describe("hc-app-placement", () => {
	it("[QK:HCA-ENDPOINT-EXPLICIT] only ENTWURF_HC_APP_SOCKET names the App; unset is standalone; nothing is derived", () => {
		const probed: string[] = [];
		const probe =
			(kind: ReturnType<HcAppSocketProbe>): HcAppSocketProbe =>
			(p) => {
				probed.push(p);
				return kind;
			};
		// Unset or empty: standalone, and nothing is looked at — not the App's home, not its default.
		for (const env of [
			{},
			{ [HC_APP_SOCKET_ENV]: "" },
			{ HERDR_APP_HOME: "/home/op/.config/herdr-app", XDG_CONFIG_HOME: "/home/op/.config" },
		] as NodeJS.ProcessEnv[]) {
			expect(resolveHcAppEndpoint(env, probe("socket"))).toEqual({ mode: "standalone" });
		}
		expect(probed).toEqual([]);
		for (const bad of ["herdr-app.sock", "./herdr-app.sock", "/a\0b"]) {
			expect(resolveHcAppEndpoint({ [HC_APP_SOCKET_ENV]: bad }, probe("socket"))).toEqual({
				mode: "reject",
				reason: "hc-app-socket-malformed",
				reported: "not an absolute path",
			});
		}
		expect(probed).toEqual([]);
		expect(resolveHcAppEndpoint({ [HC_APP_SOCKET_ENV]: APP_SOCKET }, probe("absent"))).toEqual({
			mode: "reject",
			reason: "hc-app-endpoint-unavailable",
			reported: "no such path",
		});
		expect(resolveHcAppEndpoint({ [HC_APP_SOCKET_ENV]: APP_SOCKET }, probe("other"))).toEqual({
			mode: "reject",
			reason: "hc-app-endpoint-unavailable",
			reported: "not a unix socket",
		});
		expect(resolveHcAppEndpoint({ [HC_APP_SOCKET_ENV]: APP_SOCKET }, probe("socket"))).toEqual({
			mode: "app",
			socketPath: APP_SOCKET,
		});
		expect(probed).toEqual([APP_SOCKET, APP_SOCKET, APP_SOCKET]);
	});

	it("[QK:HCA-LISTING-SHAPE] the recorded listing reads; an App error, junk or an unknown shape does not", () => {
		const read = readHcAppWorld(ADOPTED);
		expect(read.ok).toBe(true);
		if (read.ok) {
			expect(read.world.map((s) => [s.id, s.machine, s.tabs.map((t) => t.id)])).toEqual([
				[SP, null, [TAB_A, TAB_B, "tb1a005b8118941607e2346a6f205a4ca7", TAB_N]],
			]);
			expect(read.world[0].tabs[3].terminals).toEqual([{ terminal: "t4", name: "n182" }]);
		}
		expect(readHcAppWorld(JSON.stringify({ error: "no window" }))).toEqual({ ok: false, reported: "app: no window" });
		for (const junk of ["", "not json", "[]", "{}", '{"spaces":{}}', '{"spaces":[{"id":1,"tabs":[]}]}']) {
			expect(readHcAppWorld(junk).ok, junk).toBe(false);
		}
		const noActive = adopted() as unknown as { spaces: { tabs: Record<string, unknown>[] }[] };
		delete noActive.spaces[0].tabs[0].active;
		expect(readHcAppWorld(JSON.stringify(noActive)).ok).toBe(false);
		const badName = adopted() as unknown as { spaces: { tabs: { terminals: Record<string, unknown>[] }[] }[] };
		badName.spaces[0].tabs[0].terminals[0].name = 7;
		expect(readHcAppWorld(JSON.stringify(badName)).ok).toBe(false);
	});

	it("[QK:HCA-CALLER-SEAT-TUPLE] the space label, the tab label when set, and exactly one local tab holding the caller", () => {
		expect(readHcCallerSeat({ labels: { "herdr.space": SP, "herdr.tab": TAB_A, where: "t182 / A" } })).toEqual(SEAT);
		// Adopted by its space label alone, as the recorded t4 was: seated, its tab is the App's to show.
		const adoptedRecord = { labels: { "herdr.space": SP, where: "t182 / 4" } };
		expect(readHcCallerSeat(adoptedRecord)).toEqual({ space: SP, tab: null });
		expect(readHcCallerSeat({ labels: { "herdr.space": SP, "herdr.tab": "" } })).toEqual({ space: SP, tab: null });
		for (const record of [
			{},
			{ labels: null },
			{ labels: { "herdr.tab": TAB_A } },
			{ labels: { "herdr.space": "", "herdr.tab": TAB_A } },
			{ labels: { "herdr.space": 7 } },
			{ labels: { "herdr.space": SP, "herdr.tab": 3 } },
			{ labels: { where: "t182 / A" } },
		]) {
			expect(readHcCallerSeat(record), JSON.stringify(record)).toBe(null);
		}
		const read = readHcAppWorld(ADOPTED);
		if (!read.ok) throw new Error("fixture");
		expect(locateHcAppCaller(read.world, SEAT, "t1")).toEqual({ ok: true, index: 1, tab: TAB_A });
		// No tab label: the one tab of that space that holds the caller — the adopted sibling calling again.
		expect(locateHcAppCaller(read.world, { space: SP, tab: null }, "t4")).toEqual({ ok: true, index: 4, tab: TAB_N });
		// The caller's terminal in another tab, a space id from somewhere else, another terminal: not shown.
		expect(locateHcAppCaller(read.world, { space: SP, tab: TAB_B }, "t1")).toEqual({
			ok: false,
			reason: "hc-app-caller-not-shown",
		});
		expect(locateHcAppCaller(read.world, { space: "sp-other", tab: null }, "t1")).toEqual({
			ok: false,
			reason: "hc-app-caller-not-shown",
		});
		expect(locateHcAppCaller(read.world, SEAT, "t9")).toEqual({ ok: false, reason: "hc-app-caller-not-shown" });
		// A remote machine's space is another core's: never the caller's, whatever its ids say.
		const remote = adopted();
		remote.spaces[0].machine = "nuc";
		const rr = readHcAppWorld(JSON.stringify(remote));
		if (!rr.ok) throw new Error("fixture");
		expect(locateHcAppCaller(rr.world, SEAT, "t1")).toEqual({ ok: false, reason: "hc-app-caller-not-shown" });
		expect(locateHcAppCaller(rr.world, { space: SP, tab: null }, "t1")).toEqual({
			ok: false,
			reason: "hc-app-caller-not-shown",
		});
		// The same terminal shown twice, by one seat or (with no tab label) in two tabs: no tab is chosen.
		const twice = adopted();
		twice.spaces.push(JSON.parse(JSON.stringify(twice.spaces[0])));
		const tr = readHcAppWorld(JSON.stringify(twice));
		if (!tr.ok) throw new Error("fixture");
		expect(locateHcAppCaller(tr.world, SEAT, "t1")).toEqual({ ok: false, reason: "hc-app-caller-ambiguous" });
		const split = adopted();
		split.spaces[0].tabs[2].terminals.push({ terminal: "t4", name: null });
		const sr = readHcAppWorld(JSON.stringify(split));
		if (!sr.ok) throw new Error("fixture");
		expect(locateHcAppCaller(sr.world, { space: SP, tab: null }, "t4")).toEqual({
			ok: false,
			reason: "hc-app-caller-ambiguous",
		});
	});

	it("[QK:HCA-BIND-BY-THIS-LAUNCH] this launch is seen only by its address AND its minted name, in a local space", () => {
		const world = (l: Listing) => {
			const r = readHcAppWorld(JSON.stringify(l));
			if (!r.ok) throw new Error("fixture");
			return r.world;
		};
		expect(locateHcAppLaunched(world(adopted()), SP, "t4", "n182")).toEqual({ state: "bound", tab: TAB_N, index: 4 });
		// The address alone is any core's t4; the name alone is not where it is shown.
		expect(locateHcAppLaunched(world(adopted()), SP, "t4", "entwurf-fresh-other")).toEqual({ state: "absent" });
		expect(locateHcAppLaunched(world(adopted()), SP, "t5", "n182")).toEqual({ state: "absent" });
		const unnamed = adopted();
		unnamed.spaces[0].tabs[3].terminals[0].name = null;
		expect(locateHcAppLaunched(world(unnamed), SP, "t4", "n182")).toEqual({ state: "absent" });
		expect(locateHcAppLaunched(world(beforeAdoption()), SP, "t4", "n182")).toEqual({ state: "absent" });
		// Seen in another local space: elsewhere. Seen only on a remote machine: not this launch.
		expect(locateHcAppLaunched(world(adopted()), "sp-caller", "t4", "n182")).toEqual({
			state: "elsewhere",
			space: SP,
			tab: TAB_N,
			index: 4,
		});
		const remote = adopted();
		remote.spaces[0].machine = "nuc";
		expect(locateHcAppLaunched(world(remote), SP, "t4", "n182")).toEqual({ state: "absent" });
		const twice = adopted();
		twice.spaces[0].tabs[2].terminals.push({ terminal: "t4", name: "n182" });
		expect(locateHcAppLaunched(world(twice), SP, "t4", "n182")).toEqual({ state: "ambiguous" });
	});

	it("[QK:HCA-MOVE-INDEX-ORACLE] the index puts the tab right after the caller's from every start position", () => {
		for (let n = 2; n <= 7; n++) {
			const tabs = Array.from({ length: n }, (_, i) => `x${i + 1}`);
			for (let caller = 1; caller <= n; caller++) {
				for (let launched = 1; launched <= n; launched++) {
					if (launched === caller) continue;
					const after = appMoveTab(tabs, tabs[launched - 1], hcAppMoveIndex(launched, caller));
					expect(after.indexOf(tabs[launched - 1]), `${n}:${caller}:${launched}`).toBe(
						after.indexOf(tabs[caller - 1]) + 1,
					);
					// Every other tab keeps its relative order.
					const rest = (xs: string[]) => xs.filter((x) => x !== tabs[launched - 1]);
					expect(rest(after)).toEqual(rest(tabs));
				}
			}
		}
		// The recorded case: A at 1, the adopted tab at 4 → index 2 → the recorded MOVED order.
		expect(hcAppMoveIndex(4, 1)).toBe(2);
		const order = (l: string) => (JSON.parse(l) as Listing).spaces[0].tabs.map((t) => t.id);
		expect(appMoveTab(order(ADOPTED), TAB_N, 2)).toEqual(order(MOVED));
	});

	it("[QK:HCA-ADMISSION-LABELS] a seated, shown caller yields exactly the space label; else a named refusal", async () => {
		const seated = { address: "t1", state: "live", labels: { "herdr.space": SP, "herdr.tab": TAB_A } };
		const shown = app([line(ADOPTED)]);
		expect(
			await admitHcAppCaller({ socketPath: APP_SOCKET, callerTerminal: "t1", callerRecord: seated }, shown.deps),
		).toEqual({
			ok: true,
			seat: SEAT,
			labels: { "herdr.space": SP },
		});
		expect(shown.requests).toEqual([HC_APP_LS_PACKET]);
		expect(shown.paths).toEqual([APP_SOCKET]);

		const unseated = app([]);
		expect(
			await admitHcAppCaller(
				{ socketPath: APP_SOCKET, callerTerminal: "t1", callerRecord: { address: "t1", state: "live", labels: {} } },
				unseated.deps,
			),
		).toEqual({ ok: false, reason: "hc-app-caller-unseated" });
		expect(unseated.requests).toEqual([]);

		for (const [outcome, reported] of [
			[{ kind: "connect-failed", code: "ENOENT" }, "connect-failed: ENOENT"],
			[{ kind: "timeout" }, "timeout"],
			[line({ error: "no window" }), "app: no window"],
			[line("junk"), "the reply could not be read"],
		] as [HcSocketOutcome, string][]) {
			const down = app([outcome]);
			expect(
				await admitHcAppCaller({ socketPath: APP_SOCKET, callerTerminal: "t1", callerRecord: seated }, down.deps),
			).toEqual({
				ok: false,
				reason: "hc-app-endpoint-unavailable",
				reported,
			});
		}
		const elsewhere = app([line(ADOPTED)]);
		expect(
			await admitHcAppCaller({ socketPath: APP_SOCKET, callerTerminal: "t9", callerRecord: seated }, elsewhere.deps),
		).toEqual({
			ok: false,
			reason: "hc-app-caller-not-shown",
		});
	});

	it("[QK:HCA-ONE-MOVE-AFTER-BIND] nothing moves before this launch is seen; at most one move, never resent", async () => {
		// The recorded run: not yet adopted, adopted at the end, one move, the recorded result.
		const recorded = app([line(beforeAdoption()), line(ADOPTED), line({ ok: true }), line(MOVED)]);
		const placed = await observeHcAppPlacement(observeInput, recorded.deps);
		expect(placed).toEqual({
			outcome: "adjacent",
			moved: true,
			tab: TAB_N,
			callerTab: TAB_A,
			selectedBefore: TAB_B,
			selectedAfter: TAB_B,
		});
		expect(recorded.requests).toEqual([
			HC_APP_LS_PACKET,
			HC_APP_LS_PACKET,
			buildHcAppMovePacket(TAB_N, 2),
			HC_APP_LS_PACKET,
		]);
		expect(buildHcAppMovePacket(TAB_N, 2)).toBe('{"do":"tab.move","args":{"id":"adopt:tb:t4","index":2}}\n');

		// Never shown: unbound after the window, and no move at all.
		const reads = Math.ceil(HC_APP_BIND_WINDOW_MS / HC_APP_POLL_MS);
		const never = app(Array.from({ length: reads }, () => line(beforeAdoption())));
		expect(await observeHcAppPlacement(observeInput, never.deps)).toEqual({ outcome: "unbound" });
		expect(moves(never.requests)).toEqual([]);
		expect(never.requests.length).toBe(reads);
		const down = app(
			Array.from({ length: reads }, () => ({ kind: "connect-failed", code: "ENOENT" }) as HcSocketOutcome),
		);
		expect(await observeHcAppPlacement(observeInput, down.deps)).toEqual({
			outcome: "unbound",
			reported: "connect-failed: ENOENT",
		});

		// Already right after the caller's: nothing moves.
		const adjacentAlready = app([line(MOVED)]);
		expect(await observeHcAppPlacement(observeInput, adjacentAlready.deps)).toMatchObject({
			outcome: "adjacent",
			moved: false,
		});
		expect(moves(adjacentAlready.requests)).toEqual([]);

		// Elsewhere, twice, or the caller's tab gone: named, and nothing moves.
		const other = adopted();
		other.spaces[0].id = "sp-someone-else";
		const elsewhere = app([line(other)]);
		expect(await observeHcAppPlacement(observeInput, elsewhere.deps)).toEqual({
			outcome: "elsewhere",
			space: "sp-someone-else",
			tab: TAB_N,
		});
		const twice = adopted();
		twice.spaces[0].tabs[1].terminals.push({ terminal: "t4", name: "n182" });
		const ambiguous = app([line(twice)]);
		expect(await observeHcAppPlacement(observeInput, ambiguous.deps)).toEqual({ outcome: "ambiguous" });
		const gone = adopted();
		gone.spaces[0].tabs = gone.spaces[0].tabs.filter((t) => t.id !== TAB_A);
		const callerGone = app([line(gone)]);
		expect(await observeHcAppPlacement(observeInput, callerGone.deps)).toEqual({ outcome: "caller-gone", tab: TAB_N });
		for (const s of [elsewhere, ambiguous, callerGone]) expect(moves(s.requests)).toEqual([]);
	});

	it("[QK:HCA-READBACK-DECIDES] a move reply is not a placement; only a read that shows adjacency is one", async () => {
		const reads = Math.ceil(3_000 / HC_APP_POLL_MS);
		// ok, and the App kept the old order (a lost layout write): unobserved, one move, not resent.
		const lost = app([line(ADOPTED), line({ ok: true }), ...Array.from({ length: reads }, () => line(ADOPTED))]);
		expect(await observeHcAppPlacement(observeInput, lost.deps)).toEqual({
			outcome: "move-unobserved",
			tab: TAB_N,
			reply: "ok",
		});
		expect(moves(lost.requests).length).toBe(1);
		// No usable answer, and a read then shows it beside the caller's: adjacent.
		const late = app([line(ADOPTED), { kind: "timeout" }, line(ADOPTED), line(MOVED)]);
		expect(await observeHcAppPlacement(observeInput, late.deps)).toMatchObject({ outcome: "adjacent", moved: true });
		expect(moves(late.requests).length).toBe(1);
		const silent = app([
			line(ADOPTED),
			{ kind: "eof-before-newline" },
			...Array.from({ length: reads }, () => line(ADOPTED)),
		]);
		expect(await observeHcAppPlacement(observeInput, silent.deps)).toEqual({
			outcome: "move-unobserved",
			tab: TAB_N,
			reply: "unknown",
			reported: "eof-before-newline",
		});
		// Refused by the App, or never reached it: not applied, no readback, not resent.
		for (const [outcome, reported] of [
			[line({ error: 'no tab "adopt:tb:t4"' }), 'app: no tab "adopt:tb:t4"'],
			[{ kind: "connect-failed", code: "ECONNREFUSED" }, "connect-failed: ECONNREFUSED"],
		] as [HcSocketOutcome, string][]) {
			const refused = app([line(ADOPTED), outcome]);
			expect(await observeHcAppPlacement(observeInput, refused.deps)).toEqual({
				outcome: "move-not-applied",
				tab: TAB_N,
				reported,
			});
			expect(refused.requests.length).toBe(2);
		}
	});

	it("[QK:HCA-SHARED-TAB-NOT-MOVED] a launch shown in a tab with other terminals is never moved, beside the caller or not", async () => {
		// Its own adopted tab, split since: moving it would move t9 too.
		const split = adopted();
		split.spaces[0].tabs[3].terminals.push({ terminal: "t9", name: null });
		const splitApp = app([line(split)]);
		expect(await observeHcAppPlacement(observeInput, splitApp.deps)).toEqual({
			outcome: "shared-tab",
			tab: TAB_N,
			terminals: 2,
		});
		// Shown inside tab B, which already holds t2 and sits right after the caller's: still not its own tab.
		const joined = beforeAdoption();
		joined.spaces[0].tabs[1].terminals.push({ terminal: "t4", name: "n182" });
		const joinedApp = app([line(joined)]);
		expect(await observeHcAppPlacement(observeInput, joinedApp.deps)).toEqual({
			outcome: "shared-tab",
			tab: TAB_B,
			terminals: 2,
		});
		for (const s of [splitApp, joinedApp]) expect(moves(s.requests)).toEqual([]);
	});

	it("[QK:HCA-SEAT-RECHECKED] the caller's tab must still hold the caller and the launch its own tab, before the write and in the readback", async () => {
		// Before the write: tab A is still there, but the caller's terminal is now in C: no move.
		const left = adopted();
		left.spaces[0].tabs[0].terminals = [];
		left.spaces[0].tabs[2].terminals.push({ terminal: "t1", name: null });
		const before = app([line(left)]);
		expect(await observeHcAppPlacement(observeInput, before.deps)).toEqual({ outcome: "caller-gone", tab: TAB_N });
		expect(moves(before.requests)).toEqual([]);
		// In the readback the tab ids line up (A, then N), but A no longer holds the caller: not adjacent.
		const reads = Math.ceil(HC_APP_SETTLE_WINDOW_MS / HC_APP_POLL_MS);
		const callerMoved = JSON.parse(MOVED) as Listing;
		callerMoved.spaces[0].tabs[0].terminals = [{ terminal: "t8", name: null }];
		const stale = app([line(ADOPTED), line({ ok: true }), ...Array.from({ length: reads }, () => line(callerMoved))]);
		expect(await observeHcAppPlacement(observeInput, stale.deps)).toEqual({
			outcome: "move-unobserved",
			tab: TAB_N,
			reply: "ok",
		});
		// In the readback N's tab sits right after A's, but N is no longer alone in it: not adjacent.
		const sharedAfter = JSON.parse(MOVED) as Listing;
		sharedAfter.spaces[0].tabs[1].terminals.push({ terminal: "t9", name: null });
		const shared = app([line(ADOPTED), line({ ok: true }), ...Array.from({ length: reads }, () => line(sharedAfter))]);
		expect(await observeHcAppPlacement(observeInput, shared.deps)).toEqual({
			outcome: "move-unobserved",
			tab: TAB_N,
			reply: "ok",
		});
		for (const s of [stale, shared]) expect(moves(s.requests).length).toBe(1);
	});

	it("[QK:HCA-PHASE-DEADLINE] every read is cut to what is left of its window, and a late listing decides nothing", async () => {
		// Binding: a slow first read, then one cut to the 4.75 s left, which shows the launch only after
		// the window closed. It is not used: unbound, nothing moved.
		const slowBind = app([
			(_r, at) => {
				at.advance(3_000);
				return line(beforeAdoption());
			},
			(_r, at) => {
				at.advance(4_800);
				return line(ADOPTED);
			},
		]);
		expect(await observeHcAppPlacement(observeInput, slowBind.deps)).toEqual({ outcome: "unbound" });
		expect(slowBind.timeouts).toEqual([HC_APP_READ_TIMEOUT_MS, HC_APP_BIND_WINDOW_MS - 3_250]);
		expect(moves(slowBind.requests)).toEqual([]);
		// Readback: the one read is cut to the settle window, and the adjacency it shows arrives too late.
		const slowSettle = app([
			line(ADOPTED),
			line({ ok: true }),
			(_r, at) => {
				at.advance(HC_APP_SETTLE_WINDOW_MS + 100);
				return line(MOVED);
			},
		]);
		expect(await observeHcAppPlacement(observeInput, slowSettle.deps)).toEqual({
			outcome: "move-unobserved",
			tab: TAB_N,
			reply: "ok",
		});
		expect(slowSettle.timeouts).toEqual([HC_APP_READ_TIMEOUT_MS, HC_APP_READ_TIMEOUT_MS, HC_APP_SETTLE_WINDOW_MS]);
	});

	it("[QK:HCA-APP-TIMEOUT-UNKNOWN] the App's own window timeout is not a refusal: one move, then the readback decides", async () => {
		// The App queued the move and answered after 5 s that its window had not; the move ran later.
		const timeout = line({ error: "the window did not answer" });
		const ranLater = app([line(ADOPTED), timeout, line(MOVED)]);
		expect(await observeHcAppPlacement(observeInput, ranLater.deps)).toMatchObject({
			outcome: "adjacent",
			moved: true,
		});
		// …or it did not run in the window: unobserved, reported as the App said it, and not resent.
		const reads = Math.ceil(HC_APP_SETTLE_WINDOW_MS / HC_APP_POLL_MS);
		const never = app([line(ADOPTED), timeout, ...Array.from({ length: reads }, () => line(ADOPTED))]);
		expect(await observeHcAppPlacement(observeInput, never.deps)).toEqual({
			outcome: "move-unobserved",
			tab: TAB_N,
			reply: "unknown",
			reported: "app: the window did not answer",
		});
		for (const s of [ranLater, never]) expect(moves(s.requests).length).toBe(1);
	});

	it("[QK:HCA-MONOTONIC-CLOCK] the windows are elapsed time: production reads a monotonic clock, not the wall clock", () => {
		// The wall clock is set back between two reads; the windows must not see it.
		const wall = vi.spyOn(Date, "now").mockReturnValueOnce(1_000_000).mockReturnValueOnce(1_000);
		const mono = vi.spyOn(performance, "now").mockReturnValueOnce(50).mockReturnValueOnce(51);
		try {
			expect([HC_APP_PRODUCTION_DEPS.now(), HC_APP_PRODUCTION_DEPS.now()]).toEqual([50, 51]);
		} finally {
			wall.mockRestore();
			mono.mockRestore();
		}
	});

	it("[QK:HCA-DUPLICATE-IDS-AMBIGUOUS] a listing that repeats a space or tab id is not judged: nothing moves, nothing throws", async () => {
		// An empty local space with the caller's space id listed first, the real one after it.
		const twoSpaces = adopted();
		twoSpaces.spaces.unshift({ id: SP, machine: null, tabs: [] });
		const spaceApp = app([line(twoSpaces)]);
		expect(await observeHcAppPlacement(observeInput, spaceApp.deps)).toEqual({ outcome: "ambiguous" });
		// One space whose tab ids repeat: the caller's id names two tabs.
		const twoTabs = adopted();
		twoTabs.spaces[0].tabs[2].id = TAB_A;
		const tabApp = app([line(twoTabs)]);
		expect(await observeHcAppPlacement(observeInput, tabApp.deps)).toEqual({ outcome: "ambiguous" });
		for (const s of [spaceApp, tabApp]) expect(moves(s.requests)).toEqual([]);
	});

	it("[QK:HCA-NO-OTHER-WRITE] the module asks the App for a listing and one tab.move, and nothing else", () => {
		const src = fs.readFileSync(path.join(import.meta.dirname, "hc-app-placement.ts"), "utf8");
		const code = src
			.split("\n")
			.filter((l) => !/^\s*(\/\*\*|\*|\/\/)/.test(l))
			.join("\n");
		const verbs = [...code.matchAll(/do: "([a-z_.]+)"/g)].map((m) => m[1]);
		expect(verbs).toEqual(["tab.move"]);
		expect([...code.matchAll(/JSON\.stringify\(\{ (\w+):/g)].map((m) => m[1]).sort()).toEqual(["do", "ls"]);
		for (const forbidden of [
			'"tab.new"',
			'"tab.close"',
			'"space.',
			'"terminal.',
			'"pane.',
			'"app.',
			'"window.',
			"status: true",
			"HERDR_APP_HOME",
			".config/herdr-app",
			"method:",
		]) {
			expect(code.includes(forbidden), forbidden).toBe(false);
		}
		const imports = [...src.matchAll(/^import .* from "([^"]+)";$/gm)].map((m) => m[1]).sort();
		expect(imports).toEqual(["./hc-launch.ts", "node:fs", "node:path"]);
	});
});
