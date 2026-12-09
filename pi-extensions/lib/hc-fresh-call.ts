/**
 * hc-fresh-call — open ONE new sibling in a new Herdr Core (hc) terminal, from inside an hc terminal
 * (#181). The hc half of `entwurf_fresh_call`, and only its LAUNCH.
 *
 * WHAT IS SHARED AND WHAT IS NOT. The part of an hc launch that does not know which verb asked —
 * the two reads that admit the inherited `HC_TERMINAL_*` context, the one `terminal.run` and its echo
 * — is `hcRunOnCallerCore` in `hc-launch.ts`, the same function a same-id resume runs. What is fresh
 * here is what makes a fresh call a fresh call on every rail: the shared input contract, the framed
 * first-turn prompt, the backend's argv dialect and the callback pair in the launch env. Nothing in
 * this file reads a record, resolves a garden id or decides that a sibling arrived.
 *
 * `terminal.run` IS AN EXEC WITH AN ENV MAP, so it carries the tmux rail's shape — one argv vector,
 * the prompt as one argument, the callback pair as two env entries — and none of herdr agent-start's
 * one-line folding. `[source herdr-core v0.1.20 crates/herdr-core/src/api/run.rs:5-20]` the core
 * looks `argv[0]` up as a template name first; this leaf only ever sends an absolute file there, and
 * the shared echo check refuses a reply that carries a first message.
 *
 * THREE BACKENDS: pi, Claude Code and pi-durable — the ones a same-id resume already opens on this
 * rail. Codex and Copilot are outside this cut and refused by name before anything is read.
 *
 * THE RUNTIME IS RESOLVED ON THE CALLER'S PATH (pi, claude) or is this package's own launcher
 * (pi-durable): the program starts with the CORE's environment, so a bare name is never handed over.
 *
 * THE START DIRECTORY IS ALWAYS SENT. Requested, else a record-backed Codex caller's record cwd
 * (refused when it has none), else this process's own directory. An omitted `cwd` would be the
 * core's default folder, which is not a fact about the caller.
 *
 * WHAT THE RECEIPT IS NOT. A LAUNCH: the core created a terminal and started that argv in it. It is
 * not the sibling's garden id (that arrives in the callback's sender envelope), not proof its first
 * turn ran, and not a delivery coordinate. Nothing here polls for the callback or retries a launch
 * whose outcome is unknown.
 *
 * OPT-IN HERDR APP PLACEMENT (#182). With `ENTWURF_HC_APP_SOCKET` set, the same launch also asks the
 * named Herdr App to show the sibling in the tab right after the caller's (`hc-app-placement.ts`):
 * the App seat is admitted before the write, the write carries the caller's `herdr.space`, and after
 * it this App must show THIS launch before one `tab.move`. What the App was seen to do is a separate
 * layer of the receipt: the launch stands whatever it says. Unset or empty, the App CONNECTED for the
 * caller's own core decides (#183, `hc-app-connection.ts`): read only for a caller its core record seats
 * in an App, after the two reads and before the write. A seated caller on a core nobody connected is
 * refused (`hc-app-not-connected`); an unseated caller is the standalone launch, packet for packet.
 */

import { randomBytes } from "node:crypto";
import path from "node:path";
import { callbackEnvAssignments } from "./callback-env.ts";
import {
	composeBackendArgs,
	composeFreshCallPrompt,
	FRESH_CALL_PROVIDER_HINT,
	type FreshCallInputRejectReason,
	type FreshCallProviderRejectReason,
	normalizeFreshCallInputs,
	TASK_MAX_CHARS,
} from "./fresh-call-composition.ts";
import {
	decideHcAppConnected,
	type HcAppConnectedRejectReason,
	type HcAppConnectionDeps,
	hcAppConnectionProductionDeps,
} from "./hc-app-connection.ts";
import {
	admitHcAppCaller,
	HC_APP_PRODUCTION_DEPS,
	HC_APP_SOCKET_ENV,
	type HcAppDeps,
	type HcAppPlacement,
	type HcAppRejectReason,
	type HcAppSeat,
	observeHcAppPlacement,
	resolveHcAppEndpoint,
} from "./hc-app-placement.ts";
import {
	classifyCwd,
	HC_LAUNCH_PRODUCTION_DEPS,
	HC_RESUME_HINT,
	HC_SCRUBBED_ENV,
	type HcCallerAdmission,
	type HcCore,
	type HcLaunchDeps,
	type HcRecovery,
	type HcResumeLaunchFailureReason,
	type HcResumeRejectReason,
	hcRunOnCallerCore,
	resolveHcContext,
} from "./hc-launch.ts";
import {
	PI_DURABLE_PREFLIGHT_HINT,
	type PiDurablePreflightRejectReason,
	piDurableFreshPreflight,
} from "./pi-durable-fresh-preflight.ts";
import { PI_DURABLE_RUNTIME_HINT } from "./pi-durable-runtime.ts";
import { setupNote } from "./setup-note.ts";

