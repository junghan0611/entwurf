/**
 * hc-app-remote — talk to a Herdr App that runs on ANOTHER machine, for a caller whose terminal is on
 * this core and shown by that App (#170).
 *
 * WHAT WAS MISSING WAS ONLY THE WAY TO THE APP. The sibling still opens on the caller's own core, and
 * the App already shows that core's terminals beside its own. `hc-app-placement.ts` speaks to an App
 * through one call, a request line in and a reply line out. This module is that call for an App whose
 * control socket is on another machine: the caller's own core runs that App's own command there, over
 * the line it already holds (`machine.exec`, herdr-core v0.1.23). No socket is forwarded, nothing
 * listens or waits in the background, and no shell line is built.
 *
 * TWO FIXED COMMANDS. `<app> ls` and `<app> do tab.move <json>`. Any other request is refused here
 * without being sent. `<app>` is the absolute path a person named with `entwurf hc-app connect`; it
 * runs there as that machine's core runs it, so it is that App's own home that answers.
 *
 * WHICH MACHINE IS DECIDED BY CORE ID. `on` carries the id the record keeps, never its name, so a
 * renamed machine is still the one a person connected, and another that took its name is not. Before
 * every command the core's own list is read: the id must pick that one connected machine and nothing
 * else, or nothing runs. The list and the command are two requests, so the premise is that nobody edits
 * the machine list while a sibling is being called.
 *
 * HOW THE CALLER IS FOUND IN ANOTHER MACHINE'S VIEW. That App lists this core's spaces, tabs and
 * terminals as `<name>/<id>`, with the name ITS core gives this one. The name is not taken from
 * anywhere else: it is read off the one machine whose listing holds the caller's own space id, a
 * 128-bit random id from the caller's core record, with the caller's terminal in it. A matching name
 * alone is never enough; this is placement evidence, not an identity handshake between cores. The name
 * is then kept for this launch. Every id of that machine must carry it; it is taken off before the
 * listing is judged and put back on the one tab that is moved. So the seat, the wait, the one move and
 * the readback are `hc-app-placement.ts`'s, unchanged.
 *
 * NOT SENT, OR NOT KNOWN. Only a core that could not be asked, or that says it ran nothing, is a request
 * that never reached the App. A command that timed out, was cut, was killed, lost its line or exited
 * with anything but an answer may have moved the tab: it is reported as unknown, never resent, and the
 * readback decides.
 */

import { readHcAppWorld } from "./hc-app-placement.ts";
import {
	boundHcDiagnostic,
	type HcCore,
	type HcSocketCall,
	type HcSocketOutcome,
	readHcEnvelope,
} from "./hc-launch.ts";

/** An App on a connected machine, as the record names it. `machineName` is for a person to read. */
export interface HcRemoteApp {
	readonly machineId: string;
	readonly machineName: string;
	/** Absolute path, on that machine, of the App's own executable. */
	readonly appCommand: string;
}

/** Error kinds of `machine.exec` after which the App's command has not run, source-read at herdr-core
 * v0.1.23: refused before routing (`machines.rs:91-98`, `remote.rs:135-140`), no line to the machine
 * (`remote.rs:929-946`), or not started (`exec.rs:172-188`; a child made suspended on Windows is ended
 * before it runs). `unavailable` is not one: the line can drop after the command started. */
const NOTHING_RAN: readonly string[] = ["invalid_params", "spawn_failed", "machine_unknown", "needs_update"];

const APP_SPACE_ID = /^sp[0-9a-f]{32}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function describeHcRemoteApp(app: HcRemoteApp): string {
	return `${app.appCommand} on machine ${app.machineName} (${app.machineId})`;
}

// ── which machine ──────────────────────────────────────────────────────────────────────────────

/** What Core mints for itself, and the only thing `on` is given. */
export const HC_CORE_ID = /^[0-9a-f]{32}$/;

type Listed =
	| { readonly ok: true; readonly machineId: string; readonly machineName: string }
	| { readonly ok: false; readonly reported: string };

/**
 * The one connected machine `named` picks, as the caller's own core lists it. Reads only.
 *
 * `machine.exec` resolves `on` itself: this core's own id or name first, then the first machine whose
 * NAME OR ID it is, and a name may look like an id (herdr-core v0.1.23 `remote.rs:857-884`,
 * `addr.rs:6-11`). So the id is used only when that lookup can land nowhere else.
 */
