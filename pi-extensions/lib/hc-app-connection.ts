/**
 * #183: the Herdr App a person connects to one Herdr Core, once, and what a fresh call does with it.
 *
 * THE PERSON DECLARES, ONCE PER CORE. `entwurf hc-app connect --socket <path>` records that this core's
 * terminals are shown by the App listening on that socket; `entwurf hc-app off` records that this
 * core launches standalone. Nothing here finds an App: no default path, no scan, no listener, no
 * background activity. The record is a POINTER scoped to one core, never proof of anything: every
 * fresh call still checks the caller's live seat against that App with #182's own reads, before its
 * one write, and correlates the launch after it.
 *
 * WHICH CORE. A record is keyed by the core's hello `id`, never by the socket path. herdr-core makes
 * that id once, in the core's own state, and keeps it across restarts; a wiped state or a disk that
 * turns up under another machine id gets a new one (`[herdr-core server.rs:137-170 @ c0a21b9]`). The
 * name is the hostname and two cores on one host share it (`[측정 2026-12-09]` the operating core and
 * the test core `t182R` both answered `oracle`, with ids `96a4987d…` and `792b4a09…`). So the same
 * socket path answered by another core finds no record, and a pathname proves nothing.
 *
 * WHAT A FRESH CALL DOES (`decideHcAppConnected`), only when `ENTWURF_HC_APP_SOCKET` is unset or
 * empty (the variable keeps #182's behaviour and precedence):
 *   - a caller whose core record carries no `herdr.space` is not in an App: standalone, as 0.76.0,
 *     and no record is read;
 *   - a seated caller on a core with no record is refused before spawn (`hc-app-not-connected`) and
 *     told how to connect once, or to choose standalone. This is the one cell that differs from
 *     0.76.0, where it launched standalone. The label only shows that an App adopted this terminal
 *     once, not that one runs now, which is why `off` exists;
 *   - a core recorded standalone launches standalone; a core connected to an App asks that App, and an
 *     App that does not answer, or does not show the caller, refuses with nothing launched.
 *
 * STORAGE. `$XDG_STATE_HOME/entwurf/hc-app/` (else `~/.local/state/entwurf/hc-app/`), host-local
 * state rather than a dotfile that syncs to another host. One file per core, named by the sha256 of
 * its id, carrying that id; a file whose id differs, or that is not a regular file, is unreadable and
 * refuses, never skipped. Written whole by an exclusive temporary file and a rename.
 */