export const HC_FRESH_CALL_BACKENDS = ["pi", "claude-code", "pi-durable"] as const;
export type HcFreshCallBackend = (typeof HC_FRESH_CALL_BACKENDS)[number];

/** What a pi or Claude Code terminal runs first, found on the caller's PATH. pi-durable is absent on
 * purpose: its `argv[0]` is this package's own `run.sh`, then the managed verb. */
export const HC_FRESH_RUNTIME = { pi: "pi", "claude-code": "claude" } as const;

export const HC_FRESH_CALL_OPENING_LINE =
	"You are a fresh visible citizen that entwurf opened in a new Herdr Core terminal.";

/** The terminal name the core lists this launch by: `entwurf-fresh-` plus 16 random hex, 30 of the
 * 32 characters the core allows. Random per call, never the nonce: a name is a view anyone listing
 * the core can read. */
export function mintHcFreshTerminalName(): string {
	return `entwurf-fresh-${randomBytes(8).toString("hex")}`;
}

export type HcFreshCwdSource = "requested" | "codex-caller-record" | "caller-process";

/**
 * Which directory the sibling starts in. The same three-step rule both herdr branches use
 * (`chooseHerdrLayoutCwd`), restated here because an hc leaf imports no other rail; the beside test
 * holds the two to one answer over the whole input matrix. A record-backed Codex caller with no
 * record cwd is REFUSED: its process directory is the app-server's (#95 lane C), not its own.
 */
export function chooseHcFreshCwd(input: {
	readonly requestedCwd?: string;
	readonly callerIsCodex: boolean;
	readonly callerCwd?: string;
	readonly callerProcessCwd: () => string;
}):
	| { readonly ok: true; readonly cwd: string; readonly source: HcFreshCwdSource }
	| { readonly ok: false; readonly reason: "codex-caller-cwd-unavailable" } {
	if (input.requestedCwd !== undefined) return { ok: true, cwd: input.requestedCwd, source: "requested" };
	if (input.callerIsCodex) {
		return input.callerCwd === undefined || input.callerCwd === ""
			? { ok: false, reason: "codex-caller-cwd-unavailable" }
			: { ok: true, cwd: input.callerCwd, source: "codex-caller-record" };
	}
	return { ok: true, cwd: input.callerProcessCwd(), source: "caller-process" };
}

/** Why an hc fresh call was refused BEFORE the one write. Nothing was created by any of them. */
export type HcFreshCallRejectReason =
	| FreshCallInputRejectReason
	| FreshCallProviderRejectReason
	| "acp-model-not-curated"
	| "rail-markers-ambiguous"
	| "hc-placement-tmux-rejected"
	| "codex-caller-cwd-unavailable"
	| PiDurablePreflightRejectReason
	| HcResumeRejectReason
	| HcAppRejectReason
	| HcAppConnectedRejectReason;

/** The App layer of a receipt: which App was asked, the caller's seat in it, and what it was seen to do. */
export interface HcFreshAppLayer {
	readonly socketPath: string;
	/** How that App was named: `ENTWURF_HC_APP_SOCKET` (#182), or the record `entwurf hc-app connect`
	 * left for this core (#183). */
	readonly source: "env" | "connected";
	readonly seat: HcAppSeat;
	readonly placement: HcAppPlacement;
}

