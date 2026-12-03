/**
 * check-resume-in-place-pty — the real-process proof of `entwurf resume` opening a pi-durable citizen IN
 * THE CALLING TERMINAL (#180): `scripts/resume.ts` → `resume-cli.ts` → `resume-in-place.ts`.
 *
 * WHY A HAND-BUILT GATE. The vitest lane beside the leaf proves its ORDER and its deferrals with fakes; it
 * cannot prove what only a kernel and a shell decide: that a foreground child inherits the terminal, what a
 * SIGKILLed parent leaves behind, that Ctrl-Z stops the whole job and `fg` resumes it, that the exit status
 * crosses bash. So every cell here runs the REAL command — `bash run.sh resume <id>` typed into a real
 * interactive bash on a PRIVATE PTY (python3's builtin `pty`; no node-pty) — against a sandbox HOME, store
 * and session directory with a real record and claim, the REAL per-gid lock and the REAL owner fence.
 * Nothing touches the operator's store or terminal.
 *
 * THE CHILD IS A CONTROLLED STUB, NOT THE SUBJECT. The sandbox PATH's `entwurf` execs this file in `--stub`
 * mode: a small process that adopts the reservation through the real fence (the same calls
 * `pi/pi-durable/bootstrap.mjs` makes), prints only `STUB:<event>` lines to the terminal, records its facts
 * beside, and follows barrier commands from a control file so each cell's order is fixed, not raced. The
 * real `entwurf pi-durable` child is a LIVE cell this gate does not run.
 *
 * WHAT IS ASSERTED (A) AND WHAT IS ONLY RECORDED (R), by cell:
 *   M7   A: no terminal on a stream (all three piped; stdout piped; stderr redirected) → `resume-no-tty`, exit 4,
 *           no lock file, claim bytes unchanged, no child.
 *   M5a  A: no `entwurf` on PATH → `runtime-unresolved`, exit 4; nothing written, no child.
 *   M5b  A: `entwurf` present but its exec fails → launch step failed, exit 5, the reservation WITHDRAWN as
 *           none-created (the donor row is back).
 *   M3   A: the child exits before adopting → exit mirrors its code; the receipt says `child-exited` and the
 *           withdrawal after the child ended; donor row back; a following resume adopts and exits 0. The
 *           terminal bytes between the typed command and bash's status line are the allowlist only.
 *   M4   A: a second resume inside the observation window → `target-locked`, exit 4, no second child; after the
 *           window (lock released, reservation standing, child alive) → `target-live`, exit 4; the first then
 *           adopts late, closes, exits 0.
 *   M1a  A: parent SIGKILLed before adoption under bash (bash $?=137), the orphan survives and adopts first →
 *           one holder (the orphan); a competing resume reclaims the dead parent's lock and is refused by the
 *           live holder (`target-live`); the orphan closes. R: the orphan's foreground state.
 *   M1b  A: parent SIGKILLed before adoption, a competing resume first → reclaims, its child adopts, one holder;
 *           the orphan's late adopt is refused. R: that refusal's name.
 *   M1c  R: the parent is the PTY's session leader and is SIGKILLed (the terminal itself goes away): what the
 *           orphan did, what the claim says. A: the next resume gets through on the fence's dead-holder reclaim.
 *   M6a  A: under bash the child has three terminals and is the foreground process group; Ctrl-Z stops the job
 *           (child in state T, bash's prompt back), `fg` resumes it into the foreground; a raw-mode child that
 *           exits 130 on Ctrl-C bytes is mirrored (fg's status 130); echo/icanon after equal before; the parent
 *           wrote nothing while the child lived. R: bash's own continuation of the typed list at Ctrl-Z.
 *   M6b  A: cooked Ctrl-C: SIGINT reaches the job, the parent survives (shielded) and ends 130 after the child
 *           died of SIGINT; bash's `$?` is 130; terminal bytes are the allowlist only.
 *   M8   A: the no-argument path a person actually uses: `run.sh resume` typed with no id draws the list, its
 *           Enter line for the pi-durable row under the cursor says "reopen here, in this terminal"; Enter
 *           starts the child in the same shell; while the child is held NO receipt has been printed; after it
 *           closes exactly one receipt follows and bash's status is 0.
 *
 * CHECKOUT, NOT INSTALLED; STUB, NOT SDK. Every cell runs this checkout's run.sh and TypeScript sources with
 * a stub child. It says nothing about the installed package's compiled entry, about a real `entwurf
 * pi-durable` child (the SDK's TUI, its raw mode, its own exit codes) or about a LIVE citizen: those are
 * separate claims with their own gates and LIVE cells, and this gate's green must not be read as theirs.
 *
 * Receipts (every cell's pty log, events and claim) go to a fresh temp dir named on stdout; invoked directly
 * with node, `--receipt <absolute dir outside the repo>` chooses it (run.sh's by-name dispatch passes no argv).
 * Exit 0 only when every asserted cell passed.
 */

import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { commitPiDurableBirth } from "../pi-extensions/lib/pi-durable-location.ts";
import { createPiDurableOwnerFence } from "../pi-extensions/lib/pi-durable-owner-fence.ts";

const THIS_FILE = fileURLToPath(import.meta.url);
const REPO_DIR = path.resolve(path.dirname(THIS_FILE), "..");
const RUN_SH = path.join(REPO_DIR, "run.sh");
const N = "1759622400000-0b5e2a4c-1f3d-4e8a-9c7b-2d6f8e1a3c5b";
const AT = "2026-11-02T00:00:00.000Z";
const GEN_A = "a".repeat(32);

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// Mode: --stub pi-durable --entwurf-adopt <ctx>  (THE CHILD; not the subject)
// ─────────────────────────────────────────────────────────────────────────────────────────────────

interface ProcStat {
	pgrp: number;
	tpgid: number;
	state: string;
	ppid: number;
}

function procStat(pid: number): ProcStat {
	const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
	const fields = stat
		.slice(stat.lastIndexOf(")") + 1)
		.trim()
		.split(/\s+/);
	// after the comm: state(0) ppid(1) pgrp(2) session(3) tty_nr(4) tpgid(5)
	return { state: fields[0] ?? "?", ppid: Number(fields[1]), pgrp: Number(fields[2]), tpgid: Number(fields[5]) };
}

function startKeyOf(pid: number): string {
	const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
	const fields = stat
		.slice(stat.lastIndexOf(")") + 1)
		.trim()
		.split(/\s+/);
	return `linux:${fields[19]}`;
}

