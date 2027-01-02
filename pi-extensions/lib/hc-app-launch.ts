/**
 * hc-app-launch — the Herdr App half of ONE Herdr Core launch, whichever verb makes it (#188).
 *
 * A fresh call (#182, #183) and a same-id resume ask the same question: does an App show this caller,
 * and can it show the new terminal in the tab right after the caller's? This module holds that one
 * answer, so the two verbs cannot drift apart. The seat, the wait, the one move and its readback stay
 * `hc-app-placement.ts`'s; which App belongs to a core stays `hc-app-connection.ts`'s; the launch
 * itself stays `hc-launch.ts`'s.
 *
 * THE ORDER. `prepareHcAppLaunch` reads only the environment and the path it names. `admit` runs after
 * the core admitted the caller and before the one write, and is the last place a launch is refused.
 * `place` runs after the terminal exists: whatever the App was seen to do, the launch stands, and
 * nothing here opens a second terminal, closes one, or picks another rail.
 *
 * WHAT IT IS NOT. The placement is the App's view: never an address, a liveness signal, or proof that a
 * sibling started or came back.
 */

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
import { boundHcDiagnostic, type HcCallerAdmission, type HcPrepareResumeApp, type HcSocketCall } from "./hc-launch.ts";

/** Why the App half refused a launch BEFORE the one write. Nothing was created by any of them. */
export type HcAppLaunchRejectReason = HcAppRejectReason | HcAppConnectedRejectReason;

/** The App layer of a receipt: which App was asked, the caller's seat in it, and what it was seen to do. */
export interface HcAppLayer {
	/** The App asked: its control socket here, or its executable and machine when it runs on another (#170). */
	readonly socketPath: string;
	/** How that App was named: `ENTWURF_HC_APP_SOCKET` (#182), or the record `entwurf hc-app connect`
	 * left for this core (#183). */
	readonly source: "env" | "connected";
	readonly seat: HcAppSeat;
	readonly placement: HcAppPlacement | HcAppPlacementUnread;
}

/** The App half itself failed after the launch, at a point it cannot name: the one move may or may not
 * have been sent. Kept apart from `unbound`, which says nothing was moved. */
export interface HcAppPlacementUnread {
	readonly outcome: "unread";
	readonly reported: string;
}

export interface HcAppLaunch {
	readonly admit: HcCallerAdmission<HcAppLaunchRejectReason>;
	/** #183: the core and the place this caller looked for its connection, on a missing or unreadable record. */
	readonly looked: () => string | undefined;
	/** After the launch. Undefined when no App was asked: the standalone launch. */
	readonly place: (terminal: string, name: string) => Promise<HcAppLayer | undefined>;
}

/**
 * The last local decision of an hc launch. A named App that cannot be used refuses here (#182). Unset
 * or empty, the App connected for the caller's own core decides (#183), once that core has answered:
 * an unseated caller stays the standalone launch, packet for packet, and reads no record.
 */
export function prepareHcAppLaunch(
	env: NodeJS.ProcessEnv,
	callerTerminal: string,
	appDeps: HcAppDeps = HC_APP_PRODUCTION_DEPS,
	connectionDeps?: HcAppConnectionDeps,
):
	| { readonly ok: true; readonly app: HcAppLaunch }
	| { readonly ok: false; readonly reason: HcAppRejectReason; readonly reported: string } {
	const endpoint = resolveHcAppEndpoint(env, appDeps.probe);
	if (endpoint.mode === "reject") return { ok: false, reason: endpoint.reason, reported: endpoint.reported };
	const connections = connectionDeps ?? hcAppConnectionProductionDeps(env);
	let asked: Omit<HcAppLayer, "placement"> | undefined;
	let remote: HcSocketCall | undefined;
	let looked: string | undefined;
	const admit: HcCallerAdmission<HcAppLaunchRejectReason> =
		endpoint.mode === "app"
			? async (callerRecord) => {
					const admitted = await admitHcAppCaller(
						{ socketPath: endpoint.socketPath, callerTerminal, callerRecord },
						appDeps,
					);
					if (admitted.ok) asked = { socketPath: endpoint.socketPath, source: "env", seat: admitted.seat };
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
					remote = decided.call;
					asked = { socketPath: decided.socketPath, source: "connected", seat: decided.seat };
					return { ok: true, labels: decided.labels };
				};
	const place = async (terminal: string, name: string): Promise<HcAppLayer | undefined> => {
		if (asked === undefined) return undefined;
		const { socketPath, seat } = asked;
		const call = remote;
		const deps = call === undefined ? appDeps : { ...appDeps, appSocket: () => call };
		try {
			const placement = await observeHcAppPlacement({ socketPath, seat, callerTerminal, terminal, name }, deps);
			return { ...asked, placement };
		} catch (err) {
			// The terminal exists: throwing here would take its receipt, and a resume's observation, with it.
			const reported = boundHcDiagnostic(err instanceof Error ? err.message : String(err));
			return { ...asked, placement: { outcome: "unread", reported } };
		}
	};
	return { ok: true, app: { admit, looked: () => looked, place } };
}