export interface HcFreshCallReceipt {
	readonly backend: HcFreshCallBackend;
	readonly model: string;
	readonly core: HcCore;
	/** The new terminal's address on that core — a VIEW, never an address to deliver to. */
	readonly terminal: string;
	readonly name: string;
	readonly pid: string | null;
	readonly runtimePath: string;
	readonly cwd: string;
	readonly cwdSource: HcFreshCwdSource;
	readonly nonce: string;
	/** Present only when an App was asked: named by the operator (#182) or connected for this core (#183). */
	readonly app?: HcFreshAppLayer;
}

export type HcFreshCallResult =
	| { readonly ok: true; readonly receipt: HcFreshCallReceipt }
	| {
			readonly ok: false;
			readonly reason: HcFreshCallRejectReason;
			readonly reported?: string;
			/** #183: the core and the place this caller looked for its connection, on a missing or unreadable record. */
			readonly looked?: string;
	  }
	| {
			readonly ok: false;
			readonly reason: HcResumeLaunchFailureReason;
			readonly core: HcCore;
			readonly hcErrorKind?: string;
			readonly reported?: string;
			readonly recovery: HcRecovery;
			/** Present when a terminal may exist: the tag a callback from it would carry. */
			readonly nonce?: string;
	  };

export interface HcFreshCallDeps extends HcLaunchDeps {
	readonly callerProcessCwd: () => string;
	/** The fresh pi-durable preflight, beside its own predicates; a seam so the order is testable. */
	readonly durablePreflight: typeof piDurableFreshPreflight;
}

export const HC_FRESH_CALL_PRODUCTION_DEPS: HcFreshCallDeps = {
	...HC_LAUNCH_PRODUCTION_DEPS,
	callerProcessCwd: () => process.cwd(),
	durablePreflight: piDurableFreshPreflight,
};

/**
 * Open the sibling. ORDER IS THE SAFETY ARGUMENT: the context, the placement input, the backend, the
 * shared inputs, the directory, the runtime and the argv are all decided before the first socket
 * request; `hcRunOnCallerCore` then makes two reads that create nothing and the ONE write.
 */
