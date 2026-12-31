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
import type { HcAppConnectionDeps } from "./hc-app-connection.ts";
import {
	HC_APP_LAUNCH_HINT,
	type HcAppLaunchRejectReason,
	type HcAppLayer,
	prepareHcAppLaunch,
	renderHcAppLayer,
	renderHcAppLooked,
} from "./hc-app-launch.ts";
import { HC_APP_PRODUCTION_DEPS, type HcAppDeps } from "./hc-app-placement.ts";
import {
	classifyCwd,
	HC_LAUNCH_PRODUCTION_DEPS,
	HC_RESUME_HINT,
	HC_SCRUBBED_ENV,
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
	| HcAppLaunchRejectReason;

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
	readonly app?: HcAppLayer;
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

	// The last local decision: does an App place this sibling (#182, #183)? `hc-app-launch.ts` owns it.
	const prepared = prepareHcAppLaunch(env, resolved.context.callerTerminal, appDeps, connectionDeps);
	if (!prepared.ok) return { ok: false, reason: prepared.reason, reported: prepared.reported };

	const ran = await hcRunOnCallerCore<HcAppLaunchRejectReason>(
		resolved.context,
		{ argv, cwd: chosen.cwd, env: launchEnv, name },
		deps,
		prepared.app.admit,
	);
	const looked = ran.ok ? undefined : prepared.app.looked();
	if (!ran.ok) {
		// #183: a refusal before the write names where this caller looked for its core's record.
		if (!("recovery" in ran) && looked !== undefined) return { ...ran, looked };
		// A terminal that may exist can still call back: the tag is the only way to recognise it.
		return "recovery" in ran && ran.recovery.outcome !== "none" ? { ...ran, nonce } : ran;
	}

	// The launch stands; what the App was seen to do with it is its own layer.
	const app = await prepared.app.place(ran.terminal, name);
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
	...HC_APP_LAUNCH_HINT,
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
};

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
		const hint = `${HC_FRESH_HINT[result.reason]}${reportedSuffix(result.reported)}${renderHcAppLooked("looked" in result ? result.looked : undefined)}`;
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
	const app = r.app === undefined ? "" : `\n\n${renderHcAppLayer(r.app)}`;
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
