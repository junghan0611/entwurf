/**
 * check-install-surface — the structural half of the node_modules strip-types fence.
 *
 * Node REFUSES `--experimental-strip-types` for any .ts below node_modules. An installed
 * package therefore MUST reach compiled JS for every surface an operator can invoke. That
 * rule was enforced by hand, per surface, and it failed three times: the agy imprint hook
 * (0.12.7 blocker) plus `doctor-pi-provider` / `new-session-id` / `meta-bridge-prune`,
 * which all shipped dead under node_modules while every dev clone stayed green.
 *
 * check-pack-install proves the fence is crossed by DRIVING the installed commands. This
 * gate proves no NEW surface can reintroduce the class, statically and with no side
 * effects — sweeping every subcommand for real would run installers and LIVE gates.
 *
 *   S1   run.sh reaches .ts ONLY through run_ts (one fence, one place).
 *   S2   every operator subcommand (one that is neither a check- nor a smoke- gate) that runs
 *        a .ts — directly OR through a helper function, which is the house style — has a
 *        compiled twin declared in tsconfig.build.json. The exact miss that killed the three.
 *   S3a  no npm bin points at a raw .ts at all; S3b every .sh bin that execs one branches.
 *   S4   dev-only gates are NOT emitted — the tarball ships operator surfaces, not 70+ gate
 *        leaves (a build bloat regression is as real as a missing artifact). A gate with no
 *        explicit arm is dispatched by its own name (`check-x` → `check_x`, run.sh's default
 *        arm), so S4 reads those from the function definitions; a case-label reader alone would
 *        lose every one of them and stay green on what it no longer sees.
 *   S5   no offline smoke carries an obvious write to the operator's real $HOME, and any
 *        smoke that swaps HOME into a sandbox swaps XDG_DATA_HOME with it — moving HOME
 *        alone still writes real install-state below the inherited XDG root, which is
 *        exactly how a verification sweep polluted a live host's provenance (2026-07-14).
 *   S5b  every offline smoke that swaps HOME also swaps XDG_DATA_HOME (HOME alone still
 *        writes real install-state below the inherited XDG root).
 *   S5c  every MUTATING run.sh drive in the offline floor is sandboxed at every root it
 *        writes (agent dir + XDG + HOME), not only by an enclosing export.
 *   S5d  a gate may isolate by PROCESS BOUNDARY instead of by HOME swap: lines inside a
 *        `CONTAINER_RUNNER_EOF` heredoc run in a container, so their $HOME is not this
 *        host's and S5 must not read them as host writes. The exemption covers the BLOCK,
 *        never the file — the same file's host half stays under the tripwire — and it is
 *        verified, not declared: exactly one block, and its command must START with
 *        `docker run` (containing the token is not enough — `echo docker run … <<TAG`
 *        contains it while executing right here).
 *   S7   the release operator surface is one repo-local Agent Skill shared by Claude Code and
 *        pi: project settings point pi at `.claude/skills`, land/prepare/make/publish coexist in
 *        one SKILL.md, the exact-SHA CI oracle ships beside it, and retired prompt copies stay
 *        absent. S7c also pins that the tracked settings carry NO packages key — entwurf's own
 *        checkout self-registers through user scope alone (#110).
 *   S6   tracked first-party text sources are NUL-free (a stray NUL makes git show nothing).
 *   S8   the by-name dispatch answers only for a gate function run.sh itself defined: a run.sh
 *        function that is not a gate (`usage`), a gate name nothing defines, one only an
 *        exported BASH_FUNC_* defines, and one only a comment/heredoc spells all stay the
 *        Unknown command; an admitted gate runs once, with no argv, its streams and exact exit
 *        status intact, and stops at its first failure.
 *   S9   `entwurf --help`, `entwurf help all` and `entwurf help <command>` render root ENTWURF-CLI.json
 *        through scripts/cli-help.mjs. The root forms and the Unknown path print the short root page,
 *        byte for byte a reviewed literal fixture (pinned, written before the data and never generated
 *        from it); `entwurf help all` prints the full catalog — the ce92dc7 usage bytes (a fixture
 *        outside the tarball, pinned) with explicit amendments only, the `entwurf` prefix and the tool
 *        count EXPECTED_TOOLS holds — and starts only node on the renderer with `--all`. Every command
 *        the root page names is described, dispatchable and outside the debt, and an example naming
 *        anything else fails the source by name. The source is read beside the renderer; of the PATH tools
 *        it watches, a help run starts only node on that renderer (a PATH watch, not an exec audit —
 *        the renderer's node:fs-only reach is read directly); a missing or malformed source fails by
 *        name with no fallback text, exit 1 on every form, apart from a refused help request's 2; an
 *        early-closed reader ends the page quietly, both pipe sides 0 under pipefail; the committed
 *        bytes are canonical — the only guard against a duplicated JSON property, which JSON.parse
 *        accepts. A help preflight between `cmd=${1:-}`
 *        and the dispatch case answers `help <command>` and `<command> -h|--help` before any arm: on a
 *        byte copy that stops at the case, every command run.sh has is asked — described ones print
 *        their page, undescribed ones are refused (exit 2) and never run, the five vendor launchers
 *        pass through — and extra argv, the `--help <command>` alias and odd names are refused on one
 *        line. fresh-cut's longer text matches its ce92dc7 source literal minus the old invocation.
 *        The root page is the #153 literal with three explicit #157 amendments (pinned). `entwurf help
 *        team` / `help remote-pair` print guide topics byte for byte reviewed literal fixtures (pinned,
 *        written before the data; remote-pair with one explicit review amendment, pinned too); only
 *        `help <name>` reaches them, through node on the renderer with
 *        `--name`; asked as a command (`team --help`) they are refused, their names are no command's,
 *        `all` or each other's, and the package files they name are shipped by exact files entries.
 *        Coverage reads owners independently of the data: operator commands are the labels of a case
 *        byte-pinned to the reviewed ce92dc7 one (evidence for this change, not a ban on later work),
 *        gate commands are the functions bash itself defines from run.sh — so a definition left only
 *        as heredoc text is no command — and every description names one of them while the
 *        undescribed are exactly the ce92dc7 debt.
 *
 * HONEST SCOPE — what a green run does and does not mean. S1-S4 are structural: they read the
 * dispatch graph and the build manifest, so they hold for any entrypoint written in this repo's
 * style. S5 is a static TRIPWIRE over shell source: it catches a literal live path and ONE hop
 * of variable aliasing, and it does not see a path assembled across several variables, built
 * inside an embedded python/node heredoc, or reached through a helper in another file. A green
 * S5 therefore means "no obvious destructive line", NOT "verification is sandboxed". The real
 * guarantee would be running the whole offline floor under a swapped HOME; that is not done,
 * and not claimed here. Every S was mutation-checked, including bypasses found in
 * review — do not add an S without proving it fails on the bug it names.
 *
 * Read-only for the repo: parses sources; spawns git, and S8's bounded bash probes — the
 * checkout's run.sh on the Unknown path, a byte copy of run.sh in a tmp dir with one fixture gate
 * defined ahead of the unchanged dispatch, and `bash -c` witnesses that an exported function
 * really imports; S9's root-help runs of the checkout's run.sh and of tmp copies carrying a broken
 * help source, under a PATH whose leading shims record what a help run starts, byte copies that
 * stop before the dispatch to list the functions bash defined (scratch HOME/XDG, the same refusing
 * shims), and a byte copy whose dispatch case is preceded by a sentinel exit, on which every command
 * is asked for its help without any arm being reachable. Each probe gets PATH plus at most the BASH_FUNC_* or scratch HOME/XDG its cell names,
 * never the host environment.
 */

import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FRESH_CUT_EXIT } from "../pi-extensions/lib/meta-session.ts";
import { EXPECTED_TOOLS } from "./probe-bridge-command.ts";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUN_SH = readFileSync(path.join(REPO, "run.sh"), "utf8");
const BUILD_TSCONFIG = readFileSync(path.join(REPO, "mcp/entwurf-bridge/tsconfig.build.json"), "utf8");
const PACKAGE_JSON = JSON.parse(readFileSync(path.join(REPO, "package.json"), "utf8")) as {
	bin?: Record<string, string>;
};
// Bash parameter expansion, escaped so the string holds the literal `${1:-}` run.sh carries: the
// line the top-level dispatch starts at.
const DISPATCH = `\ncmd=\${1:-}\n`;
const CLI_JSON = "ENTWURF-CLI.json";
const CLI_RENDERER = "scripts/cli-help.mjs";

/** Copy the help source and its renderer beside a fixture run.sh, where its usage() reads them. */
function stageHelp(dir: string, json: string = readFileSync(path.join(REPO, CLI_JSON), "utf8")): void {
	mkdirSync(path.join(dir, "scripts"), { recursive: true });
	copyFileSync(path.join(REPO, CLI_RENDERER), path.join(dir, CLI_RENDERER));
	writeFileSync(path.join(dir, CLI_JSON), json);
}

let failed = 0;
function ok(label: string, cond: boolean, detail?: string): void {
	if (cond) {
		console.log(`  ok    ${label}`);
		return;
	}
	failed += 1;
	console.error(`  FAIL  ${label}`);
	if (detail) console.error(detail.replace(/^/gm, "        "));
}

