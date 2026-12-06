/**
 * launch-runtime — the rail-neutral launch preconditions (#180), owned here so that the three
 * compositions that start a fixed runtime share one proof instead of three copies:
 *
 *   mux-fresh-call / mux-resume-call   open a tmux window (placement rails, docs/mux-launch-rail.md §11)
 *   resume-in-place                    spawn in the CALLING terminal (`entwurf resume`, #180)
 *   mux-launch                         the T1-a `pi` launch, whose argv proof reuses `assertLaunchTarget`
 *
 * Until #180 these lived in `mux-launch.ts`. Moving them out keeps that module's import fence
 * intact — no shipped production source imports mux-launch — while the same-terminal path
 * reuses the identical policy rather than re-deriving it. The POLICY is preserved byte for byte,
 * including the whitespace refusal measured on tmux 3.6a and the PATH-first-hit rule: both are
 * a decision of this package, not a constraint of the OS, and a composition that spawns
 * directly inherits them on purpose so that one runtime path means one thing on every rail.
 * The refusal prose still names `mux-launch:` and tmux: it records where each rule was
 * measured, and callers surface `reason`, never match on the sentence.
 *
 * This leaf imports node builtins only — no mux, no entwurf core, no herdr — and
 * check-mux-launch holds that line (`[QK:LAUNCH-RUNTIME-BUILTIN-ONLY]`).
 */

import { accessSync, constants as fsConstants, statSync } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";

/**
 * The pi identity carrier, scrubbed at the launch seam for EVERY backend (#87 Bundle C).
 *
 * `[측정]` 2026-08-30, private tmux server: a `new-window` pane inherits the tmux SERVER's
 * environment, not the caller's. A server started from a shell that exported `PI_SESSION_ID`
 * hands that value to every window it will ever open — the control run printed
 * `SID=[leaked-uuid]` in a pane the caller never touched. Nothing about the fresh call creates
 * that leak and nothing about it notices: the sibling's own MCP child would read the STALE pair
 * as its authoritative identity and call home as a citizen it is not (`mcp/entwurf-bridge/
 * src/index.ts:692-698` keeps the measured incident — a fresh cell answering with the uuidv7 it
 * found in the environment, confidently and wrong).
 *
 * `-e VAR=` sets the variable EMPTY rather than unsetting it, which tmux has no per-window form
 * for. That is sufficient and not a compromise: every reader of the carrier trims and tests
 * truthiness (`index.ts:212-217`), so empty and absent are the same answer by construction.
 *
 * It is applied to every fresh backend and to every resumed one (#147 L2) because the leak is a
 * property of tmux, not of a vendor or a verb. A
 * scrub only on the backend whose measurement surfaced it would encode the claim that the other
 * five are immune, which is false. It costs the legitimate case nothing: a carrier is only ever
 * authoritative when the process that owns it exported it ITSELF, and a fresh `pi` sibling does
 * exactly that after this argv has run. This is a fixed seam and deliberately NOT a general env
 * carrier — an arbitrary `-e` passthrough would hand callers the environment-shaping power this
 * rail exists to refuse. Two more `-e` assignments ride beside the scrub: the callback pair
 * (`callback-env.ts`), launcher-computed, so the sibling's first action does not retype an
 * address out of prose.
 */
export const SCRUBBED_INHERITED_ENV = ["PI_SESSION_ID=", "PI_AGENT_ID="] as const;

/**
 * Why a launch was refused BEFORE any window was opened. Each is a named refusal, never a
 * fallback — a caller that cannot start the official runtime must not be handed a window.
 *
 *   `runtime-unresolved`        no `PI_RUNTIME_COMMAND` on PATH (or no usable PATH)
 *   `runtime-not-absolute`      a relative target would resolve against the pane's cwd
 *   `runtime-path-whitespace`   tmux re-splits a spaced argv element (measured)
 *   `runtime-missing`           nothing at that path
 *   `runtime-not-regular-file`  a directory/special file cannot be the runtime
 *   `runtime-not-executable`    exec would fail after the window already existed
 */
export type LaunchRejectReason =
	| "runtime-unresolved"
	| "runtime-not-absolute"
	| "runtime-path-whitespace"
	| "runtime-missing"
	| "runtime-not-regular-file"
	| "runtime-not-executable";

/** A named precondition failure. Callers surface `reason`; they never soften it into a
 * fallback launch of something else. */
export class LaunchPreconditionError extends Error {
	readonly reason: LaunchRejectReason;
	constructor(reason: LaunchRejectReason, message: string) {
		super(message);
		this.name = "LaunchPreconditionError";
		this.reason = reason;
	}
}