const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function stubMain(argv: readonly string[]): Promise<never> {
	const cellDir = process.env.RIP_CELL_DIR;
	const n = process.env.RIP_STUB_N;
	const profile = process.env.PI_CODING_AGENT_DIR;
	if (!cellDir || !n || !profile)
		throw new Error("stub: RIP_CELL_DIR, RIP_STUB_N and PI_CODING_AGENT_DIR are required");
	let seq = 0;
	const say = (kind: string, extra: Record<string, unknown> = {}): void => {
		seq += 1;
		const body = { kind, pid: process.pid, at: Date.now(), ...extra };
		fs.writeFileSync(
			path.join(cellDir, `event.${String(seq).padStart(3, "0")}.${kind}.json`),
			`${JSON.stringify(body)}\n`,
		);
		// On the terminal too: the shell's own view of who owns it.
		if (process.stdout.isTTY) process.stdout.write(`STUB:${kind}\r\n`);
	};
	const controlPath = path.join(cellDir, "control");
	let consumed = 0;
	const nextCommand = async (): Promise<string> => {
		for (;;) {
			let lines: string[] = [];
			try {
				lines = fs
					.readFileSync(controlPath, "utf8")
					.split("\n")
					.filter((l) => l.length > 0);
			} catch {}
			if (lines.length > consumed) {
				const cmd = lines[consumed] as string;
				consumed += 1;
				return cmd;
			}
			await sleepMs(20);
		}
	};

	const me = procStat(process.pid);
	const env = process.env;
	say("started", {
		argv,
		ppid: process.ppid,
		cwd: process.cwd(),
		isatty: [process.stdin.isTTY === true, process.stdout.isTTY === true, process.stderr.isTTY === true],
		foreground: me.pgrp === me.tpgid,
		pgrp: me.pgrp,
		tpgid: me.tpgid,
		scrubbed: { PI_SESSION_ID: env.PI_SESSION_ID ?? null, PI_AGENT_ID: env.PI_AGENT_ID ?? null },
		adoptEnv: {
			PI_CODING_AGENT_DIR: env.PI_CODING_AGENT_DIR,
			ENTWURF_META_SESSIONS_DIR: env.ENTWURF_META_SESSIONS_DIR,
			ENTWURF_META_MAILBOX_DIR: env.ENTWURF_META_MAILBOX_DIR,
			ENTWURF_META_SENDERS_DIR: env.ENTWURF_META_SENDERS_DIR,
			ENTWURF_META_RECEIVERS_DIR: env.ENTWURF_META_RECEIVERS_DIR,
		},
	});
	if (argv[0] !== "pi-durable" || argv[1] !== "--entwurf-adopt" || typeof argv[2] !== "string" || argv.length !== 3) {
		say("bad-argv");
		process.exit(65);
	}
	const ctx = JSON.parse(argv[2]) as { v: number; gardenId: string; metaRoot: string; sourceGeneration: string };
	const plan = process.env.RIP_STUB_PLAN ?? "adopt";
	if (plan.startsWith("exit-before-adopt:")) {
		say("exit-before-adopt");
		process.exit(Number(plan.split(":")[1]));
	}
	if (plan === "hold") {
		say("holding");
		for (;;) {
			const cmd = await nextCommand();
			if (cmd === "go") break;
			if (cmd.startsWith("exit:")) process.exit(Number(cmd.split(":")[1]));
		}
	}
	// The directory the real bootstrap selects: profile/experimental/durable-sessions/<sha256(cwd)[0:24]>/<N>.
	const cwdHash = createHash("sha256").update(process.cwd()).digest("hex").slice(0, 24);
	const S = path.join(profile, "experimental", "durable-sessions", cwdHash, n);
	const fence = createPiDurableOwnerFence({
		adoption: { gardenId: ctx.gardenId, metaRoot: ctx.metaRoot, sourceGeneration: ctx.sourceGeneration },
	});
	let ticket: Awaited<ReturnType<typeof fence.admit>>;
	try {
		ticket = await fence.admit({ directory: S, selectedN: n, created: false, profile });
	} catch (error) {
		say("adopt-refused", {
			reason: (error as { reason?: string }).reason ?? null,
			message: error instanceof Error ? error.message : String(error),
		});
		process.exit(64);
	}
	say("adopted", { sourceGeneration: ctx.sourceGeneration });
	await ticket.leased();
	ticket.storageOpenAttempted = true;
	await ticket.storageOpened();
	say("ready");
	let raw = false;
	const restore = (): void => {
		if (raw && process.stdin.isTTY) {
			(process.stdin as NodeJS.ReadStream).setRawMode(false);
			raw = false;
		}
	};
	if (process.stdin.isTTY) {
		process.stdin.on("data", (chunk: Buffer) => {
			if (raw && chunk.includes(0x03)) {
				restore();
				say("raw-ctrl-c");
				process.exit(130);
			}
		});
	}
	for (;;) {
		const cmd = await nextCommand();
		if (cmd === "raw" && process.stdin.isTTY) {
			(process.stdin as NodeJS.ReadStream).setRawMode(true);
			process.stdin.resume();
			raw = true;
			say("raw-on");
		} else if (cmd === "cooked") {
			restore();
			say("cooked");
		} else if (cmd === "report") {
			const now = procStat(process.pid);
			say("report", { foreground: now.pgrp === now.tpgid, pgrp: now.pgrp, tpgid: now.tpgid, state: now.state });
		} else if (cmd === "close") {
			restore();
			await ticket.closed({ storage: "closed", lease: "released" });
			say("closed");
			process.exit(0);
		} else if (cmd.startsWith("exit:")) {
			restore();
			say("exit", { code: Number(cmd.split(":")[1]) });
			process.exit(Number(cmd.split(":")[1]));
		}
	}
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// Mode: the gate
// ─────────────────────────────────────────────────────────────────────────────────────────────────

const PTY_RUNNER = `
import os, pty, sys, select, fcntl, termios, struct
log = open(sys.argv[1], 'ab', buffering=0)
fifo_path = sys.argv[2]
cmd = sys.argv[4:]
pid, fd = pty.fork()
if pid == 0:
    os.execvp(cmd[0], cmd)
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 40, 160, 0, 0))
log.write(("PID %d\\n" % pid).encode())
fifo = os.open(fifo_path, os.O_RDWR | os.O_NONBLOCK)
status = None
quit_seen = False
buf = b''
while not quit_seen:
    r, _, _ = select.select([fd, fifo], [], [], 0.05)
    if fd in r:
        try:
            data = os.read(fd, 65536)
        except OSError:
            data = b''
        if data:
            log.write(data)
    if fifo in r:
        data = os.read(fifo, 65536)
        if data:
            buf += data
            if b'<<RIPQUIT>>' in buf:
                quit_seen = True
                buf = buf.replace(b'<<RIPQUIT>>', b'')
            if buf:
                os.write(fd, buf)
                buf = b''
    if status is None:
        wpid, st = os.waitpid(pid, os.WNOHANG)
        if wpid == pid:
            status = st
            log.write(("\\nEXIT %d\\n" % os.waitstatus_to_exitcode(st)).encode())
os.close(fd)
sys.exit(0)
`;

class Pty {
	readonly log: string;
	readonly dir: string;
	private readonly fifo: string;
	private readonly proc: ReturnType<typeof spawn>;
	constructor(dir: string, name: string, argv: readonly string[], env: NodeJS.ProcessEnv, cwd: string) {
		this.dir = dir;
		this.log = path.join(dir, `${name}.pty.log`);
		this.fifo = path.join(dir, `${name}.fifo`);
		spawnSync("mkfifo", [this.fifo]);
		const runner = path.join(dir, "ptyrun.py");
		if (!fs.existsSync(runner)) fs.writeFileSync(runner, PTY_RUNNER);
		this.proc = spawn("python3", ["-I", runner, this.log, this.fifo, "--", ...argv], {
			cwd,
			env,
			stdio: [
				"ignore",
				fs.openSync(path.join(dir, `${name}.runner.out`), "w"),
				fs.openSync(path.join(dir, `${name}.runner.err`), "w"),
			],
		});
	}
	text(): string {
		try {
			return fs.readFileSync(this.log, "utf8");
		} catch {
			return "";
		}
	}
	send(bytes: string): void {
		fs.writeFileSync(this.fifo, bytes);
	}
	async waitFor(re: RegExp, timeoutMs = 20_000): Promise<RegExpMatchArray> {
		const started = Date.now();
		for (;;) {
			const m = this.text().match(re);
			if (m) return m;
			if (Date.now() - started > timeoutMs) {
				throw new Error(`pty: timed out waiting for ${re} in ${this.log}\n---\n${this.text()}`);
			}
			await sleepMs(25);
		}
	}
	async pid(): Promise<number> {
		const m = await this.waitFor(/^PID (\d+)$/m);
		return Number(m[1]);
	}
	async exitCode(timeoutMs = 20_000): Promise<number> {
		const m = await this.waitFor(/^EXIT (-?\d+)$/m, timeoutMs);
		return Number(m[1]);
	}
	async quit(): Promise<void> {
		this.send("<<RIPQUIT>>");
		await new Promise<void>((resolve) => {
			this.proc.once("exit", () => resolve());
			setTimeout(() => {
				this.proc.kill("SIGKILL");
				resolve();
			}, 5000);
		});
	}
}

interface Cell {
	readonly dir: string;
	readonly home: string;
	readonly metaRoot: string;
	readonly roots: { sessionsDir: string; mailboxDir: string; sendersDir: string; receiversDir: string };
	readonly cwd: string;
	readonly profile: string;
	readonly S: string;
	readonly R: string;
	readonly gid: string;
	readonly donor: { pid: number; startKey: string; hostname: string };
	readonly bin: string;
}

async function liveChild(): Promise<{
	owner: { pid: number; startKey: string; hostname: string };
	end: () => Promise<void>;
}> {
	const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
	const pid = child.pid;
	if (pid === undefined) throw new Error("the fixture child did not start");
	const exited = new Promise((resolve) => child.once("exit", resolve));
	await sleepMs(50);
	const owner = { pid, startKey: startKeyOf(pid), hostname: os.hostname() };
	return {
		owner,
		end: async () => {
			child.kill("SIGKILL");
			await exited;
		},
	};
}

/**
 * A project directory OUTSIDE the OS temp dir, for the one cell that must be LISTED: the picker counts a
 * record whose cwd is under `os.tmpdir()` as a test room and does not list it (#173). Removed at the end.
 */
function listableProjectRoot(): string {
	for (const base of ["/var/tmp", "/dev/shm"]) {
		try {
			fs.accessSync(base, fs.constants.W_OK);
			const root = fs.mkdtempSync(path.join(base, "rip-pty-listed-"));
			if (!fs.realpathSync(root).startsWith(fs.realpathSync(os.tmpdir()))) return root;
			fs.rmSync(root, { recursive: true, force: true });
		} catch {}
	}
	throw new Error("no writable directory outside os.tmpdir() for the listed cell (/var/tmp, /dev/shm)");
}

async function makeCell(
	receipts: string,
	name: string,
	stubKind: "node" | "badexec" | "none" = "node",
	projectRoot?: string,
): Promise<Cell> {
	const dir = path.join(receipts, name);
	fs.mkdirSync(dir, { recursive: true });
	const home = path.join(dir, "home");
	fs.mkdirSync(path.join(home, ".pi"), { recursive: true });
	const metaRoot = path.join(dir, "meta");
	const roots = {
		sessionsDir: path.join(metaRoot, "meta-sessions"),
		mailboxDir: path.join(metaRoot, "meta-mailbox"),
		sendersDir: path.join(metaRoot, "meta-senders"),
		receiversDir: path.join(metaRoot, "meta-receivers"),
	};
	const cwd = path.join(fs.realpathSync(projectRoot ?? dir), "project");
	fs.mkdirSync(cwd);
	const profile = path.join(dir, "agent");
	const cwdHash = createHash("sha256").update(cwd).digest("hex").slice(0, 24);
	const S = path.join(profile, "experimental", "durable-sessions", cwdHash, N);
	fs.mkdirSync(S, { recursive: true });
	// A real record and C4 location, owned by a child that is then killed: the donor is proven dead.
	const child = await liveChild();
	let gid: string;
	try {
		const birth = commitPiDurableBirth({
			nativeSessionId: N,
			cwd,
			sessionDirectory: S,
			ownerPid: child.owner.pid,
			sessionsDir: roots.sessionsDir,
			receiversDir: roots.receiversDir,
		});
		gid = birth.record.gardenId;
	} finally {
		await child.end();
	}
	const R = fs.realpathSync(S);
	const donor = child.owner;
	// The donor's closed, released claim: the dormant row a reserve accepts.
	fs.writeFileSync(
		path.join(R, "entwurf-owner.json"),
		`${JSON.stringify({
			schemaVersion: 2,
			resource: R,
			selected: { n: N, directory: S, profile },
			state: "closed",
			owner: donor,
			generation: GEN_A,
			firstParticipation: { at: AT, generation: GEN_A, from: "fresh" },
			lease: "released",
			end: { at: AT, storage: "closed", lease: "released" },
			writtenAt: AT,
		})}\n`,
	);
	const bin = path.join(dir, "bin");
	fs.mkdirSync(bin);
	if (stubKind === "node") {
		fs.writeFileSync(
			path.join(bin, "entwurf"),
			`#!/bin/sh\nexec ${JSON.stringify(process.execPath)} --experimental-strip-types ${JSON.stringify(THIS_FILE)} --stub "$@"\n`,
			{ mode: 0o755 },
		);
	} else if (stubKind === "badexec") {
		fs.writeFileSync(path.join(bin, "entwurf"), "#!/nonexistent/interpreter\n", { mode: 0o755 });
	}
	return { dir, home, metaRoot, roots, cwd, profile, S, R, gid, donor, bin };
}

/** The environment one run of the command gets; `run` names its events directory under the cell. */
function runEnv(cell: Cell, run: string, plan: string, extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
	const runDir = path.join(cell.dir, run);
	fs.mkdirSync(runDir, { recursive: true });
	return {
		HOME: cell.home,
		XDG_CONFIG_HOME: path.join(cell.home, ".config"),
		XDG_DATA_HOME: path.join(cell.home, ".local", "share"),
		XDG_STATE_HOME: path.join(cell.home, ".local", "state"),
		XDG_CACHE_HOME: path.join(cell.home, ".cache"),
		PATH: [cell.bin, path.dirname(process.execPath), "/run/current-system/sw/bin", "/usr/bin", "/bin"].join(":"),
		TERM: "xterm-256color",
		LANG: process.env.LANG ?? "C.UTF-8",
		PS1: "RIP$ ",
		HISTFILE: "/dev/null",
		ENTWURF_META_SESSIONS_DIR: cell.roots.sessionsDir,
		ENTWURF_META_MAILBOX_DIR: cell.roots.mailboxDir,
		ENTWURF_META_SENDERS_DIR: cell.roots.sendersDir,
		ENTWURF_META_RECEIVERS_DIR: cell.roots.receiversDir,
		// Two names every rail scrubs: present here so the child's record of them proves the scrub.
		PI_SESSION_ID: "must-be-scrubbed",
		PI_AGENT_ID: "must-be-scrubbed",
		RIP_CELL_DIR: runDir,
		RIP_STUB_N: N,
		RIP_STUB_PLAN: plan,
		...extra,
	};
}

/** The command a person types: the checkout's run.sh, the real dispatcher, the real entry. */
const typedCommand = (gid: string, suffix = ""): string =>
	`bash ${JSON.stringify(RUN_SH)} resume ${gid}${suffix}; echo RIP_EXIT=$?`;

/** An interactive bash on a private PTY, the command typed into it. */
async function underBash(cell: Cell, env: NodeJS.ProcessEnv, suffix = "", name?: string): Promise<Pty> {
	const bash = new Pty(
		cell.dir,
		name ?? `bash-${path.basename(env.RIP_CELL_DIR as string)}`,
		["bash", "--norc", "--noprofile", "-i"],
		env,
		cell.cwd,
	);
	await bash.waitFor(/RIP\$ /);
	bash.send(`${typedCommand(cell.gid, suffix)}\n`);
	return bash;
}

function readClaim(cell: Cell): any {
	return JSON.parse(fs.readFileSync(path.join(cell.R, "entwurf-owner.json"), "utf8"));
}
function claimBytes(cell: Cell): Buffer {
	return fs.readFileSync(path.join(cell.R, "entwurf-owner.json"));
}
function lockFiles(cell: Cell): string[] {
	try {
		return fs.readdirSync(path.join(cell.home, ".pi", "entwurf-v2-locks"));
	} catch {
		return [];
	}
}
function events(env: NodeJS.ProcessEnv): any[] {
	const dir = env.RIP_CELL_DIR as string;
	return fs
		.readdirSync(dir)
		.filter((f) => f.startsWith("event."))
		.sort()
		.map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
}
async function waitEvent(env: NodeJS.ProcessEnv, kind: string, timeoutMs = 20_000): Promise<any> {
	const started = Date.now();
	for (;;) {
		const found = events(env).find((e) => e.kind === kind);
		if (found) return found;
		if (Date.now() - started > timeoutMs) {
			throw new Error(`no ${kind} event in ${env.RIP_CELL_DIR} within ${timeoutMs}ms`);
		}
		await sleepMs(25);
	}
}
function control(env: NodeJS.ProcessEnv, cmd: string): void {
	fs.appendFileSync(path.join(env.RIP_CELL_DIR as string, "control"), `${cmd}\n`);
}
function alive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}
function procStateOr(pid: number, fallback: string): string {
	try {
		return procStat(pid).state;
	} catch {
		return fallback;
	}
}
async function waitGone(pid: number, timeoutMs = 5000): Promise<boolean> {
	const started = Date.now();
	while (alive(pid) && procStateOr(pid, "X") !== "Z") {
		if (Date.now() - started > timeoutMs) return false;
		await sleepMs(20);
	}
	return true;
}

