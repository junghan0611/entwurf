/**
 * #183 beside test: the per-core Herdr App connection record and the decision a fresh call makes from
 * it. Every file lives under a private temporary directory; nothing reads or writes the operator's
 * state.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
	decideHcAppConnected,
	type HcAppConnection,
	type HcAppConnectionDeps,
	hcAppConnectionDir,
	readHcAppConnection,
	writeHcAppConnection,
} from "./hc-app-connection.ts";
import type { HcAppDeps } from "./hc-app-placement.ts";
import type { HcSocketOutcome } from "./hc-launch.ts";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "hc-app-conn-"));
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));
let n = 0;
const freshDir = () => path.join(TMP, `state-${n++}`, "entwurf", "hc-app");

// Fake ids: no test may name a core a person runs, so no fixture can meet a real record.
const CORE = { id: "0000000000000000000000000000c183", name: "oracle" };
const OTHER_CORE = { id: "0000000000000000000000000000c813", name: "oracle" };
const APP_SOCKET = "/run/user/1000/herdr-app-test/herdr-app.sock";
const CONNECTED: HcAppConnection = {
	mode: "app",
	appSocket: APP_SOCKET,
	coreId: CORE.id,
	coreName: CORE.name,
	recordedAt: "2026-12-09T12:40:00.000Z",
};
const fileFor = (dir: string, coreId: string) =>
	path.join(dir, `${createHash("sha256").update(coreId).digest("hex")}.json`);

describe("hc-app-connection", () => {
	it("[QK:HCAC-STORE-ROUNDTRIP] one private file per core id, read back whole; no record is not an error", () => {
		const dir = freshDir();
		expect(readHcAppConnection(dir, CORE.id)).toEqual({ ok: true, connection: null });
		const file = writeHcAppConnection(dir, CONNECTED);
		expect(file).toBe(fileFor(dir, CORE.id));
		expect(fs.statSync(file).mode & 0o777).toBe(0o600);
		expect(fs.statSync(dir).mode & 0o777).toBe(0o700);
		expect(readHcAppConnection(dir, CORE.id)).toEqual({ ok: true, connection: CONNECTED });
		// Another core with the same name finds nothing: the id is the key, never the name or a path.
		expect(readHcAppConnection(dir, OTHER_CORE.id)).toEqual({ ok: true, connection: null });
		// `off` overwrites it whole; no temporary file is left behind.
		const off: HcAppConnection = { mode: "standalone", coreId: CORE.id, coreName: CORE.name, recordedAt: "t" };
		writeHcAppConnection(dir, off);
		expect(readHcAppConnection(dir, CORE.id)).toEqual({ ok: true, connection: off });
		expect(fs.readdirSync(dir)).toEqual([path.basename(file)]);
	});

	it("[QK:HCAC-STORE-REFUSES] a link, a file naming another core, or a malformed body is unreadable, never skipped", () => {
		const dir = freshDir();
		writeHcAppConnection(dir, CONNECTED);
		const file = fileFor(dir, CORE.id);
		const body = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
		const cases: [string, string][] = [
			[JSON.stringify({ ...body, coreId: OTHER_CORE.id }), "it names another core"],
			[JSON.stringify({ ...body, v: 2 }), "unknown version 2"],
			[JSON.stringify({ ...body, mode: "auto" }), 'unknown mode "auto"'],
			[JSON.stringify({ ...body, appSocket: "herdr-app.sock" }), "its App socket is not an absolute path"],
			["{", "not JSON"],
		];
		for (const [text, reported] of cases) {
			fs.writeFileSync(file, text);
			expect(readHcAppConnection(dir, CORE.id)).toEqual({ ok: false, reported: `${file}: ${reported}` });
		}
		fs.rmSync(file);
		const elsewhere = path.join(TMP, "elsewhere.json");
		fs.writeFileSync(elsewhere, JSON.stringify(body));
		fs.symlinkSync(elsewhere, file);
		expect(readHcAppConnection(dir, CORE.id)).toEqual({ ok: false, reported: `${file}: a symbolic link` });
	});

	it("[QK:HCAC-DIR] XDG_STATE_HOME when absolute, else the home's .local/state; neither is reported", () => {
		expect(hcAppConnectionDir({ XDG_STATE_HOME: "/x/state" }, () => "/home/op")).toBe("/x/state/entwurf/hc-app");
		expect(hcAppConnectionDir({ XDG_STATE_HOME: "relative" }, () => "/home/op")).toBe(
			"/home/op/.local/state/entwurf/hc-app",
		);
		expect(hcAppConnectionDir({}, () => "")).toBe(null);
	});

	describe("decideHcAppConnected", () => {
		const SP = "sp-caller";
		const seated = { address: "t7", state: "live", labels: { "herdr.space": SP, "herdr.tab": "tb-a" } };
		const unseated = { address: "t7", state: "live" };
		const records = (read: ReturnType<HcAppConnectionDeps["read"]>) => {
			const reads: string[] = [];
			return {
				reads,
				deps: {
					read: (coreId: string) => {
						reads.push(coreId);
						return read;
					},
					where: "/fixture/state/entwurf/hc-app",
				} satisfies HcAppConnectionDeps,
			};
		};
		const app = (probe: "socket" | "absent" | "other", replies: HcSocketOutcome[] = []) => {
			const asked: string[] = [];
			const deps: Pick<HcAppDeps, "probe" | "appSocket"> = {
				probe: () => probe,
				appSocket: (socket) => async (line) => {
					asked.push(socket);
					const next = replies.shift();
					if (next === undefined) throw new Error(`unscripted App request ${line.trim()}`);
					return next;
				},
			};
			return { deps, asked };
		};
		const showing = (terminal: string): HcSocketOutcome => ({
			kind: "reply",
			line: JSON.stringify({
				spaces: [
					{
						id: SP,
						name: "",
						folder: "/",
						machine: null,
						active: true,
						tabs: [
							{
								id: "tb-a",
								name: "",
								active: true,
								settled: false,
								terminals: [{ terminal, pane: "p", status: null, app: null, name: null, sub_agents: [] }],
							},
						],
					},
				],
				recent: [],
			}),
		});
		const input = (callerRecord: Record<string, unknown>) => ({ core: CORE, callerTerminal: "t7", callerRecord });

		it("[QK:HCAC-DECIDE] unseated reads nothing; seated follows the record of its own core", async () => {
			const none = records({ ok: true, connection: null });
			const noApp = app("socket");
			expect(await decideHcAppConnected(input(unseated), none.deps, noApp.deps)).toEqual({
				kind: "standalone",
				why: "unseated",
			});
			expect(none.reads).toEqual([]);
			// What it looked up and where, as this caller resolved it: a person compares that with `check`.
			const looked = `core oracle (${CORE.id}), under /fixture/state/entwurf/hc-app`;
			expect(await decideHcAppConnected(input(seated), none.deps, noApp.deps)).toEqual({
				kind: "reject",
				reason: "hc-app-not-connected",
				looked,
			});
			expect(none.reads).toEqual([CORE.id]);
			const chosen = records({
				ok: true,
				connection: { mode: "standalone", coreId: CORE.id, coreName: CORE.name, recordedAt: "t" },
			});
			expect(await decideHcAppConnected(input(seated), chosen.deps, noApp.deps)).toEqual({
				kind: "standalone",
				why: "chosen",
			});
			expect(noApp.asked).toEqual([]);
			expect(await decideHcAppConnected(input(seated), records({ ok: false, reported: "r" }).deps, noApp.deps)).toEqual(
				{ kind: "reject", reason: "hc-app-connection-unreadable", reported: "r", looked },
			);
		});

		it("[QK:HCAC-DECIDE-APP] a connected App is asked with #182's admission: shown places, absent or elsewhere refuses", async () => {
			const connected = records({ ok: true, connection: CONNECTED });
			const shown = app("socket", [showing("t7")]);
			expect(await decideHcAppConnected(input(seated), connected.deps, shown.deps)).toEqual({
				kind: "app",
				socketPath: APP_SOCKET,
				seat: { space: SP, tab: "tb-a" },
				labels: { "herdr.space": SP },
			});
			expect(shown.asked).toEqual([APP_SOCKET]);
			const absent = app("absent");
			expect(await decideHcAppConnected(input(seated), connected.deps, absent.deps)).toEqual({
				kind: "reject",
				reason: "hc-app-connected-unavailable",
				reported: "no such path",
			});
			expect(absent.asked).toEqual([]);
			expect(await decideHcAppConnected(input(seated), connected.deps, app("socket", [showing("t9")]).deps)).toEqual({
				kind: "reject",
				reason: "hc-app-connected-not-shown",
			});
		});
	});
});