export async function findHcAppMachine(
	core: HcSocketCall,
	own: HcCore,
	named: string,
	timeoutMs: number,
): Promise<Listed> {
	const id = "entwurf-hc-app:machine.list";
	const outcome = await core(
		`${JSON.stringify({ jsonrpc: "2.0", id, method: "machine.list", params: {} })}\n`,
		timeoutMs,
	);
	const envelope = outcome.kind === "reply" ? readHcEnvelope(outcome.line, id) : null;
	if (envelope === null || envelope.arm === "error" || !Array.isArray(envelope.result.machines)) {
		return { ok: false, reported: "this core did not list its machines" };
	}
	const machines = envelope.result.machines.filter(isRecord);
	const picks = (token: unknown) => machines.filter((m) => m.name === token || m.id === token);
	const hit = picks(named)[0];
	if (hit === undefined) return { ok: false, reported: "this core has no such machine; see `hc machine ls`" };
	if (typeof hit.id !== "string" || !HC_CORE_ID.test(hit.id) || typeof hit.name !== "string") {
		return { ok: false, reported: "this core does not list it in a way known here" };
	}
	if (hit.id === own.id) return { ok: false, reported: "that is this core itself; use --socket for an App here" };
	if (picks(named).length > 1 || picks(hit.id).length > 1 || own.name === hit.id || own.name === named) {
		return { ok: false, reported: "this core could take it for more than one machine; rename one of them" };
	}
	if (hit.state !== "connected") {
		return { ok: false, reported: boundHcDiagnostic(`it is ${String(hit.state)}, not connected`) };
	}
	return { ok: true, machineId: hit.id, machineName: hit.name };
}

// ── what the App there shows ───────────────────────────────────────────────────────────────────

/** Take `<name>/` off every id of one machine, or null when any of them does not carry it. */
function withoutMachine(space: unknown, machine: string): unknown | null {
	const prefix = `${machine}/`;
	const bare = (id: unknown): string | null => {
		if (machine === "" || typeof id !== "string" || !id.startsWith(prefix)) return null;
		const rest = id.slice(prefix.length);
		return rest === "" || rest.includes("/") ? null : rest;
	};
	const s = space as {
		id: string;
		tabs: { id: string; active: boolean; terminals: { terminal: string; name: unknown }[] }[];
	};
	const id = bare(s.id);
	if (id === null) return null;
	const tabs: unknown[] = [];
	for (const t of s.tabs) {
		const tab = bare(t.id);
		if (tab === null) return null;
		const terminals: unknown[] = [];
		for (const x of t.terminals) {
			const terminal = bare(x.terminal);
			if (terminal === null) return null;
			terminals.push({ terminal, name: x.name ?? null });
		}
		tabs.push({ id: tab, active: t.active, terminals });
	}
	return { id, machine: null, tabs };
}

/**
 * One App on another machine, as the single call `hc-app-placement.ts` makes. Make one per launch: it
 * keeps the name that App uses for this core from the first listing that shows the caller.
 */