export async function hcFreshCall(
	params: {
		readonly backend: string;
		readonly model: string;
		readonly task: string;
		readonly cwd?: string;
		readonly placement?: { readonly tmuxSession?: string };
		readonly callerGardenId: string | null;
		readonly callerCwd?: string;
		readonly callerIsCodex?: boolean;
	},
	env: NodeJS.ProcessEnv,
	nonce: string,
	deps: HcFreshCallDeps = HC_FRESH_CALL_PRODUCTION_DEPS,
	name: string = mintHcFreshTerminalName(),
	appDeps: HcAppDeps = HC_APP_PRODUCTION_DEPS,
	connectionDeps?: HcAppConnectionDeps,
): Promise<HcFreshCallResult> {
	const resolved = resolveHcContext(env);
	if (!resolved.ok) return { ok: false, reason: resolved.reason };

	// ANY placement object is a tmux-shaped request, `{}` included: dropping it would open the sibling
	// somewhere the caller did not ask for under a green receipt.
	if (params.placement !== undefined) return { ok: false, reason: "hc-placement-tmux-rejected" };

	if (!(HC_FRESH_CALL_BACKENDS as readonly string[]).includes(params.backend)) {
		return { ok: false, reason: "hc-backend-unsupported" };
	}
	const backend = params.backend as HcFreshCallBackend;

	const normalized = normalizeFreshCallInputs(params);
	if (!normalized.ok) return { ok: false, reason: normalized.reason };
	const { callerGardenId, model, task, cwd: requestedCwd } = normalized.inputs;

	const chosen = chooseHcFreshCwd({
		...(requestedCwd === undefined ? {} : { requestedCwd }),
		callerIsCodex: params.callerIsCodex === true,
		...(params.callerCwd === undefined ? {} : { callerCwd: params.callerCwd }),
		callerProcessCwd: deps.callerProcessCwd,
	});
	if (!chosen.ok) return { ok: false, reason: chosen.reason };
	const badCwd = classifyCwd(chosen.cwd);
	if (badCwd !== null) return { ok: false, reason: badCwd };

	const prompt = composeFreshCallPrompt({
		backend,
		model,
		task,
		callerGardenId,
		nonce,
		openingLine: HC_FRESH_CALL_OPENING_LINE,
	});

	let runtimePath: string;
	if (backend === "pi-durable") {
		const layout = deps.packageLayout();
		const missing = deps.durablePreflight({
			model,
			firstInput: prompt,
			layout,
			runtime: layout === null ? null : deps.runtimeVerdict(layout),
		});
		if (missing !== null) return { ok: false, reason: missing };
		if (layout === null) throw new Error("hc-fresh-call: the pi-durable preflight passed without a package");
		runtimePath = path.join(layout.root, "run.sh");
		if (!deps.isExecutable(runtimePath)) return { ok: false, reason: "pi-durable-launcher-missing" };
	} else {
		const found = deps.resolveRuntime(HC_FRESH_RUNTIME[backend], env);
		if (found === null) return { ok: false, reason: "hc-runtime-unresolved" };
		runtimePath = found;
	}
	const noCodex = (): string => {
		// Unreachable: codex was refused above. It throws so a later widening cannot inherit a guess.
		throw new Error("hc-fresh-call: codex is not a backend on this rail");
	};
	const argv = [runtimePath, ...composeBackendArgs(backend, { prompt }, model, noCodex, noCodex)];

	// The identity scrub every hc launch carries, then the callback pair from its one validating
	// formatter, which throws rather than emit a pair the callback verb would refuse.
	const launchEnv: Record<string, string> = { ...HC_SCRUBBED_ENV };
	for (const assignment of callbackEnvAssignments({ target: callerGardenId, nonce })) {
		const at = assignment.indexOf("=");
		launchEnv[assignment.slice(0, at)] = assignment.slice(at + 1);
	}

	// The last local decision: does the operator ask a named Herdr App to place this sibling (#182)?
	// A named App that cannot be used refuses here. Unset or empty, the App connected for the caller's
	// own core decides (#183), once that core has answered: an unseated caller stays the standalone
	// launch, packet for packet, and reads no record.
	const endpoint = resolveHcAppEndpoint(env, appDeps.probe);
	if (endpoint.mode === "reject") return { ok: false, reason: endpoint.reason, reported: endpoint.reported };
	const connections = connectionDeps ?? hcAppConnectionProductionDeps(env);
	const callerTerminal = resolved.context.callerTerminal;
	let seat: HcAppSeat | undefined;
	let asked: { readonly socketPath: string; readonly source: "env" | "connected" } | undefined;
	let looked: string | undefined;
	const admit: HcCallerAdmission<HcAppRejectReason | HcAppConnectedRejectReason> =
		endpoint.mode === "app"
			? async (callerRecord) => {
					const admitted = await admitHcAppCaller(
						{ socketPath: endpoint.socketPath, callerTerminal, callerRecord },
						appDeps,
					);
					if (admitted.ok) {
						seat = admitted.seat;
						asked = { socketPath: endpoint.socketPath, source: "env" };
					}
					return admitted;
				}
			: async (callerRecord, core) => {
					const decided = await decideHcAppConnected({ core, callerTerminal, callerRecord }, connections, appDeps);
					if (decided.kind === "reject") {
						looked = decided.looked;
						return {
							ok: false,
							reason: decided.reason,
							...(decided.reported === undefined ? {} : { reported: decided.reported }),
						};
					}
					if (decided.kind === "standalone") return { ok: true };
					seat = decided.seat;
					asked = { socketPath: decided.socketPath, source: "connected" };
					return { ok: true, labels: decided.labels };
				};

	const ran = await hcRunOnCallerCore<HcAppRejectReason | HcAppConnectedRejectReason>(
		resolved.context,
		{ argv, cwd: chosen.cwd, env: launchEnv, name },
		deps,
		admit,
	);
	if (!ran.ok) {
		// #183: a refusal before the write names where this caller looked for its core's record.
		if (!("recovery" in ran) && looked !== undefined) return { ...ran, looked };
		// A terminal that may exist can still call back: the tag is the only way to recognise it.
		return "recovery" in ran && ran.recovery.outcome !== "none" ? { ...ran, nonce } : ran;
	}

	// The launch stands; what the App was seen to do with it is its own layer.
	let app: HcFreshAppLayer | undefined;
	if (asked !== undefined) {
		if (seat === undefined) throw new Error("hc-fresh-call: an App launch ran without an admitted seat");
		const placement = await observeHcAppPlacement(
			{ socketPath: asked.socketPath, seat, callerTerminal, terminal: ran.terminal, name },
			appDeps,
		);
		app = { socketPath: asked.socketPath, source: asked.source, seat, placement };
	}
	return {
		ok: true,
		receipt: {
			backend,
			model,
			core: ran.core,
			terminal: ran.terminal,
			name,
			pid: ran.pid,
			runtimePath,
			cwd: chosen.cwd,
			cwdSource: chosen.source,
			nonce,
			...(app === undefined ? {} : { app }),
		},
	};
}