import { createHash, randomBytes } from "node:crypto";
import {
	closeSync,
	constants,
	fstatSync,
	fsyncSync,
	lstatSync,
	mkdirSync,
	openSync,
	readSync,
	renameSync,
	unlinkSync,
	writeSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { admitHcAppCaller, type HcAppDeps, type HcAppSeat, readHcCallerSeat } from "./hc-app-placement.ts";
import { createHcRemoteAppCall, describeHcRemoteApp, HC_CORE_ID, type HcRemoteApp } from "./hc-app-remote.ts";
import { createHcSocketCall, type HcCore, type HcSocketCall, resolveHcContext } from "./hc-launch.ts";

export const HC_APP_CONNECTION_VERSION = 1;
const MAX_RECORD_BYTES = 64 * 1024;

export type HcAppConnection =
	| {
			readonly mode: "app";
			readonly appSocket: string;
			readonly coreId: string;
			readonly coreName: string;
			readonly recordedAt: string;
	  }
	/** #170: the App runs on another machine this core is connected to. */
	| ({
			readonly mode: "remote-app";
			readonly coreId: string;
			readonly coreName: string;
			readonly recordedAt: string;
	  } & HcRemoteApp)
	| { readonly mode: "standalone"; readonly coreId: string; readonly coreName: string; readonly recordedAt: string };

export type HcAppConnectionRead =
	| { readonly ok: true; readonly connection: HcAppConnection | null }
	| { readonly ok: false; readonly reported: string };

/** Why a fresh call from a seated caller on a core without `ENTWURF_HC_APP_SOCKET` was refused before
 * its one write. Kept apart from #182's reasons because the way out differs: connect or `off`. */
export type HcAppConnectedRejectReason =
	| "hc-app-not-connected"
	| "hc-app-connection-unreadable"
	| "hc-app-connected-unavailable"
	| "hc-app-connected-not-shown"
	| "hc-app-connected-ambiguous";

/** Where the records live, or null when neither root can be named. */
export function hcAppConnectionDir(env: NodeJS.ProcessEnv, homedir: () => string = os.homedir): string | null {
	const xdg = env.XDG_STATE_HOME ?? "";
	if (xdg !== "" && path.isAbsolute(xdg)) return path.join(xdg, "entwurf", "hc-app");
	let home = "";
	try {
		home = homedir();
	} catch {
		// Bounded environment probe: no home is "cannot name it", reported by the caller.
		home = "";
	}
	return home !== "" && path.isAbsolute(home) ? path.join(home, ".local", "state", "entwurf", "hc-app") : null;
}

function recordFile(dir: string, coreId: string): string {
	return path.join(dir, `${createHash("sha256").update(coreId).digest("hex")}.json`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseConnection(text: string, coreId: string): HcAppConnection | string {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return "not JSON";
	}
	if (!isRecord(raw)) return "not an object";
	if (raw.v !== HC_APP_CONNECTION_VERSION) return `unknown version ${JSON.stringify(raw.v ?? null)}`;
	if (raw.coreId !== coreId) return "it names another core";
	if (typeof raw.coreName !== "string" || typeof raw.recordedAt !== "string") return "a field is missing";
	if (raw.mode === "standalone") {
		return { mode: "standalone", coreId, coreName: raw.coreName, recordedAt: raw.recordedAt };
	}
	if (raw.mode === "app") {
		const socket = raw.appSocket;
		if (typeof socket !== "string" || !path.isAbsolute(socket) || socket.includes("\0")) {
			return "its App socket is not an absolute path";
		}
		return { mode: "app", appSocket: socket, coreId, coreName: raw.coreName, recordedAt: raw.recordedAt };
	}
	if (raw.mode === "remote-app") {
		const { machineId, machineName, appCommand } = raw;
		if (typeof machineId !== "string" || !HC_CORE_ID.test(machineId) || typeof machineName !== "string")
			return "it names no machine";
		if (typeof appCommand !== "string" || !path.isAbsolute(appCommand) || appCommand.includes("\0")) {
			return "its App executable is not an absolute path";
		}
		const { coreName, recordedAt } = raw;
		return { mode: "remote-app", machineId, machineName, appCommand, coreId, coreName, recordedAt };
	}
	return `unknown mode ${JSON.stringify(raw.mode ?? null)}`;
}

/** The record for this core: none, one, or unreadable. Never follows a link. */
export function readHcAppConnection(dir: string, coreId: string): HcAppConnectionRead {
	const file = recordFile(dir, coreId);
	try {
		const dirStat = lstatSync(dir);
		if (!dirStat.isDirectory()) return { ok: false, reported: `${dir} is not a directory` };
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === "ENOENT") return { ok: true, connection: null };
		return { ok: false, reported: `${dir}: ${code ?? "unreadable"}` };
	}
	let fd: number;
	try {
		fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === "ENOENT") return { ok: true, connection: null };
		return { ok: false, reported: `${file}: ${code === "ELOOP" ? "a symbolic link" : (code ?? "unreadable")}` };
	}
	try {
		const stat = fstatSync(fd);
		if (!stat.isFile()) return { ok: false, reported: `${file} is not a regular file` };
		if (stat.size > MAX_RECORD_BYTES) return { ok: false, reported: `${file} is too large` };
		const buffer = Buffer.alloc(stat.size);
		let read = 0;
		while (read < stat.size) {
			const n = readSync(fd, buffer, read, stat.size - read, read);
			if (n === 0) break;
			read += n;
		}
		const parsed = parseConnection(buffer.subarray(0, read).toString("utf8"), coreId);
		return typeof parsed === "string"
			? { ok: false, reported: `${file}: ${parsed}` }
			: { ok: true, connection: parsed };
	} finally {
		closeSync(fd);
	}
}

/** Write this core's record whole: an exclusive temporary file in the same directory, then a rename. */
export function writeHcAppConnection(dir: string, connection: HcAppConnection): string {
	mkdirSync(dir, { recursive: true, mode: 0o700 });
	if (!lstatSync(dir).isDirectory()) throw new Error(`hc-app: ${dir} is not a directory`);
	const file = recordFile(dir, connection.coreId);
	const body = `${JSON.stringify({ v: HC_APP_CONNECTION_VERSION, ...connection }, null, "\t")}\n`;
	const temporary = path.join(dir, `.${path.basename(file)}.${randomBytes(6).toString("hex")}.tmp`);
	const fd = openSync(
		temporary,
		constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
		0o600,
	);
	try {
		try {
			const bytes = Buffer.from(body, "utf8");
			let written = 0;
			while (written < bytes.length) written += writeSync(fd, bytes, written, bytes.length - written);
			fsyncSync(fd);
		} finally {
			closeSync(fd);
		}
		renameSync(temporary, file);
	} catch (error) {
		try {
			unlinkSync(temporary);
		} catch {
			// Bounded cleanup: the temporary may already be renamed or gone; the first error is the one.
		}
		throw error;
	}
	return file;
}

