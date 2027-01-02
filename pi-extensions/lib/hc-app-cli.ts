/**
 * `entwurf hc-app connect --socket <path> | connect --on <machine> --app <path> | off | check` (#183, #170): a person's once-per-core declaration
 * of the Herdr App that shows this core's terminals, the explicit choice to launch standalone, and a
 * read-only look at what a fresh call from this terminal would do. The record and the decision live in
 * hc-app-connection.ts; this file is argv, the reads, the printout and the exit code.
 *
 * Run in a Herdr Core terminal: the core is the one answering on this terminal's own socket, and the
 * record is keyed by that core's hello id. `connect` also needs a tab of the App being connected, and
 * accepts the App only when it shows this terminal there, by the same admission a fresh call uses.
 * Nothing here finds an App, starts or restarts anything, or edits an environment; a fresh call reads
 * the record itself each time, so an agent never runs this before calling.
 *
 * EXIT: 0 done (check: a fresh call from here would launch) · 3 check: a fresh call from here would be
 * refused · 4 refused, nothing written (not in a Core terminal, the core did not answer, the socket
 * is not one, the App does not show this terminal, no place to keep the record) · 2 usage · 1 thrown.
 */
import path from "node:path";
import {
	decideHcAppConnected,
	HC_APP_CONNECTION_NOWHERE,
	type HcAppConnection,
	type HcAppConnectionRead,
	hcAppConnectionDir,
	readHcAppConnection,
	writeHcAppConnection,
} from "./hc-app-connection.ts";
import {
	admitHcAppCaller,
	HC_APP_PRODUCTION_DEPS,
	HC_APP_SOCKET_ENV,
	type HcAppDeps,
	readHcCallerSeat,
	resolveHcAppEndpoint,
} from "./hc-app-placement.ts";
import { createHcRemoteAppCall, describeHcRemoteApp, findHcAppMachine } from "./hc-app-remote.ts";
import { HC_FRESH_HINT } from "./hc-fresh-call.ts";
import {
	HC_LAUNCH_PRODUCTION_DEPS,
	HC_READ_TIMEOUT_MS,
	HC_RESUME_HINT,
	type HcCore,
	type HcLaunchDeps,
	type HcSocketCall,
	hcReadCallerOnCore,
	resolveHcContext,
} from "./hc-launch.ts";

export const HC_APP_CLI_USAGE =
	"usage: entwurf hc-app connect --socket <absolute path of the App's control socket> | connect --on <machine> --app <absolute path of the App's executable there> | off | check";

export interface HcAppCliDeps {
	readonly socket: HcLaunchDeps["socket"];
	readonly app: Pick<HcAppDeps, "probe" | "appSocket">;
	readonly dir: (env: NodeJS.ProcessEnv) => string | null;
	readonly now: () => Date;
}

export const HC_APP_CLI_PRODUCTION_DEPS: HcAppCliDeps = {
	socket: HC_LAUNCH_PRODUCTION_DEPS.socket,
	app: HC_APP_PRODUCTION_DEPS,
	dir: (env) => hcAppConnectionDir(env),
	now: () => new Date(),
};

export interface HcAppCliIo {
	readonly out: (text: string) => void;
	readonly err: (text: string) => void;
}

type Verb =
	| { readonly verb: "connect"; readonly socket: string }
	| { readonly verb: "connect-remote"; readonly machine: string; readonly appCommand: string }
	| { readonly verb: "off" }
	| { readonly verb: "check" };

function parse(argv: readonly string[]): Verb | null {
	if (argv.length === 1 && argv[0] === "off") return { verb: "off" };
	if (argv.length === 1 && argv[0] === "check") return { verb: "check" };
	if (argv.length === 3 && argv[0] === "connect" && argv[1] === "--socket" && argv[2] !== undefined) {
		return { verb: "connect", socket: argv[2] };
	}
	if (argv.length === 5 && argv[0] === "connect" && argv[1] === "--on" && argv[3] === "--app" && argv[2] !== "") {
		return { verb: "connect-remote", machine: argv[2], appCommand: argv[4] };
	}
	return null;
}

function hintOf(reason: string): string {
	return (
		(HC_FRESH_HINT as Readonly<Record<string, string>>)[reason] ??
		(HC_RESUME_HINT as Readonly<Record<string, string>>)[reason] ??
		""
	);
}

function refusal(io: HcAppCliIo, what: string, reason?: string, reported?: string): number {
	const detail = reason === undefined ? "" : ` (${reason}${reported === undefined ? "" : `: ${reported}`})`;
	const hint = reason === undefined ? "" : hintOf(reason);
	io.err(`entwurf hc-app: ${what}${detail}${hint === "" ? "" : ` — ${hint}`}. Nothing was written.\n`);
	return 4;
}