/** Why each outcome happened, in the caller's terms. The hc transport reasons keep the words the
 * resume rail uses for them; the record-flavoured ones are restated for a call that has no record. */
export const HC_FRESH_HINT: Readonly<Record<HcFreshCallRejectReason | HcResumeLaunchFailureReason, string>> = {
	...HC_RESUME_HINT,
	...FRESH_CALL_PROVIDER_HINT,
	...PI_DURABLE_PREFLIGHT_HINT,
	...PI_DURABLE_RUNTIME_HINT,
	"caller-identity-unavailable":
		"this surface has no record-backed identity, so a sibling would have nowhere to call home",
	"model-empty": "pass the model you want the sibling opened with — it is never inherited from this process",
	"model-invalid": "the model is not in the accepted grammar (no whitespace, no leading dash)",
	"acp-model-not-curated":
		"an entwurf model must be one exact curated ACP id; Cortex ACP is disabled. Pi may otherwise pick another row by substring, so nothing was opened or aliased",
	"task-empty": "a sibling opened with nothing to do is a window nobody asked for",
	"task-too-long": `the task is over the ${TASK_MAX_CHARS}-character interface bound this verb shares with entwurf_v2`,
	"rail-markers-ambiguous":
		"this process carries both a Herdr Core marker (HC_TERMINAL_ID / HC_TERMINAL_SOCKET) and HERDR_ENV=1, so where it actually runs cannot be told from its environment, and no rail is chosen by preference",
	"hc-placement-tmux-rejected":
		"placement names a tmux session, and this process runs in a Herdr Core terminal: the sibling opens on the caller's own core or not at all — omit placement",
	"hc-backend-unsupported":
		"inside a Herdr Core terminal a fresh sibling is pi, pi-durable or Claude Code; no other backend is opened here, and none is sent to tmux or herdr instead",
	"codex-caller-cwd-unavailable":
		"the calling Codex citizen's record carries no cwd and none was requested; its process directory is the app-server's, so no directory is guessed — pass cwd",
	"cwd-not-absolute": "the start directory is not an absolute path",
	"cwd-missing": "the start directory does not exist",
	"cwd-not-directory": "the start path is not a directory",
	"hc-argv-nul": "the task, the model or the launch env holds a NUL byte, which no program can be started with",
	"hc-app-socket-malformed": `${HC_APP_SOCKET_ENV} must name the Herdr App's control socket by an absolute path; unset it for a standalone Herdr Core launch`,
	"hc-app-endpoint-unavailable": `the Herdr App named by ${HC_APP_SOCKET_ENV} did not give a listing, so it cannot place the sibling; nothing falls back to a standalone launch — open that App, fix the path, or unset it`,
	"hc-app-caller-unseated":
		"this caller's own terminal carries no Herdr App space label, so there is no tab to open beside; a terminal the App made or adopted has one",
	"hc-app-caller-not-shown": `the Herdr App named by ${HC_APP_SOCKET_ENV} does not show this caller's terminal in the space (and tab) its labels name, so it is not this caller's App, or not on this core`,
	"hc-app-caller-ambiguous": `the Herdr App named by ${HC_APP_SOCKET_ENV} shows this caller's terminal in more than one tab; no tab is chosen`,
	"hc-app-not-connected": `this caller's terminal sits in a Herdr App space (its core record carries herdr.space), but no Herdr App is connected for this core and ${HC_APP_SOCKET_ENV} is unset. A person connects it once, from a tab of that App: \`entwurf hc-app connect --socket <that App's control socket>\`; or chooses standalone launches on this core: \`entwurf hc-app off\`. Report this to the person; do not retry`,
	"hc-app-connection-unreadable":
		"the Herdr App connection recorded for this core cannot be read, so nothing falls back to a standalone launch; a person rewrites it with `entwurf hc-app connect --socket <path>` or `entwurf hc-app off`, and `entwurf hc-app check` shows what is there",
	"hc-app-connected-unavailable":
		"the Herdr App connected for this core did not answer, or its socket is gone; nothing falls back to a standalone launch — open that App, reconnect if its socket moved (`entwurf hc-app connect --socket <path>`), or choose standalone launches on this core (`entwurf hc-app off`)",
	"hc-app-connected-not-shown":
		"the Herdr App connected for this core does not show this caller's terminal in the space (and tab) its labels name, so it is another App, or not this terminal's — connect from a tab of the App that shows it, or choose standalone launches on this core (`entwurf hc-app off`)",
	"hc-app-connected-ambiguous":
		"the Herdr App connected for this core shows this caller's terminal in more than one tab; no tab is chosen",
};

