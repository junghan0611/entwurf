/**
 * check-mux-resume-call — deterministic gate for the resume placement composition
 * (`pi-extensions/lib/mux-resume-call.ts`).
 *
 * Same scope discipline as `check-mux-launch` and `check-mux-fresh-call`: only what is decidable
 * without tmux. There is no fake tmux in this repo and this gate does not introduce one — the
 * real-window axis belongs to the LIVE lifecycle smoke.
 *
 * Every cwd claim below is a MEASURED tmux 3.6a behaviour, not a precaution. They were taken on a
 * private server on 2026-08-06, and each one is a way a resume would look successful while being
 * wrong. Since #73 the classification itself lives in the shared `classify-tmux-cwd.ts` leaf
 * (fresh-call consumes the same rules), so the CWD claims here are asserted against that leaf:
 *
 *   MUXRESUME-CWD-MISSING-REFUSED   a nonexistent `-c` does NOT fail: tmux exits 0, opens the
 *                                   window, and the child lands in $HOME. Nothing downstream can
 *                                   catch it — the launch receipt is well-formed either way.
 *   MUXRESUME-CWD-FORMAT-REFUSED    `-c` is FORMAT-EXPANDED. `<dir>/#{pane_id}` became `<dir>/%0`,
 *                                   and a `#(…)` value was observed running its command.
 *   MUXRESUME-CWD-WHITESPACE-OK     whitespace is SAFE (argv is an array) — so the refusal set
 *                                   stays at two rules and no quoting/escaping layer is owed.
 *   MUXRESUME-ARGV-HAS-CWD          the `-c` actually reaches tmux, after the append shape
 *   MUXRESUME-ARGV-RUNTIME-AFTER-DASHDASH  the runtime and its flags are exec'd, never parsed as
 *                                   tmux options or run through a shell
 *   MUXRESUME-ARGV-CARRIER-FREE     nothing beyond append + the fixed scrub + `-c` + runtime + flags
 *   MUXRESUME-ARGV-IDENTITY-SCRUB   the tmux half empties exactly the two pi identity carriers a tmux
 *                                   server may have inherited — the same scrub fresh-call carries
 *   MUXRESUME-RUNTIME-TABLE         the runtime is a closed per-backend table: pi → pi, claude-code → claude
 *   MUXRESUME-HERDR-REFUSED         inside herdr the tmux resume rail refuses by name, opening nothing
 *   MUXRESUME-NO-IDENTITY           this module never learns which citizen it is reopening
 *   MUXRESUME-SURFACE-SEAM          both surfaces hand the launcher IN; neither lets the v2
 *                                   composition import mux
 *   MUXRESUME-V2-NO-HERDR-IMPORT    the v2 composition imports no herdr module either (#157 G1a)
 *   MUXRESUME-HERDR-COMPOSED        the shared launcher (`visible-resume-launch`, #173) delegates the
 *                                   resume launch to the shared rail root, handing it this leaf's
 *                                   mapping; neither it nor the bridge reads a rail fact
 *                                   (the root's own choice is FCD-RESUME-RAIL-SHARED, beside it)
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ENTWURF_RESUME_LAUNCH_REJECT_HINTS, ENTWURF_TOOL_GUIDANCE } from "../pi-extensions/lib/agent-guidance.ts";
import { classifyTmuxCwd } from "../pi-extensions/lib/classify-tmux-cwd.ts";
import type { Placement } from "../pi-extensions/lib/mux-placement.ts";
import {
	buildResumeCallArgs,
	RESUME_CALL_REJECT_HINT,
	RESUME_CALL_RUNTIME,
	type ResumeCallRejectReason,
	resumeCall,
} from "../pi-extensions/lib/mux-resume-call.ts";

let passed = 0;
function ok(label: string, cond: boolean): void {
	assert.ok(cond, label);
	console.log(`  ok    ${label}`);
	passed++;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), "utf8");

const PLACEMENT: Placement = {
	serverPid: "4242",
	sessionId: "$0",
	windowId: "@1",
	windowIndex: "1",
	paneId: "%1",
	panePid: "4243",
};

function main(): void {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "check-mux-resume-call-"));
	const realDir = path.join(tmp, "project");
	const spaceDir = path.join(tmp, "with space");
	const filePath = path.join(tmp, "a-file");
	fs.mkdirSync(realDir);
	fs.mkdirSync(spaceDir);
	fs.writeFileSync(filePath, "");
	// `assertLaunchTarget` proves the runtime is real BEFORE argv is built, so the argv
	// assertions need an executable that exists rather than a plausible-looking path.
	const runtimeDir = path.join(tmp, "bin");
	fs.mkdirSync(runtimeDir);
	const RUNTIME = path.join(runtimeDir, "pi");
	fs.writeFileSync(RUNTIME, "#!/bin/sh\nexit 0\n", { mode: 0o755 });

	try {
		// ── cwd classification ────────────────────────────────────────────────────────
		ok("an existing absolute directory is accepted", classifyTmuxCwd(realDir) === null);

		ok(
			"[QK:MUXRESUME-CWD-MISSING-REFUSED] a cwd that no longer exists is refused HERE, because tmux would not refuse it — measured: rc=0, the window opens, and the child silently falls back to $HOME, so the resume would land a visible citizen in the wrong project and look successful",
			classifyTmuxCwd(path.join(tmp, "deleted-project")) === "cwd-missing",
		);
		ok(
			"a path that exists but is a FILE is refused as its own cause, not as missing",
			classifyTmuxCwd(filePath) === "cwd-not-directory",
		);
		ok(
			"[QK:MUXRESUME-CWD-FORMAT-REFUSED] a cwd containing '#' is refused unrun — measured: tmux FORMAT-EXPANDS the -c value, so `<dir>/#{pane_id}` silently became `<dir>/%0` and a `#(…)` value was observed executing its command; a path is data and tmux reads it as a format",
			classifyTmuxCwd(path.join(tmp, "#{pane_id}")) === "cwd-format-token" &&
				classifyTmuxCwd(path.join(tmp, "#(touch x)")) === "cwd-format-token",
		);
		ok(
			"the '#' refusal precedes the filesystem question, whose answer would be about a path tmux is not going to use",
			classifyTmuxCwd(path.join(realDir, "#nope")) === "cwd-format-token",
		);
		ok(
			"a relative cwd is refused before anything touches the filesystem",
			classifyTmuxCwd("project") === "cwd-not-absolute",
		);
		ok(
			"[QK:MUXRESUME-CWD-WHITESPACE-OK] a cwd containing whitespace is ACCEPTED — measured: argv is an array, tmux does not re-split it, and the directory arrived intact; inventing a quoting grammar here would refuse real project paths for a danger that was measured not to exist",
			classifyTmuxCwd(spaceDir) === null,
		);

		// ── argv shape ────────────────────────────────────────────────────────────────
		const runtimeArgs = ["--entwurf-control", "--session", "/s.jsonl", "--model", "m"] as const;
		const args = buildResumeCallArgs(PLACEMENT, realDir, RUNTIME, runtimeArgs);

		ok(
			"[QK:MUXRESUME-ARGV-HAS-CWD] the recorded cwd reaches tmux as `-c <dir>` — without it the window inherits the CALLER's directory and the citizen comes back in someone else's project",
			args.includes("-c") && args[args.indexOf("-c") + 1] === realDir,
		);
		ok(
			"the append shape is the leaf's: detached, appended at {end} of the caller's own session, printing the shared handle format",
			args[0] === "new-window" &&
				args.includes("-d") &&
				args.includes("-a") &&
				args[args.indexOf("-t") + 1] === "$0:{end}",
		);
		ok(
			"[QK:MUXRESUME-ARGV-RUNTIME-AFTER-DASHDASH] the runtime is preceded by `--` and every caller flag follows it, so tmux execs pi directly instead of reading `--session` as a tmux option or running the line through a shell",
			args[args.indexOf("--") + 1] === RUNTIME &&
				args.slice(args.indexOf("--") + 2).join(" ") === runtimeArgs.join(" "),
		);
		// Scoped to the TMUX prefix, before `--`. Everything after that belongs to pi, and a real
		// resume argv legitimately carries `-e <bridge>` there — asserting `-e` is absent from the
		// whole line would be green only because this fixture has no extensions, and would go red
		// on the recorded-ACP shape that actually ships.
		const tmuxPrefix = args.slice(0, args.indexOf("--"));
		const envAssignments = tmuxPrefix.flatMap((token, at) => (token === "-e" ? [tmuxPrefix[at + 1]] : []));
		ok(
			"[QK:MUXRESUME-ARGV-CARRIER-FREE] the TMUX half of the argv is exactly the append shape plus the fixed scrub and -c — no -n window name, no -b, and every -e only EMPTIES an identity carrier; the runtime's own flags live after `--` and are not tmux's business",
			!tmuxPrefix.includes("-n") &&
				!tmuxPrefix.includes("-b") &&
				envAssignments.every((assignment) => assignment === "PI_SESSION_ID=" || assignment === "PI_AGENT_ID="),
		);
		ok(
			"[QK:MUXRESUME-ARGV-IDENTITY-SCRUB] the TMUX half empties exactly PI_SESSION_ID and PI_AGENT_ID — a tmux server started from a pi shell hands its window a stale identity, and a resumed Claude Code, which never re-exports its own, would present it to its bridge",
			JSON.stringify(envAssignments) === JSON.stringify(["PI_SESSION_ID=", "PI_AGENT_ID="]),
		);
		ok(
			"a cwd that classification refuses can never be built into argv either — the builder re-checks rather than trusting its caller",
			(() => {
				try {
					buildResumeCallArgs(PLACEMENT, path.join(tmp, "#x"), RUNTIME, runtimeArgs);
					return false;
				} catch {
					return true;
				}
			})(),
		);
		ok(
			"a non-native session selector is refused before tmux is invoked",
			(() => {
				try {
					buildResumeCallArgs({ ...PLACEMENT, sessionId: "entwurf; kill-server" }, realDir, RUNTIME, []);
					return false;
				} catch {
					return true;
				}
			})(),
		);

		// ── refusals happen BEFORE any mutation ───────────────────────────────────────
		// No tmux context at all: a bad cwd must still be the reason, because it is decided first
		// and nothing may reach tmux while it is wrong.
		const noTmux = resumeCall({ backend: "pi", cwd: path.join(tmp, "gone"), runtimeArgs: [] }, {});
		ok(
			"an unusable cwd refuses even outside tmux — the cwd question is settled before placement, so no window can exist by the time it is answered",
			!noTmux.ok && noTmux.reason === "cwd-missing",
		);
		const outsideTmux = resumeCall({ backend: "pi", cwd: realDir, runtimeArgs: [] }, { PATH: "/nonexistent" });
		ok(
			"with a good cwd and no runtime on PATH, the refusal is the runtime — preconditions are proven before placement is even read",
			!outsideTmux.ok && outsideTmux.reason === "runtime-unresolved",
		);

		// Inside herdr the rail is refused FIRST and by name: a good cwd, a runtime on PATH and no TMUX
		// at all would otherwise reach the placement question and answer something about tmux.
		const insideHerdr = resumeCall(
			{ backend: "pi", cwd: realDir, runtimeArgs: [] },
			{ HERDR_ENV: "1", PATH: runtimeDir },
		);
		ok(
			"[QK:MUXRESUME-HERDR-REFUSED] inside herdr (HERDR_ENV=1) the tmux resume rail refuses as herdr-resume-unsupported before anything else — an ambient TMUX would otherwise open the window somewhere the operator is not looking",
			!insideHerdr.ok && insideHerdr.reason === "herdr-resume-unsupported",
		);

		// #178: the same for a Herdr Core marker — either variable, and before the cwd or the runtime is
		// looked at. Both markers at once still name herdr first; the dispatch root owns that conflict.
		const insideHc = [{ HC_TERMINAL_ID: "t7" }, { HC_TERMINAL_SOCKET: "/run/user/1000/herdr-core/default.sock" }].map(
			(marker) =>
				resumeCall(
					{ backend: "pi", cwd: "relative/never-read", runtimeArgs: [] },
					{ ...marker, PATH: "", TMUX: "/tmp/tmux-1000/default,1,0", TMUX_PANE: "%1" },
				),
		);
		const emptyMarkers = resumeCall(
			{ backend: "pi", cwd: realDir, runtimeArgs: [] },
			{ HC_TERMINAL_ID: "", HC_TERMINAL_SOCKET: "", PATH: runtimeDir },
		);
		ok(
			"[QK:MUXRESUME-HC-REFUSED] with a Herdr Core marker the tmux resume rail refuses as hc-resume-unsupported before the cwd, the runtime or tmux is consulted — an ambient TMUX would otherwise open the window outside the core the caller sits in; empty markers are no marker",
			insideHc.every((r) => !r.ok && r.reason === "hc-resume-unsupported") &&
				!emptyMarkers.ok &&
				emptyMarkers.reason === "no-tmux-context" &&
				RESUME_CALL_REJECT_HINT["hc-resume-unsupported"].includes("nothing was opened"),
		);

		// ── every reason is answerable ────────────────────────────────────────────────
		const reasons: ResumeCallRejectReason[] = [
			"herdr-resume-unsupported",
			"hc-resume-unsupported",
			"no-tmux-context",
			"anchor-malformed",
			"anchor-unresolved",
			"anchor-mismatch",
			"cwd-not-absolute",
			"cwd-format-token",
			"cwd-missing",
			"cwd-not-directory",
			"runtime-unresolved",
			"runtime-not-absolute",
			"runtime-path-whitespace",
			"runtime-missing",
			"runtime-not-regular-file",
			"runtime-not-executable",
		];
		ok(
			"every reject reason has a hint a caller can act on — a reason without one is a reason they will guess about",
			reasons.every((r) => typeof RESUME_CALL_REJECT_HINT[r] === "string" && RESUME_CALL_REJECT_HINT[r].length > 0),
		);
		ok(
			"[QK:MUXRESUME-LAUNCH-REJECT-HINTS-FROM-ROOT] every launch-stage resume hint is the root ENTWURF.json text for its own reason, and the table names exactly the verb's reasons",
			reasons.every((r) => RESUME_CALL_REJECT_HINT[r] === ENTWURF_RESUME_LAUNCH_REJECT_HINTS[r]) &&
				JSON.stringify(Object.keys(RESUME_CALL_REJECT_HINT).sort()) === JSON.stringify([...reasons].sort()) &&
				JSON.stringify(Object.keys(ENTWURF_RESUME_LAUNCH_REJECT_HINTS).sort()) === JSON.stringify([...reasons].sort()),
		);
		ok(
			"[QK:MUXRESUME-RUNTIME-TABLE] the runtime is a closed per-backend table, pi → pi and claude-code → claude — never a command a caller supplies",
			JSON.stringify(RESUME_CALL_RUNTIME) === JSON.stringify({ pi: "pi", "claude-code": "claude" }),
		);

		// ── boundaries, asserted on source ────────────────────────────────────────────
		const SRC = read("pi-extensions/lib/mux-resume-call.ts");
		ok(
			"[QK:MUXRESUME-NO-IDENTITY] the module never mentions a garden id, a record, a lock or a transcript — it opens a place at a directory and knows nothing about whose citizen it is",
			!/gardenId|readAddressableMetaIdentity|acquireLock|transcriptPath/.test(SRC),
		);
		// Every static form (from / bare / export-from) is parsed and dynamic loading is refused, so a
		// fourth lane cannot enter through a shape the parser does not see. The one non-mux member is the
		// node:fs-only guidance reader (#154 C1-D), whose own leaf-ness is GUIDANCE-READER-LEAF-IMPORTS.
		const resumeImports = [
			...SRC.matchAll(/^\s*(?:import|export)\s[^;]*?\sfrom\s+["']([^"']+)["']/gm),
			...SRC.matchAll(/^\s*import\s+["']([^"']+)["']/gm),
		].map((m) => m[1]);
		ok(
			"[QK:MUXRESUME-IMPORT-SET] it imports exactly the mux lane (placement leaf, cwd classifier, the launch-runtime precondition leaf) plus the guidance reader — no entwurf core, no delivery, no dynamic import",
			JSON.stringify([...resumeImports].sort()) ===
				JSON.stringify([
					"./agent-guidance.ts",
					"./classify-tmux-cwd.ts",
					"./launch-runtime.ts",
					"./mux-placement.ts",
				]) &&
				!/\bimport\s*\(|\brequire\s*\(/.test(SRC) &&
				!/meta-session/.test(SRC),
		);
		ok(
			"it uses the SHARED APPEND_FORMAT rather than adding a start-path field: `-P -F` prints its row BEFORE the child chdirs (measured — pane_current_path there still reports the CALLER's cwd), so a path field would be both free-form in a `|`-joined row and racy",
			SRC.includes("APPEND_FORMAT") && !SRC.includes("pane_start_path"),
		);

		const PI_SURFACE = read("pi-extensions/entwurf-control.ts");
		const MCP_SURFACE = read("mcp/entwurf-bridge/src/index.ts");
		const PI_CODE = PI_SURFACE.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
		const V2_RESUME = read("pi-extensions/lib/entwurf-v2-visible-resume.ts");
		// IMPORTS, not mentions: the module header names the mux side deliberately (that is the
		// architecture being documented), so an assertion on prose would forbid the explanation
		// rather than the dependency.
		const v2ImportSpecifiers = [...V2_RESUME.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
		ok(
			"[QK:MUXRESUME-SURFACE-SEAM] the v2 composition never IMPORTS mux — the launcher is passed IN, which is what keeps docs/mux-launch-rail.md §11 true in both directions",
			v2ImportSpecifiers.length > 0 && !v2ImportSpecifiers.some((s) => /mux-/.test(s)),
		);
		// #157 G1a: the herdr resume launch reaches v2 through the same seam, so the same fence holds
		// for it. v2 learns which rail ran only from the `rail` its launch handle carries.
		ok(
			"[QK:MUXRESUME-V2-NO-HERDR-IMPORT] the v2 composition imports no herdr module either — the herdr resume launch is passed IN through the same seam, so neither rail's CLI enters entwurf core",
			v2ImportSpecifiers.length > 0 && !v2ImportSpecifiers.some((s) => /herdr-/.test(s)),
		);
		// #173: a visible resume has two entries (this bridge and the `entwurf resume` CLI), so the
		// launcher both hand to the v2 composition is one lib module, `visible-resume-launch`. The
		// bridge joins that module to the v2 composition and no longer reaches the mux leaf itself.
		const LAUNCH_ROOT = read("pi-extensions/lib/visible-resume-launch.ts");
		const LAUNCH_ROOT_IMPORTS = [...LAUNCH_ROOT.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
		ok(
			"the bridge joins the shared resume launcher to the v2 composition and reaches the mux leaf only through it — one launcher for every entry",
			/visible-resume-launch/.test(MCP_SURFACE) &&
				/entwurf-v2-visible-resume/.test(MCP_SURFACE) &&
				!/mux-resume-call/.test(MCP_SURFACE.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")),
		);
		// #125: pi reaches entwurf_resume_call through Pi's built-in MCP — the bridge above IS its
		// surface. The native pi registration, its target-only TypeBox schema and its description are
		// retired with it (registration and target-only are held on the runtime tools/list by
		// BRIDGEBOOT-RESUME-CALL-REGISTERED / -TARGET-ONLY, the description by DESC-CONTRACT-MCP below).
		// What is left to say about the pi file is that it does not come back as a second root.
		ok(
			"the pi extension no longer joins the resume halves itself — no second composition root beside the bridge",
			!/mux-resume-call/.test(PI_CODE) && !/entwurf-v2-visible-resume/.test(PI_CODE),
		);
		// The pass-through half the native claim used to carry, now on the one surface that has it:
		// the handler hands the validated target to the v2 composition UNCHANGED. The schema proves the
		// input is target-only; this proves the value that reaches the record lookup is that input.
		const MCP_RESUME_BLOCK = (MCP_SURFACE.split('"entwurf_resume_call",')[1] ?? "").split("\n);")[0];
		ok(
			"[QK:MUXRESUME-MCP-TARGET-PASSTHROUGH] the bridge handler passes its target straight to visibleResume — a rewritten, defaulted or substituted id would reopen a DIFFERENT citizen than the one the caller named",
			/async \(\{ target \}, extra\) =>/.test(MCP_RESUME_BLOCK) &&
				/await visibleResume\(target, makeVisibleResumeDeps\(visibleResumeLaunch\)\)/.test(MCP_RESUME_BLOCK),
		);
		// #157 G1a, relocated by #173: the launcher is where this leaf meets the v2 composition, but the
		// rail is NOT chosen there. The shared root (`dispatchResumeLaunch` in fresh-call-dispatch, held
		// there by FCD-RESUME-RAIL-SHARED) reads the capability fact; the launcher module hands it this
		// leaf's fixed mapping and imports no herdr module, and neither does the bridge (its reading no
		// rail fact is FCD-SURFACE-ROOT-ONLY). Its exact import set is asserted so a second rail cannot
		// enter beside the root.
		const MCP_IMPORTS = [...MCP_SURFACE.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
		const TMUX_RESUME_BLOCK = (LAUNCH_ROOT.split("export const tmuxResumeLaunch")[1] ?? "").split("\n};")[0];
		ok(
			"[QK:MUXRESUME-HERDR-COMPOSED] the shared launcher hands every resume launch to the shared rail root together with this tmux leaf's mapping, and neither it nor the bridge imports a herdr module — a launcher that called this leaf directly would refuse every resume inside herdr, and one that reached a herdr launch itself would be a second copy of the rail choice",
			/^export const visibleResumeLaunch: VisibleResumeDeps\["launch"\] = \(input\) =>\n\tdispatchResumeLaunch\(input, tmuxResumeLaunch\);$/m.test(
				LAUNCH_ROOT,
			) &&
				/resumeCall\(\{ backend: input\.backend, cwd: input\.cwd, runtimeArgs: input\.runtimeArgs \}\)/.test(
					TMUX_RESUME_BLOCK,
				) &&
				JSON.stringify([...LAUNCH_ROOT_IMPORTS].sort()) ===
					JSON.stringify(["./entwurf-v2-visible-resume.ts", "./fresh-call-dispatch.ts", "./mux-resume-call.ts"]) &&
				MCP_IMPORTS.includes("../../../pi-extensions/lib/visible-resume-launch.ts") &&
				!MCP_IMPORTS.some((s) => /herdr-/.test(s)),
		);

		// ── the description contract ────────────────────────────────────────────────
		// Not prose parity — three claims an operator acts on, plus the host's own cap.
		const MCP_DESC = ENTWURF_TOOL_GUIDANCE.entwurf_resume_call.descriptions.mcp;
		const statesTheContract = (text: string): boolean =>
			/dormant/i.test(text) && /submits NO prompt/i.test(text) && /observation/i.test(text) && /launch/i.test(text);

		ok(
			"MCP bridge: the resume description fits the host's 2048-char tool-description cap",
			MCP_DESC.length > 0 && MCP_DESC.length <= 2048,
		);
		// The claim token is written OUT, not interpolated: qualification requires each `[QK:…]` to
		// appear literally exactly once in its gate source, so a token assembled at runtime names a
		// claim no manifest can bind to.
		ok(
			"[QK:MUXRESUME-DESC-CONTRACT-MCP] MCP bridge: the description states the three things a caller acts on — DORMANT targets only, no prompt is submitted, and TWO receipts whose observation is the fact that matters",
			statesTheContract(MCP_DESC),
		);
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}

	console.log(`\ncheck-mux-resume-call: ${passed} checks passed`);
}

main();