/** Why each App refusal happened, in the caller's terms; the same words for either verb. */
export const HC_APP_LAUNCH_HINT: Readonly<Record<HcAppLaunchRejectReason, string>> = {
	"hc-app-socket-malformed": `${HC_APP_SOCKET_ENV} must name the Herdr App's control socket by an absolute path; unset it for a standalone Herdr Core launch`,
	"hc-app-endpoint-unavailable": `the Herdr App named by ${HC_APP_SOCKET_ENV} did not give a listing, so it cannot place the sibling; nothing falls back to a standalone launch — open that App, fix the path, or unset it`,
	"hc-app-caller-unseated":
		"this caller's own terminal carries no Herdr App space label, so there is no tab to open beside; a terminal the App made or adopted has one",
	"hc-app-caller-not-shown": `the Herdr App named by ${HC_APP_SOCKET_ENV} does not show this caller's terminal in the space (and tab) its labels name, so it is not this caller's App, or not on this core`,
	"hc-app-caller-ambiguous": `the Herdr App named by ${HC_APP_SOCKET_ENV} shows this caller's terminal in more than one tab; no tab is chosen`,
	"hc-app-not-connected": `this caller's terminal sits in a Herdr App space (its core record carries herdr.space), but no Herdr App is connected for this core and ${HC_APP_SOCKET_ENV} is unset. A person connects it once, from a tab of that App: \`entwurf hc-app connect --socket <that App's control socket>\`, or \`entwurf hc-app connect --on <machine> --app <absolute path of that App's executable there>\` when the App runs on another machine; or chooses standalone launches on this core: \`entwurf hc-app off\`. Report this to the person; do not retry`,
	"hc-app-connection-unreadable":
		"the Herdr App connection recorded for this core cannot be read, so nothing falls back to a standalone launch; a person rewrites it with `entwurf hc-app connect --socket <path>`, `entwurf hc-app connect --on <machine> --app <path>` or `entwurf hc-app off`, and `entwurf hc-app check` shows what is there",
	"hc-app-connected-unavailable":
		"the Herdr App connected for this core could not be reached, so nothing falls back to a standalone launch — open that App (on another machine: check that `hc machine ls` shows it connected, and the recorded App path), reconnect if it moved (`entwurf hc-app connect --socket <path>` or `entwurf hc-app connect --on <machine> --app <path>`), or choose standalone launches on this core (`entwurf hc-app off`)",
	"hc-app-connected-not-shown":
		"the Herdr App connected for this core does not show this caller's terminal in the space (and tab) its labels name — connect from a tab of the App that shows it, or choose standalone launches on this core (`entwurf hc-app off`)",
	"hc-app-connected-ambiguous":
		"the Herdr App connected for this core shows this caller's terminal in more than one tab; no tab is chosen",
};

/** Where a caller with a missing or unreadable record looked, for a person to compare with a shell. */
export function renderHcAppLooked(looked: string | undefined): string {
	return looked === undefined
		? ""
		: ` (this caller looked for the record of ${looked}, as its own environment resolves it; \`entwurf hc-app check\` shows where a shell looks)`;
}

/** What the App was seen to do, one line each. All of it is the App's own listing: a view. */
function renderAppPlacement(placement: HcAppLayer["placement"]): string {
	switch (placement.outcome) {
		case "unread":
			return `unread — the terminal opened, but App placement could not be confirmed (${JSON.stringify(placement.reported)}); whether its tab moved is unknown, and nothing is retried`;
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

/** The App layer as a receipt prints it, for a fresh call and a resume alike. */
export function renderHcAppLayer(app: HcAppLayer): string {
	return (
		(app.source === "env"
			? `Herdr App (opt-in, ${HC_APP_SOCKET_ENV}=${app.socketPath}):\n`
			: `Herdr App (connected for this core by \`entwurf hc-app connect\`: ${app.socketPath}):\n`) +
		`  caller:   tab ${app.seat.tab} in space ${app.seat.space} — the App's view, not an address\n` +
		`  placed:   ${renderAppPlacement(app.placement)}\n` +
		(app.placement.outcome === "unbound" || app.placement.outcome === "unread"
			? `  closes:   not observed — this App was not seen to adopt the launch\n` +
				`  keep:     not observed — this App was not seen to adopt the launch`
			: `  closes:   Herdr App's policy for a terminal it adopts: closing the App tab, pane or space that ` +
				`shows it ends it; switching tabs does not close one. Not observed by this call\n` +
				`  keep:     Herdr App's policy for a terminal it adopts: keep on, so if its holder is lost the core ` +
				`starts a shell in its place, in its last folder — not this sibling surviving or resuming. Not ` +
				`observed by this call; a standalone launch has neither.`)
	);
}

/**
 * The same half for a same-id resume (#188), in the words the resume leaf carries: a refusal with its
 * whole hint, and the App layer already rendered. `hc-launch.ts` takes it injected, since the App
 * modules import that file's socket client.
 */
export function prepareHcResumeApp(
	env: NodeJS.ProcessEnv,
	callerTerminal: string,
	appDeps: HcAppDeps = HC_APP_PRODUCTION_DEPS,
	connectionDeps?: HcAppConnectionDeps,
): ReturnType<HcPrepareResumeApp> {
	const refusal = (reason: HcAppLaunchRejectReason, reported: string | undefined, looked?: string) => ({
		ok: false as const,
		reason,
		hint:
			HC_APP_LAUNCH_HINT[reason] +
			(reported === undefined ? "" : ` (reported, display only and unverified: ${JSON.stringify(reported)})`) +
			renderHcAppLooked(looked),
	});
	const prepared = prepareHcAppLaunch(env, callerTerminal, appDeps, connectionDeps);
	if (!prepared.ok) return refusal(prepared.reason, prepared.reported);
	const { admit, looked, place } = prepared.app;
	return {
		ok: true,
		admit: async (callerRecord, core) => {
			const admitted = await admit(callerRecord, core);
			return admitted.ok ? admitted : refusal(admitted.reason, admitted.reported, looked());
		},
		place: async (terminal, name) => {
			const layer = await place(terminal, name);
			return layer === undefined ? undefined : renderHcAppLayer(layer);
		},
	};
}