/** What the App was seen to do, one line each. All of it is the App's own listing: a view. */
function renderAppPlacement(placement: HcAppPlacement): string {
	switch (placement.outcome) {
		case "adjacent": {
			const how = placement.moved
				? "one move requested; adjacency observed"
				: "already there when first seen; nothing moved";
			const selection =
				placement.selectedBefore === placement.selectedAfter
					? `selected tab unchanged (${placement.selectedAfter ?? "none"})`
					: `selected tab ${placement.selectedBefore ?? "none"} → ${placement.selectedAfter ?? "none"}`;
			return `adjacent — tab ${placement.tab}, holding only this sibling, right after the caller's ${placement.callerTab} (${how}); ${selection}`;
		}
		case "unbound":
			return `unbound — this App did not show this launch's terminal and name in time${placement.reported === undefined ? "" : ` (last read: ${JSON.stringify(placement.reported)})`}; nothing was moved, and nothing will be`;
		case "elsewhere":
			return `elsewhere — this App shows it in space ${placement.space}, tab ${placement.tab}, not the caller's; nothing was moved`;
		case "ambiguous":
			return "ambiguous — this App shows this launch more than once; nothing was moved";
		case "shared-tab":
			return `shared-tab — this App shows it in tab ${placement.tab} beside ${placement.terminals - 1} other terminal(s); nothing was moved, since moving the tab moves them`;
		case "caller-gone":
			return `caller-gone — this App shows it as tab ${placement.tab}, but no tab of that space by the caller's id still holds the caller; nothing was moved`;
		case "move-not-applied":
			return `move-not-applied — the one move of tab ${placement.tab} was refused or never reached the App (${JSON.stringify(placement.reported)}); not resent`;
		case "move-unobserved":
			return `move-unobserved — the one move of tab ${placement.tab} was sent (${placement.reply === "ok" ? "the App answered ok" : "no usable answer"}${placement.reported === undefined ? "" : `: ${JSON.stringify(placement.reported)}`}), and no read in the window showed it alone in its tab right after the caller's; not resent`;
	}
}

const CWD_SOURCE_TEXT: Readonly<Record<HcFreshCwdSource, string>> = {
	requested: "requested",
	"codex-caller-record": "the calling Codex citizen's record cwd",
	"caller-process": "this caller's own directory",
};

function reportedSuffix(reported: string | undefined): string {
	return reported === undefined ? "" : ` (reported, display only and unverified: ${JSON.stringify(reported)})`;
}

function renderRecovery(recovery: HcRecovery, core: HcCore, nonce: string | undefined): string {
	const tag = nonce === undefined ? "" : ` A sibling that did start would call back carrying nonce ${nonce}.`;
	switch (recovery.outcome) {
		case "none":
			return "No terminal was created.";
		case "left-open":
			return `Terminal ${recovery.terminal} on core ${core.name} (${core.id}) was created and left as it is: this rail closes nothing.${tag}`;
		case "unknown":
			return `Whether a terminal was created on core ${core.name} (${core.id}) is UNKNOWN; this call names none and does not retry. Look at that core's terminal list before calling again.${tag}`;
	}
}