/** ANSI and CR stripped; a `^C`/`^Z` echo becomes its own line, since the terminal prints it without a newline. */
const ANSI_SEQUENCE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[a-zA-Z]`, "g");
const plainText = (log: string): string =>
	log
		.replace(ANSI_SEQUENCE, "")
		.replace(/\r/g, "")
		.replace(/\^([CZ])(?=[^\n])/g, "^$1\n");

/** The terminal's lines between the typed command's echo and bash's first `RIP_EXIT=` line. */
function sessionLines(log: string): string[] {
	const plain = plainText(log);
	const marker = "echo RIP_EXIT=$?\n";
	const start = plain.indexOf(marker);
	const end = start < 0 ? -1 : plain.indexOf("RIP_EXIT=", start + marker.length);
	if (start < 0 || end < 0) return ["<<no session window>>"];
	return plain
		.slice(start + marker.length, end)
		.split("\n")
		.filter((l) => l.length > 0);
}
/** Every line of the session window is one the child printed, a shell job-control line, or the one receipt. */
const ALLOW = [
	/^STUB:[a-z-]+$/,
	/^\^[CZ]$/,
	/^\^Z?\s*$/,
	/^\[\d+\]\+\s+(Stopped|Killed|Interrupt)/,
	/^fg$/,
	/^entwurf resume: \S+ opened here in /,
];
function allowlisted(lines: string[], extra: RegExp[] = []): string[] {
	return lines.filter((l) => ![...ALLOW, ...extra].some((re) => re.test(l)));
}
/** The one receipt the command prints after the child ended, wherever bash's status lines fall around it. */
const receiptOf = (log: string): string | null =>
	plainText(log)
		.split("\n")
		.filter((l) => l.startsWith("entwurf resume: ") && l.includes(" opened here in "))
		.at(-1) ?? null;
const promptsAfterExit = (log: string): number => {
	const plain = plainText(log);
	const at = plain.indexOf("RIP_EXIT=");
	return (plain.slice(at).match(/RIP\$ /g) ?? []).length;
};

let passed = 0;
let failed = 0;
const notes: string[] = [];
function ok(label: string, cond: boolean, detail = ""): void {
	if (cond) {
		passed += 1;
		console.log(`  ok    ${label}`);
	} else {
		failed += 1;
		console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
	}
}
function note(label: string): void {
	notes.push(label);
	console.log(`  note  ${label}`);
}

async function gateMain(argv: readonly string[]): Promise<void> {
	let receipts: string;
	const at = argv.indexOf("--receipt");
	if (at >= 0) {
		receipts = argv[at + 1] as string;
		if (!path.isAbsolute(receipts) || path.resolve(receipts).startsWith(REPO_DIR)) {
			throw new Error("--receipt must be an absolute directory outside the repository");
		}
		fs.mkdirSync(receipts, { recursive: true });
	} else {
		receipts = fs.mkdtempSync(path.join(os.tmpdir(), "rip-pty-"));
	}
	console.log(`check-resume-in-place-pty: receipts at ${receipts}`);
	if (spawnSync("python3", ["-c", "import pty"]).status !== 0)
		throw new Error("python3 with the pty module is required");

	// ── M7 ─────────────────────────────────────────────────────────────────────────────────────
	{
		const cell = await makeCell(receipts, "M7");
		const before = claimBytes(cell);
		const env = runEnv(cell, "piped", "adopt");
		const piped = spawnSync("bash", [RUN_SH, "resume", cell.gid], { env, cwd: cell.cwd, encoding: "utf8" });
		ok(
			"M7 all three streams piped: refused resume-no-tty, exit 4, on stderr",
			piped.status === 4 && piped.stdout === "" && /entwurf resume refused: resume-no-tty — /.test(piped.stderr),
			`${piped.status} ${piped.stderr}`,
		);
		const env2 = runEnv(cell, "stdout-piped", "adopt");
		const bash2 = await underBash(cell, env2, " | cat");
		await bash2.waitFor(/RIP_EXIT=\d+/);
		const env3 = runEnv(cell, "stderr-redirected", "adopt");
		const bash3 = await underBash(cell, env3, " 2>/dev/null");
		const m3 = await bash3.waitFor(/RIP_EXIT=(\d+)/);
		ok(
			"M7 stdout piped under bash: refused resume-no-tty on the terminal's stderr; stderr redirected: exit 4 and silence",
			/entwurf resume refused: resume-no-tty — stdout is not a terminal/.test(bash2.text()) &&
				m3[1] === "4" &&
				!/refused/.test(bash3.text()),
			`${bash2.text()}\n${bash3.text()}`,
		);
		ok(
			"M7 nothing locked, claim bytes unchanged, no child",
			lockFiles(cell).length === 0 &&
				claimBytes(cell).equals(before) &&
				[env, env2, env3].every((e) => events(e).length === 0),
		);
		for (const b of [bash2, bash3]) {
			b.send("exit\n");
			await b.exitCode();
			await b.quit();
		}
	}

	// ── M5a ────────────────────────────────────────────────────────────────────────────────────
	{
		const cell = await makeCell(receipts, "M5a", "none");
		const env = runEnv(cell, "p1", "adopt");
		const before = claimBytes(cell);
		const bash = await underBash(cell, env);
		const m = await bash.waitFor(/RIP_EXIT=(\d+)/);
		ok(
			"M5a no entwurf on PATH: refused runtime-unresolved, exit 4, after the record was read and the lock released",
			m[1] === "4" &&
				/entwurf resume refused: runtime-unresolved — /.test(bash.text()) &&
				/lock was taken;[\s\S]*the lock was released/.test(bash.text()),
			bash.text(),
		);
		ok(
			"M5a nothing written: claim bytes unchanged, no lock file, no child",
			claimBytes(cell).equals(before) && lockFiles(cell).length === 0 && events(env).length === 0,
		);
		bash.send("exit\n");
		await bash.exitCode();
		await bash.quit();
	}

	// ── M5b ────────────────────────────────────────────────────────────────────────────────────
	{
		const cell = await makeCell(receipts, "M5b", "badexec");
		const env = runEnv(cell, "p1", "adopt");
		const bash = await underBash(cell, env);
		const m = await bash.waitFor(/RIP_EXIT=(\d+)/);
		const claim = readClaim(cell);
		ok(
			"M5b exec failure: failed at the launch step, exit 5, reservation withdrawn as none-created",
			m[1] === "5" &&
				/entwurf resume failed at the launch step: .*did not start.*\[reservation: withdrawn-none-created\]/.test(
					bash.text(),
				),
			bash.text(),
		);
		ok(
			"M5b the donor row is back (closed, donor owner, no reservation); lock released",
			claim.state === "closed" &&
				claim.owner.pid === cell.donor.pid &&
				!("reservation" in claim) &&
				claim.generation !== GEN_A &&
				lockFiles(cell).length === 0,
		);
		bash.send("exit\n");
		await bash.exitCode();
		await bash.quit();
	}

	// ── M3 ─────────────────────────────────────────────────────────────────────────────────────
	{
		const cell = await makeCell(receipts, "M3");
		const env = runEnv(cell, "p1", "exit-before-adopt:3");
		const started = Date.now();
		const bash = await underBash(cell, env);
		const m = await bash.waitFor(/RIP_EXIT=(\d+)/);
		const elapsed = Date.now() - started;
		const claim = readClaim(cell);
		const receipt = receiptOf(bash.text()) ?? "";
		ok(
			"M3 child exited before adopting: bash's status is the child's 3; the receipt says child-exited and the withdrawal after the child ended",
			m[1] === "3" && /adoption child-exited;/.test(receipt) && /withdrawn after the child ended/.test(receipt),
			`${m[0]} ${receipt}`,
		);
		ok("M3 the wait ended with the child, not the 30s window", elapsed < 15_000, `${elapsed}ms`);
		ok(
			"M3 donor row back, lock released",
			claim.state === "closed" && claim.owner.pid === cell.donor.pid && lockFiles(cell).length === 0,
		);
		ok(
			"M3 terminal bytes are the allowlist only (the child's lines and the one receipt), one prompt after",
			allowlisted(sessionLines(bash.text())).length === 0 && promptsAfterExit(bash.text()) === 1,
			JSON.stringify(sessionLines(bash.text())),
		);
		bash.send("exit\n");
		await bash.exitCode();
		await bash.quit();
		// A following resume: adopt (seen by the observation), close, exit 0.
		const env2 = runEnv(cell, "p2", "adopt");
		const bash2 = await underBash(cell, env2);
		const ready = await waitEvent(env2, "ready");
		await sleepMs(700);
		control(env2, "close");
		const m2 = await bash2.waitFor(/RIP_EXIT=(\d+)/);
		const receipt2 = receiptOf(bash2.text()) ?? "";
		ok(
			"M3 the next resume adopts, closes, exits 0; receipt: adoption adopted, the child's own end",
			m2[1] === "0" && /adoption adopted;/.test(receipt2) && /the child adopted/.test(receipt2),
			`${m2[0]} ${receipt2}`,
		);
		ok(
			"M3 the final claim is closed under the child's own pid; lock released",
			readClaim(cell).state === "closed" && readClaim(cell).owner.pid === ready.pid && lockFiles(cell).length === 0,
		);
		ok(
			"M3 (normal run) terminal bytes are the allowlist only",
			allowlisted(sessionLines(bash2.text())).length === 0,
			JSON.stringify(sessionLines(bash2.text())),
		);
		bash2.send("exit\n");
		await bash2.exitCode();
		await bash2.quit();
	}

	// ── M4 ─────────────────────────────────────────────────────────────────────────────────────
	{
		const cell = await makeCell(receipts, "M4");
		const env1 = runEnv(cell, "p1", "hold");
		const bash1 = await underBash(cell, env1);
		const started = await waitEvent(env1, "started");
		await waitEvent(env1, "holding");
		ok(
			"M4 child argv is the rail's own: pi-durable --entwurf-adopt {v,gardenId,metaRoot,sourceGeneration}",
			started.argv[0] === "pi-durable" &&
				started.argv[1] === "--entwurf-adopt" &&
				Object.keys(JSON.parse(started.argv[2])).sort().join(",") === "gardenId,metaRoot,sourceGeneration,v",
		);
		ok(
			"M4 child cwd is the record's cwd; the two scrubbed names are absent; the five adopt names are set",
			started.cwd === cell.cwd &&
				started.scrubbed.PI_SESSION_ID === null &&
				started.scrubbed.PI_AGENT_ID === null &&
				started.adoptEnv.PI_CODING_AGENT_DIR === cell.profile &&
				started.adoptEnv.ENTWURF_META_SESSIONS_DIR === cell.roots.sessionsDir,
		);
		ok(
			"M4 child inherited all three terminals and is the foreground process group",
			started.isatty.every(Boolean) && started.foreground === true,
			JSON.stringify(started),
		);
		ok("M4 while the child holds, the claim is reserved under the parent", readClaim(cell).state === "reserved");
		// M4a: inside the observation window the parent still holds the v2 lock → the second resume meets the LOCK.
		const env2 = runEnv(cell, "p2", "adopt");
		const bash2 = await underBash(cell, env2, "", "bash-p2");
		const m2 = await bash2.waitFor(/RIP_EXIT=(\d+)/);
		ok(
			"M4a a second resume inside the observation window is refused target-locked, exit 4, no second child",
			m2[1] === "4" && /entwurf resume refused: target-locked — /.test(bash2.text()) && events(env2).length === 0,
			bash2.text(),
		);
		bash2.send("exit\n");
		await bash2.exitCode();
		await bash2.quit();
		ok("M4a the first's lock file is the only one", lockFiles(cell).length === 1, JSON.stringify(lockFiles(cell)));
		// M4b: the bounded observation ends unadopted, the lock is released, the reservation stands → `target-live`.
		const t0 = Date.now();
		while (lockFiles(cell).length === 1 && Date.now() - t0 < 40_000) await sleepMs(250);
		ok(
			"M4b the parent released its lock after the bounded observation (still reserved, child alive)",
			lockFiles(cell).length === 0 && readClaim(cell).state === "reserved" && alive(started.pid),
		);
		const env3 = runEnv(cell, "p3", "adopt");
		const bash3 = await underBash(cell, env3, "", "bash-p3");
		const m3 = await bash3.waitFor(/RIP_EXIT=(\d+)/);
		ok(
			"M4b a second resume after the window is refused target-live (reservation under a live holder), exit 4, no second child",
			m3[1] === "4" && /entwurf resume refused: target-live — /.test(bash3.text()) && events(env3).length === 0,
			bash3.text(),
		);
		bash3.send("exit\n");
		await bash3.exitCode();
		await bash3.quit();
		control(env1, "go");
		await waitEvent(env1, "ready");
		control(env1, "close");
		const m1 = await bash1.waitFor(/RIP_EXIT=(\d+)/);
		const receipt1 = receiptOf(bash1.text()) ?? "";
		ok(
			"M4 the first adopts late, closes, exits 0; receipt: observation not-yet-adopted, then the child adopted",
			m1[1] === "0" && /adoption not-yet-adopted;/.test(receipt1) && /the child adopted/.test(receipt1),
			`${m1[0]} ${receipt1}`,
		);
		ok(
			"M4 no lock left; terminal bytes the allowlist only",
			lockFiles(cell).length === 0 && allowlisted(sessionLines(bash1.text())).length === 0,
			JSON.stringify(sessionLines(bash1.text())),
		);
		bash1.send("exit\n");
		await bash1.exitCode();
		await bash1.quit();
	}

	// ── M1a (under bash: the parent is a job, not the session leader) ──────────────────────────
	{
		const cell = await makeCell(receipts, "M1a");
		const env1 = runEnv(cell, "p1", "hold");
		const bash1 = await underBash(cell, env1);
		const holding = await waitEvent(env1, "started");
		await waitEvent(env1, "holding");
		const reservedGen = readClaim(cell).generation as string;
		process.kill(holding.ppid, "SIGKILL");
		const m1 = await bash1.waitFor(/RIP_EXIT=(\d+)/);
		ok(
			"M1a the parent was SIGKILLed before adoption (bash $?=137); the orphan is alive",
			m1[1] === "137" && alive(holding.pid),
			`${m1[0]} alive=${alive(holding.pid)}`,
		);
		ok("M1a the parent's v2 lock file remains (held by a dead pid)", lockFiles(cell).length === 1);
		control(env1, "go");
		const adopted = await waitEvent(env1, "adopted");
		await waitEvent(env1, "ready");
		const claim = readClaim(cell);
		ok(
			"M1a the orphan adopted the dead parent's reservation: one holder, the orphan",
			claim.owner.pid === holding.pid &&
				claim.adoptedFrom?.generation === reservedGen &&
				adopted.sourceGeneration === reservedGen,
			JSON.stringify(claim),
		);
		const env2 = runEnv(cell, "p2", "adopt");
		const bash2 = await underBash(cell, env2, "", "bash-p2");
		const m2 = await bash2.waitFor(/RIP_EXIT=(\d+)/);
		ok(
			"M1a/M2a a competing resume reclaimed the dead parent's lock and was refused by the live holder (target-live), no child",
			m2[1] === "4" && /entwurf resume refused: target-live — /.test(bash2.text()) && events(env2).length === 0,
			bash2.text(),
		);
		ok("M1a the reclaimed lock was released", lockFiles(cell).length === 0, JSON.stringify(lockFiles(cell)));
		bash2.send("exit\n");
		await bash2.exitCode();
		await bash2.quit();
		control(env1, "report");
		const report = await waitEvent(env1, "report");
		note(
			`M1a orphan after parent death under bash: state=${report.state} foreground=${report.foreground} (pgrp ${report.pgrp}, tpgid ${report.tpgid}); bash prompt back=${promptsAfterExit(bash1.text()) >= 1}`,
		);
		control(env1, "close");
		await waitEvent(env1, "closed");
		await waitGone(holding.pid);
		ok(
			"M1a the orphan closed its claim",
			readClaim(cell).state === "closed" && readClaim(cell).owner.pid === holding.pid,
		);
		bash1.send("exit\n");
		await bash1.exitCode();
		await bash1.quit();
	}

	// ── M1b (under bash) ───────────────────────────────────────────────────────────────────────
	{
		const cell = await makeCell(receipts, "M1b");
		const env1 = runEnv(cell, "p1", "hold");
		const bash1 = await underBash(cell, env1);
		const holding = await waitEvent(env1, "started");
		await waitEvent(env1, "holding");
		process.kill(holding.ppid, "SIGKILL");
		await bash1.waitFor(/RIP_EXIT=137/);
		const env2 = runEnv(cell, "p2", "adopt");
		const bash2 = await underBash(cell, env2, "", "bash-p2");
		const ready2 = await waitEvent(env2, "ready");
		const claimB = readClaim(cell);
		ok(
			"M1b a competing resume reclaimed the dead parent's reservation and its child adopted: one holder, B's child",
			claimB.owner.pid === ready2.pid && claimB.state === "storage-open",
			JSON.stringify(claimB),
		);
		control(env1, "go");
		const refused = await waitEvent(env1, "adopt-refused");
		note(`M1b the orphan's late adopt was refused: ${refused.reason} — ${refused.message}`);
		ok("M1b the orphan did not become a holder", readClaim(cell).owner.pid === ready2.pid);
		await waitGone(holding.pid);
		bash1.send("exit\n");
		await bash1.exitCode();
		await bash1.quit();
		await sleepMs(700);
		control(env2, "close");
		const m2 = await bash2.waitFor(/RIP_EXIT=(\d+)/);
		ok(
			"M1b B's resume: adopted, kept, exit 0",
			m2[1] === "0" && /adoption adopted;/.test(receiptOf(bash2.text()) ?? ""),
			bash2.text(),
		);
		ok("M1b B's lock released", lockFiles(cell).length === 0);
		bash2.send("exit\n");
		await bash2.exitCode();
		await bash2.quit();
	}

	// ── M1c (the command IS the PTY's session leader: the terminal itself goes away) ───────────
	{
		const cell = await makeCell(receipts, "M1c");
		const env1 = runEnv(cell, "p1", "hold");
		const pty1 = new Pty(cell.dir, "p1", ["bash", RUN_SH, "resume", cell.gid], env1, cell.cwd);
		const leader = await pty1.pid();
		const holding = await waitEvent(env1, "started");
		await waitEvent(env1, "holding");
		process.kill(leader, "SIGKILL");
		await pty1.exitCode();
		const gone = await waitGone(holding.pid, 3000);
		note(
			`M1c the session leader was SIGKILLed: the orphan child ${gone ? "was hung up (SIGHUP) and is gone" : "survived"}; parent node alive=${alive(holding.ppid)}; claim state=${readClaim(cell).state} owner.pid=${readClaim(cell).owner.pid}`,
		);
		await pty1.quit();
		const env2 = runEnv(cell, "p2", "adopt");
		const bash2 = await underBash(cell, env2, "", "bash-p2");
		await waitEvent(env2, "ready");
		await sleepMs(700);
		control(env2, "close");
		const m2 = await bash2.waitFor(/RIP_EXIT=(\d+)/);
		ok(
			"M1c after the terminal and parent are gone, the next resume reclaims the dead holder's reservation and succeeds",
			m2[1] === "0" && /adoption adopted;/.test(receiptOf(bash2.text()) ?? ""),
			bash2.text(),
		);
		bash2.send("exit\n");
		await bash2.exitCode();
		await bash2.quit();
	}

	// ── M6a (job control, raw restore) ─────────────────────────────────────────────────────────
	{
		const cell = await makeCell(receipts, "M6a");
		const env = runEnv(cell, "p1", "adopt");
		const bash = new Pty(cell.dir, "bash-p1", ["bash", "--norc", "--noprofile", "-i"], env, cell.cwd);
		await bash.waitFor(/RIP\$ /);
		bash.send("stty -a | tr ';' '\\n' | grep -E '^ ?-?(echo|icanon)$' | tr '\\n' ' '; echo STTY_BEFORE_END\n");
		const sttyBefore = (await bash.waitFor(/\n(.*)STTY_BEFORE_END/))[1] as string;
		bash.send(`${typedCommand(cell.gid)}\n`);
		const started = await waitEvent(env, "started");
		await waitEvent(env, "ready");
		ok(
			"M6a under bash the child has three terminals and is the foreground process group",
			started.isatty.every(Boolean) && started.foreground === true,
			JSON.stringify(started),
		);
		bash.send("\x1a");
		await bash.waitFor(/Stopped|RIP\$ /);
		await sleepMs(200);
		const stopped = procStateOr(started.pid, "gone");
		ok(
			"M6a Ctrl-Z stopped the child (state T) and bash took the terminal back",
			stopped === "T" && /RIP\$ /.test(bash.text().split("STUB:ready")[1] ?? ""),
			`state=${stopped}`,
		);
		const atStop = bash.text().match(/RIP_EXIT=(\d+)/);
		note(
			`M6a at Ctrl-Z bash continued the typed list: RIP_EXIT=${atStop?.[1]} (128+SIGTSTP) was echoed while the job was stopped`,
		);
		bash.send("fg\n");
		await sleepMs(300);
		control(env, "report");
		const report = await waitEvent(env, "report");
		ok(
			"M6a `fg` resumed the child into the foreground",
			report.state !== "T" && report.foreground === true,
			JSON.stringify(report),
		);
		control(env, "raw");
		await waitEvent(env, "raw-on");
		bash.send("\x03");
		await waitEvent(env, "raw-ctrl-c");
		await bash.waitFor(/raw-ctrl-c[\s\S]*RIP\$ /);
		bash.send("echo RIP_FG=$?\n");
		const fg = await bash.waitFor(/RIP_FG=(\d+)/);
		ok(
			"M6a a raw-mode child that exits 130 on Ctrl-C bytes: `fg`'s status is 130 (the parent mirrored the child)",
			fg[1] === "130",
			fg[0],
		);
		const receipt = receiptOf(bash.text()) ?? "";
		ok(
			"M6a the receipt after the child ended: exit code 130, the child's own end row",
			/ended \(exit code 130\)/.test(receipt) && /the child adopted/.test(receipt),
			receipt,
		);
		bash.send("stty -a | tr ';' '\\n' | grep -E '^ ?-?(echo|icanon)$' | tr '\\n' ' '; echo STTY_AFTER_END\n");
		const sttyAfter = (await bash.waitFor(/\n(.*)STTY_AFTER_END/))[1] as string;
		ok(
			"M6a terminal modes after exit equal the modes before (echo, icanon)",
			sttyAfter.trim() === sttyBefore.trim(),
			`before=[${sttyBefore.trim()}] after=[${sttyAfter.trim()}]`,
		);
		ok(
			"M6a the parent wrote nothing while the child lived: the session window is the allowlist only",
			allowlisted(sessionLines(bash.text()), [/^RIP\$ fg$/, /^RIP\$ ?$/]).length === 0,
			JSON.stringify(sessionLines(bash.text())),
		);
		bash.send("exit\n");
		await bash.exitCode();
		await bash.quit();
		ok("M6a lock released", lockFiles(cell).length === 0);
	}

	// ── M6b (cooked Ctrl-C: SIGINT to the job) ─────────────────────────────────────────────────
	{
		const cell = await makeCell(receipts, "M6b");
		const env = runEnv(cell, "p1", "adopt");
		const bash = await underBash(cell, env);
		await waitEvent(env, "ready");
		bash.send("\x03");
		// The parent is shielded, so it ENDS (130) rather than being interrupted; bash runs the rest of the list.
		const m = await bash.waitFor(/RIP_EXIT=(\d+)/);
		const receipt = receiptOf(bash.text()) ?? "";
		ok(
			"M6b cooked Ctrl-C: the child died of SIGINT, the parent survived and mirrored 130; bash's $? is 130",
			m[1] === "130" && /ended \(ended by SIGINT\)/.test(receipt),
			`${m[0]} ${receipt}`,
		);
		ok(
			"M6b the child's claim stays adopted (it had no chance to close)",
			/the child adopted/.test(receipt) && readClaim(cell).state === "storage-open",
		);
		ok(
			"M6b lock released; terminal bytes the allowlist only",
			lockFiles(cell).length === 0 && allowlisted(sessionLines(bash.text())).length === 0,
			JSON.stringify(sessionLines(bash.text())),
		);
		bash.send("exit\n");
		await bash.exitCode();
		await bash.quit();
	}

	// ── M8 (the no-argument path: list → Enter → child here → same shell) ─────────────────────
	{
		const listed = listableProjectRoot();
		const cell = await makeCell(receipts, "M8", "node", listed);
		const env = runEnv(cell, "p1", "adopt");
		const bash = new Pty(cell.dir, "bash-p1", ["bash", "--norc", "--noprofile", "-i"], env, cell.cwd);
		await bash.waitFor(/RIP\$ /);
		bash.send(`bash ${JSON.stringify(RUN_SH)} resume; echo RIP_EXIT=$?\n`);
		await bash.waitFor(/Enter: reopen here, in this terminal/);
		ok(
			"M8 the list drew, with the row under the cursor a pi-durable sibling and the Enter line saying it opens here",
			receiptOf(bash.text()) === null && new RegExp(`> \\S*\\s*${cell.gid}\\s+pi-durable`).test(plainText(bash.text())),
			plainText(bash.text())
				.split("\n")
				.filter((l) => l.includes(cell.gid))
				.join(" | "),
		);
		bash.send("\r");
		const started = await waitEvent(env, "started");
		await waitEvent(env, "ready");
		ok(
			"M8 Enter started the child in this shell: three terminals, foreground, the record's cwd",
			started.isatty.every(Boolean) && started.foreground === true && started.cwd === cell.cwd,
			JSON.stringify(started),
		);
		await sleepMs(700);
		ok(
			"M8 while the child is held, no receipt has been printed",
			receiptOf(bash.text()) === null && !/\nRIP_EXIT=\d/.test(plainText(bash.text())),
		);
		control(env, "close");
		const m = await bash.waitFor(/RIP_EXIT=(\d+)/);
		const receipts1 = plainText(bash.text())
			.split("\n")
			.filter((l) => l.startsWith("entwurf resume: ") && l.includes(" opened here in "));
		ok(
			"M8 after the child closed: exactly one receipt, bash's status 0, the same shell's prompt back",
			m[1] === "0" &&
				receipts1.length === 1 &&
				/adoption adopted;/.test(receipts1[0] as string) &&
				promptsAfterExit(bash.text()) === 1,
			`${m[0]} receipts=${receipts1.length}`,
		);
		ok(
			"M8 lock released; claim closed under the child's pid",
			lockFiles(cell).length === 0 && readClaim(cell).state === "closed" && readClaim(cell).owner.pid === started.pid,
		);
		bash.send("exit\n");
		await bash.exitCode();
		await bash.quit();
		fs.rmSync(listed, { recursive: true, force: true });
	}

	fs.writeFileSync(path.join(receipts, "SUMMARY.txt"), `passed ${passed}\nfailed ${failed}\n${notes.join("\n")}\n`);
	console.log(`\ncheck-resume-in-place-pty: ${passed} passed, ${failed} failed; receipts ${receipts}`);
	if (failed > 0) process.exit(1);
}

const [, , mode, ...rest] = process.argv;
if (mode === "--stub") {
	await stubMain(rest);
} else {
	await gateMain(process.argv.slice(2));
}