function describeRecord(read: HcAppConnectionRead): string {
	if (!read.ok) return `unreadable: ${read.reported}`;
	const c = read.connection;
	if (c === null) return "none";
	if (c.mode === "remote-app") {
		return `connected to the Herdr App ${describeHcRemoteApp(c)} (recorded ${c.recordedAt})`;
	}
	return c.mode === "app"
		? `connected to the Herdr App at ${c.appSocket} (recorded ${c.recordedAt})`
		: `standalone, chosen with \`entwurf hc-app off\` (recorded ${c.recordedAt})`;
}

export async function runHcAppCli(
	argv: readonly string[],
	env: NodeJS.ProcessEnv,
	io: HcAppCliIo,
	deps: HcAppCliDeps = HC_APP_CLI_PRODUCTION_DEPS,
): Promise<number> {
	const parsed = parse(argv);
	if (parsed === null) {
		io.err(`${HC_APP_CLI_USAGE}\n`);
		return 2;
	}
	const context = resolveHcContext(env);
	if (!context.ok) {
		return refusal(
			io,
			"run this in a Herdr Core terminal (in a tab of the Herdr App, to connect it): HC_TERMINAL_ID and HC_TERMINAL_SOCKET do not name one",
		);
	}
	const { callerTerminal, socketPath } = context.context;
	// connect's own input is decided locally, before anything is asked of the core or the App.
	if (parsed.verb === "connect") {
		const appSocket = parsed.socket;
		if (!path.isAbsolute(appSocket) || appSocket.includes("\0")) {
			return refusal(io, `the App socket must be an absolute path: ${JSON.stringify(appSocket)}`);
		}
		const kind = deps.app.probe(appSocket);
		if (kind !== "socket") {
			return refusal(
				io,
				`${appSocket} is ${kind === "absent" ? "not there" : "not a unix socket"}; is that App running?`,
			);
		}
	}
	if (parsed.verb === "connect-remote" && (!path.isAbsolute(parsed.appCommand) || parsed.appCommand.includes("\0"))) {
		return refusal(io, `--app must be an absolute path on that machine: ${JSON.stringify(parsed.appCommand)}`);
	}
	const coreCall = deps.socket(socketPath);
	const read = await hcReadCallerOnCore(callerTerminal, coreCall, "entwurf-hc-app");
	if (!read.ok) return refusal(io, "this terminal's own core did not admit it", read.reason, read.reported);
	const { core, callerRecord } = read;
	const dir = deps.dir(env);
	const coreLine = `core ${core.name} (${core.id}) on ${socketPath}`;

	if (parsed.verb === "check")
		return check({ core, coreCall, callerTerminal, callerRecord, dir, coreLine, env }, io, deps);
	if (dir === null) return refusal(io, `the record is kept ${HC_APP_CONNECTION_NOWHERE}`);

	if (parsed.verb === "off") {
		const file = writeHcAppConnection(dir, {
			mode: "standalone",
			coreId: core.id,
			coreName: core.name,
			recordedAt: deps.now().toISOString(),
		});
		io.out(
			`standalone: ${coreLine}\n` +
				"  `entwurf_fresh_call` and `entwurf_resume_call` now launch without asking the App on this core.\n" +
				"  To re-enable placement, run `entwurf hc-app connect` again.\n" +
				`  record: ${file}${RESOLVED_HERE}\n` +
				envNote(env),
		);
		return 0;
	}

	const seated = readHcCallerSeat(callerRecord);
	if (seated === null) {
		return refusal(
			io,
			`this terminal (${callerTerminal}) is not in a Herdr App space: run connect from a tab of the App you are connecting`,
		);
	}
	const kept = { coreId: core.id, coreName: core.name, recordedAt: deps.now().toISOString() };
	let connection: HcAppConnection;
	let where: string;
	let app: Pick<HcAppDeps, "appSocket"> = deps.app;
	if (parsed.verb === "connect") {
		connection = { mode: "app", appSocket: parsed.socket, ...kept };
		where = parsed.socket;
	} else {
		const found = await findHcAppMachine(coreCall, core, parsed.machine, HC_READ_TIMEOUT_MS);
		if (!found.ok) return refusal(io, `machine ${JSON.stringify(parsed.machine)} (${found.reported})`);
		const remote = { machineId: found.machineId, machineName: found.machineName, appCommand: parsed.appCommand };
		connection = { mode: "remote-app", ...remote, ...kept };
		where = describeHcRemoteApp(remote);
		const call = createHcRemoteAppCall(coreCall, remote, { core, ...seated, terminal: callerTerminal });
		app = { appSocket: () => call };
	}
	const admitted = await admitHcAppCaller({ socketPath: where, callerTerminal, callerRecord }, app);
	if (!admitted.ok) {
		const what =
			admitted.reason === "hc-app-endpoint-unavailable"
				? `the Herdr App at ${where} did not answer`
				: admitted.reason === "hc-app-caller-not-shown"
					? `the Herdr App at ${where} does not show this terminal (${callerTerminal}); run connect from a tab of the App that does`
					: `the Herdr App at ${where} shows this terminal (${callerTerminal}) in more than one tab`;
		return refusal(io, admitted.reported === undefined ? what : `${what} (${admitted.reported})`);
	}
	const file = writeHcAppConnection(dir, connection);
	io.out(
		`connected: ${coreLine}\n` +
			`  Herdr App: ${where}\n` +
			`  this terminal: ${callerTerminal}, in tab ${admitted.seat.tab} of space ${admitted.seat.space} (the App's view, not an address)\n` +
			`  record: ${file}${RESOLVED_HERE}\n` +
			"  From a tab in this App on this core, `entwurf_fresh_call` and `entwurf_resume_call` ask for the tab\n" +
			"  immediately after yours. Check the receipt for `placed: adjacent`. Changing the connection takes no restart.\n" +
			envNote(env),
	);
	return 0;
}