/** Three outcomes an operator must tell apart at a glance: a refusal that created nothing, a failed
 * write that may have left a terminal, and a launch. */
export function renderHcFreshCall(result: HcFreshCallResult): { text: string; isError: boolean } {
	if (!result.ok) {
		const hint = `${HC_FRESH_HINT[result.reason]}${reportedSuffix(result.reported)}${"looked" in result && result.looked !== undefined ? ` (this caller looked for the record of ${result.looked}, as its own environment resolves it; \`entwurf hc-app check\` shows where a shell looks)` : ""}`;
		if (!("recovery" in result)) {
			return {
				text: `entwurf_fresh_call rejected: ${result.reason} — ${hint}. No terminal was created.`,
				isError: true,
			};
		}
		const kind = result.hcErrorKind === undefined ? "" : ` [hc: ${result.hcErrorKind}]`;
		return {
			text:
				`entwurf_fresh_call failed at the Herdr Core launch: ${result.reason}${kind} — ${hint}.\n` +
				renderRecovery(result.recovery, result.core, result.nonce),
			isError: true,
		};
	}
	const r = result.receipt;
	const app =
		r.app === undefined
			? ""
			: `\n\n` +
				(r.app.source === "env"
					? `Herdr App (opt-in, ${HC_APP_SOCKET_ENV}=${r.app.socketPath}):\n`
					: `Herdr App (connected for this core by \`entwurf hc-app connect\`: ${r.app.socketPath}):\n`) +
				`  caller:   tab ${r.app.seat.tab} in space ${r.app.seat.space} — the App's view, not an address\n` +
				`  placed:   ${renderAppPlacement(r.app.placement)}\n` +
				(r.app.placement.outcome === "unbound"
					? `  closes:   not observed — this App was not seen to adopt the launch\n` +
						`  keep:     not observed — this App was not seen to adopt the launch`
					: `  closes:   Herdr App's policy for a terminal it adopts: closing the App tab, pane or space that ` +
						`shows it ends it; switching tabs does not close one. Not observed by this call\n` +
						`  keep:     Herdr App's policy for a terminal it adopts: keep on, so if its holder is lost the core ` +
						`starts a shell in its place, in its last folder — not this sibling surviving or resuming. Not ` +
						`observed by this call; a standalone launch has neither.`);
	return {
		text:
			`[entwurf fresh call → hc]\n` +
			`  backend:  ${r.backend}\n` +
			`  model:    ${r.model} (requested on the runtime CLI)\n` +
			`  cwd:      ${r.cwd} (${CWD_SOURCE_TEXT[r.cwdSource]}, sent explicitly — not an observation)\n` +
			`  runtime:  ${r.runtimePath} (the first element of the argv the core echoed)\n` +
			`  core:     ${r.core.name} (${r.core.id}) — the core that answered on this caller's own socket\n` +
			`  terminal: ${r.terminal} named ${r.name}${r.pid === null ? "" : `, pid ${r.pid} as the core reported it`} — a VIEW, not an address\n` +
			`  nonce:    ${r.nonce}\n` +
			`\n` +
			`This is a LAUNCH receipt: the core created that terminal and started the argv in it, as nobody's ` +
			`child. It does NOT mean the sibling is running, that its first turn ran, or that the task was ` +
			`delivered. The terminal address is a view — it is not an address and nothing may be dispatched to it.\n` +
			`The sibling's garden id arrives separately — before its task it calls the zero-argument callback verb ` +
			`(a read-only look at the caller may come first), and the sender envelope of THAT message is the ` +
			`address. The nonce above is the correlation tag it carries; the sibling reads it from its own launch ` +
			`env, never from this receipt. Nothing is polling for it; if it never comes — not started, stuck, or ` +
			`held back after its check; this receipt cannot tell which — the terminal is visible and can be read ` +
			`directly.` +
			app +
			(r.backend === "pi-durable" ? "" : setupNote({ seat: `terminal ${r.terminal}`, cwd: r.cwd })),
		isError: false,
	};
}