/** Any ASCII or Unicode whitespace — the tmux re-split hazard is about the space character,
 * but a tab or newline in an argv element is no more launchable and no less a surprise. */
const WHITESPACE = /\s/;

/**
 * The five preconditions, in the order a failure would otherwise bite. Absolute first
 * (everything after it is meaningless for a relative path), whitespace before the filesystem
 * questions (a re-split path's stat is about the wrong file), then present → regular →
 * executable, exactly as `probe-cli-target.ts` orders them.
 */
export function assertLaunchTarget(runtimePath: string): void {
	if (!isAbsolute(runtimePath)) {
		throw new LaunchPreconditionError(
			"runtime-not-absolute",
			`mux-launch: runtime target ${JSON.stringify(runtimePath)} is not absolute — tmux would resolve it against ` +
				"the new pane's cwd, so which binary started would depend on where the window happened to open",
		);
	}
	if (WHITESPACE.test(runtimePath)) {
		throw new LaunchPreconditionError(
			"runtime-path-whitespace",
			`mux-launch: runtime target ${JSON.stringify(runtimePath)} contains whitespace — tmux RE-SPLITS a single ` +
				"argv element on spaces (measured, 3.6a), so this would launch a truncated path with the remainder as " +
				"an argument and the window would die instantly",
		);
	}
	let stat: ReturnType<typeof statSync>;
	try {
		stat = statSync(runtimePath);
	} catch {
		throw new LaunchPreconditionError(
			"runtime-missing",
			`mux-launch: runtime target ${runtimePath} does not exist — refusing before a window is opened onto a ` +
				"runtime that cannot start",
		);
	}
	if (!stat.isFile()) {
		throw new LaunchPreconditionError(
			"runtime-not-regular-file",
			`mux-launch: runtime target ${runtimePath} is not a regular file — a directory or special file cannot be ` +
				"the official runtime",
		);
	}
	try {
		accessSync(runtimePath, fsConstants.X_OK);
	} catch {
		throw new LaunchPreconditionError(
			"runtime-not-executable",
			`mux-launch: runtime target ${runtimePath} is not executable (X_OK) — exec would fail after the window ` +
				"already existed, which is exactly the state this precondition exists to prevent",
		);
	}
}

/**
 * Find the official runtime on the caller's PATH and prove it launchable.
 *
 * PATH rather than a compiled-in location because the official `pi` is whatever the operator's
 * environment resolves — pinning a path here would silently launch a different install than
 * the one the operator gets by typing `pi`. Resolving it to an ABSOLUTE path (rather than
 * handing tmux the bare word) is what makes the preconditions mean anything: a bare `pi`
 * would be re-resolved inside the pane, after the window exists, against an environment this
 * module never checked.
 *
 * Empty PATH entries are skipped rather than treated as cwd — the historical POSIX reading of
 * `::` is a cwd search, and a launch that depends on where the caller stood is the drift this
 * rail refuses.
 */
export function resolveRuntimeOnPath(command: string, env: NodeJS.ProcessEnv = process.env): string {
	const raw = env.PATH;
	const entries = typeof raw === "string" ? raw.split(delimiter).filter((p) => p.length > 0) : [];
	for (const dir of entries) {
		if (!isAbsolute(dir)) continue;
		const candidate = join(dir, command);
		try {
			if (!statSync(candidate).isFile()) continue;
			accessSync(candidate, fsConstants.X_OK);
		} catch {
			continue;
		}
		assertLaunchTarget(candidate);
		return candidate;
	}
	throw new LaunchPreconditionError(
		"runtime-unresolved",
		`mux-launch: no executable ${JSON.stringify(command)} on PATH — refusing to open a window for a ` +
			"runtime that is not installed",
	);
}

/** The fixed runtime each resumable backend reopens with. A closed table, not a command input: the
 * backend boundary is enforced upstream by `resolveResumeLaunchIdentity`. Owned here, beside the
 * pi-durable entry below, so the placement rails (`mux-resume-call`) and the same-terminal mode
 * (`resume-in-place`) start the same file for the same backend. */
export const RESUME_CALL_RUNTIME = { pi: "pi", "claude-code": "claude" } as const;
export type ResumeCallBackend = keyof typeof RESUME_CALL_RUNTIME;

/**
 * #157 B3: a pi-durable resume reopens through the MANAGED verb, exactly as its fresh call does —
 * `entwurf pi-durable` verifies this package's carrier and its SDK set before anything runs, and the
 * durable app is never started bare. It is its own entry (`resumePiDurableCall`) rather than a row of
 * the table above, because it is the one resume whose launch also carries an environment.
 */
export const RESUME_CALL_PI_DURABLE_RUNTIME = "entwurf";