export function createHcRemoteAppCall(
	core: HcSocketCall,
	app: HcRemoteApp,
	caller: { readonly core: HcCore; readonly space: string; readonly tab: string | null; readonly terminal: string },
): HcSocketCall {
	let own: string | null = null;
	let shownTabs: readonly string[] = [];
	let n = 0;

	const exec = async (args: readonly string[], timeoutMs: number): Promise<HcSocketOutcome> => {
		const started = performance.now();
		const machine = await findHcAppMachine(core, caller.core, app.machineId, timeoutMs);
		if (!machine.ok) return { kind: "connect-failed", code: machine.reported };
		if (machine.machineId !== app.machineId) {
			return { kind: "connect-failed", code: "the connected machine is gone, and another is named by its id" };
		}
		const leftMs = Math.max(timeoutMs - (performance.now() - started), 1);
		const id = `entwurf-hc-app:machine.exec:${++n}`;
		const params = { on: app.machineId, argv: [app.appCommand, ...args], timeout: leftMs / 1000 };
		const outcome = await core(`${JSON.stringify({ jsonrpc: "2.0", id, method: "machine.exec", params })}\n`, leftMs);
		if (outcome.kind !== "reply") return outcome;
		const envelope = readHcEnvelope(outcome.line, id);
		if (envelope === null) return { kind: "io-failed", code: "the core's reply could not be read" };
		if (envelope.arm === "error") {
			const code = boundHcDiagnostic(`${envelope.kind}: ${envelope.message}`);
			return NOTHING_RAN.includes(envelope.kind) ? { kind: "connect-failed", code } : { kind: "io-failed", code };
		}
		const r = envelope.result;
		if (r.timed_out !== false) return { kind: "timeout" };
		if (r.truncated !== false) return { kind: "oversize" };
		const text = (value: unknown): string | null => {
			if (typeof value !== "string") return null;
			const bytes = Buffer.from(value, "base64");
			return bytes.toString("base64") === value ? bytes.toString("utf8") : null;
		};
		const answer = text(r.stdout);
		const said = text(r.stderr);
		if (answer === null || said === null) return { kind: "io-failed", code: "the core's reply could not be read" };
		// The App's command prints the App's whole answer, and exits 1 when that answer is an error.
		let parsed: unknown;
		try {
			parsed = JSON.parse(answer);
		} catch {
			parsed = undefined;
		}
		const refused = isRecord(parsed) && typeof parsed.error === "string";
		if (isRecord(parsed) && (r.signal ?? null) === null && r.code === (refused ? 1 : 0))
			return { kind: "reply", line: answer };
		const ended = typeof r.code === "number" ? `exit ${r.code}` : `signal ${String(r.signal)}`;
		return { kind: "io-failed", code: boundHcDiagnostic(`${ended}${said.trim() === "" ? "" : `: ${said.trim()}`}`) };
	};

	const list = async (timeoutMs: number): Promise<HcSocketOutcome> => {
		// The match below rests on this id being the App's random one (herdr-app v0.1.21 `model.rs:173-180`);
		// a label a person typed names a space on any core.
		if (!APP_SPACE_ID.test(caller.space)) {
			return {
				kind: "connect-failed",
				code: "this terminal's space id is not one the App made, so it cannot be told apart",
			};
		}
		const outcome = await exec(["ls"], timeoutMs);
		if (outcome.kind !== "reply") return outcome;
		const read = readHcAppWorld(outcome.line);
		if (!read.ok) return outcome;
		const holdsCaller = (m: string) =>
			read.world.some(
				(s) =>
					s.machine === m &&
					s.id === `${m}/${caller.space}` &&
					s.tabs.some(
						(t) =>
							(caller.tab === null || t.id === `${m}/${caller.tab}`) &&
							t.terminals.some((x) => x.terminal === `${m}/${caller.terminal}`),
					),
			);
		const names =
			own === null
				? [...new Set(read.world.flatMap((s) => (s.machine === null ? [] : [s.machine])))].filter(holdsCaller)
				: [own];
		// Two names that both hold the whole seat reach the seat check as two seats, and it refuses.
		if (names.length === 1) own = names[0];
		shownTabs = read.world.flatMap((s) => s.tabs.map((t) => t.id));
		const spaces: unknown[] = [];
		for (const s of read.world) {
			if (s.machine === null || !names.includes(s.machine)) continue;
			const bare = withoutMachine(s, s.machine);
			if (bare === null)
				return { kind: "io-failed", code: "the listing names this core's tabs in a way not known here" };
			spaces.push(bare);
		}
		return { kind: "reply", line: JSON.stringify({ spaces }) };
	};

	return async (requestLine, timeoutMs) => {
		const request = JSON.parse(requestLine) as unknown;
		if (isRecord(request) && request.ls === true) return list(timeoutMs);
		if (isRecord(request) && request.do === "tab.move" && isRecord(request.args) && own !== null) {
			const { id: bare, index } = request.args;
			const id = `${own}/${String(bare)}`;
			// The App moves the first tab of ANY space with that id (herdr-app v0.1.21 `model.rs:202-208`).
			if (shownTabs.filter((t) => t === id).length !== 1) {
				return { kind: "connect-failed", code: "the App did not list that tab exactly once" };
			}
			return exec(["do", "tab.move", JSON.stringify({ id, index })], timeoutMs);
		}
		return { kind: "connect-failed", code: "not a request this App is sent" };
	};
}