/** What a fresh call without `ENTWURF_HC_APP_SOCKET` does, decided before its one write. */
export type HcAppConnectedDecision =
	| { readonly kind: "standalone"; readonly why: "unseated" | "chosen" }
	| {
			readonly kind: "app";
			/** The App asked, for a receipt: its socket path, or its executable and machine (#170). */
			readonly socketPath: string;
			/** #170: how an App on another machine is asked, for the whole of this launch. */
			readonly call?: HcSocketCall;
			readonly seat: HcAppSeat;
			readonly labels: Readonly<Record<string, string>>;
	  }
	| {
			readonly kind: "reject";
			readonly reason: HcAppConnectedRejectReason;
			readonly reported?: string;
			/** On a record that was missing or unreadable: which core and where this caller looked, as its own
			 * environment resolved it. A person compares it with `entwurf hc-app check` run in a shell. */
			readonly looked?: string;
	  };

export interface HcAppConnectionDeps {
	/** The record for a core id; production reads `hcAppConnectionDir(env)`. */
	readonly read: (coreId: string) => HcAppConnectionRead;
	/** Where `read` looks, for a person: the directory, or why there is none. Never parsed back. */
	readonly where: string;
	/** #170: the caller's own core, which runs the App's command on the machine the record names. */
	readonly core?: HcSocketCall;
}

/** What a caller whose environment names no place shows for it. */
export const HC_APP_CONNECTION_NOWHERE = "nowhere: neither XDG_STATE_HOME nor a home directory names it";

export function hcAppConnectionProductionDeps(env: NodeJS.ProcessEnv): HcAppConnectionDeps {
	const dir = hcAppConnectionDir(env);
	const context = resolveHcContext(env);
	return {
		...(context.ok ? { core: createHcSocketCall(context.context.socketPath) } : {}),
		read: (coreId) =>
			dir === null ? { ok: false, reported: HC_APP_CONNECTION_NOWHERE } : readHcAppConnection(dir, coreId),
		where: dir ?? HC_APP_CONNECTION_NOWHERE,
	};
}

/**
 * The decision for a caller on its own core, as the core reported both. The record is read only for a
 * seated caller; a connected App is asked with #182's admission, unchanged.
 */
export async function decideHcAppConnected(
	input: {
		readonly core: HcCore;
		readonly callerTerminal: string;
		readonly callerRecord: Readonly<Record<string, unknown>>;
	},
	deps: HcAppConnectionDeps,
	appDeps: Pick<HcAppDeps, "probe" | "appSocket">,
): Promise<HcAppConnectedDecision> {
	const seated = readHcCallerSeat(input.callerRecord);
	if (seated === null) return { kind: "standalone", why: "unseated" };
	const read = deps.read(input.core.id);
	const looked = `core ${input.core.name} (${input.core.id}), under ${deps.where}`;
	if (!read.ok) return { kind: "reject", reason: "hc-app-connection-unreadable", reported: read.reported, looked };
	const connection = read.connection;
	if (connection === null) return { kind: "reject", reason: "hc-app-not-connected", looked };
	if (connection.mode === "standalone") return { kind: "standalone", why: "chosen" };
	let call: HcSocketCall | undefined;
	let socketPath: string;
	if (connection.mode === "remote-app") {
		if (deps.core === undefined) throw new Error("hc-app-connection: no core to reach a connected machine through");
		call = createHcRemoteAppCall(deps.core, connection, {
			core: input.core,
			...seated,
			terminal: input.callerTerminal,
		});
		socketPath = describeHcRemoteApp(connection);
	} else {
		socketPath = connection.appSocket;
		const kind = appDeps.probe(socketPath);
		if (kind !== "socket") {
			return {
				kind: "reject",
				reason: "hc-app-connected-unavailable",
				reported: kind === "absent" ? "no such path" : "not a unix socket",
			};
		}
	}
	const asked = call;
	const admitted = await admitHcAppCaller(
		{ socketPath, callerTerminal: input.callerTerminal, callerRecord: input.callerRecord },
		asked === undefined ? appDeps : { appSocket: () => asked },
	);
	if (admitted.ok) {
		const { seat, labels } = admitted;
		return { kind: "app", socketPath, seat, labels, ...(asked === undefined ? {} : { call: asked }) };
	}
	switch (admitted.reason) {
		case "hc-app-endpoint-unavailable":
			return { kind: "reject", reason: "hc-app-connected-unavailable", ...reportedOf(admitted.reported) };
		case "hc-app-caller-not-shown":
			return { kind: "reject", reason: "hc-app-connected-not-shown", ...reportedOf(admitted.reported) };
		case "hc-app-caller-ambiguous":
			return { kind: "reject", reason: "hc-app-connected-ambiguous", ...reportedOf(admitted.reported) };
		case "hc-app-caller-unseated":
		case "hc-app-socket-malformed":
			// The seat was read above and the path validated when the record was parsed.
			throw new Error(`hc-app-connection: admission returned ${admitted.reason} after it was ruled out`);
	}
}

function reportedOf(reported: string | undefined): { readonly reported?: string } {
	return reported === undefined ? {} : { reported };
}