/** Where the record lives is this process's XDG_STATE_HOME, else its home; a caller harness resolves its
 * own, and a refused call prints where it looked, so the two can be compared. */
const RESOLVED_HERE = " (path for this shell's XDG_STATE_HOME or home; a refused call shows the path it checked)";

function envNote(env: NodeJS.ProcessEnv): string {
	const named = env[HC_APP_SOCKET_ENV] ?? "";
	return named === ""
		? ""
		: `  Note: ${HC_APP_SOCKET_ENV}=${named} is set in this shell; a caller that carries it is decided by it first.\n`;
}

async function check(
	input: {
		readonly core: HcCore;
		readonly coreCall: HcSocketCall;
		readonly callerTerminal: string;
		readonly callerRecord: Readonly<Record<string, unknown>>;
		readonly dir: string | null;
		readonly coreLine: string;
		readonly env: NodeJS.ProcessEnv;
	},
	io: HcAppCliIo,
	deps: HcAppCliDeps,
): Promise<number> {
	const { core, coreCall, callerTerminal, callerRecord, dir, coreLine, env } = input;
	const seat = readHcCallerSeat(callerRecord);
	const named = env[HC_APP_SOCKET_ENV] ?? "";
	const record: HcAppConnectionRead =
		dir === null ? { ok: false, reported: HC_APP_CONNECTION_NOWHERE } : readHcAppConnection(dir, core.id);
	const lines = [
		`${coreLine}`,
		`  terminal: ${callerTerminal}, ${seat === null ? "not in a Herdr App space" : `in Herdr App space ${seat.space}${seat.tab === null ? "" : `, tab ${seat.tab}`} (its core record's labels; not proof that App runs now)`}`,
		`  ${HC_APP_SOCKET_ENV}: ${named === "" ? "unset" : named} (in this shell; a caller reads its own)`,
		`  record for this core: ${describeRecord(record)}`,
		`  kept under: ${dir ?? HC_APP_CONNECTION_NOWHERE}${RESOLVED_HERE}`,
	];
	let verdict: { readonly launches: boolean; readonly text: string };
	if (named !== "") {
		const endpoint = resolveHcAppEndpoint(env, deps.app.probe);
		if (endpoint.mode === "reject") {
			verdict = { launches: false, text: `refuse: ${endpoint.reason} (${endpoint.reported})` };
		} else if (endpoint.mode === "standalone") {
			throw new Error("hc-app check: a set variable resolved to standalone");
		} else {
			const admitted = await admitHcAppCaller(
				{ socketPath: endpoint.socketPath, callerTerminal, callerRecord },
				deps.app,
			);
			verdict = admitted.ok
				? {
						launches: true,
						text: `ask the Herdr App named by ${HC_APP_SOCKET_ENV} (it shows this terminal in tab ${admitted.seat.tab})`,
					}
				: {
						launches: false,
						text: `refuse: ${admitted.reason}${admitted.reported === undefined ? "" : ` (${admitted.reported})`} — ${hintOf(admitted.reason)}`,
					};
		}
	} else {
		const decided = await decideHcAppConnected(
			{ core, callerTerminal, callerRecord },
			{ read: () => record, where: dir ?? HC_APP_CONNECTION_NOWHERE, core: coreCall },
			deps.app,
		);
		verdict =
			decided.kind === "standalone"
				? {
						launches: true,
						text:
							decided.why === "unseated"
								? "launch standalone (this terminal is not in a Herdr App space)"
								: "launch standalone (chosen for this core with `entwurf hc-app off`)",
					}
				: decided.kind === "app"
					? {
							launches: true,
							text: `ask the connected Herdr App at ${decided.socketPath} (it shows this terminal in tab ${decided.seat.tab})`,
						}
					: {
							launches: false,
							text: `refuse: ${decided.reason}${decided.reported === undefined ? "" : ` (${decided.reported})`} — ${hintOf(decided.reason)}`,
						};
	}
	lines.push(
		`  App placement check for \`entwurf_fresh_call\` and \`entwurf_resume_call\` from this terminal: ${verdict.text}`,
	);
	io.out(`${lines.join("\n")}\n`);
	return verdict.launches ? 0 : 3;
}