/** Lines of run.sh with comments and the run_ts definition body excluded. */
function runShCodeLines(): { line: string; n: number }[] {
	const out: { line: string; n: number }[] = [];
	let inRunTs = false;
	RUN_SH.split("\n").forEach((line, i) => {
		if (/^run_ts\(\)\s*\{/.test(line)) inRunTs = true;
		else if (inRunTs && /^\}/.test(line)) inRunTs = false;
		else if (!inRunTs && !/^\s*#/.test(line)) out.push({ line, n: i + 1 });
	});
	return out;
}

// ─── S1 — run.sh crosses the fence in exactly one place ──────────────────────────────
{
	const raw = runShCodeLines().filter(({ line }) => /node\s+--experimental-strip-types/.test(line));
	ok(
		"S1: run.sh reaches .ts only through run_ts (no raw strip-types call sites)",
		raw.length === 0,
		raw.map(({ line, n }) => `run.sh:${n}: ${line.trim()}`).join("\n"),
	);
}

// ─── S2/S4 — operator commands are compiled; dev gates are not ───────────────────────
const emitted = new Set(
	[...BUILD_TSCONFIG.matchAll(/"\.\.\/\.\.\/scripts\/([a-z0-9-]+)\.ts"/g)].map((m) => m[1] as string),
);

/**
 * subcommand → every .ts it can reach.
 *
 * The naive version — read the `run_ts` call sitting directly under a `case` label — is what the
 * dominant style in this file does NOT look like: nearly every subcommand delegates to a function
 * (`check-shell-quote) check_shell_quote ;;`). A gate that only sees direct calls would pass a new
 * operator command written in the house style with no compiled twin, which is the very bug this
 * file exists to prevent. So resolve through function bodies too.
 */
const RUN_TS_CALL = /run_ts\s+scripts\/([a-z0-9-]+)\.ts/;

function functionTargets(): Map<string, string[]> {
	const byFn = new Map<string, string[]>();
	let fn: string | null = null;
	for (const { line } of runShCodeLines()) {
		// Read the definition line's own tail too: `f() { run_ts scripts/x.ts; }` is a single line,
		// and a parser that only looks at SUBSEQUENT lines walks right past it.
		const def = line.match(/^(?:function\s+)?([a-z_][a-z0-9_]*)\s*\(\)\s*\{(.*)$/);
		if (def) {
			fn = def[1] as string;
			byFn.set(fn, []);
			const tail = def[2] ?? "";
			const inlineCall = tail.match(RUN_TS_CALL);
			if (inlineCall) byFn.get(fn)?.push(inlineCall[1] as string);
			if (tail.includes("}")) fn = null; // one-liner: body opened and closed here
			continue;
		}
		if (fn && /^\}/.test(line)) {
			fn = null;
			continue;
		}
		const call = line.match(RUN_TS_CALL);
		if (fn && call) byFn.get(fn)?.push(call[1] as string);
	}
	return byFn;
}

function subcommandTargets(): Map<string, string[]> {
	const byFn = functionTargets();
	const map = new Map<string, string[]>();
	let current: string | null = null;
	let inCaseBody = false;
	for (const { line } of runShCodeLines()) {
		const label = line.match(/^\s{2}([a-z][a-z0-9-]*)\)\s*$/);
		if (label) {
			current = label[1] as string;
			inCaseBody = true;
			map.set(current, []);
			continue;
		}
		if (!current || !inCaseBody) continue;
		if (/^\s{4};;\s*$/.test(line)) {
			inCaseBody = false;
			continue;
		}
		const direct = line.match(/run_ts\s+scripts\/([a-z0-9-]+)\.ts/);
		if (direct) map.get(current)?.push(direct[1] as string);
		// …and one hop through a helper function, which is how most subcommands are written.
		for (const word of line.trim().split(/[\s;|&(]+/)) {
			const viaFn = byFn.get(word);
			if (viaFn?.length) map.get(current)?.push(...viaFn);
		}
	}
	return map;
}

const targets = subcommandTargets();
const isDevGate = (cmd: string): boolean => cmd.startsWith("check-") || cmd.startsWith("smoke-");

/** Gates no explicit arm claims: run.sh's default arm reaches them by name, check-x → check_x. */
const byNameGates = new Map<string, string[]>();
for (const [fn, ts] of functionTargets()) {
	const cmd = fn.replace(/_/g, "-");
	if (/^(?:check|smoke)_[a-z0-9_]+$/.test(fn) && !targets.has(cmd)) byNameGates.set(cmd, ts);
}
const operatorCmds = [...targets].filter(([cmd, ts]) => !isDevGate(cmd) && ts.length > 0);

{
	const dead = operatorCmds.flatMap(([cmd, tss]) => tss.filter((ts) => !emitted.has(ts)).map((ts) => [cmd, ts]));
	ok(
		`S2: every operator subcommand has a compiled twin (${operatorCmds.length} operator surfaces, direct + via helper)`,
		dead.length === 0,
		dead
			.map(
				([cmd, ts]) =>
					`'entwurf ${cmd}' runs scripts/${ts}.ts, which tsconfig.build.json does not emit —\n` +
					`it will die under node_modules with ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING.\n` +
					`Add "../../scripts/${ts}.ts" to the build include and to the check-pack artifact list.`,
			)
			.join("\n\n"),
	);

	// Counted from the raw text, not through functionTargets, so a reader that stopped seeing gate
	// functions shrinks this set against an independent number instead of passing on fewer rows.
	const gateFnDefs = [...RUN_SH.matchAll(/^((?:check|smoke)_[a-z0-9_]+)\(\)\s*\{/gm)].map((m) => m[1] as string);
	const unaccounted = gateFnDefs.filter((fn) => {
		const cmd = fn.replace(/_/g, "-");
		return !targets.has(cmd) && !byNameGates.has(cmd);
	});
	ok(
		`[QK:DEV-GATE-BY-NAME-READ] S4 reads every gate function: ${byNameGates.size} dispatched by name + the rest under an explicit arm`,
		byNameGates.size > 0 && unaccounted.length === 0,
		unaccounted.length ? `gate functions S4 cannot see: ${unaccounted.join(", ")}` : "no gate is dispatched by name",
	);

	// Names alone are not coverage: a reader that kept every name but lost its leaves would pass
	// the bloat check on empty rows. Two gates the by-name arm reaches, with the leaf each one's
	// run.sh function runs (read off run.sh by hand, not off this reader).
	const knownLeaves: [cmd: string, leaf: string][] = [
		["check-peer-facts", "check-peer-facts"],
		["smoke-herdr-plugin-build-live", "smoke-herdr-plugin-build-live"],
	];
	const lostLeaves = knownLeaves.filter(([cmd, leaf]) => !(byNameGates.get(cmd) ?? []).includes(leaf));
	ok(
		"[QK:DEV-GATE-BY-NAME-LEAVES] S4 reads the run_ts leaf of a by-name gate, not only its name",
		lostLeaves.length === 0,
		lostLeaves.map(([cmd, leaf]) => `'${cmd}' should reach scripts/${leaf}.ts`).join("\n"),
	);

	const bloat = [...targets, ...byNameGates].flatMap(([cmd, tss]) =>
		isDevGate(cmd) ? tss.filter((ts) => emitted.has(ts)).map((ts) => [cmd, ts]) : [],
	);
	ok(
		"[QK:DEV-GATE-BY-NAME-NOT-EMITTED] S4: dev-only gates are not emitted into the tarball (explicit arms and by-name gates)",
		bloat.length === 0,
		bloat.map(([cmd, ts]) => `'${cmd}' is a dev gate but scripts/${ts}.ts is in the build include`).join("\n"),
	);
}

// ─── S8 — the by-name dispatch answers only for a defined gate function ──────────────
{
	// Only PATH crosses: the probes end on the Unknown path, and no host identity or secret has a
	// reason to reach them.
	const probe = (cmd: string) =>
		spawnSync("bash", [path.join(REPO, "run.sh"), cmd], {
			cwd: REPO,
			encoding: "utf8",
			env: { PATH: process.env.PATH ?? "/usr/bin:/bin" },
		});
	// The Unknown path prints the root page: its first line, with its LF, read from the reviewed
	// literal (S9 owns the whole-page comparison), marks that page here.
	const UNKNOWN_PAGE_START = `${readFileSync(path.join(REPO, "test/fixtures/cli-help/root-compact-153.txt"), "utf8").split("\n", 1)[0]}\n`;
	const isUnknown = (cmd: string): boolean => {
		const r = probe(cmd);
		return r.status === 1 && r.stderr === `Unknown command: ${cmd}\n` && r.stdout.startsWith(UNKNOWN_PAGE_START);
	};
	ok(
		"[QK:BY-NAME-GATE-PREFIX] S8a a run.sh function that is not a gate (`usage`) is still the Unknown command, never run by name",
		isUnknown("usage"),
	);
	ok(
		"[QK:BY-NAME-GATE-DEFINED] S8b a gate name no function defines is still the Unknown command (rc 1 + usage), never a bash command-not-found",
		isUnknown("check-no-such-gate"),
	);

	// A byte copy of run.sh with one fixture gate defined ahead of the dispatch, which stays
	// exactly the production text. The gate fails at its third line, so a dispatcher that loses
	// errexit runs the marker after it; a comment and a heredoc spell two more gate names that
	// nothing defines.
	const dir = mkdtempSync(path.join(os.tmpdir(), "entwurf-by-name-"));
	try {
		if (RUN_SH.split(DISPATCH).length !== 2)
			throw new Error(`S8: run.sh no longer has exactly one \`cmd=\${1:-}\` line`);
		const fixture = [
			"check_dispatch_probe() {",
			"  printf 'argc=%s\\n' \"$#\"",
			"  echo probe-stderr >&2",
			"  (exit 7)",
			"  echo MARK-AFTER-FAILURE",
			"}",
			"# check_comment_only() { :; }",
			": <<'TEXT_ONLY'",
			"check_heredoc_only() { :; }",
			"TEXT_ONLY",
		].join("\n");
		const copy = path.join(dir, "run.sh");
		writeFileSync(copy, RUN_SH.replace(DISPATCH, `\n${fixture}${DISPATCH}`));
		stageHelp(dir); // the Unknown path renders the usage, which reads beside run.sh
		const run = (argv: string[], extraEnv: Record<string, string> = {}) =>
			spawnSync("bash", [copy, ...argv], {
				cwd: dir,
				encoding: "utf8",
				env: { PATH: process.env.PATH ?? "/usr/bin:/bin", ...extraEnv },
			});
		const unknownIn = (cmd: string, extraEnv: Record<string, string> = {}): boolean => {
			const r = run([cmd], extraEnv);
			return r.status === 1 && r.stderr === `Unknown command: ${cmd}\n` && r.stdout.startsWith(UNKNOWN_PAGE_START);
		};
		const probe = run(["check-dispatch-probe", "extra-a", "extra-b"]);
		ok(
			"[QK:BY-NAME-GATE-RUNS] S8c an admitted gate runs exactly once: its stdout/stderr pass through and its exact nonzero status (7) is run.sh's",
			probe.status === 7 && probe.stdout.split("argc=").length === 2 && probe.stderr === "probe-stderr\n",
			`rc=${probe.status} stdout=${JSON.stringify(probe.stdout)} stderr=${JSON.stringify(probe.stderr)}`,
		);
		ok(
			"[QK:BY-NAME-GATE-NO-ARGV] S8d the gate is called with no arguments, as the explicit arm it replaced did",
			probe.stdout.startsWith("argc=0\n"),
			`stdout=${JSON.stringify(probe.stdout)}`,
		);
		ok(
			"[QK:BY-NAME-GATE-STOPS] S8e the gate stops at its first failure: the line after it never runs",
			!probe.stdout.includes("MARK-AFTER-FAILURE") && probe.status === 7,
			`rc=${probe.status} stdout=${JSON.stringify(probe.stdout)}`,
		);
		// An exported function for `fn`, plus the witness that bash really imports that spelling —
		// without it, a malformed variable would leave no function to refuse and a cell would pass
		// on nothing.
		const exportFn = (fn: string): { env: Record<string, string>; imported: boolean } => {
			const env = { [`BASH_FUNC_${fn}%%`]: "() {  echo env-function-ran\n}" };
			const w = spawnSync("bash", ["-c", fn], {
				encoding: "utf8",
				env: { PATH: process.env.PATH ?? "/usr/bin:/bin", ...env },
			});
			return { env, imported: w.stdout === "env-function-ran\n" };
		};
		const envOnly = exportFn("check_env_only");
		ok(
			"[QK:BY-NAME-GATE-DEFINED-HERE] S8f a gate only an exported environment function defines is the Unknown command",
			envOnly.imported && unknownIn("check-env-only", envOnly.env),
			`import witness: ${envOnly.imported}`,
		);
		// The same refusal for a name run.sh spells only in a comment or a heredoc, with a real
		// exported function of that name present — the text must not vouch for it.
		const textOnly = ["check_comment_only", "check_heredoc_only"].map((fn) => {
			const e = exportFn(fn);
			return { fn, imported: e.imported, unknown: unknownIn(fn.replace(/_/g, "-"), e.env) };
		});
		ok(
			"S8g an exported function whose name run.sh spells only in a comment or a heredoc is the Unknown command",
			textOnly.every((c) => c.imported && c.unknown),
			JSON.stringify(textOnly),
		);
		const shadowed = run(["check-dispatch-probe"], { "BASH_FUNC_check_dispatch_probe%%": "() {  exit 0\n}" });
		ok(
			"S8h an environment function with the name of a gate run.sh defines does not replace it",
			shadowed.status === 7 && shadowed.stdout === "argc=0\n",
			`rc=${shadowed.status} stdout=${JSON.stringify(shadowed.stdout)}`,
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

// ─── S9 — `entwurf --help` renders ENTWURF-CLI.json, which describes only real commands ─
{
	// The independent oracle is what ce92dc7's usage() heredoc actually printed, kept byte for byte
	// outside the tarball; the pin fences the fixture itself so neither can drift alone. It is the
	// CONTENT oracle of the full catalog — the page `entwurf help all` prints, which was the root page
	// until the root became the short page below — and no expected catalog text or inventory is
	// derived from the description data. The command pages further down are checked against a page
	// built from the data entry — a routing and format oracle; their content is bound by this catalog
	// fixture (every synopsis and summary also prints in the catalog) and by fresh-cut's own fixture.
	const OLD_USAGE_FIXTURE = "test/fixtures/cli-help/usage-ce92dc7.txt";
	const OLD_USAGE_SHA256 = "e67f1cb97e5022b865f525d8fb37e3cd0fd0adac927323efd2f27beb9c9e23e6";
	const oldUsage = readFileSync(path.join(REPO, OLD_USAGE_FIXTURE), "utf8");
	const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");
	if (sha256(oldUsage) !== OLD_USAGE_SHA256) throw new Error(`S9: ${OLD_USAGE_FIXTURE} is not the ce92dc7 usage`);
	// The root page's own oracle: a reviewed literal, pinned, written before the data that renders it
	// and never generated from it. Moving the root forms from the catalog bytes to these is the
	// intended change; the catalog keeps its own oracle above, observed through `help all`.
	const COMPACT_FIXTURE = "test/fixtures/cli-help/root-compact-153.txt";
	const COMPACT_SHA256 = "30176fa0a2e8598a2ffca98c0e2c4ac773f57dc3428042e15286c87e2b8832ae";
	const compact153 = readFileSync(path.join(REPO, COMPACT_FIXTURE), "utf8");
	if (sha256(compact153) !== COMPACT_SHA256) {
		throw new Error(`S9: ${COMPACT_FIXTURE} is not the reviewed root page`);
	}
	// #157 (main 0922fd, approved for GLG): the help row names a command or a topic, and one footer
	// line points at the two guides; #157 stage 4 adds the Claude Code launch row. Exactly these three
	// literal edits of the #153 page, each exactly once, and the result pinned too — the sha below was
	// taken from the amended literal before the data changed.
	const ROOT_AMENDMENTS_157: { old: string; next: string }[] = [
		{
			old: "  entwurf help [<command>]            this overview, or one command's full description\n",
			next: "  entwurf help [<name>]               this overview, or command/topic help\n",
		},
		{
			old: "not commands here. Advanced maintenance and development gates: entwurf help all\n",
			next: "not commands here. Advanced maintenance and development gates: entwurf help all\nGuides: entwurf help team | entwurf help remote-pair\n",
		},
		// #157 stage 4 (GLG, relayed by main 07697d): the Claude Code launch row, right after
		// pi-durable's — receipt: the run.sh `claude)` arm. Pinned below with the other two.
		{
			old: "  entwurf pi-durable [args...]        the packaged durable pi launcher\n",
			next: "  entwurf pi-durable [args...]        the packaged durable pi launcher\n  entwurf claude [args...]            Claude Code itself; args go to claude unchanged\n",
		},
		// #173 C2 (GLG 2026-11-24, contract issuecomment-7130851749; relayed by ff08d4 with Sol review 1):
		// `resume` is now also a command, so the footer that called it MCP-only is corrected and the
		// command gets its own section after the read-only one — receipt: the run.sh `resume)` arm. The
		// footer edit is applied to the page as the #157 footer amendment above left it.
		{
			old: "  entwurf meta-facts                  garden records and store diagnostics\n",
			next: "  entwurf meta-facts                  garden records and store diagnostics\n\nReopen a sibling (inside tmux or herdr):\n  entwurf resume [<garden-id>]        reopen one dormant sibling; no id shows a list\n",
		},
		{
			old: "Fresh call, send, resume and retire are entwurf-bridge MCP tools inside a session,\nnot commands here. Advanced maintenance and development gates: entwurf help all\n",
			next: "Fresh call, send and retire are entwurf-bridge MCP tools inside a session, not commands\nhere; resume is both. Advanced maintenance and development gates: entwurf help all\n",
		},
		// #178 (GLG via 885314, 2026-11-28; bf156a review D-2): the same resume also launches from a
		// Herdr Core terminal — receipt: fresh-call-dispatch.ts `selectResumeRail` (hc | herdr | tmux |
		// ambiguous) and resume-cli.ts `resumeLaunchContextRefusal`. Applied to the #173 title.
		{
			old: "Reopen a sibling (inside tmux or herdr):",
			next: "Reopen a sibling (inside tmux, herdr or a Herdr Core terminal):",
		},
		// #180 (GLG via 68bd94, 2026-12-02): the terminal command opens a pi-durable sibling HERE, and
		// pi/Claude Code stay with the MCP tool — receipt: resume-cli.ts -> resume-in-place.ts.
		{
			old: "Reopen a sibling (inside tmux, herdr or a Herdr Core terminal):",
			next: "Reopen a sibling here (pi-durable; pi and Claude Code: entwurf_resume_call):",
		},
		// #180 follow-up (GLG, 2026-12-06): the terminal command opens pi and Claude Code siblings here
		// too, each by the placement leaf's own dormancy contract — receipt: resume-in-place.ts `prepare`.
		{
			old: "Reopen a sibling here (pi-durable; pi and Claude Code: entwurf_resume_call):",
			next: "Reopen a sibling here (pi, pi-durable or Claude Code):",
		},
		// #183 (GLG 2026-12-09, relayed by 68bd94): the once-per-core Herdr App connection gets its own
		// section after the resume one — receipt: the run.sh `hc-app)` arm.
		{
			old: "  entwurf resume [<garden-id>]        reopen one dormant sibling; no id shows a list\n",
			next: "  entwurf resume [<garden-id>]        reopen one dormant sibling; no id shows a list\n\nHerdr App beside the caller (in a Herdr Core terminal):\n  entwurf hc-app connect --socket <path> | off | check  connect once per core, or off\n",
		},
		// #170 (GLG, 2027-01-02): connect also takes an App on a connected machine — receipt: hc-app-cli.ts `parse`.
		{
			old: "  entwurf hc-app connect --socket <path> | off | check  connect once per core, or off\n",
			next: "  entwurf hc-app connect (--socket <path> | --on <machine> --app <path>) | off | check  connect once per core, or off\n",
		},
	];
	let expectedCompact = compact153;
	for (const a of ROOT_AMENDMENTS_157) {
		if (expectedCompact.split(a.old).length !== 2) throw new Error(`S9: root amendment not exactly once: ${a.old}`);
		expectedCompact = expectedCompact.replace(a.old, a.next);
	}
	// 24d41fb4… was the #157 page, 362da2c0… the #173 one, e0104cf2… the #178 one, d3fc2cd6… the #180 one and
	// f98a154d… the #180 follow-up, 55e3e504… the #183 one; the #170 synopsis moves it. Taken from the amended literal.
	if (sha256(expectedCompact) !== "7ea0fb3f18c1afb1784d69a425f068617fd38d8dad44f8b1809fa3bd8c95ae43") {
		throw new Error("S9: the amended root page is not the reviewed #157 + #173 + #178 + #180 + #183 + #170 page");
	}
	// The guide topics' oracles: reviewed literals, pinned, written before the data and never
	// generated from it. Each names the package files it sends the reader to (S9w checks they ship).
	const TOPIC_FIXTURES: { name: string; file: string; sha: string; ships: string[] }[] = [
		{
			name: "team",
			file: "test/fixtures/cli-help/topic-team-157.txt",
			sha: "c5691a0db1cb2dcccac0042fb1cf0439dd472e87623ea6af8419825062b2f672",
			ships: ["team.json.example"],
		},
		{
			name: "remote-pair",
			file: "test/fixtures/cli-help/topic-remote-pair-157.txt",
			sha: "eb60224e5b588b9c6cfed1cd43d816ec0f9a0d10abc2c6da8decc6f3e0808052",
			ships: ["docs/setup-clean-host.md"],
		},
	];
	const topicPage = new Map<string, string>();
	for (const t of TOPIC_FIXTURES) {
		const text = readFileSync(path.join(REPO, t.file), "utf8");
		if (sha256(text) !== t.sha) throw new Error(`S9: ${t.file} is not the reviewed ${t.name} guide`);
		topicPage.set(t.name, text);
	}
	// #157 review amendment (H1-AMEND-A1): the remote-pair guide's path rule is per host. Exactly this
	// one literal edit of its baseline fixture, exactly once, and the result pinned — the sha below
	// was taken by the coordinator before the data changed. The baseline fixture itself is unchanged.
	const REMOTE_PAIR_AMENDMENT = {
		old: "  moves the store; the file follows the store. The sending bridge and the\n  SSH receive side must resolve the same path.\n",
		next: "  moves the store; the file follows the store. On each host, its bridge and\n  its incoming SSH receive process must resolve the same local opt-in path.\n  The paths on the two hosts need not be identical.\n",
	};
	const remoteBaseline = topicPage.get("remote-pair") ?? "";
	if (remoteBaseline.split(REMOTE_PAIR_AMENDMENT.old).length !== 2) {
		throw new Error("S9: the remote-pair amendment is not exactly once in its baseline fixture");
	}
	const remoteAmended = remoteBaseline.replace(REMOTE_PAIR_AMENDMENT.old, REMOTE_PAIR_AMENDMENT.next);
	if (sha256(remoteAmended) !== "2c53d9050a3c76fdc73c43ac1339b82808dc0f45548ef73903b7e105a7b6780e") {
		throw new Error("S9: the amended remote-pair guide is not the reviewed #157 page");
	}
	topicPage.set("remote-pair", remoteAmended);
	// #173 C4 (GLG 2026-11-24, relayed by ff08d4): the team guide said "Entwurf never loads it", which
	// stopped being true when `entwurf resume` began reading `<typed-in directory>/team.json` for the
	// order and names of its list, and (#173 P2) `entwurf_peers` the calling session's. Exactly these
	// two literal edits of the baseline fixture, each exactly once, and the result pinned — receipt:
	// pi-extensions/lib/resume-picker-production.ts readResumePins / readBookmarkFileOrNull and the
	// bridge's entwurf_peers.
	// The baseline fixture itself is unchanged.
	const TEAM_AMENDMENTS_173: { old: string; next: string }[] = [
		{
			old: "garden id. Entwurf never loads it, and it is not configuration for identity,\nroutes, roles, permissions or lifecycle.\n",
			next: "garden id. It is not configuration for identity, routes, roles, permissions\nor lifecycle. Two things read it, read-only, to order and name the rows\nthey show: the command entwurf resume and the tool entwurf_peers.\n",
		},
		{
			old: "Where the facts come from:\n",
			next: 'Who reads it:\n  entwurf resume with no garden id shows a list. It reads team.json in the\n  directory you typed the command in, that file only, and takes garden_id\n  and name from each member: bookmarked siblings come first, under their\n  names. A bookmark with no record makes no row, and a row grants nothing:\n  the record decides whether a sibling can be reopened. An absent team.json\n  simply means no bookmarks; one that exists but cannot be read stops the\n  list by name. entwurf resume <garden-id> never reads it.\n  entwurf_peers, the tool an agent calls, reads team.json in the calling\n  session\'s directory the same way and prints bookmarked siblings first,\n  each with bookmark="name". There a file that cannot be read is noted\n  under the listing, which goes on without bookmarks.\n  Both read a regular file of at most 1 MiB; a symlink is not followed.\n\nWhere the facts come from:\n',
		},
	];
	let teamAmended = topicPage.get("team") ?? "";
	for (const a of TEAM_AMENDMENTS_173) {
		if (teamAmended.split(a.old).length !== 2) throw new Error(`S9: team amendment not exactly once: ${a.old}`);
		teamAmended = teamAmended.replace(a.old, a.next);
	}
	if (sha256(teamAmended) !== "030e918358f8038232310ca4244e74c459a3750d6451ce1465fdda31e370172f") {
		throw new Error(`S9: the amended team guide is not the reviewed #173 page (sha256 ${sha256(teamAmended)})`);
	}
	topicPage.set("team", teamAmended);

	// The catalog today is that ce92dc7 fixture with exactly these explicit amendments applied, each naming
	// the source that justifies it — never a text regenerated from the new data. The prefix: a command
	// line names the product, not the checkout's script; columns are absolute, so the character the
	// prefix loses becomes one more space before `#`. The literals: an old phrase that is no longer
	// true, replaced where it stands.
	const respell = (l: string): string =>
		l.replace(/^ {2}\.\/run\.sh (\S.*?)( +)# /, (_m, syn, gap) => `  entwurf ${syn}${gap} # `);
	const toolCountWord = ({ 9: "nine" } as Record<number, string>)[EXPECTED_TOOLS.length];
	const literalAmendments: { old: string; next: string; receipt: string }[] = [
		{
			old: "claude-native-resume; Cortex stays a documented on-demand direct call",
			next: "claude-native-resume; Cortex ACP is disabled",
			receipt:
				"run.sh smoke_acp_cortex_live refuses with cortex-acp-disabled before a probe; the other MUST axes are unchanged",
		},
		{
			old: "EXACTLY the eight shipped garden verbs",
			next: `EXACTLY the ${toolCountWord} shipped garden verbs`,
			receipt:
				"scripts/probe-bridge-command.ts EXPECTED_TOOLS; check-entwurf-bridge-boot G1f checks the live tools/list",
		},
		{
			old: "roots and BOTH component inverses read-only first; mutates only when every preflight is green; then Claude -> Pi user scope -> runtime -> ledger LAST. A component failure stops with the runtime and ledger intact as retry authority. With NO ledger it removes nothing: a clean host exits 0, and anything found at the plugin's journal/runtime/cache addresses is named",
			next: "roots, BOTH component inverses and the operator link (#153) read-only first; mutates only when every preflight is green; then the operator link -> Claude -> Pi user scope -> runtime -> ledger LAST. A component failure stops with the runtime and ledger intact as retry authority. With NO ledger it removes nothing: a clean host exits 0, and anything found at the plugin's journal/runtime/cache addresses or its operator-link receipt is named",
			receipt:
				"scripts/herdr-plugin-deactivate.mjs: preflightOperatorLink beside the component preflights, removeOperatorLink before the components, operatorLinkLeftovers with no ledger (#153)",
		},
		{
			old: "--continue (this directory's newest session) and --resume (choose one of its sessions) take none of them.",
			next: "--continue (this directory's newest session), --resume (choose one of its sessions), and --session <native id> (reopen exactly that session of this directory) take none of them and are mutually exclusive.",
			receipt:
				"pi/pi-durable/bootstrap.mjs parseArgs: --session in VALUE_FLAGS; session-continue-exclusive, session-resume-exclusive and fresh-only-argument-with-session beside resume-continue-exclusive and the --resume/--continue fresh-only refusals (#157 G3 B-L1)",
		},
		{
			old: "run_vitest over the carrier test alone (relocation/resolver, owned-source emission and typecheck fence, package file list, task footer, the real bootstrap on the 1.2 SDK, stream transport, skills prompt) — the gate argv of the carrier claims, whose QKs live only in that file. Same file",
			next: "run_vitest over the carrier and external-editor tests (relocation/resolver, owned-source emission and typecheck fence, package file list, task footer, the real bootstrap on the pinned SDK, stream transport, skills prompt, the external editor key) — the gate argv of the carrier claims, whose QKs live only in those two files. Same files",
			receipt: "run.sh check_pi_durable_carrier runs both files; package.json pins the SDK set the child runs on",
		},
		// OMP removal (2026-11-29): the two kept inverses say what they are now, and three pages stop
		// naming a harness that is no longer composed, installed or admitted.
		{
			old: "honest inverse from install-state (exact unit dir + recorded entry; no-state host REFUSES; state deleted LAST). Records already minted are preserved",
			next: "One-time transition surface: OMP support was removed on 2026-11-29 and this inverse is kept only for a host that installed it with an earlier release (docs/setup-clean-host.md, Removing an earlier OMP install). Removes the birth extension by its install-state (exact unit dir + recorded entry; a no-state host REFUSES; state deleted LAST). Records are preserved",
			receipt:
				"run.sh `uninstall-omp-bridge)` arm and its script: OMP support was removed on 2026-11-29, the inverse is kept as a one-time transition surface, and check-omp-uninstall-transition proves what it removes and refuses",
		},
		{
			old: "honest inverse from install-state; records and sender identity untouched. A session that ALREADY armed keeps its marker until its process exits",
			next: "One-time transition surface: OMP support was removed on 2026-11-29 and this inverse is kept only for a host that installed it with an earlier release (docs/setup-clean-host.md, Removing an earlier OMP install). Removes the receiver extension by its install-state (exact unit dir + recorded entry; a no-state host REFUSES; state deleted LAST). Records are untouched",
			receipt:
				"run.sh `uninstall-omp-receive)` arm and its script: OMP support was removed on 2026-11-29, the inverse is kept as a one-time transition surface, and check-omp-uninstall-transition proves what it removes and refuses",
		},
		{
			old: "PASS/SKIP/FAIL for pi/claude/agy/copilot/omp/codex",
			next: "PASS/SKIP/FAIL for pi/claude/agy/copilot/codex",
			receipt:
				"run.sh setup_all: no omp probe or composition remains; smoke-setup-verdict S-1/S-9c hold the five harness SKIPs",
		},
		{
			old: "of the Copilot and OMP birth installers actually RUN (",
			next: "of the Copilot birth installer actually RUNS (",
			receipt:
				"run.sh check_pack_install: the installed install-omp-bridge block left with the installer; the installed Copilot birth block is unchanged",
		},
		{
			old: "Every citizen backend is fresh-openable or a declared pre-#82 legacy admission whose exception a reader finds in DELIVERY.md",
			next: "Every citizen backend is fresh-openable, a declared pre-#82 legacy admission whose exception a reader finds in DELIVERY.md, or a retired backend (exactly the product's RETIRED_BACKENDS, documented there, with no rail that routes to it)",
			receipt:
				"scripts/check-harness-admission-parity.ts state (d): RETIRED held equal to RETIRED_BACKENDS, its DELIVERY.md sentence, and no fresh-call, sender or delivery route",
		},
		// #177 M (2026-11-30): resume follows the last model_change on the transcript's resume path
		// (Pi's leaf→parentId chain) inside one native provider; the first-model_change lock is retired.
		{
			old: "readSessionIdentity: first-model_change authority, name-blind — #50 C3), no API",
			next: "readSessionIdentity: resume-path last-model_change authority, one native provider on the path — #177 M; name-blind — #50 C3), no API",
			receipt:
				"pi-extensions/lib/entwurf-core.ts readSessionIdentity and scripts/check-entwurf-session-identity.ts T-resume-path (QK:SI-RESUME-PATH-LAST-MODEL, SI-TREE-WALK-NOT-FILE-ORDER, SI-ONE-PROVIDER-ON-PATH); mutant lane scripts/mutants/session-identity.json",
		},
	];
	const respelled = oldUsage.split("\n").filter((l) => respell(l) !== l).length;
	let expectedCatalog = oldUsage.split("\n").map(respell).join("\n");
	const amendmentProblems: string[] = [];
	if (toolCountWord === undefined)
		amendmentProblems.push(`EXPECTED_TOOLS has ${EXPECTED_TOOLS.length} tools, no reviewed word`);
	for (const a of literalAmendments) {
		if (expectedCatalog.split(a.old).length !== 2) amendmentProblems.push(`not exactly once in the fixture: ${a.old}`);
		expectedCatalog = expectedCatalog.replace(a.old, a.next);
	}
	// A line the old usage had and the product no longer does: a command removed with its arm. Each
	// name must be exactly one fixture line; that line leaves, nothing else moves. OMP removal
	// (2026-11-29): the installers, doctors, smokes and gates of the retired backend. Receipt for all
	// of them: run.sh has no such case label or gate function (S9i's inventory is read from run.sh).
	const removedCommands: string[] = [
		"check-omp-birth-hook",
		"check-omp-fresh-preflight",
		"smoke-omp-fresh-live",
		"smoke-omp-receive-live",
		"smoke-omp-bridge-state",
		"install-omp-config",
		"install-omp-bridge",
		"doctor-omp-bridge",
		"install-omp-receive",
		"doctor-omp-receive",
		"omp-receive-facts",
		"install-omp-mcp",
		"doctor-omp-mcp",
		"smoke-omp-mcp-state",
		// The two vendor-config inverses left after review: an inverse editing mcp.json or config.yml
		// could not prove the bytes were still Entwurf's. Manual removal is documented instead.
		"uninstall-omp-config",
		"uninstall-omp-mcp",
	];
	for (const name of removedCommands) {
		const rows = expectedCatalog.split("\n");
		const at = rows.flatMap((l, i) => (l.startsWith(`  entwurf ${name} `) ? [i] : []));
		if (at.length !== 1) amendmentProblems.push(`removed command not exactly one fixture line: ${name}`);
		else rows.splice(at[0], 1);
		expectedCatalog = rows.join("\n");
	}
	// A line the old usage never had: a debt name described since, inserted right after the fixture
	// line it belongs beside. The text is a reviewed literal whose receipt is the arm it describes.
	const insertedLines: { after: string; line: string; receipt: string }[] = [
		{
			after: "  entwurf pi-durable [args...]        # ",
			line: "  entwurf pi [args...]                # #118: the MANAGED pi launch. exec()s the pi that `type -P` finds on PATH (a file, never a shell function or alias) in THIS terminal, with --entwurf-control added ahead of your argv, which passes through untouched. Refuses by name when ENTWURF_PI_LAUNCH_ACTIVE is non-empty (it exports that to the pi it starts), when no pi is on PATH (it launches the pi coding agent, it does not install one), or when that path is not an executable regular file",
			receipt:
				"run.sh `pi)` arm: type -P pi, the non-empty ENTWURF_PI_LAUNCH_ACTIVE refusal, the missing and non-regular refusals, exec with --entwurf-control",
		},
		{
			after: "  entwurf pi [args...]                # ",
			line: "  entwurf claude [args...]            # #157: the Claude Code launch. exec()s the claude that `type -P` finds on PATH (a file, never a shell function or alias) in THIS terminal and directory; your argv, --help included, reaches it untouched with nothing added, and its exit status and signals are its own. It sets ENTWURF_CLAUDE_LAUNCH_ACTIVE and removes an inherited PI_SESSION_ID/PI_AGENT_ID pair (another citizen's identity); no other variable is decided here. A garden citizen comes from the meta-bridge plugin and hooks setup installed, which this launch neither checks nor supplies: without them it is plain Claude Code. Refuses by name when ENTWURF_CLAUDE_LAUNCH_ACTIVE is non-empty, when no claude is on PATH (it launches Claude Code, it does not install one), when that path is not an executable regular file, or when it resolves to this run.sh",
			receipt:
				"run.sh `claude)` arm: type -P claude, the non-empty ENTWURF_CLAUDE_LAUNCH_ACTIVE refusal, the missing, non-regular and resolves-to-run.sh refusals, unset PI_SESSION_ID PI_AGENT_ID, export of the sentinel, exec with the operator argv alone (#157 stage 4)",
		},
		{
			after: "  entwurf check-codex-app-server-launch  # ",
			line: "  entwurf check-claude-launch         # #157 stage 4 gate: the Claude Code launch `entwurf claude`, driven through its public address against a FAKE VENDOR on a sandbox PATH. The verb dropped, the argv byte-identical with nothing injected, --help/-h reaching the vendor, the caller's cwd, the sentinel exported, an inherited PI_SESSION_ID/PI_AGENT_ID pair removed and no other environment change, the exit status, pid (exec) and signal passed through, and named refusals for an absent vendor, a non-regular PATH hit, the sentinel and a PATH claude that resolves to run.sh. Hermetic: no real Claude Code, no network, no model turn",
			receipt: "run.sh check_claude_launch -> scripts/check-claude-launch.ts (#157 stage 4)",
		},
		{
			after: "  entwurf herdr-plugin-deactivate    # ",
			line: "  entwurf herdr-plugin-expose-operator --bin-dir <abs>  # #153 the ONE explicit operator link: creates exactly <abs>/entwurf -> the Herdr runtime's own node_modules/.bin/entwurf, recorded by a receipt beside the activation ledger (raised to schema 3 first, so an artifact that cannot undo the link refuses the host). Runs only as the active runtime's package, only from a settled runtime with an active ledger, only into a physical directory that is an entry of the caller's PATH with no earlier entwurf on it; an existing file there without a receipt is someone else's and is refused. Never edits a profile or picks a directory",
			receipt: "run.sh `herdr-plugin-expose-operator)` arm -> scripts/herdr-operator-link.mjs expose (#153)",
		},
		{
			after: "  entwurf herdr-plugin-expose-operator --bin-dir <abs>  # ",
			line: "  entwurf herdr-plugin-withdraw-operator  # #153 the opt-out of herdr-plugin-expose-operator: removes exactly the receipt's link — only while it is still that link — and then the receipt; the ledger stays at schema 3. Runs only as the active runtime's package. herdr-plugin-deactivate removes the same link first, before any component",
			receipt: "run.sh `herdr-plugin-withdraw-operator)` arm -> scripts/herdr-operator-link.mjs withdraw (#153)",
		},
		// #151 C1.4o (GLG 2026-11-17 "최소수습하는것을 넣자", SOL design read 10:58Z): the offline /renew
		// recovery, right after meta-facts — receipt: the run.sh `renew-recover)` arm.
		{
			after: "  entwurf meta-facts                  # ",
			line: "  entwurf renew-recover <gardenId>    # #151 C1.4o: the explicit OFFLINE recovery of a /renew whose owner Pi is gone — a human runs it once, in a quiet window. No flag: read-only status (from, to, owner pid and whether it is proven gone, body sha). --continue <abs session file>: the reserved chapter's file is checked (header, first user message exactly the agreed body, once), the mark is handed over to this process and the SAME commit runs; no append, and Pi is NOT opened — open that file with pi --session and check the address and first input there. --abort --save-outline <abs new file>: only when nothing is reserved; the body is saved and read back first, then hand-over and the SAME clear. A live or uncertain owner refuses. EXIT: 0 status/done, 2 usage, 4 refused (the record is unchanged; an abort names any save file it already wrote), 5 stopped after the hand-over (the line carries what the record says now — it may already be committed or open), 1 unexpected",
			receipt:
				"run.sh `renew-recover)` arm -> scripts/renew-recover.ts -> pi-extensions/lib/renew-recover.ts (#151 C1.4o)",
		},
		// #180 (GLG via 68bd94, 2026-12-02): the real-process proof of the same-terminal resume, right after
		// check-resume-launch-identity — receipt: run.sh check_resume_in_place_pty -> scripts/check-resume-in-place-pty.ts.
		// #180 follow-up (GLG, 2026-12-06): the literal names the pi and Claude Code cells (M9, M10, M11).
		{
			after: "  entwurf check-resume-launch-identity  # ",
			line: "  entwurf check-resume-in-place-pty     # #180 CHECKOUT-ONLY real-process proof of `entwurf resume` opening a pi, pi-durable or Claude Code sibling in the calling terminal: a private PTY (python3's builtin pty), an interactive bash typing `run.sh resume <id>`, a sandbox HOME/store/D with a real record and claim, the real per-gid lock and owner fence, and a controlled stub on PATH (`entwurf` adopting through the real fence; `pi` answering on the control socket; `claude` re-arming the receiver marker under its own pid) that follows barrier commands. Cells: no terminal on a stream, no runtime on PATH, an exec that fails, a child that exits before adopting, a second resume inside and after the observation window, the parent SIGKILLed before adoption (orphan first / competitor first / terminal gone), job control (Ctrl-Z, fg, raw-mode restore, Ctrl-C mirrored as 130), the parent's silence and the allowlisted terminal bytes, a pi sibling (transcript-header cwd, the record's argv, socket observed, a live one refused), a Claude Code sibling (record cwd, --resume, the receiver joined on the child, a live and an unarmed one refused) the list opening a Claude Code row and ENTWURF_RESUME_NATIVE_MODULE (the argv, a missing file, and with the real pi-durable bootstrap a module that throws and one that opens the session); parent death after adoption is recorded, not asserted. Receipts go to a fresh temp dir named on stdout (invoked directly with node, --receipt <abs dir outside the repo> chooses it). Needs python3; absent → SKIP 97. Touches no operating store",
			receipt:
				"run.sh check_resume_in_place_pty (by-name gate; python3 absent -> SKIP 97) -> run_ts scripts/check-resume-in-place-pty.ts (#180)",
		},
		// #189: the Code Mode mutant coordinate, right after the native-module one — receipt: run.sh
		// check_pi_durable_codemode.
		{
			after: "  entwurf check-pi-durable-native-module  # ",
			line: "  entwurf check-pi-durable-codemode   # #189 mutant gate (VERIFY rule 3): run only the pi-durable Code Mode beside test (opt-in, direct-only inbox read, and waiting-script reopen).",
			receipt: "run.sh check_pi_durable_codemode -> run_vitest pi-extensions/lib/pi-durable-codemode.test.ts (#189)",
		},
		// The built-in recall extension's coordinate, right after the Code Mode one — receipt: run.sh
		// check_pi_durable_recall.
		{
			after: "  entwurf check-pi-durable-codemode   # ",
			line: "  entwurf check-pi-durable-recall     # Mutant gate (VERIFY rule 3): run only the built-in entwurf-recall beside test (its lookup, and the real carrier across a compaction and a reopen).",
			receipt: "run.sh check_pi_durable_recall -> run_vitest pi-extensions/lib/pi-durable-recall.test.ts",
		},
		// #173 (GLG 2026-11-24, contract issuecomment-7130851749): the operator's terminal entry to the
		// same-id visible resume, right after renew-recover — receipt: the run.sh `resume)` arm.
		// #178 (GLG via 885314, 2026-11-28): the literal names the Herdr Core rail and the two-marker
		// refusal — receipt: fresh-call-dispatch.ts `selectResumeRail` / `dispatchResumeLaunch`.
		// #178 picker (68bd94 approval relaying GLG, 2026-11-28): the list shows the placement word —
		// receipt: resume-picker-rows.ts `ResumeRow.placement` and resume-picker.ts selected line.
		// #180 follow-up (GLG, 2026-12-06): the literal names all three backends and each one's dormancy
		// rail — receipt: resume-in-place.ts `prepare` / `observe`, resume-picker.ts `enterLine`.
		// The operator's native module from the environment (GLG, 2027-01-02) — receipt: resume-in-place.ts
		// `nativeModuleArgs`, resume-cli.ts `renderResumeInPlace`.
		{
			after: "  entwurf renew-recover <gardenId>    # ",
			line: "  entwurf resume [<garden-id>]        # Reopen ONE dormant sibling under its own garden id, HERE, in the terminal the command was typed in (#180): a pi, pi-durable or Claude Code sibling's TUI opens as a foreground child of this command with this terminal's stdin, stdout and stderr, and when it ends your shell prompt is back; this command ends with the child's own status. No prompt is submitted; the record is the address, so no session name, harness or model is given. Your own native module for a pi-durable sibling comes from the environment: export ENTWURF_RESUME_NATIVE_MODULE=<absolute file> and this command opens a pi-durable sibling with it; the list does not change, pi and Claude Code siblings ignore it, and unset or empty opens without one. It needs a terminal on all three streams and the sibling's own runtime on PATH (`pi`, `entwurf` for pi-durable, `claude`), and works from any shell — inside tmux, herdr, a Herdr Core terminal or none of them. Each is reopened only when provably dormant by its own rail: a pi sibling's control socket is dead (it opens in its transcript header's directory, on its resume-path model), a pi-durable sibling's session can be reserved, a Claude Code sibling's last hook-armed owner is gone (it opens as claude --resume in the record's directory). A sibling of any other backend is refused by name (resume-same-terminal-unsupported-backend); the MCP tool entwurf_resume_call is the same reopen beside a caller. With a garden id it reopens that sibling. With none it shows a list: type to narrow, arrows to move, Ctrl-A for all directories (the default is the one you typed the command in), Enter reopens the row under the cursor with no confirmation — the line above the keys says it opens here, in this terminal — Esc opens nothing. Siblings in that directory's team.json (garden_id and name only) come first, whatever their age. The others are listed when active in the last 7 days, most recent first; older ones and test rooms (record cwd under the OS temp directory) are counted, not listed, and a garden id typed directly still reaches any of them. A row is recorded facts, not a promise; siblings of other backends are counted, not listed. The line under the list says where the sibling under the cursor has its terminal, in the placement word entwurf peer-facts prints (a place, none or ambiguous); where the terminal is wide enough and a sibling in the directories shown has a real place, each row says it too. It is a view, never searched, ordered or chosen by. Below 64x8 Enter does nothing; a bracketed paste is search text, never a choice. A sibling that is live, reserved by another process, of another backend or not provably dormant is refused and nothing is opened, never a message or a new session instead. While the sibling runs this command prints nothing; a one-line receipt follows on stdout when it has ended. EXIT: the child's own status (its exit code, or 128 + its signal) once its process started here (a pi-durable one that ended before taking up its session, as when the module throws, is reported as not opened) / 4 refused, nothing opened (no terminal on a stream, the runtime not on PATH, a held lock, another backend, a live or not provably dormant sibling, or for pi-durable an ENTWURF_RESUME_NATIVE_MODULE that is not an absolute regular file) / 5 failed at the launch step (the exec failed or the record moved; the text says what a reservation became) / 6 list shown, nothing chosen / 7 the list could not be shown (store, unreadable team.json or terminal) / 2 usage / 1 the resume threw; its message is printed as written (e.g. no record for that id), including the one error held back until the sibling ended",
			receipt:
				"run.sh `resume)` arm -> scripts/resume.ts -> pi-extensions/lib/resume-cli.ts: runResumeCli argv shape (exit 2), resumeByGardenId -> resumeInPlace(target, shared deps + productionInPlaceSeams()) (#180: the same-terminal mode for pi, pi-durable and Claude Code, each by its own dormancy contract; any other backend refused by name) -> renderResumeInPlace; exit = the child's status / 4 / 5 / 6 / 7 / 2 / 1",
		},
		// #183 (GLG 2026-12-09, relayed by 68bd94): the once-per-core Herdr App connection, right after
		// resume — receipt: the run.sh `hc-app)` arm.
		{
			after: "  entwurf resume [<garden-id>]        # ",
			line: "  entwurf hc-app connect (--socket <path> | --on <machine> --app <path>) | off | check  # #183: the Herdr App placement of a fresh call or entwurf_resume_call, set once per Herdr Core. Run it in a Core terminal. connect --socket <path>: from a tab of that App, names the App's control socket by its absolute path; connect --on <machine> --app <path>: for an App on another machine (#170): --on names a machine this core is connected to (`hc machine ls`), and --app the absolute path of the App's executable there, not its socket, which this core runs on that machine only to list and to move one tab; the new terminal still opens on the caller's core. Either way the App must answer and show this terminal in exactly one tab, by the same admission a fresh call uses, and only then is one host-local record written for this core (keyed by the core's hello id, under $XDG_STATE_HOME/entwurf/hc-app/, else ~/.local/state/entwurf/hc-app/). From then on a fresh call or entwurf_resume_call from a terminal that App shows on this core asks it to open the new terminal in the tab right after the caller's, and checks that on the call itself. Changing the connection needs no restart once the caller's bridge supports it, and no agent runs this first; before connecting an App on another machine, restart callers whose bridge is older than 0.86.0, or reconnect their MCP server. off: records that this core launches standalone; no App is asked while ENTWURF_HC_APP_SOCKET is unset or empty. check: read-only; prints the core, this terminal's App seat, ENTWURF_HC_APP_SOCKET, the record and the App placement decision for a fresh call or entwurf_resume_call from here. A set ENTWURF_HC_APP_SOCKET still decides first (#182). With neither, either call from a terminal an App adopted is refused before anything starts (hc-app-not-connected) and names connect and off; a terminal no App adopted launches standalone as before. Nothing here finds an App, starts or restarts an App, core or sibling, or edits an environment. EXIT: 0 done (check: App placement admitted or standalone, not proof that a launch or resume is possible), 3 check: the App placement would be refused, 4 refused and nothing written, 2 usage, 1 thrown.",
			receipt:
				"run.sh `hc-app)` arm -> scripts/hc-app.ts -> pi-extensions/lib/hc-app-cli.ts runHcAppCli (argv shape exit 2; connect admission and record, off, read-only check) over pi-extensions/lib/hc-app-connection.ts (#183)",
		},
		// #160 (relayed by 9fc008, GLG approval 2026-11-13): the OpenClaw send entry and birth verb, right after
		// remote-pair-receive — receipts: the run.sh `openclaw-send)` / `openclaw-birth)` arms.
		{
			after: "  entwurf remote-pair-receive         # ",
			line: "  entwurf openclaw-send               # #160: the claim entry an OpenClaw plugin send tool runs once per call. Reads ONE JSON claim {v,scope,agentId,sessionKey,target,message,wantsReply} on stdin, refuses a (scope, key) outside this host's openclaw-citizens.json or a claim no single `openclaw` record carries before any mutation (a scope limit under the same-OS-account trust model, not authentication), then hands the record-backed sender to the existing v2 dispatch. Ambient sender carriers are never read. EXIT: 0 dispatched / 4 dispatched, the dispatch reported an error / 3 scope refused, or no `openclaw` record carries the claim / 2 --decl is not this host's declaration, the declaration is absent or broken, or the claim is invalid (JSON receipt), or wrong argv (usage on stderr, no receipt) / 1 uncaught dispatch or store throw, including a store where two records carry one native id (the strict listing refuses; no receipt; the plugin reads it as indeterminate) (--decl <absolute openclaw-citizens.json>)",
			receipt:
				"run.sh `openclaw-send)` arm -> scripts/openclaw-send.ts: --decl must equal openclawCitizensPath(), absent/broken declaration or invalid claim -> invalid receipt exit 2, wrong argv exit 2 with usage, receiveOpenclawClaim scope + record join -> rejected exit 3, runAndRenderEntwurfV2FromSurface -> dispatched exit 0/4 (openclawSendExitCode), uncaught -> 1 (#160)",
		},
		// #160 S5.4 D1: the mutant execution coordinate of the openclaw lane, right after the remote-pair one.
		{
			after: "  entwurf check-remote-pair-beside    # ",
			line: "  entwurf check-openclaw-beside       # #160 mutant execution coordinate (VERIFY rule 3): run_vitest over the OpenClaw beside tests (scope declaration, receive adapter, birth, send claim, send entry round trip, home receipt judge, and the address entry and plugin send/lookup) — the gate argv of the openclaw claims. Same files check-tests-beside-behavior already runs.",
			receipt:
				"run.sh check_openclaw_beside -> run_vitest over openclaw-citizens, native-push/openclaw-gateway, openclaw-birth, openclaw-send, openclaw-send-roundtrip, openclaw-home-receipt, openclaw-address and plugins/openclaw core/address tests (#160 S5.4, S6.5)",
		},
		// #163 S7: the ACP steer mutant execution coordinate; it sits right before the runner one.
		{
			after: "  entwurf check-openclaw-beside       # ",
			line: "  entwurf check-acp-steer             # #163 mutant execution coordinate (VERIFY rule 3): run_vitest over the ACP steer beside tests (the steer request and its answer bound, the backend busy window and capability, the in-turn record) — the gate argv of the acp-steer claims. Same files check-tests-beside-behavior already runs.",
			receipt:
				"run.sh check_acp_steer -> run_vitest over the #163 ACP steer beside tests (acp-client.steer and, as they land, backend.steer and steer-record)",
		},
		// #163 S8: the ACP compaction-record mutant execution coordinate, right after the acp-steer one.
		{
			after: "  entwurf check-acp-steer             # ",
			line: "  entwurf check-acp-compaction        # #163 mutant execution coordinate (VERIFY rule 3): run_vitest over the ACP compaction beside tests (the per-prompt collector, the turn driver's capability, prompt fence, scope and stranded-record drop, and the provider's record writer) — the gate argv of the acp-compaction claims. Same files check-tests-beside-behavior already runs.",
			receipt:
				"run.sh check_acp_compaction -> run_vitest over the #163 S8 ACP compaction beside tests (compaction-record, backend.compaction and compaction-roundtrip)",
		},
		// #151 R-1: the /renew reader-boundary mutant execution coordinate, right after the acp-compaction one.
		{
			after: "  entwurf check-acp-compaction        # ",
			line: "  entwurf check-renew-beside          # #151 mutant execution coordinate (VERIFY rule 3): run_vitest over the /renew reader-boundary beside test (renew keys in the V3 reader, claimed-id uniqueness, the named upsert refusals) — the gate argv of the renew claims. Same file check-tests-beside-behavior already runs.",
			receipt:
				"run.sh check_renew_beside -> run_vitest over the #151 R-1 /renew reader-boundary beside test (meta-session.renew)",
		},
		// #160 S5 SOL D1: the native-push runner's mutant execution coordinate, right after the renew one (#151 R-1 slotted in between).
		{
			after: "  entwurf check-renew-beside          # ",
			line: "  entwurf check-native-push-runner    # #160 mutant execution coordinate (VERIFY rule 3): run_vitest over the native-push runner beside test alone — the gate argv of the runner's hard-deadline claim (a child ignoring SIGTERM is reported 124 within timeoutMs + grace + settle). Same file check-tests-beside-behavior already runs.",
			receipt:
				"run.sh check_native_push_runner -> run_vitest over pi-extensions/lib/native-push/adapter.test.ts (#160 S5 SOL D1)",
		},
		// #160 S6 §7: the landlord-home first-admission release MUST, right after the runner coordinate.
		{
			after: "  entwurf check-native-push-runner    # ",
			line: "  entwurf check-openclaw-home-receipt # #160 S6 landlord-home first-admission release MUST: judges the candidate-attributed receipt of the replacement-behaviour oracles (open, address, consume, reply, close, refusal, compact-reset, visibility, model/policy, send scope, resources) named by ENTWURF_OPENCLAW_HOME_RECEIPT against this HEAD and its commit time, the home named by ENTWURF_OPENCLAW_HOME_TARGET, and each evidence file's sha256 on disk. Strict at every level; only compactReset may be unmeasured, with a reason. No receipt → SKIP (97); no target, another candidate or home, a measurement before the commit or in the future, a stray key, a digest mismatch or a non-passing row → exit 1. It checks metadata and bytes, not whether the evidence measured this candidate. Touches no Gateway or store.",
			receipt:
				"run.sh check_openclaw_home_receipt -> scripts/check-openclaw-home-receipt.ts: judgeOpenclawHomeReceipt over ENTWURF_OPENCLAW_HOME_RECEIPT for git HEAD and commit time, ENTWURF_OPENCLAW_HOME_TARGET and on-disk evidence digests, skipLive (97) when unnamed, exit 1 on any problem (#160 S6, S6.5)",
		},
		// #173 P1: the owner start-key mutant execution coordinate, right after the home-receipt MUST.
		{
			after: "  entwurf check-openclaw-home-receipt # ",
			line: "  entwurf check-owner-start-key       # #173 mutant execution coordinate (VERIFY rule 3): run_vitest over the owner start-key beside test (the /proc read, the one case that skips ps, the ps fallback and its production wiring) — the gate argv of the owner-start-key claims. Same file check-tests-beside-behavior already runs.",
			receipt:
				"run.sh check_owner_start_key -> run_vitest over pi-extensions/lib/meta-session.start-key.test.ts (#173 P1)",
		},
		// #173 P2: the human-listing presentation mutant execution coordinate, right after the start-key one.
		{
			after: "  entwurf check-owner-start-key       # ",
			line: "  entwurf check-peer-presentation     # #173 mutant execution coordinate (VERIFY rule 3): run_vitest over the human-listing presentation beside test (test rooms, activity time, the entwurf_peers row order and text, the opt-in provider selector, the bookmark file as a bounded regular file, the entwurf resume seven-day window) — the gate argv of the peer-presentation claims. Same file check-tests-beside-behavior already runs.",
			receipt:
				"run.sh check_peer_presentation -> run_vitest over pi-extensions/lib/peer-presentation.test.ts (#173 P2)",
		},
		// #178 checkpoint 26a: the hook-model mutant execution coordinate, right after the presentation one.
		{
			after: "  entwurf check-peer-presentation     # ",
			line: "  entwurf check-hook-model            # #178 mutant execution coordinate (VERIFY rule 3): run_vitest over the hook-model beside test alone (which model a Claude Code hook envelope names) — the gate argv of the four CCMODEL table claims. Same file check-tests-beside-behavior already runs.",
			receipt: "run.sh check_hook_model -> run_vitest over pi-extensions/lib/hook-model.test.ts (#178 checkpoint 26a)",
		},
		{
			after: "  entwurf openclaw-send               # ",
			line: "  entwurf openclaw-address --decl <path>      # Read-only entry for the operator's own OpenClaw Gateway. The path must exactly match this host's absolute openclaw-citizens.json. Reads one {scope,agentId,sessionKey} claim on stdin. No registration, liveness probe, or dispatch. Local process trust, not a caller authentication API. EXIT: 0 one JSON {gardenId} (exact declared V3 address or null); 2 invalid argv, declaration or claim; 1 store unavailable or ambiguous. Nonzero exits write a diagnostic to stderr only.",
			receipt:
				"run.sh openclaw-address -> scripts/openclaw-address.ts -> readOpenclawAddress: canonical declaration, exact claim, strict store; 0 JSON, 2 invalid, 1 store unavailable. Compiled twin for consumers.",
		},
		{
			after: "  entwurf openclaw-address --decl <path>      # ",
			line: "  entwurf openclaw-birth              # #160: the one writer of `openclaw` records. Checks the key against this host's openclaw-citizens.json, requires the declared Gateway's sessions.describe to answer alive, then upserts openclaw:<scope>:<sessionKey> idempotently (a re-birth attaches to the same garden id). --cwd is explicit, absolute and normalized; the directory's existence is not checked (no OpenClaw read RPC returns a session root). Prints one JSON line {action,gardenId,nativeSessionId,cwd}; any refusal throws (exit 1); wrong argv exit 2 (--scope <s> --session-key <agent:<id>:<key>> --cwd <absolute normalized path>)",
			receipt:
				"run.sh `openclaw-birth)` arm -> scripts/openclaw-birth.ts: exactly --scope/--session-key/--cwd else usage exit 2; birthOpenclawCitizen declaration -> adapter probe alive -> upsert, refusals throw (exit 1); prints {action,gardenId,nativeSessionId,cwd} (#160)",
		},
		// OMP removal: the retired-backend mutant execution coordinate, right after the paused one.
		{
			after: "  entwurf check-native-push-paused   # ",
			line: "  entwurf check-backend-retired      # mutant execution coordinate: run_vitest over backend-retired.test.ts alone — a retired backend (omp) keeps readable, listed records while entwurf_v2 refuses it by name before any probe with mailbox, store, receiver and lock bytes unchanged, the sender resolver gives its marker no identity, and a bridge started under its external label exits before creating a meta root. Same file check-tests-beside-behavior already runs.",
			receipt: "run.sh check_backend_retired -> run_vitest over pi-extensions/lib/backend-retired.test.ts",
		},
		// OMP removal: the proof behind the two kept inverses, right after the last of them.
		{
			after: "  entwurf uninstall-omp-receive       # ",
			line: "  entwurf check-omp-uninstall-transition  # deterministic gate for the two uninstall-omp-* commands: plants a host captured from the last installers (scripts/fixtures/omp-uninstall-transition) in a sandbox and drives the commands through run.sh — units, assemblies and states gone, the vendor's mcp.json and config.yml byte-identical to their captured post-install bytes; no-state, unowned-unit, foreign-state, symlink and ambiguous-agent-dir hosts refuse with zero writes. No vendor binary, no host path",
			receipt: "run.sh check_omp_uninstall_transition -> scripts/check-omp-uninstall-transition.sh",
		},
	];
	for (const ins of insertedLines) {
		const rows = expectedCatalog.split("\n");
		const at = rows.flatMap((l, i) => (l.startsWith(ins.after) ? [i] : []));
		if (at.length !== 1) amendmentProblems.push(`insertion anchor not exactly once: ${ins.after}`);
		else rows.splice(at[0] + 1, 0, ins.line);
		expectedCatalog = rows.join("\n");
	}

	const helpEnv = { PATH: process.env.PATH ?? "/usr/bin:/bin" };
	const runHelp = (runSh: string, argv: string[], cwd: string, env: Record<string, string> = helpEnv) =>
		spawnSync("bash", [runSh, ...argv], { cwd, encoding: "utf8", env });
	const rootForms: string[][] = [[], ["-h"], ["--help"], ["help"]];
	/** Recording shims for the tools a help run must not start; `node` gets `nodeTail` instead. */
	const makeShims = (dir: string, nodeTail: string): { bin: string; trace: string } => {
		const bin = path.join(dir, "shims");
		const trace = path.join(dir, "trace");
		mkdirSync(bin);
		writeFileSync(trace, "");
		const watched = [
			"python3",
			"pnpm",
			"npm",
			"git",
			"tmux",
			"herdr",
			"pi",
			"claude",
			"codex",
			"copilot",
			"ssh",
			"curl",
		];
		for (const name of ["node", ...watched]) {
			writeFileSync(
				path.join(bin, name),
				`#!/bin/sh\nprintf '%s' "${name}" >>'${trace}'; printf ' %s' "$@" >>'${trace}'; echo >>'${trace}'\n${name === "node" ? nodeTail : "exit 99"}\n`,
				{ mode: 0o755 },
			);
		}
		return { bin, trace };
	};
	const rendersRoot = (runSh: string, cwd: string): string[] => {
		const bad: string[] = [];
		for (const argv of rootForms) {
			const r = runHelp(runSh, argv, cwd);
			if (r.status !== 0 || r.stderr !== "" || r.stdout !== expectedCompact) {
				bad.push(`${JSON.stringify(argv)}: rc=${r.status} stdout-sha=${sha256(r.stdout)} stderr=${r.stderr.trim()}`);
			}
		}
		const u = runHelp(runSh, ["no-such-command"], cwd);
		if (u.status !== 1 || u.stderr !== "Unknown command: no-such-command\n" || u.stdout !== expectedCompact) {
			bad.push(`unknown: rc=${u.status} stdout-sha=${sha256(u.stdout)} stderr=${u.stderr.trim()}`);
		}
		return bad;
	};
	const rootBad = rendersRoot(path.join(REPO, "run.sh"), REPO);
	ok(
		`[QK:CLI-HELP-ROOT-COMPACT] S9a the root help (no argv, -h, --help, help) and the Unknown path print exactly the reviewed root page (${COMPACT_FIXTURE} with the three #157, two #173 and one #178 amendments)`,
		rootBad.length === 0,
		rootBad.join("\n"),
	);
	// The catalog the root page used to be: `entwurf help all`, against the ce92dc7 oracle.
	const allPage = runHelp(path.join(REPO, "run.sh"), ["help", "all"], REPO);
	ok(
		"[QK:CLI-HELP-ALL-BYTES] S9a* `entwurf help all` prints exactly the ce92dc7 usage bytes with the reviewed amendments, on stdout, exit 0, nothing on stderr",
		allPage.status === 0 && allPage.stderr === "" && allPage.stdout === expectedCatalog,
		`rc=${allPage.status} stdout-sha=${sha256(allPage.stdout)} stderr=${allPage.stderr.trim()}`,
	);
	const catalogNow = allPage.stdout;
	ok(
		"[QK:CLI-HELP-AMENDMENTS] S9a' each amendment is exact in the catalog `help all` prints: every command line is spelled `entwurf`, the tool count is the one EXPECTED_TOOLS holds, and no replaced phrase survives",
		amendmentProblems.length === 0 &&
			respelled === 189 &&
			!/^ {2}\.\/run\.sh /m.test(catalogNow) &&
			literalAmendments.every((a) => catalogNow.split(a.next).length === 2 && !catalogNow.includes(a.old)),
		[...amendmentProblems, `respelled lines: ${respelled}`].join("\n"),
	);
	// pi left the description debt: its catalog line is the reviewed literal, once, beside
	// pi-durable's, and `entwurf help pi` prints that same summary as its page.
	const piRows = catalogNow.split("\n");
	const piLine = insertedLines[0].line;
	const piAt = piRows.flatMap((l, i) => (l === piLine ? [i] : []));
	const piPage = runHelp(path.join(REPO, "run.sh"), ["help", "pi"], REPO);
	const piSummary = piLine.slice(piLine.indexOf("# ") + 2);
	ok(
		"[QK:CLI-HELP-PI-DESCRIBED] S9a'' `pi` is described by the reviewed literal: one catalog line, right after pi-durable's, and `entwurf help pi` prints that summary",
		piAt.length === 1 &&
			piRows[piAt[0] - 1].startsWith(insertedLines[0].after) &&
			piPage.status === 0 &&
			piPage.stderr === "" &&
			piPage.stdout === `Usage: entwurf pi [args...]\n\n${piSummary}\n`,
		JSON.stringify({ lines: piAt.length, rc: piPage.status, stderr: piPage.stderr, page: piPage.stdout.slice(0, 200) }),
	);
	// #157 — each guide topic, asked `entwurf help <name>` on the real run.sh, prints its reviewed
	// literal: stdout only, exit 0, nothing on stderr.
	const topicBad = TOPIC_FIXTURES.flatMap((t) => {
		const r = runHelp(path.join(REPO, "run.sh"), ["help", t.name], REPO);
		return r.status === 0 && r.stderr === "" && r.stdout === topicPage.get(t.name)
			? []
			: [`help ${t.name}: rc=${r.status} stdout-sha=${sha256(r.stdout)} stderr=${r.stderr.trim()}`];
	});
	ok(
		`[QK:CLI-HELP-TOPIC-BYTES] S9a''' \`entwurf help team\` and \`entwurf help remote-pair\` print exactly their reviewed guide pages (team: its fixture; remote-pair: its fixture with the one pinned review amendment), on stdout, exit 0, nothing on stderr`,
		topicBad.length === 0,
		topicBad.join("\n"),
	);
	// The files a guide sends its reader to must reach every install: each is an EXACT entry of the
	// package.json files array (no glob reading here — the tarball proof is check-pack's), exists in
	// this checkout, and is named by its guide's reviewed literal.
	const packageFiles = (JSON.parse(readFileSync(path.join(REPO, "package.json"), "utf8")) as { files: string[] }).files;
	const unshipped = TOPIC_FIXTURES.flatMap((t) =>
		t.ships.flatMap((f) =>
			packageFiles.includes(f) && existsSync(path.join(REPO, f)) && (topicPage.get(t.name) ?? "").includes(f)
				? []
				: [`${t.name} -> ${f}: files entry=${packageFiles.includes(f)} exists=${existsSync(path.join(REPO, f))}`],
		),
	);
	ok(
		"[QK:CLI-HELP-TOPIC-SHIPPED] S9w every package file a guide topic names (team.json.example, docs/setup-clean-host.md) is an exact package.json files entry, exists, and is named by that guide",
		unshipped.length === 0,
		unshipped.join("\n"),
	);

	const scratch = mkdtempSync(path.join(os.tmpdir(), "entwurf-cli-help-"));
	try {
		// A decoy source in the caller's cwd and HOME: the renderer must read the bytes beside itself.
		const decoy = path.join(scratch, "decoy");
		mkdirSync(path.join(decoy, "scripts"), { recursive: true });
		writeFileSync(path.join(decoy, CLI_JSON), "{");
		const r = runHelp(path.join(REPO, "run.sh"), ["--help"], decoy, { ...helpEnv, HOME: decoy });
		const rAll = runHelp(path.join(REPO, "run.sh"), ["help", "all"], decoy, { ...helpEnv, HOME: decoy });
		ok(
			"[QK:CLI-HELP-MODULE-RELATIVE] S9b the help source is read beside the renderer, never from the caller's cwd or HOME",
			r.status === 0 && r.stdout === expectedCompact && rAll.status === 0 && rAll.stdout === expectedCatalog,
			`root rc=${r.status} stderr=${r.stderr.trim()}; help all rc=${rAll.status} stderr=${rAll.stderr.trim()}`,
		);

		// Production run.sh under a PATH whose first entries record what a help run starts, among the
		// tools shimmed here: node is wrapped and then really runs, the rest refuse. This is a PATH
		// watch, not a full exec audit — an absolute-path exec or a module node imports is not seen. The
		// renderer's own reach is read directly: it imports node:fs alone and reads one module-relative
		// file. Within that scope a help run starts one thing: node on the shipped renderer, no argument.
		const { bin: shims, trace } = makeShims(scratch, `exec '${process.execPath}' "$@"`);
		const traced = { PATH: `${shims}:${helpEnv.PATH}` };
		for (const argv of [...rootForms, ["no-such-command"]]) runHelp(path.join(REPO, "run.sh"), argv, REPO, traced);
		const want = `node ${path.join(REPO, CLI_RENDERER)}\n`.repeat(rootForms.length + 1);
		const got = readFileSync(trace, "utf8");
		ok(
			"[QK:CLI-HELP-ONLY-RENDERER] S9c of the PATH tools watched (node, python3, pnpm, npm, git, tmux, herdr, pi, claude, codex, copilot, ssh, curl), a help run starts only node on scripts/cli-help.mjs",
			got === want,
			`trace:\n${got}`,
		);
		// The catalog's own route, watched the same way: `help all` starts node on the renderer with
		// `--all`, the one argv that selects the catalog, and nothing else.
		const allRouteDir = path.join(scratch, "all-route");
		mkdirSync(allRouteDir);
		const allShims = makeShims(allRouteDir, `exec '${process.execPath}' "$@"`);
		runHelp(path.join(REPO, "run.sh"), ["help", "all"], REPO, { PATH: `${allShims.bin}:${helpEnv.PATH}` });
		const allTrace = readFileSync(allShims.trace, "utf8");
		ok(
			"[QK:CLI-HELP-ALL-ROUTE] S9c' of the same watched PATH tools, `entwurf help all` starts exactly node on scripts/cli-help.mjs --all",
			allTrace === `node ${path.join(REPO, CLI_RENDERER)} --all\n`,
			`trace:\n${allTrace}`,
		);
		// A guide's own route, watched the same way: `help <topic>` starts node on the renderer with
		// `--name <topic>` — the one mode that may answer with a topic — and nothing else.
		const topicRouteDir = path.join(scratch, "topic-route");
		mkdirSync(topicRouteDir);
		const topicShims = makeShims(topicRouteDir, `exec '${process.execPath}' "$@"`);
		for (const t of TOPIC_FIXTURES)
			runHelp(path.join(REPO, "run.sh"), ["help", t.name], REPO, { PATH: `${topicShims.bin}:${helpEnv.PATH}` });
		const topicTrace = readFileSync(topicShims.trace, "utf8");
		ok(
			"[QK:CLI-HELP-TOPIC-ROUTE] S9c'' of the same watched PATH tools, `entwurf help <topic>` starts exactly node on scripts/cli-help.mjs --name <topic>",
			topicTrace === TOPIC_FIXTURES.map((t) => `node ${path.join(REPO, CLI_RENDERER)} --name ${t.name}\n`).join(""),
			`trace:\n${topicTrace}`,
		);

		// A fixture copy whose description source is missing or malformed. Each must fail by name with
		// nothing on stdout — the root forms and the Unknown path alike, no older text behind them.
		// These are the RUNTIME refusals. A duplicated JSON property is not one of them: JSON.parse
		// keeps the last value silently, so only S9g's check-time canonical comparison sees it.
		const good = JSON.parse(readFileSync(path.join(REPO, CLI_JSON), "utf8")) as {
			schemaVersion: number;
			root: Record<string, unknown>;
			topics: Record<string, unknown>[];
			usage: { commandGroups: Record<string, unknown>[][] };
		};
		const variant = (edit: (d: typeof good) => void): string => {
			const d = structuredClone(good);
			edit(d);
			return JSON.stringify(d);
		};
		const first = good.usage.commandGroups[0]?.[0];
		const broken: [label: string, json: string | null][] = [
			["missing", null],
			["not JSON", "{"],
			[
				"unsupported schemaVersion",
				variant((d) => {
					d.schemaVersion = 1;
				}),
			],
			[
				"the previous schemaVersion (2, before the root page)",
				variant((d) => {
					d.schemaVersion = 2;
				}),
			],
			[
				"the previous schemaVersion (3, before the guide topics)",
				variant((d) => {
					d.schemaVersion = 3;
				}),
			],
			[
				"a topic with a field the schema does not know",
				variant((d) => {
					d.topics[0]!.run = "x";
				}),
			],
			[
				"a topic named like a described command",
				variant((d) => {
					d.topics[0]!.name = "setup";
				}),
			],
			[
				"a topic named all",
				variant((d) => {
					d.topics[0]!.name = "all";
				}),
			],
			[
				"one topic name twice",
				variant((d) => {
					d.topics[1]!.name = d.topics[0]!.name;
				}),
			],
			[
				"a root page with a field the schema does not know",
				variant((d) => {
					d.root.run = "x";
				}),
			],
			[
				"an entry with a field the schema does not know",
				variant((d) => {
					d.usage.commandGroups[0]![0]!.run = "x";
				}),
			],
			[
				"one command described twice",
				variant((d) => {
					d.usage.commandGroups[1]!.push({ ...first });
				}),
			],
			[
				"details that start on an empty line",
				variant((d) => {
					d.usage.commandGroups[0]![0]!.details = ["", "text"];
				}),
			],
			[
				"details that are not single-line strings",
				variant((d) => {
					d.usage.commandGroups[0]![0]!.details = ["one\ntwo"];
				}),
			],
		];
		const failures: string[] = [];
		const strictness: Record<string, boolean> = {};
		for (const [label, json] of broken) {
			const dir = path.join(scratch, `broken-${Object.keys(strictness).length}`);
			mkdirSync(dir);
			writeFileSync(path.join(dir, "run.sh"), RUN_SH);
			stageHelp(dir, json ?? "");
			if (json === null) rmSync(path.join(dir, CLI_JSON));
			let refused = true;
			// The root forms, the Unknown path, the catalog and a command help: each must be the metadata
			// failure — exactly 1, never the help refusal's 2 — with nothing on stdout.
			for (const argv of [
				["--help"],
				["no-such-command"],
				["help", "all"],
				["peer-facts", "--help"],
				["help", "team"],
			]) {
				const b = runHelp(path.join(dir, "run.sh"), argv, dir);
				if (b.status !== 1 || b.stdout !== "" || !b.stderr.includes(`entwurf: ${CLI_JSON} `)) {
					refused = false;
					failures.push(
						`${label} ${JSON.stringify(argv)}: rc=${b.status} stdout=${b.stdout.length}B stderr=${b.stderr.trim()}`,
					);
				}
			}
			strictness[label] = refused;
		}
		ok(
			"[QK:CLI-HELP-FAIL-LOUD] S9d a missing or unparseable help source fails help by name, with no stdout and no fallback text",
			strictness.missing === true && strictness["not JSON"] === true,
			failures.join("\n"),
		);
		ok(
			"[QK:CLI-HELP-STRICT-FIELDS] S9e the renderer refuses an old schemaVersion (2 and 3 included), a field the schema does not know in an entry, the root page or a topic, and details that start empty or span lines",
			strictness["unsupported schemaVersion"] === true &&
				strictness["the previous schemaVersion (2, before the root page)"] === true &&
				strictness["the previous schemaVersion (3, before the guide topics)"] === true &&
				strictness["an entry with a field the schema does not know"] === true &&
				strictness["a root page with a field the schema does not know"] === true &&
				strictness["a topic with a field the schema does not know"] === true &&
				strictness["details that start on an empty line"] === true &&
				strictness["details that are not single-line strings"] === true,
			failures.join("\n"),
		);
		ok(
			"[QK:CLI-HELP-UNIQUE] S9f the renderer refuses a command described twice",
			strictness["one command described twice"] === true,
			failures.join("\n"),
		);
		ok(
			"[QK:CLI-HELP-TOPIC-DISJOINT] S9f'' the renderer refuses a topic that takes a described command's name, `all`, or another topic's name — one word, one page",
			strictness["a topic named like a described command"] === true &&
				strictness["a topic named all"] === true &&
				strictness["one topic name twice"] === true,
			failures.join("\n"),
		);
		// The two failure kinds stay apart: a broken source is exit 1 on every form above, while the
		// same command-help shape against an intact source, naming nothing it describes, is the help
		// refusal's exit 2.
		const intactRefusal = runHelp(path.join(REPO, "run.sh"), ["help", "no-such-command"], REPO);
		ok(
			"[QK:CLI-HELP-METADATA-EXIT] S9f' a missing or malformed source is exit 1 on root, Unknown and command help alike — distinct from the exit 2 of a refused help request",
			Object.keys(strictness).length === broken.length &&
				Object.values(strictness).every(Boolean) &&
				intactRefusal.status === 2 &&
				intactRefusal.stdout === "" &&
				intactRefusal.stderr.startsWith("entwurf: no help for "),
			[...failures, `intact refusal: rc=${intactRefusal.status} stderr=${intactRefusal.stderr.trim()}`].join("\n"),
		);
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}

	// Check time only: the committed bytes are the canonical serialisation of what they parse to.
	// This is what catches a duplicated JSON property (JSON.parse keeps the last one silently, so it
	// would change the rendering without failing), and it pins one format so a review reads one
	// shape. It says nothing about a file someone edits after install.
	const cliBytes = readFileSync(path.join(REPO, CLI_JSON), "utf8");
	ok(
		"[QK:CLI-HELP-CANONICAL] S9g ENTWURF-CLI.json is its own canonical serialisation (no duplicated property survives the commit)",
		cliBytes === `${JSON.stringify(JSON.parse(cliBytes), null, "\t")}\n`,
		'rewrite it with JSON.stringify(data, null, "\\t") + "\\n"',
	);

	// Coverage, read independently of the data. Operator commands are the case labels of the
	// top-level dispatch: the `case "$cmd" in` after the `cmd=${1:-}` line, to the column-0 `esac`
	// that closes it. That is a text read, so it is bound to the reviewed ce92dc7 case (plus its reviewed
	// amendments, each named beside the pin) by a byte pin
	// — evidence for this change, not a ban on later dispatch work: a change to the case re-reviews
	// its labels and moves the pin in the same change. The labels are not claimed to be
	// runtime-proven. Gate commands are the check_/smoke_ functions bash itself defines when it reads
	// run.sh — a definition spelled only in a heredoc or a comment defines nothing, and an
	// environment function is not run.sh's.
	const CASE_LINE = 'case "$cmd" in\n';
	const start = RUN_SH.indexOf(DISPATCH);
	const caseAt = RUN_SH.indexOf(`\n${CASE_LINE}`, start) + 1;
	const end = RUN_SH.indexOf("\nesac\n", caseAt) + "\nesac\n".length;
	// Moved for #153: two operator-link arms (herdr-plugin-expose-operator / -withdraw-operator), re-reviewed.
	// Moved for #157 stage 4: one `claude)` arm, nothing removed (133 -> 134 labels, re-reviewed: `claude`
	// is a described entry and outside the debt).
	// Moved for #160: two arms `openclaw-send)` and `openclaw-birth)` after `remote-pair-receive)`, nothing
	// else changed (134 -> 136 labels, re-reviewed: both are described entries and outside the debt). The
	// diff against the bfdafcfa… case is exactly those 13 added lines.
	// Moved for #151 C1.4o: one `renew-recover)` arm before `meta-facts)`, nothing else changed (136 -> 137
	// labels, re-reviewed: a described entry and outside the debt). The diff against the 6ca06d68… case is
	// exactly those 8 added lines.
	// Moved for #173 C2: one `resume)` arm before `peer-facts)`, nothing else changed (137 -> 138 labels,
	// re-reviewed: a described entry and outside the debt). The diff against the 73038f7a… case is exactly
	// those 9 added lines.
	// Moved for #173 C3: the same `resume)` arm now hands the typed-in directory over first
	// (`--caller-cwd "$PWD"`) and its comment says so; no label added or removed (138 labels). The diff
	// against the 689365f8… case is that one arm's comment and its run_ts line.
	// Moved for the OMP removal (2026-11-29): fourteen arms left (check-omp-birth-hook,
	// smoke-omp-receive-live, the three smoke-omp-*-state, install and doctor for the omp bridge,
	// receive and mcp units, install-omp-config, check-omp-receive-arm, omp-receive-facts) and so did the
	// two vendor-config inverses (uninstall-omp-mcp, uninstall-omp-config); the two kept
	// `uninstall-omp-*` arms sit under one comment naming them a one-time transition surface
	// (138 -> 122 labels, re-reviewed: no label added; the two that were debt left the debt set).
	// OpenClaw address lookup: one new described `openclaw-address)` arm (122 -> 123 labels).
	// Removing that exact five-line arm recovers the previous pinned dispatch bytes.
	// Moved for #183: one described `hc-app)` arm after `resume)`, nothing else changed (123 -> 124 labels,
	// re-reviewed: a described entry and outside the debt). Removing that exact eight-line arm recovers the
	// 8b3ae444… case.
	const REVIEWED_CASE_SHA256 = "1f4ae5652ea8ace0a7619e7ea64f94260c767fbb566182de0b5d1fe16f08f32c";
	ok(
		"[QK:CLI-HELP-DISPATCH-REVIEWED] S9h the case the operator labels are read from is the reviewed ce92dc7 case plus its reviewed #153, #157, #160, #151, #173, OMP-removal, OpenClaw-address and #183 amendments, byte for byte",
		start > 0 && caseAt > start && sha256(RUN_SH.slice(caseAt, end)) === REVIEWED_CASE_SHA256,
		"the top-level case changed: re-review its labels against ENTWURF-CLI.json and the debt below, then move the pin",
	);
	// The help preflight sits between `cmd=${1:-}` and that case, and nowhere else: the only case is
	// the pinned one, and the preflight's code opens no case, esac or heredoc that could hide a
	// second dispatch or move the pinned one.
	const preflightCode = RUN_SH.slice(start + DISPATCH.length, caseAt)
		.split("\n")
		.filter((l) => !/^\s*#/.test(l))
		.join("\n");
	ok(
		"[QK:CLI-HELP-PREFLIGHT-PLACEMENT] S9h' the help preflight is plain if/elif code between the dispatch's `cmd=` line and the one pinned case",
		RUN_SH.split(CASE_LINE).length === 2 &&
			/\bexec node "\$REPO_DIR\/scripts\/cli-help\.mjs" --command\b/.test(preflightCode) &&
			!/\bcase\b|\besac\b|<</.test(preflightCode),
		preflightCode,
	);
	const labels = [...RUN_SH.slice(caseAt, end).matchAll(/^ {2}([a-z][a-z0-9-]*)\)$/gm)].map((m) => m[1] as string);

	// A byte copy that stops right before the dispatch and lists what bash defined while reading it.
	// Everything above the dispatch runs — assignments and definitions — so the probe gets a scratch
	// HOME/XDG and the same recording shims as S9c (node included, refusing): nothing may start and
	// nothing may be written.
	const bashDefinedGates = (text: string): { names: Set<string>; problems: string[] } => {
		const dir = mkdtempSync(path.join(os.tmpdir(), "entwurf-gate-fns-"));
		try {
			if (text.split(DISPATCH).length !== 2) throw new Error("S9: the copy has no single dispatch line");
			const home = path.join(dir, "home");
			mkdirSync(home);
			const { bin, trace } = makeShims(dir, "exit 99");
			const copy = path.join(dir, "run.sh");
			const probe = 'shopt -s extdebug\nfor __f in $(compgen -A function); do declare -F "$__f"; done\nexit 0';
			writeFileSync(copy, text.replace(DISPATCH, `\n${probe}${DISPATCH}`));
			const r = spawnSync("bash", [copy], {
				cwd: dir,
				encoding: "utf8",
				env: {
					PATH: `${bin}:${helpEnv.PATH}`,
					HOME: home,
					XDG_CONFIG_HOME: path.join(home, ".config"),
					XDG_DATA_HOME: path.join(home, ".local/share"),
					XDG_STATE_HOME: path.join(home, ".local/state"),
					XDG_CACHE_HOME: path.join(home, ".cache"),
				},
			});
			const problems: string[] = [];
			if (r.status !== 0 || r.stderr !== "") problems.push(`probe rc=${r.status} stderr=${r.stderr.trim()}`);
			const started = readFileSync(trace, "utf8");
			if (started !== "") problems.push(`the probe started:\n${started}`);
			if (readdirSync(home, { recursive: true }).length > 0) problems.push("the probe wrote below its HOME");
			const names = new Set<string>();
			for (const line of r.stdout.split("\n")) {
				const m = line.match(/^((?:check|smoke)_[a-z0-9_]+) [1-9][0-9]* (.*)$/);
				if (m && m[2] === copy) names.add((m[1] as string).replace(/_/g, "-"));
			}
			return { names, problems };
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	};
	const defined = bashDefinedGates(RUN_SH);
	const inventory = new Set([...labels, ...defined.names]);
	const described = (
		JSON.parse(cliBytes) as { usage: { commandGroups: { synopsis: string }[][] } }
	).usage.commandGroups.flatMap((g) => g.map((e) => e.synopsis.split(" ", 1)[0] as string));
	const orphansOf = (inv: Set<string>): string[] => described.filter((n) => !inv.has(n));
	const orphans = orphansOf(inventory);
	ok(
		`[QK:CLI-HELP-NO-ORPHAN] S9i every described command is a reviewed dispatch label or a gate function bash defines from run.sh (${described.length} described, ${labels.length} labels + ${defined.names.size} gate functions)`,
		labels.length > 0 && defined.names.size > 0 && defined.problems.length === 0 && orphans.length === 0,
		[...defined.problems, orphans.length ? `described but not reachable: ${orphans.join(", ")}` : ""]
			.filter(Boolean)
			.join("\n"),
	);

	// The negative that makes the owner read worth having: a real, described gate whose definition
	// survives only as heredoc text. A text reader still finds `check_peer_facts() {` there; bash
	// defines nothing, so the name leaves the inventory and its description becomes an orphan.
	const ownerAt = RUN_SH.indexOf("\ncheck_peer_facts() {\n");
	const ownerEnd = RUN_SH.indexOf("\n}\n", ownerAt) + "\n}".length;
	if (ownerAt < 0 || ownerEnd <= ownerAt) throw new Error("S9: run.sh no longer defines check_peer_facts");
	const textOnlyOwner = bashDefinedGates(
		`${RUN_SH.slice(0, ownerAt)}\n: <<'TEXT_ONLY'${RUN_SH.slice(ownerAt, ownerEnd)}\nTEXT_ONLY${RUN_SH.slice(ownerEnd)}`,
	);
	ok(
		"[QK:CLI-HELP-REAL-OWNER] S9j a described gate whose definition is left only as heredoc text is not a command: it leaves the inventory and its description is an orphan",
		defined.names.has("check-peer-facts") &&
			textOnlyOwner.problems.length === 0 &&
			!textOnlyOwner.names.has("check-peer-facts") &&
			orphansOf(new Set([...labels, ...textOnlyOwner.names])).includes("check-peer-facts"),
		JSON.stringify({ problems: textOnlyOwner.problems, stillDefined: textOnlyOwner.names.has("check-peer-facts") }),
	);

	// The commands that had no line in the ce92dc7 usage, computed from that commit's run.sh with
	// the reader above. The set only shrinks: a new command arrives with its description, and a
	// described debt name leaves this list in the same change. So does a removed one: the OMP removal
	// (2026-11-29) took `check-omp-receive-arm` and `smoke-omp-receive-state` out with their commands.
	const DESCRIPTION_DEBT = new Set([
		"check-acp-backend-preflight",
		"check-acp-carrier-augment",
		"check-acp-config",
		"check-acp-cortex",
		"check-acp-event-mapper",
		"check-acp-foreground-only",
		"check-acp-launch-namespace",
		"check-acp-overlay",
		"check-acp-prompt-builder",
		"check-acp-prompt-lifecycle",
		"check-acp-provider-surface",
		"check-acp-sdk-surface",
		"check-acp-session-reuse",
		"check-acp-session-store",
		"check-acp-set-model-readback",
		"check-acp-stop-reason",
		"check-acp-stream-hooks",
		"check-acp-tool-surface",
		"check-acp-usage-accounting",
		"check-acp-vendor-rejection",
		"check-agent-guidance-beside",
		"check-auth-boundary",
		"check-cc-retire-pidfd",
		"check-cc-retire-request",
		"check-claude-floor-coherence",
		"check-control-retire",
		"check-control-send-receipt",
		"check-control-socket-path",
		"check-entwurf-control-rpc",
		"check-entwurf-resume-args",
		"check-entwurf-v2-native-push",
		"check-entwurf-v2-production",
		"check-entwurf-v2-retire",
		"check-entwurf-v2-runner",
		"check-entwurf-v2-send",
		"check-entwurf-v2-surface",
		"check-entwurf-v2-visible-resume",
		"check-env-namespace",
		"check-fresh-call-dispatch",
		"check-fresh-call-provider",
		"check-herdr-fresh-call",
		"check-herdr-sandbox",
		"check-herdr-supply",
		"check-install-preflight",
		"check-install-surface",
		"check-mux-fresh-call",
		"check-mux-launch",
		"check-mux-launch-tmux",
		"check-mux-placement",
		"check-mux-placement-tmux",
		"check-pack-win32-carrier",
		"check-pi-import-surface",
		"check-pi-launch",
		"check-pi-preflight",
		"check-pi-queue-oracle",
		"check-pi-retire-request",
		"check-pi-runtime-version",
		"check-probe-bridge-command",
		"check-retirement-event",
		"check-tests-beside-behavior",
		"check-win32-preview",
		"doctor-pi-provider",
		"expose-dev-bin",
		"remove-dev-bin",
		"smoke-acp-bundled-mcp-live",
		"smoke-acp-carrier-augment-live",
		"smoke-acp-cortex-live",
		"smoke-acp-long-turn-live",
		"smoke-acp-mcp-live",
		"smoke-acp-memory-containment-live",
		"smoke-acp-ordering-probe-live",
		"smoke-acp-overlay-live",
		"smoke-acp-provider-live",
		"smoke-acp-raw-turn-live",
		"smoke-acp-rgg-live",
		"smoke-acp-session-reuse-live",
		"smoke-acp-skill-live",
		"smoke-acp-socket-citizen-live",
		"smoke-acp-v2-send-live",
		"smoke-herdr-fresh-call-live",
		"smoke-herdr-plugin-build-live",
		"smoke-herdr-raw-install-live",
		"smoke-mux-fresh-call-live",
		"smoke-pi-provider-state",
		"wire-agy-bridge",
		"wire-agy-hooks",
		"wire-agy-statusline",
	]);
	const undescribed = [...inventory].filter((n) => !described.includes(n));
	const newDebt = undescribed.filter((n) => !DESCRIPTION_DEBT.has(n));
	const paid = [...DESCRIPTION_DEBT].filter((n) => !undescribed.includes(n));
	ok(
		`[QK:CLI-HELP-DEBT-EXACT] S9k the commands with no description are exactly the ${DESCRIPTION_DEBT.size} the ce92dc7 usage already lacked`,
		newDebt.length === 0 && paid.length === 0,
		[
			newDebt.length ? `no description in ${CLI_JSON}: ${newDebt.join(", ")}` : "",
			paid.length ? `described or removed — drop from DESCRIPTION_DEBT: ${paid.join(", ")}` : "",
		]
			.filter(Boolean)
			.join("\n"),
	);

	// The root page names only real, described commands. Read from the reviewed literal itself — not
	// from the data — every `entwurf <name>` it shows (rows and examples; `help` is the help verb) must
	// be a described entry, in the inventory, and outside the debt. Then the guard that keeps the data
	// honest: one example in an otherwise valid source names an undescribed command, and the source
	// fails by name at that example — an example prints verbatim, so without the guard it would be
	// advertised, not crash.
	const rootNamed = [
		...new Set([...expectedCompact.matchAll(/^ {2}entwurf ([a-z][a-z0-9-]*)/gm)].map((m) => m[1] as string)),
	].filter((n) => n !== "help");
	const unreal = rootNamed.filter((n) => !described.includes(n) || !inventory.has(n) || DESCRIPTION_DEBT.has(n));
	const BAD_NAME = "zz-undescribed";
	const badExampleDir = mkdtempSync(path.join(os.tmpdir(), "entwurf-root-names-"));
	let badExample: ReturnType<typeof runHelp>;
	try {
		const data = JSON.parse(cliBytes) as { root: { examples: { items: { command: string }[] } } };
		data.root.examples.items[1]!.command = `entwurf ${BAD_NAME}`;
		writeFileSync(path.join(badExampleDir, "run.sh"), RUN_SH);
		stageHelp(badExampleDir, JSON.stringify(data));
		badExample = runHelp(path.join(badExampleDir, "run.sh"), ["--help"], badExampleDir);
	} finally {
		rmSync(badExampleDir, { recursive: true, force: true });
	}
	ok(
		`[QK:CLI-HELP-ROOT-NAMES-REAL] S9k' every command the root page names is described, dispatchable and outside the debt (${rootNamed.length} names), and an example naming an undescribed command fails the source by name at that example`,
		rootNamed.length > 0 &&
			unreal.length === 0 &&
			!inventory.has(BAD_NAME) &&
			badExample.status === 1 &&
			badExample.stdout === "" &&
			badExample.stderr ===
				`entwurf: ${CLI_JSON} root.examples.items[1].command: ${JSON.stringify(BAD_NAME)} is not a command the catalog describes\n`,
		JSON.stringify({
			unreal,
			rc: badExample.status,
			stdout: badExample.stdout.slice(0, 120),
			stderr: badExample.stderr,
		}),
	);
	// ── the help preflight, proven on a copy that cannot dispatch ─────────────────────────
	// A byte copy of run.sh with one line added right before the unchanged case: whatever gets past
	// the preflight stops there (stderr DISPATCHED, exit 97) instead of entering an arm, so every
	// command can be asked safely. The bare root forms and the Unknown path go through that case and
	// are S9a's, on the real file. Expected pages are built from the entry the data holds; what is
	// compared is the output of the whole run.sh path — routing and format, not content, which the
	// catalog and fresh-cut fixtures bind.
	const VENDORS = ["pi", "pi-durable", "claude", "copilot", "codex-app-server"];
	type Entry = { synopsis: string; summary: string; details?: string[] };
	const entryOf = new Map<string, Entry>();
	for (const g of (JSON.parse(cliBytes) as { usage: { commandGroups: Entry[][] } }).usage.commandGroups)
		for (const e of g) entryOf.set(e.synopsis.split(" ", 1)[0] as string, e);
	const page = (e: Entry): string =>
		`${[`Usage: entwurf ${e.synopsis}`, "", e.summary, ...(e.details ? ["", ...e.details] : [])].join("\n")}\n`;
	const gated = mkdtempSync(path.join(os.tmpdir(), "entwurf-help-preflight-"));
	try {
		const copy = path.join(gated, "run.sh");
		writeFileSync(copy, RUN_SH.replace(`\n${CASE_LINE}`, `\necho DISPATCHED >&2; exit 97\n${CASE_LINE}`));
		stageHelp(gated);
		const run = (argv: string[], env: Record<string, string> = helpEnv) =>
			spawnSync("bash", [copy, ...argv], { cwd: gated, encoding: "utf8", env });
		type R = ReturnType<typeof run>;
		const dispatched = (r: R): boolean => r.status === 97 && r.stderr === "DISPATCHED\n" && r.stdout === "";
		const refused = (r: R): boolean =>
			r.status === 2 && r.stdout === "" && /^entwurf: [^\n]*\n$/.test(r.stderr) && !r.stderr.includes("DISPATCHED");
		const answers =
			(name: string) =>
			(r: R): boolean => {
				const e = entryOf.get(name);
				return e !== undefined && r.status === 0 && r.stderr === "" && r.stdout === page(e);
			};
		const show = (argv: string[], r: R): string =>
			`${JSON.stringify(argv)}: rc=${r.status} stdout=${r.stdout.length}B stderr=${JSON.stringify(r.stderr.slice(0, 160))}`;

		// Axis 1 — every command run.sh has, asked `--help`, one run each, in order.
		const t0 = Date.now();
		const bad = { described: [] as string[], undescribed: [] as string[], vendor: [] as string[] };
		const count = { described: 0, undescribed: 0, vendor: 0 };
		for (const name of [...inventory].sort()) {
			const argv = [name, "--help"];
			const r = run(argv);
			if (VENDORS.includes(name)) {
				count.vendor++;
				if (!dispatched(r)) bad.vendor.push(show(argv, r));
			} else if (entryOf.has(name)) {
				count.described++;
				if (!answers(name)(r)) bad.described.push(show(argv, r));
			} else {
				count.undescribed++;
				if (!(refused(r) && r.stderr.includes(JSON.stringify(name)))) bad.undescribed.push(show(argv, r));
			}
		}
		const axisSeconds = ((Date.now() - t0) / 1000).toFixed(1);
		ok(
			`[QK:CLI-HELP-COMMAND] S9l every described command answers \`<command> --help\` with its own page on stdout, exit 0, nothing on stderr, and no arm entered (${count.described} commands, axis ${axisSeconds}s)`,
			count.described > 0 && bad.described.length === 0,
			bad.described.join("\n"),
		);
		ok(
			`[QK:CLI-HELP-NO-DISPATCH] S9m every undescribed command asked \`--help\` is refused (one stderr line naming it, exit 2) and never run (${count.undescribed} commands)`,
			count.undescribed > 0 && bad.undescribed.length === 0,
			bad.undescribed.join("\n"),
		);

		// Axis 2 — the other shapes, on a few representative names.
		const debtGate = [...DESCRIPTION_DEBT].find((n) => defined.names.has(n) && !VENDORS.includes(n)) as string;
		const shapes = (cells: [string[], (r: R) => boolean][]): string[] =>
			cells.flatMap(([argv, judge]) => {
				const r = run(argv);
				return judge(r) ? [] : [show(argv, r)];
			});
		const formsBad = shapes([
			[["peer-facts", "-h"], answers("peer-facts")],
			[["help", "peer-facts"], answers("peer-facts")],
			[["help", "meta-bridge-fresh-cut"], answers("meta-bridge-fresh-cut")],
			[["help", "copilot"], answers("copilot")],
			[["help", debtGate], refused],
			[["help", "pi"], answers("pi")],
			[["help", "claude"], answers("claude")],
			[["help", "no-such-command"], refused],
			[["no-such-command", "--help"], refused],
		]);
		ok(
			"[QK:CLI-HELP-FORMS] S9n `help <command>` and `<command> -h` answer like `--help`; a vendor launcher's own entry answers `help`; an undescribed or unknown name is refused",
			formsBad.length === 0,
			formsBad.join("\n"),
		);
		// #157 — a guide is not a command. Its name is no case label, gate function or described entry;
		// asked the way one asks about something to run (`<topic> --help` / `-h`) it is refused like any
		// undescribed name, one stderr line naming it, exit 2, nothing run; `help <topic>` still answers.
		const named = (name: string) => (r: R) => refused(r) && r.stderr.includes(JSON.stringify(name));
		const notCommandBad = [
			...TOPIC_FIXTURES.filter((t) => inventory.has(t.name) || entryOf.has(t.name)).map(
				(t) => `${t.name} is also a command`,
			),
			...shapes([
				[["team", "--help"], named("team")],
				[["team", "-h"], named("team")],
				[["remote-pair", "--help"], named("remote-pair")],
				[["help", "team"], (r) => r.status === 0 && r.stderr === "" && r.stdout === topicPage.get("team")],
			]),
		];
		ok(
			"[QK:CLI-HELP-TOPIC-NOT-COMMAND] S9n' a guide topic is not a command: its name is no dispatch label, gate or described entry, and `<topic> --help` / `-h` is refused like an undescribed name while `help <topic>` answers",
			notCommandBad.length === 0,
			notCommandBad.join("\n"),
		);
		const extraBad = shapes([
			[["peer-facts", "--help", "x"], refused],
			[["peer-facts", "-h", "x"], refused],
			[["help", "peer-facts", "x"], refused],
			[["help", "copilot", "x"], refused],
			[["help", "pi", "x"], refused],
			[["help", "all", "x"], refused],
			[["help", "team", "x"], refused],
			[[debtGate, "--help", "x"], refused],
		]);
		ok(
			"[QK:CLI-HELP-EXTRA-REFUSED] S9o a help form with more argv after it is refused, exit 2, and runs nothing",
			extraBad.length === 0,
			extraBad.join("\n"),
		);
		const aliasBad = shapes([
			[["--help", "peer-facts"], refused],
			[["-h", "peer-facts"], refused],
		]);
		ok(
			"[QK:CLI-HELP-ALIAS-REFUSED] S9p `--help <command>` / `-h <command>` are refused, not read as `help <command>`",
			aliasBad.length === 0,
			aliasBad.join("\n"),
		);
		const vendorBad = [
			...bad.vendor,
			...shapes([
				[["copilot", "--help", "x"], dispatched],
				[["pi", "-h", "x"], dispatched],
			]),
		];
		ok(
			`[QK:CLI-HELP-VENDOR-PASSTHROUGH] S9q the five vendor launchers keep every argv, help flags included: each reaches its arm (${count.vendor} of ${VENDORS.length})`,
			count.vendor === VENDORS.length && vendorBad.length === 0,
			vendorBad.join("\n"),
		);
		const positionBad = shapes([
			[["peer-facts", "x", "--help"], dispatched],
			[["peer-facts", "--", "--help"], dispatched],
		]);
		ok(
			"[QK:CLI-HELP-NOT-HELP-POSITION] S9r a help flag anywhere but right after the command, or after `--`, is not a help request: it reaches the dispatch as before",
			positionBad.length === 0,
			positionBad.join("\n"),
		);
		const odd = "bad\nname\u0007";
		const oddRun = run(["help", odd]);
		ok(
			"[QK:CLI-HELP-ONE-LINE] S9s an unknown name with a newline and a control character is quoted onto one stderr line",
			refused(oddRun) && oddRun.stderr.includes(JSON.stringify(odd)),
			show(["help", odd], oddRun),
		);

		// What a command help starts, among the watched PATH tools: node on the renderer, asked for that
		// one command, and nothing else. #157 amendment: the `help` form asks with `--name`, the mode
		// that may also answer with a guide topic; the `--help` form keeps `--command`, which may not.
		const { bin, trace } = makeShims(gated, `exec '${process.execPath}' "$@"`);
		for (const argv of [
			["peer-facts", "--help"],
			["help", "peer-facts"],
		])
			run(argv, { PATH: `${bin}:${helpEnv.PATH}` });
		const traced = readFileSync(trace, "utf8");
		ok(
			"[QK:CLI-HELP-COMMAND-TRACE] S9t observed on peer-facts in both forms: of the watched PATH tools, only node on scripts/cli-help.mjs starts — `--command peer-facts` for `--help`, `--name peer-facts` for `help`",
			traced ===
				`node ${path.join(gated, CLI_RENDERER)} --command peer-facts\nnode ${path.join(gated, CLI_RENDERER)} --name peer-facts\n`,
			`trace:\n${traced}`,
		);
	} finally {
		rmSync(gated, { recursive: true, force: true });
	}

	// fresh-cut's longer text: kept whole as the ce92dc7 source literal of its usage() (the template
	// slots filled with the constants it named) — read from the source, not captured from a run. The
	// details carry it with one explicit amendment: the two lines that named the old `node
	// --experimental-strip-types` invocation and the blank line after them, which the synopsis
	// `entwurf meta-bridge-fresh-cut` replaces. Nothing else is trimmed. The exit numbers are checked
	// against the constant the verb itself returns, here in the gate only.
	const FC_FIXTURE = "test/fixtures/cli-help/fresh-cut-usage-ce92dc7.source-literal.txt";
	const FC_SHA256 = "f31c766a64fc99705ce81cc413bc4eadc40edd8e031127551d92fa68a8ac35a2";
	const fcText = readFileSync(path.join(REPO, FC_FIXTURE), "utf8");
	if (sha256(fcText) !== FC_SHA256) throw new Error(`S9: ${FC_FIXTURE} is not the ce92dc7 source literal`);
	const fcLines = fcText.slice(0, -1).split("\n"); // the file's final LF is framing, not a line
	const invocationDropped =
		fcLines[0]?.startsWith("usage: node --experimental-strip-types ") === true &&
		fcLines[1]?.trimStart().startsWith("(dev clone:") === true &&
		fcLines[2] === "";
	const fcDetails = entryOf.get("meta-bridge-fresh-cut")?.details ?? [];
	const exitMarks: [keyof typeof FRESH_CUT_EXIT, string][] = [
		["COMPLETE", "cut complete:"],
		["NO_MOVE", "NOTHING MOVED:"],
		["USAGE", "usage."],
		["HALF_CUT", "CUT TRANSITION INCOMPLETE:"],
		["CLEANUP_INCOMPLETE", "CUT COMPLETE, CLEANUP INCOMPLETE:"],
	];
	const exitsAgree = exitMarks.every(
		([k, mark]) => fcDetails.filter((l) => l.startsWith(`  ${FRESH_CUT_EXIT[k]}  ${mark}`)).length === 1,
	);
	ok(
		"[QK:CLI-HELP-DETAILS-ORACLE] S9u fresh-cut's details are its ce92dc7 usage text minus only the old invocation lines, and every exit number is the one FRESH_CUT_EXIT returns",
		invocationDropped && JSON.stringify(fcDetails) === JSON.stringify(fcLines.slice(3)) && exitsAgree,
		`details=${fcDetails.length} lines, oracle=${fcLines.length - 3} lines, exits agree=${exitsAgree}`,
	);

	// A reader that stops early (`entwurf --help | head`) closes the pipe. Adopted as a UX amendment:
	// that ends the page quietly with exit 0 — a stated choice, not a claim about what the old `cat`
	// returned. pipefail is on and both sides' statuses are read back, so the producer's 0 is seen,
	// not hidden behind head's. Both pages are read: the short root page can fit the pipe buffer
	// before the reader closes, so the long catalog (`help all`) is where an early close really bites.
	const runSh = path.join(REPO, "run.sh");
	const piped = spawnSync(
		"bash",
		[
			"-c",
			`set -o pipefail; bash '${runSh}' --help | head -c 1 >/dev/null; root="\${PIPESTATUS[0]} \${PIPESTATUS[1]}"; ` +
				`bash '${runSh}' help all | head -c 1 >/dev/null; all="\${PIPESTATUS[0]} \${PIPESTATUS[1]}"; ` +
				`bash '${runSh}' help team | head -c 1 >/dev/null; echo "$root $all \${PIPESTATUS[0]} \${PIPESTATUS[1]}"`,
		],
		{ cwd: REPO, encoding: "utf8", env: helpEnv },
	);
	ok(
		"[QK:CLI-HELP-EPIPE-QUIET] S9v `entwurf --help | head`, `entwurf help all | head` and `entwurf help team | head` end without an error on stderr",
		piped.stderr === "",
		`stderr=${piped.stderr.slice(0, 200)}`,
	);
	ok(
		"[QK:CLI-HELP-EPIPE-EXIT] S9v' under pipefail, the help producer and head both end 0 when the reader stops early, on the root page, the catalog and a guide topic",
		piped.status === 0 && piped.stdout === "0 0 0 0 0 0\n",
		`rc=${piped.status} statuses=${JSON.stringify(piped.stdout)}`,
	);
}

// ─── S3 — no npm bin can reach a raw .ts when installed ──────────────────────────────
{
	// Two ways a bin dies under node_modules: it IS a .ts, or it is a wrapper that execs one
	// without branching. The first is flatly forbidden — there is no correct way to point an npm
	// bin at a raw .ts, since Node cannot strip types there at all.
	const rawTsBins: string[] = [];
	const unbranchedWrappers: string[] = [];
	for (const [name, rel] of Object.entries(PACKAGE_JSON.bin ?? {})) {
		if (/\.ts$/.test(rel)) {
			rawTsBins.push(`${name} → ${rel}`);
			continue;
		}
		if (!rel.endsWith(".sh")) continue;
		const src = readFileSync(path.join(REPO, rel), "utf8");
		const execsTs = /--experimental-strip-types[^\n]*\.ts|\.ts"?\s*$/m.test(src) && /\.ts/.test(src);
		if (!execsTs) continue; // python3/JS-only wrappers (the statuslines) never hit the fence
		if (!/node_modules\/\*/.test(src)) unbranchedWrappers.push(rel);
	}
	ok(
		"S3a: no npm bin points at a raw .ts (Node cannot strip types under node_modules at all)",
		rawTsBins.length === 0,
		rawTsBins.map((b) => `bin ${b} is a raw .ts — it can never run from an installed package`).join("\n"),
	);
	ok(
		"S3b: every npm bin wrapper that execs a .ts branches on node_modules",
		unbranchedWrappers.length === 0,
		unbranchedWrappers
			.map((f) => `${f} execs a .ts with no */node_modules/* branch — it dies when installed`)
			.join("\n"),
	);
}

// ─── S5 — verification must not rewire the operator's live host ──────────────────────
{
	// A LIVE gate legitimately drives the real host (that is what LIVE means). The offline
	// floor — everything in the check tiers (`pnpm check` / `pnpm run check:full`) — must not: it runs on every commit, and a smoke
	// that writes the real ~/.claude, ~/.gemini or ~/.pi would uninstall the operator's
	// own bridge as a side effect of "testing".
	const LIVE_GATES = new Set(["smoke-resident-garden-guard.sh", "smoke-meta-async-drift.sh"]);

	// Presence of a HOME= override SOMEWHERE in the file proves nothing — an isolated smoke
	// can still carry one destructive line aimed at the real install. Look at the WRITES
	// themselves: a mutation whose target is a literal $HOME/~ config path is operating on
	// the operator's own bridge, whatever the rest of the file does. Reads ($HOME/.current-device,
	// probing whether a real bundle exists) stay legal — they cannot uninstall anything.
	const LIVE_ROOTS = String.raw`(?:\$HOME|\$\{HOME\}|~)/\.(?:claude|copilot|gemini|pi|config/pi|local/share/(?:claude|entwurf))`;
	const MUTATORS = String.raw`rm\s+-\w+|rm|mv|cp|install|mkdir\s+-p|mkdir|touch|tee|ln\s+-s\w*|truncate`;

	// A mutating run.sh drive is shell code, not prose. `bad "… re-run ./run.sh install-meta-bridge"`
	// and a python assertion string both carry the same token, so normalize a line to its code
	// before looking for a drive: drop message arguments, keep "$RUN" / "$REPO/run.sh" as the
	// executable tokens they are, and blank every other quoted literal.
	const MSG_ARG = /\b(?:bad|ok|echo|log|warn|fail|printf)\s+"(?:[^"\\]|\\.)*"/g;
	const EXEC_TOKEN = /"(\$\{?RUN\}?|\$[A-Za-z_]\w*\/run\.sh|\.{0,2}\/?run\.sh)"/g;
	const shellCode = (l: string) =>
		l
			.replace(MSG_ARG, "")
			.replace(EXEC_TOKEN, "$1")
			.replace(/"(?:[^"\\]|\\.)*"/g, '""')
			.replace(/'(?:[^'\\]|\\.)*'/g, "''");
	const RUNSH_DRIVE = /(?:\$\{?RUN\}?|run\.sh)\s+(install|setup|remove-user-scope|remove)\b/;
	// install/setup write the operator's REAL user-scope surfaces under "$HOME"
	// (settings.json registration follows PI_CODING_AGENT_DIR when set, but provider
	// state and the rest stay HOME/XDG-rooted), so sandboxing the agent dir alone is not
	// isolation for them; HOME is required. (setup:links died with
	// the target registry — #50 C3.)
	const HOME_ROOTED = new Set(["install", "setup"]);

	// A THIRD isolation shape, alongside "swaps HOME" and "is a LIVE gate": code that never
	// runs on this host at all. #51's artifact-consumer gate ships its runner as a heredoc fed
	// to `docker run`, so its `$HOME` is the container's, and every live-path write inside it is
	// correct. A whole-file exemption would be too blunt — that file also has real host code
	// (pack, chmod, digest) that must stay under the tripwire — so exempt the BLOCK, not the file.
	//
	// The exemption is not a promise, it is checked: the reserved tag only silences lines when
	// the file demonstrably hands that heredoc to `docker run`. Laundering host code through the
	// reserved name is itself an offense, reported below. (Same discipline as S5c: match the
	// construct, then demand the isolation — never the other way round.)
	const CONTAINER_TAG = "CONTAINER_RUNNER_EOF";
	const containerLaunderers: string[] = [];
	function containerBlock(f: string, lines: string[]): Set<number> {
		const inside = new Set<number>();
		const openers = lines.flatMap((l, i) => (l.includes(`<<'${CONTAINER_TAG}'`) ? [i] : []));
		const closers = lines.flatMap((l, i) => (l.trim() === CONTAINER_TAG ? [i] : []));
		if (openers.length === 0 && closers.length === 0) return inside;

		// Exactly one block, exactly one terminator. Several blocks (or a stray
		// terminator) make "which lines are exempt" ambiguous, and an ambiguous
		// exemption is the thing to fail on, not to resolve by guessing.
		if (openers.length !== 1 || closers.length !== 1) {
			containerLaunderers.push(
				`scripts/${f}: expected exactly one '${CONTAINER_TAG}' block, found ${openers.length} opener(s) and ${closers.length} terminator(s) — an ambiguous exemption is refused, never guessed`,
			);
			return inside;
		}
		const opensAt = openers[0] as number;
		const closesAt = closers[0] as number;
		if (closesAt <= opensAt) {
			containerLaunderers.push(`scripts/${f}:${opensAt + 1} '${CONTAINER_TAG}' terminator precedes its opener`);
			return inside;
		}

		// The heredoc word sits on the `docker run` command line or a continuation of it, so
		// walk back over backslash continuations to find the command it actually feeds — and
		// ANCHOR on that command's first word. Merely CONTAINING the token is not enough:
		// `echo docker run ... <<'TAG'` contains it while executing on this host, which is
		// exactly the laundering this rule exists to refuse.
		let cmdStart = opensAt;
		while (cmdStart > 0 && /\\\s*$/.test(lines[cmdStart - 1] as string)) cmdStart -= 1;
		if (!/^\s*docker\s+run\b/.test(lines[cmdStart] as string)) {
			containerLaunderers.push(
				`scripts/${f}:${opensAt + 1} opens a '${CONTAINER_TAG}' block whose command starts with \`${(lines[cmdStart] as string).trim().split(/\s+/)[0] ?? "?"}\`, not \`docker run\` — the container exemption cannot be claimed for host code`,
			);
			return inside;
		}
		for (let i = opensAt + 1; i < closesAt; i += 1) inside.add(i);
		return inside;
	}

	const offenders: { file: string; line: number; text: string }[] = [];
	const xdgOffenders: string[] = [];
	const agentDirXdgOffenders: string[] = [];
	for (const f of readdirSync(path.join(REPO, "scripts"))) {
		if (!/^(smoke|check)-.*\.sh$/.test(f) || LIVE_GATES.has(f)) continue;
		const lines = readFileSync(path.join(REPO, "scripts", f), "utf8").split("\n");
		const inContainer = containerBlock(f, lines);

		// The install smokes DO write "$HOME/.claude/…" — legally, because they first swap the
		// process HOME to a sandbox (`export HOME="$TMP/home"`), after which $HOME no longer names
		// the operator's home at all. So the offense is not "writes $HOME"; it is writing a live
		// path while $HOME still points at the real one: with no swap, or before the swap.
		const swapAt = lines.findIndex((l) => /^\s*export\s+HOME=/.test(l) && !/(\$HOME|~)\//.test(l));

		// A HOME swap DECLARES isolation — and isolation that inherits the operator's real
		// XDG_DATA_HOME is a lie: every install adapter roots its state at
		// ${XDG_DATA_HOME:-$HOME/.local/share}/entwurf, so the "sandboxed" run keeps writing
		// real state records whose managed targets are sandbox paths. That is the exact leak
		// that broke a live host's provenance on 2026-07-14 (AGENTS.md hard rule 11: swap BOTH).
		// The swap must not itself lean on the unswapped variable ($XDG_DATA_HOME on the RHS).
		const xdgSwapAt = lines.findIndex((l) => /^\s*export\s+XDG_DATA_HOME=/.test(l) && !/\$\{?XDG_DATA_HOME/.test(l));
		const xdgSwapped = xdgSwapAt !== -1;
		if (swapAt !== -1 && !xdgSwapped) xdgOffenders.push(f);

		// A mutating run.sh drive writes through THREE roots, and no single override covers them:
		// the agent dir (settings target), ${XDG_DATA_HOME}/entwurf (the ownership state whose
		// recorded managedSettingsPath an inverse FOLLOWS), and $HOME (the hard-coded agent-dir
		// symlinks). smoke-user-scope-citizen sandboxed the first and passed the operator's real
		// second, so `pnpm check` removed the live MCP key while reporting green (2026-07-14).
		// Find the drive, then demand what that command actually needs — in whatever env form
		// carries it. The leak shipped as inline env; the same drive hoisted into an `export` is
		// the same leak, and a tripwire that only sees one syntactic form is how the next one ships.
		const agentDirExportAt = lines.findIndex((l) => /^\s*export\s+PI_CODING_AGENT_DIR=/.test(l));
		lines.forEach((line, i) => {
			if (/^\s*#/.test(line)) return;
			const code = shellCode(line);
			const drive = code.match(RUNSH_DRIVE);
			if (!drive) return;
			const cmd = drive[1] as string;
			const homeOk = /(?:^|\s)HOME=/.test(code) || (swapAt !== -1 && i > swapAt);
			const xdgOk = /XDG_DATA_HOME=/.test(code) || (xdgSwapAt !== -1 && i > xdgSwapAt);
			const agentOk = /PI_CODING_AGENT_DIR=/.test(code) || (agentDirExportAt !== -1 && i > agentDirExportAt) || homeOk;
			const missing: string[] = [];
			if (!xdgOk)
				missing.push(
					"XDG_DATA_HOME (real ownership state — an inverse follows its managedSettingsPath to the live host)",
				);
			if (!agentOk) missing.push("PI_CODING_AGENT_DIR or HOME (real ~/.pi/agent/settings.json)");
			if (HOME_ROOTED.has(cmd) && !homeOk)
				missing.push(
					"HOME (install/setup write user-scope settings under $HOME/.pi/agent — the agent-dir override does not reach them)",
				);
			if (missing.length)
				agentDirXdgOffenders.push(
					`scripts/${f}:${i + 1} drives \`run.sh ${cmd}\` without a sandbox ${missing.join("\n  and without a sandbox ")}`,
				);
		});

		// One hop of aliasing: `VICTIM="$HOME/.gemini/…"` taints VICTIM, so `rm -rf "$VICTIM"` is
		// caught too. Without this, renaming the path into a variable walks straight past the
		// tripwire — which it did, until a review mutation proved it.
		const tainted = new Set<string>();
		lines.forEach((line, i) => {
			if (/^\s*#/.test(line)) return;
			const assign = line.match(new RegExp(String.raw`^\s*(?:local\s+|export\s+)?([A-Za-z_]\w*)=["']?${LIVE_ROOTS}`));
			if (assign && (swapAt === -1 || i < swapAt)) tainted.add(assign[1] as string);
		});
		const aliasAlt = tainted.size
			? String.raw`|(?:${MUTATORS})\s+(?:-\w+\s+)*["']?\$\{?(?:${[...tainted].join("|")})\b`
			: "";
		const WRITE_TO_LIVE = new RegExp(
			String.raw`(?:(?:${MUTATORS})\s+(?:-\w+\s+)*["']?${LIVE_ROOTS}|>>?\s*["']?${LIVE_ROOTS}${aliasAlt})`,
		);

		lines.forEach((line, i) => {
			if (/^\s*#/.test(line)) return;
			if (inContainer.has(i)) return; // executes in the container, not on this host
			if (!WRITE_TO_LIVE.test(line)) return;
			const sandboxed = swapAt !== -1 && i > swapAt;
			if (!sandboxed) offenders.push({ file: f, line: i + 1, text: line.trim() });
		});
	}
	ok(
		`S5d: the '${CONTAINER_TAG}' exemption is a single block whose command STARTS with \`docker run\` (verified, not declared)`,
		containerLaunderers.length === 0,
		containerLaunderers.join("\n"),
	);
	ok(
		"S5: no offline smoke carries an obvious write to the real $HOME (static tripwire, not a sandbox proof)",
		offenders.length === 0,
		offenders.map((o) => `scripts/${o.file}:${o.line} mutates the operator's live install:\n  ${o.text}`).join("\n"),
	);
	ok(
		"S5b: every offline smoke that swaps HOME also swaps XDG_DATA_HOME (HOME alone still writes real install-state)",
		xdgOffenders.length === 0,
		xdgOffenders
			.map(
				(f) =>
					`scripts/${f} exports a sandbox HOME but never exports a sandbox XDG_DATA_HOME —\n` +
					`its install-state writes land under the operator's real ~/.local/share/entwurf.`,
			)
			.join("\n"),
	);
	ok(
		"S5c: every mutating run.sh drive in the offline floor is sandboxed at every root it writes",
		agentDirXdgOffenders.length === 0,
		agentDirXdgOffenders.join("\n"),
	);
}

// ── S7: one multi-harness release skill, no pi-only prompt copies ───────────
// Claude Code discovers `.claude/skills` natively. Pi sees the SAME directory only
// through project settings — without that one line the skill works in Claude and is
// invisible here, recreating the split this migration removes. Keep every authority mode in
// one file, and ship one executable exact-SHA CI oracle so both harnesses classify the same run.
{
	const settingsRel = ".pi/settings.json";
	const skillRel = ".claude/skills/entwurf-release/SKILL.md";
	const ciOracleRel = ".claude/skills/entwurf-release/scripts/verify-exact-ci.sh";
	const retiredRels = [".pi/prompts/prepare-release.md", ".pi/prompts/make-release.md"];
	// Read the CANDIDATE INDEX, not the operator's working tree. An untracked skill
	// can make local discovery and every working-tree read green while CI receives
	// no file at all. `git show :path` also rejects intent-to-add/unstaged-content
	// laundering: the bytes judged here are exactly the bytes a commit would carry.
	const readCandidate = (file: string): string | null => {
		try {
			return execFileSync("git", ["show", `:${file}`], {
				cwd: REPO,
				encoding: "utf8",
				stdio: ["ignore", "pipe", "ignore"],
			});
		} catch {
			return null;
		}
	};
	const readCandidateMode = (file: string): string | null => {
		const stage = execFileSync("git", ["ls-files", "--stage", "--", file], { cwd: REPO, encoding: "utf8" }).trim();
		return stage === "" ? null : (stage.split(/\s+/, 1)[0] ?? null);
	};
	const settingsText = readCandidate(settingsRel);
	const skill = readCandidate(skillRel);
	const ciOracle = readCandidate(ciOracleRel);
	const ciOracleMode = readCandidateMode(ciOracleRel);
	ok(
		"S7a: the candidate index carries the shared release skill and exact-SHA CI oracle",
		settingsText !== null && skill !== null && ciOracle !== null,
		[settingsText === null ? settingsRel : "", skill === null ? skillRel : "", ciOracle === null ? ciOracleRel : ""]
			.filter(Boolean)
			.join("\n"),
	);
	let settings: {
		skills?: unknown;
		packages?: unknown;
		entwurfProvider?: { mcpServers?: { "entwurf-bridge"?: { command?: unknown; args?: unknown } } };
	} = {};
	let settingsParseError = "";
	if (settingsText !== null) {
		try {
			settings = JSON.parse(settingsText);
		} catch (error) {
			settingsParseError = error instanceof Error ? error.message : String(error);
		}
	}
	ok(
		"S7b: candidate pi settings load the Claude-native repo skill directory",
		settingsText === null ||
			(settingsParseError === "" && Array.isArray(settings.skills) && settings.skills.includes("../.claude/skills")),
		settingsParseError || `${settingsRel}: expected skills to include ../.claude/skills`,
	);
	// S7c pins an INVARIANT, not a shape. #53 B: a host-absolute path must never reach
	// this tracked, biome-governed file. It used to be pinned as "the entry is exactly
	// `..`", which satisfied that invariant and carried a second, unintended one — the
	// checkout registers ITSELF. #110 showed what that second one buys: user scope
	// already registers this root absolutely, so in any OTHER checkout the two entries
	// name different directories, pi's dedupe (identity = `local:<resolved path>`) keeps
	// both, and two copies of pi-extensions/entwurf-control.ts fight over
	// `--entwurf-control` — the branch copy wins and the INSTALLED one fails, printing
	// the installed path as the loser. No packages key at all satisfies #53 B strictly
	// more than `..` did, and leaves self-registration where it is owned.
	ok(
		"S7c: candidate project settings never bind entwurf to a checkout path",
		settingsText === null || settings.packages === undefined,
		`${settingsRel}: expected NO packages key — entwurf's own checkout self-registers through user scope (#110)`,
	);
	const bridge = settings.entwurfProvider?.mcpServers?.["entwurf-bridge"];
	ok(
		"S7d: candidate project settings use the stable entwurf-bridge bin, never a host-absolute path",
		settingsText === null ||
			(bridge?.command === "entwurf-bridge" && Array.isArray(bridge.args) && bridge.args.length === 0),
		`${settingsRel}: expected entwurfProvider.mcpServers.entwurf-bridge to use the stable bin`,
	);
	const skillIsAscii = skill !== null && [...skill].every((char) => (char.codePointAt(0) ?? 128) <= 127);
	const oracleIsAscii = ciOracle !== null && [...ciOracle].every((char) => (char.codePointAt(0) ?? 128) <= 127);
	const skillAcceptsPrerelease =
		skill !== null &&
		skill.includes("version must be SemVer, optionally with a prerelease suffix") &&
		skill.includes("(-[0-9A-Za-z-]+(\\.[0-9A-Za-z-]+)*)?");
	ok(
		"S7e: one English-only skill owns all four authority modes and accepts SemVer prereleases",
		skill === null ||
			(/^name:\s*entwurf-release$/m.test(skill) &&
				skill.includes("# LAND") &&
				skill.includes("# PREPARE") &&
				skill.includes("# MAKE") &&
				skill.includes("# PUBLISH") &&
				skillAcceptsPrerelease &&
				skillIsAscii),
		`${skillRel}: missing name, four authority modes, prerelease contract, or English/ASCII-only surface`,
	);
	ok(
		"S7g: the executable ASCII CI oracle binds headSha and all four required jobs",
		ciOracle === null ||
			(ciOracle.includes("headSha") &&
				ciOracle.includes('"check"') &&
				ciOracle.includes('"install-surface"') &&
				ciOracle.includes('"artifact-consumer"') &&
				ciOracle.includes('"macos-install-surface"') &&
				ciOracleMode === "100755" &&
				oracleIsAscii),
		`${ciOracleRel}: missing executable mode, exact-SHA classification, required jobs, or ASCII-only content`,
	);
	const retired = retiredRels.filter((file) => readCandidate(file) !== null);
	ok(
		"S7f: the candidate index omits the retired pi-only release prompts (no second release SSOT)",
		retired.length === 0,
		retired.join("\n"),
	);
}

// ── S6: tracked first-party sources are TEXT ────────────────────────────────
// A single stray NUL byte makes a source file `data` to file(1) and BINARY to git:
// `git diff` stops showing content, and every reviewer and safety hook that reads the
// diff is reading nothing. That is not a cosmetic defect — it is a hole straight
// through the review surface, and it is silent because tsc, biome and the test run all
// keep passing (a NUL inside a JS string literal is perfectly valid code).
// This is not hypothetical: a `.join("\0")` typo shipped in a new gate here on
// 2026-07-22 and was caught by cross-review reading `file`, not by any gate.
{
	const tracked = execFileSync(
		"git",
		["ls-files", "--cached", "--", "*.ts", "*.js", "*.sh", "*.py", "*.json", "*.md"],
		{
			cwd: REPO,
			encoding: "utf8",
		},
	)
		.split("\n")
		.filter(Boolean)
		// `git ls-files --cached` still names an unstaged deletion. Release-surface
		// migrations deliberately delete tracked prompt files before the commit
		// workflow stages them; absence is not binary content and must not crash this
		// read-only gate before it can inspect the candidate files that remain.
		.filter((f) => existsSync(path.join(REPO, f)));
	const binary = tracked.filter((f) => readFileSync(path.join(REPO, f)).includes(0));
	ok(
		`S6: all ${tracked.length} present tracked first-party text sources are NUL-free (git shows them as diffable text)`,
		tracked.length >= 20 && binary.length === 0,
		binary.length ? binary.map((f) => `${f}: contains a NUL byte`).join("\n") : "git ls-files returned too few files",
	);
}

console.log(
	failed === 0
		? "\ncheck-install-surface: install surface is structurally fenced"
		: `\ncheck-install-surface: ${failed} FAILED`,
);
process.exit(failed === 0 ? 0 : 1);
