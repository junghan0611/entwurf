/**
 * resume-in-place — the same-terminal resume of a pi, pi-durable or Claude Code citizen (#180), proven
 * beside the module with fakes.
 *
 * What a kernel decides (a foreground child inheriting the terminal, job control, an orphan's fate) is
 * `scripts/check-resume-in-place-pty.ts`'s, with real processes on a private PTY. What THIS file proves
 * is the leaf's order and its promises about its own behaviour, each deterministic and each its own
 * test title (a mutant kill is attributed from the failed title):
 *
 *   RIP-ORDER                      TTY → grammar → lock → classify → runtime → reserve → spawn → observe →
 *                                  unlock → wait → one more read; each seam exactly once, the record read
 *                                  once here (the reserve's own under-arm re-read is the launch's authority)
 *   RIP-NO-TTY-FIRST               one stream that is not a terminal refuses before any read, lock or write
 *   RIP-BACKEND-BEFORE-PATH        a record outside pi, pi-durable and Claude Code is the named refusal under
 *                                  the lock, before the runtime is looked up or a transcript could be opened;
 *                                  nothing is reserved or spawned and the lock is released — PATH cannot mask
 *                                  the answer (D2); it names no other verb, because none reopens that backend
 *   RIP-PI-ORDER                   a pi record: classify → identity → `pi` on PATH → socket dead → spawn the
 *                                  record's argv in the transcript-header cwd → socket observation under the
 *                                  lock → unlock → wait; nothing reserved, read or withdrawn after the exit
 *   RIP-PI-NOT-DORMANT-REFUSES     a live, inconclusive or corrupt control socket, an uncurated ACP model and a
 *                                  record mid-/renew each refuse by name with no spawn; a record defect throws
 *   RIP-CLAUDE-ORDER               a Claude Code record: classify → identity → `claude` on PATH → dead owner
 *                                  and binding → spawn `--resume <record session>` in the record cwd → the
 *                                  receiver observation joined on THIS child's pid → unlock → wait
 *   RIP-CLAUDE-NOT-DORMANT-REFUSES an absent, corrupt, mismatched, live, inconclusive or unbound marker each
 *                                  refuse by name with no spawn
 *   RIP-UNSEEN-KEEPS-LOCK          a pi or Claude Code child not seen coming back and still running keeps the
 *                                  lock until it ends, released exactly once then; a seen or ended child and
 *                                  every pi-durable child release at the observation
 *   RIP-NOTHING-RESERVED           for pi and Claude Code a failed exec is launch-failed with reservation
 *                                  `none` and no withdraw; the child ending ends the observation; the child's
 *                                  environment carries no adopt name and neither scrubbed name
 *   RIP-LISTENERS-AT-SPAWN         spawn, error and exit listeners are attached synchronously, before any
 *                                  await; creation is the `spawn` event, not a pid or a tick (B2)
 *   RIP-SPAWN-ERROR-NONE-CREATED   an `error` before `spawn` is `launch-failed` with the reservation
 *                                  withdrawn as none-created, and the shield taken down
 *   RIP-FIRST-READ-ADOPTED-NO-ORPHAN a first observation read of `adopted` with the child exiting on the next
 *                                  turn leaves NO unhandled rejection behind (B1)
 *   RIP-CHILD-EXIT-ENDS-WAIT       the child ending during the observation ends it as `child-exited`; the
 *                                  claim is read again and a still-reserved claim is withdrawn as
 *                                  after-child-ended, never as none-created (D1)
 *   RIP-DEFERRED-UNTIL-EXIT        a lock release that is not `released` — or THROWS — while the child lives
 *                                  is held: no throw, no write, the shield stays until exit, then one error
 *                                  carrying the child's status; the message gives no clear-by-hand advice (B2)
 *   RIP-RELEASE-IS-DATA            before a child exists, a release that returns not-owned or throws becomes
 *                                  a fact in the refusal's text, measured after it ran — the refusal still
 *                                  returns, and no text claims "released" before the release happened (B2)
 *   RIP-MIRROR-EXIT                the exit code is the child's code, or 128 + the signal's number from
 *                                  os.constants.signals
 *   RIP-NATIVE-MODULE-DURABLE-ONLY `ENTWURF_RESUME_NATIVE_MODULE` reaches a pi-durable child as the
 *                                  bootstrap's `--native-module <file>`, unchanged, after the shared adopt argv;
 *                                  unset or empty adds nothing; a pi or Claude Code launch never looks at it
 *   RIP-NATIVE-MODULE-REFUSED-FIRST a value that is not an absolute regular file refuses by name before the
 *                                  runtime lookup, the reservation and the spawn, and the lock is released
 *   RIP-SILENT-MODULE              the module writes to no stream and the child's bytes are the rail's own
 *                                  (argv, scrubbed names, adopt five, record cwd, stdio inherited in production)
 */

import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AcpModelNotCuratedError } from "./acp/model-ids.js";
import type { AcquireLockResult, LockClaim } from "./entwurf-v2-lock.ts";
import type { ReceiverInspection } from "./entwurf-v2-visible-resume.ts";
import { LaunchPreconditionError } from "./launch-runtime.ts";
import type { PiDurableReservation, PiDurableReservationObservation } from "./pi-durable-owner-fence.ts";
import {
	IN_PLACE_RUNTIME,
	mirroredExitCode,
	productionInPlaceSeams,
	RESUME_NATIVE_MODULE_ENV,
	RESUME_NO_TTY,
	RESUME_SAME_TERMINAL_UNSUPPORTED_BACKEND,
	ResumeInPlaceDeferredError,
	type ResumeInPlaceDeps,
	resumeInPlace,
	type SpawnedChild,
} from "./resume-in-place.ts";
import {
	type ClaudeCodeLaunchIdentity,
	type LaunchIdentity,
	type PiLaunchIdentity,
	ResumeRenewInProgressError,
} from "./resume-launch-identity.ts";
import type { TargetSocketInspection } from "./socket-discovery.ts";
import type { SocketLiveness } from "./socket-probe.ts";

const ok = (label: string, cond: boolean): void => expect(cond, label).toBe(true);

const GID = "20261124T120000-abc123";
const CLAIM: LockClaim = {
	gardenId: GID,
	pid: 4242,
	hostname: "h",
	createdAt: "2026-12-02T00:00:00.000Z",
	nonce: "n",
	owner: "entwurf_v2",
	lockPath: "/locks/x.lock",
};
const RESERVATION: PiDurableReservation = {
	gardenId: GID,
	metaRoot: "/meta",
	resource: "/agent/experimental/durable-sessions/h/N",
	generation: "g".repeat(32),
	profile: "/agent",
	cwd: "/project",
	owner: { pid: 4242, startKey: "linux:1", hostname: "h" },
};

const PI_IDENTITY: PiLaunchIdentity = {
	backend: "pi",
	sessionFile: "/sessions/s.jsonl",
	cwd: "/header-cwd",
	explicitExtensionArgs: ["-e", "/bridge.js"],
	provider: "entwurf",
	model: "m-1",
};
const NATIVE = "0b0b0b0b-0000-4000-8000-000000000001";
const CLAUDE_IDENTITY: ClaudeCodeLaunchIdentity = {
	backend: "claude-code",
	nativeSessionId: NATIVE,
	cwd: "/record-cwd",
	createdAt: "2026-11-24T12:00:00.000Z",
	attachIncarnation: "arm-1",
};
const SOCK = "/sock/abc123.sock";
const marker = (
	owner: "live" | "dead" | "uncertain",
	over: Partial<Extract<ReceiverInspection, { kind: "marker" }>["marker"]> = {},
): ReceiverInspection => ({
	kind: "marker",
	owner,
	marker: {
		gardenId: GID,
		backend: "claude-code",
		nativeSessionId: NATIVE,
		ownerPid: 111,
		ownerStartKey: "linux:old",
		attachIncarnation: "arm-1",
		ownerKind: "claude",
		armProvenance: "hook",
		...over,
	},
});

class FakeChild extends EventEmitter implements SpawnedChild {
	pid: number | undefined = undefined;
	/** The listener names attached, in order, while the spawn seam had not yet returned. */
	readonly attachedBeforeReturn: string[] = [];
	private returned = false;
	override once(event: string, listener: (...args: any[]) => void): this {
		if (!this.returned) this.attachedBeforeReturn.push(event);
		return super.once(event, listener);
	}
	markReturned(): void {
		this.returned = true;
	}
	start(pid = 7000): void {
		this.pid = pid;
		this.emit("spawn");
	}
	fail(message: string): void {
		this.emit("error", new Error(message));
	}
	end(code: number | null, signal: NodeJS.Signals | null = null): void {
		this.emit("exit", code, signal);
	}
}

interface Script {
	tty?: Partial<{ stdin: boolean; stdout: boolean; stderr: boolean }>;
	lock?: AcquireLockResult;
	release?: "released" | "not-owned" | "absent" | Error;
	backend?: string;
	runtime?: string | Error;
	reserve?: PiDurableReservation | Error;
	/** The observation reads, in order; the last one repeats. */
	observe?: PiDurableReservationObservation[];
	/** Names added to the caller's environment. */
	env?: Record<string, string>;
	/** What looking at the operator's module path answers. */
	regularFile?: boolean;
	/** What `withdraw` does. */
	withdraw?: Error;
	/** The identity reads, in order; the last one repeats. An Error is thrown. */
	identity?: (LaunchIdentity | Error)[];
	/** The socket inspections, in order; the last one repeats. */
	socket?: TargetSocketInspection[];
	/** What the probe answers for a socket file. */
	probe?: SocketLiveness;
	/** The receiver marker reads, in order; the last one repeats. */
	receiver?: ReceiverInspection[];
}

interface Rig {
	deps: ResumeInPlaceDeps;
	calls: string[];
	child: FakeChild;
	shield: { up: number; down: number };
	/** Resolves the pending sleep, if any, so the observation loop takes its next read. */
	wakeSleep: () => void;
}

function rig(script: Script = {}): Rig {
	const calls: string[] = [];
	const child = new FakeChild();
	const shield = { up: 0, down: 0 };
	let observeAt = 0;
	let pendingSleep: (() => void) | null = null;
	let clock = 0;
	const observe = script.observe ?? [{ class: "adopted" }];
	const cursor = { identity: 0, socket: 0, receiver: 0 };
	const next = <T>(list: readonly T[], key: keyof typeof cursor): T => {
		const item = list[Math.min(cursor[key], list.length - 1)] as T;
		cursor[key] += 1;
		return item;
	};
	const deps: ResumeInPlaceDeps = {
		resolveIdentity: (gid) => {
			calls.push(`identity:${gid}`);
			const seen = next(script.identity ?? [PI_IDENTITY], "identity");
			if (seen instanceof Error) throw seen;
			return seen;
		},
		inspectSocket: async (gid) => {
			calls.push(`socket:${gid}`);
			return next(script.socket ?? [{ kind: "absent", socketPath: SOCK }], "socket");
		},
		probeSocket: async (socketPath) => {
			calls.push(`probe:${socketPath}`);
			return script.probe ?? "alive";
		},
		inspectReceiver: (gid) => {
			calls.push(`receiver:${gid}`);
			return next(script.receiver ?? [marker("dead")], "receiver");
		},
		isTTY: { stdin: true, stdout: true, stderr: true, ...script.tty },
		env: { PATH: "/bin", PI_SESSION_ID: "scrub-me", PI_AGENT_ID: "scrub-me", KEEP: "yes", ...script.env },
		acquireLock: (gid) => {
			calls.push(`lock:${gid}`);
			return script.lock ?? { ok: true, claim: CLAIM };
		},
		releaseLock: (claim) => {
			calls.push(`unlock:${claim.gardenId}`);
			if (script.release instanceof Error) throw script.release;
			return script.release ?? "released";
		},
		classifyRecordBackend: (gid) => {
			calls.push(`classify:${gid}`);
			return script.backend ?? "pi-durable";
		},
		resolveRuntime: (command) => {
			calls.push(command === "entwurf" ? "runtime" : `runtime:${command}`);
			if (script.runtime instanceof Error) throw script.runtime;
			return script.runtime ?? `/bin/${command}`;
		},
		isRegularFile: (file) => {
			calls.push(`module:${file}`);
			return script.regularFile ?? true;
		},
		reservePiDurable: async (gid) => {
			calls.push(`reserve:${gid}`);
			if (script.reserve instanceof Error) throw script.reserve;
			return script.reserve ?? RESERVATION;
		},
		withdrawPiDurable: async (r) => {
			calls.push(`withdraw:${r.generation}`);
			if (script.withdraw) throw script.withdraw;
		},
		observePiDurable: () => {
			calls.push("observe");
			const seen = observe[Math.min(observeAt, observe.length - 1)] as PiDurableReservationObservation;
			observeAt += 1;
			return seen;
		},
		spawn: (input) => {
			calls.push(`spawn:${input.file} ${input.args.join(" ")} @${input.cwd}`);
			(child as any).lastInput = input;
			queueMicrotask(() => child.markReturned());
			return child;
		},
		shieldSignals: () => {
			shield.up += 1;
			calls.push("shield");
			return () => {
				shield.down += 1;
				calls.push("unshield");
			};
		},
		sleep: (ms) => {
			calls.push(`sleep:${ms}`);
			return new Promise<void>((resolve) => {
				pendingSleep = () => {
					clock += ms;
					resolve();
				};
			});
		},
		now: () => clock,
	};
	return { deps, calls, child, shield, wakeSleep: () => pendingSleep?.() };
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** Collects unhandled rejections for the duration of `run`, with the process's own handler kept aside. */
async function unhandledDuring(run: () => Promise<void>): Promise<unknown[]> {
	const seen: unknown[] = [];
	const previous = process.listeners("unhandledRejection");
	for (const l of previous) process.off("unhandledRejection", l as any);
	const catcher = (reason: unknown): void => {
		seen.push(reason);
	};
	process.on("unhandledRejection", catcher);
	try {
		await run();
		await tick();
		await tick();
	} finally {
		process.off("unhandledRejection", catcher);
		for (const l of previous) process.on("unhandledRejection", l as any);
	}
	return seen;
}

describe("resume-in-place: the order", () => {
	it("[QK:RIP-ORDER] TTY, grammar, lock, classify, runtime, reserve, spawn, shield, observe, unlock, wait, one more read — each seam exactly once, the record read once here, the unlock before the wait and the final read after the exit", async () => {
		const r = rig({ observe: [{ class: "not-yet-adopted" }, { class: "adopted" }, { class: "adopted" }] });
		const pending = resumeInPlace(GID, r.deps);
		await tick();
		r.child.start();
		await tick();
		// First read: not yet; the loop sleeps. Wake it: second read adopted → unlock.
		r.wakeSleep();
		await tick();
		ok("unlocked before the child ended", r.calls.includes(`unlock:${GID}`));
		ok("the child's end was awaited outside the lock", r.calls.indexOf(`unlock:${GID}`) === r.calls.length - 1);
		r.child.end(0);
		const result = await pending;
		ok("ok", result.ok && result.backend === "pi-durable");
		if (!result.ok || result.backend !== "pi-durable") return;
		expect(r.calls).toEqual([
			`lock:${GID}`,
			`classify:${GID}`,
			"runtime",
			`reserve:${GID}`,
			"shield",
			`spawn:/bin/entwurf pi-durable --entwurf-adopt ${JSON.stringify({ v: 1, gardenId: GID, metaRoot: "/meta", sourceGeneration: RESERVATION.generation })} @/project`,
			"observe",
			"sleep:500",
			"observe",
			`unlock:${GID}`,
			"unshield",
			"observe",
		]);
		expect(result.adoption).toEqual({ kind: "adopted", waitedMs: 500 });
		expect(result.afterExit).toBe("kept-adopted");
		expect(result.exitCode).toBe(0);
		ok("the shield went up once and came down once", r.shield.up === 1 && r.shield.down === 1);
	});

	it("[QK:RIP-NO-TTY-FIRST] one stream that is not a terminal is `resume-no-tty` before any read, lock or write — a bad id is not even parsed", async () => {
		for (const tty of [{ stdin: false }, { stdout: false }, { stderr: false }]) {
			const r = rig({ tty });
			const result = await resumeInPlace("not-an-id", r.deps);
			ok(
				`${JSON.stringify(tty)} refused`,
				!result.ok && result.reason === RESUME_NO_TTY && result.reservation === "none",
			);
			expect(r.calls).toEqual([]);
		}
		const bad = rig();
		const result = await resumeInPlace("not-an-id", bad.deps);
		ok(
			"a bad id with three terminals is target-invalid before the lock",
			!result.ok && result.reason === "target-invalid",
		);
		expect(bad.calls).toEqual([]);
	});

	it("[QK:RIP-BACKEND-BEFORE-PATH] a record of a backend outside pi, pi-durable and Claude Code is the named refusal under the lock, before PATH is searched, an identity or transcript could be read or anything is reserved or spawned; the lock is released and the answer says the record was read and the lock held; it names no other verb, because none reopens that backend, and nothing falls through", async () => {
		for (const backend of ["codex", "antigravity", "openclaw"]) {
			const r = rig({ backend, runtime: new LaunchPreconditionError("runtime-unresolved", "no entwurf on PATH") });
			const result = await resumeInPlace(GID, r.deps);
			ok(`${backend} refused by name`, !result.ok && result.reason === RESUME_SAME_TERMINAL_UNSUPPORTED_BACKEND);
			ok(
				`${backend}: the answer says read, locked, and — after the release ran — released`,
				!result.ok &&
					/record was read/.test(result.detail) &&
					/lock was taken;/.test(result.detail) &&
					/; the lock was released$/.test(result.detail),
			);
			ok(
				`${backend}: no verb is offered — it has no same-id resume on any surface`,
				!result.ok &&
					!/entwurf_resume_call/.test(result.detail) &&
					/no same-id resume on any surface/.test(result.detail),
			);
			expect(r.calls).toEqual([`lock:${GID}`, `classify:${GID}`, `unlock:${GID}`]);
			ok(`${backend}: no shield, no spawn, no reserve`, r.shield.up === 0 && r.child.attachedBeforeReturn.length === 0);
		}
		// With a pi-durable record and no runtime, the runtime refusal comes after the classify and before any write.
		const r = rig({ runtime: new LaunchPreconditionError("runtime-unresolved", "no entwurf on PATH") });
		const result = await resumeInPlace(GID, r.deps);
		ok("runtime-unresolved", !result.ok && result.reason === "runtime-unresolved" && result.reservation === "none");
		expect(r.calls).toEqual([`lock:${GID}`, `classify:${GID}`, "runtime", `unlock:${GID}`]);
		// The table is the placement rails' own, plus the managed pi-durable verb.
		expect(IN_PLACE_RUNTIME).toEqual({ pi: "pi", "claude-code": "claude", "pi-durable": "entwurf" });
	});
});

describe("resume-in-place: the operator's native module", () => {
	const ADOPT = JSON.stringify({
		v: 1,
		gardenId: GID,
		metaRoot: "/meta",
		sourceGeneration: RESERVATION.generation,
	});
	const spawned = (r: Rig): { args: readonly string[] } => (r.child as any).lastInput;

	it("[QK:RIP-NATIVE-MODULE-DURABLE-ONLY] the named file follows the shared adopt argv as the bootstrap's own flag, as written; unset or empty is the bare argv; a pi or Claude Code launch never looks at the value, a broken one included", async () => {
		expect(RESUME_NATIVE_MODULE_ENV).toBe("ENTWURF_RESUME_NATIVE_MODULE");
		const file = "/mods/my module.mjs";
		for (const [value, tail] of [
			[file, ["--native-module", file]],
			["", []],
			[undefined, []],
		] as const) {
			const r = rig(value === undefined ? {} : { env: { [RESUME_NATIVE_MODULE_ENV]: value } });
			const pending = resumeInPlace(GID, r.deps);
			await tick();
			r.child.start();
			await tick();
			r.child.end(0);
			const result = await pending;
			ok(`${JSON.stringify(value)}: opened`, result.ok);
			expect(spawned(r).args).toEqual(["pi-durable", "--entwurf-adopt", ADOPT, ...tail]);
			expect(r.calls.filter((c) => c.startsWith("module:"))).toEqual(value === file ? [`module:${file}`] : []);
		}
		for (const script of [
			{ backend: "pi", socket: [{ kind: "absent", socketPath: SOCK }] },
			{ backend: "claude-code", identity: [CLAUDE_IDENTITY] },
		] as Script[]) {
			const r = rig({ ...script, env: { [RESUME_NATIVE_MODULE_ENV]: "not/absolute" }, regularFile: false });
			const pending = resumeInPlace(GID, r.deps);
			await tick();
			r.child.start();
			await tick();
			r.child.end(0);
			r.wakeSleep();
			const result = await pending;
			ok(`${script.backend}: opened as without the variable`, result.ok);
			ok(
				`${script.backend}: no module argv and no look at the path`,
				!spawned(r).args.includes("--native-module") && !r.calls.some((c) => c.startsWith("module:")),
			);
		}
		// The placement leaf the bridge uses does not know the variable.
		const leaf = fs.readFileSync(
			path.join(path.dirname(fileURLToPath(import.meta.url)), "entwurf-v2-visible-resume.ts"),
			"utf8",
		);
		ok("the placement leaf never names it", !leaf.includes(RESUME_NATIVE_MODULE_ENV));
	});

	it("[QK:RIP-NATIVE-MODULE-REFUSED-FIRST] a relative path, a missing file or a directory refuses by name before the runtime lookup, the reservation and the spawn; the lock is released and nothing opens without the module instead", async () => {
		for (const [value, reason] of [
			["mods/m.mjs", "native-module-path-not-absolute"],
			["~/m.mjs", "native-module-path-not-absolute"],
			["/mods/gone.mjs", "native-module-path-invalid"],
		] as const) {
			const r = rig({ env: { [RESUME_NATIVE_MODULE_ENV]: value }, regularFile: false });
			const result = await resumeInPlace(GID, r.deps);
			ok(`${value} → ${reason}`, !result.ok && result.reason === reason && result.reservation === "none");
			ok(
				`${value}: the answer names the variable and its value`,
				!result.ok && result.detail.includes(`${RESUME_NATIVE_MODULE_ENV}=${JSON.stringify(value)}`),
			);
			expect(r.calls.filter((c) => !c.startsWith("module:"))).toEqual([
				`lock:${GID}`,
				`classify:${GID}`,
				`unlock:${GID}`,
			]);
		}
		// Production's own look at the disk: a file through a link is one; a directory and a missing path are not.
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rip-module-"));
		try {
			const real = path.join(dir, "m.mjs");
			const link = path.join(dir, "link.mjs");
			fs.writeFileSync(real, "");
			fs.symlinkSync(real, link);
			const { isRegularFile } = productionInPlaceSeams();
			expect([real, link, dir, path.join(dir, "gone.mjs")].map(isRegularFile)).toEqual([true, true, false, false]);
		} finally {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("resume-in-place: pi", () => {
	it("[QK:RIP-PI-ORDER] a pi record: classify, identity, `pi` on PATH, the socket proven dead, the record's own argv spawned in the transcript-header cwd, the socket observed under the lock until it answers, unlock, wait — nothing reserved, and nothing read or withdrawn after the exit", async () => {
		const r = rig({
			backend: "pi",
			socket: [
				{ kind: "absent", socketPath: SOCK },
				{ kind: "absent", socketPath: SOCK },
				{ kind: "socket-file", socketPath: SOCK },
			],
		});
		const pending = resumeInPlace(GID, r.deps);
		await tick();
		r.child.start();
		await tick();
		ok("sleeping after the first observation read", r.calls.at(-1) === "sleep:500");
		ok("still locked while the socket is not back", !r.calls.includes(`unlock:${GID}`));
		r.wakeSleep();
		await tick();
		await tick();
		ok("unlocked once the socket answered, before the child ended", r.calls.at(-1) === `unlock:${GID}`);
		r.child.end(0);
		const result = await pending;
		expect(r.calls).toEqual([
			`lock:${GID}`,
			`classify:${GID}`,
			`identity:${GID}`,
			"runtime:pi",
			`socket:${GID}`,
			"shield",
			"spawn:/bin/pi --entwurf-control -e /bridge.js --session /sessions/s.jsonl --provider entwurf --model m-1 @/header-cwd",
			`socket:${GID}`,
			"sleep:500",
			`socket:${GID}`,
			`probe:${SOCK}`,
			`unlock:${GID}`,
			"unshield",
		]);
		ok("a pi result", result.ok && result.backend === "pi");
		if (!result.ok || result.backend !== "pi") return;
		expect(result.observation).toEqual({ kind: "socket-alive", socketPath: SOCK, waitedMs: 500 });
		expect(result.cwd).toBe("/header-cwd");
		expect(result.sessionFile).toBe("/sessions/s.jsonl");
		expect(result.exitCode).toBe(0);
		ok("the receipt says nothing was reserved", /nothing was reserved/.test(result.detail));
	});

	it("[QK:RIP-PI-NOT-DORMANT-REFUSES] a pi whose control socket answers, cannot be judged or is not a socket is refused by name; so are an uncurated ACP model and a record mid-/renew; a record defect throws with the lock released — and none of them spawns, shields or reserves", async () => {
		const cases: [string, Script, string][] = [
			["alive", { socket: [{ kind: "socket-file", socketPath: SOCK }], probe: "alive" }, "target-live"],
			[
				"probe inconclusive",
				{ socket: [{ kind: "socket-file", socketPath: SOCK }], probe: "indeterminate" },
				"target-indeterminate",
			],
			[
				"lstat inconclusive",
				{ socket: [{ kind: "indeterminate", socketPath: SOCK, error: "EACCES" }] },
				"target-indeterminate",
			],
			[
				"symlink",
				{ socket: [{ kind: "address-conflict", socketPath: SOCK, reason: "symlink" }] },
				"target-address-conflict",
			],
			["uncurated model", { identity: [new AcpModelNotCuratedError("gpt-x")] }, "acp-model-not-curated"],
			["mid-renew", { identity: [new ResumeRenewInProgressError(GID)] }, "target-renew-in-progress"],
		];
		for (const [label, script, reason] of cases) {
			const r = rig({ backend: "pi", ...script });
			const result = await resumeInPlace(GID, r.deps);
			ok(`${label}: ${reason}`, !result.ok && result.reason === reason && result.reservation === "none");
			ok(
				`${label}: the lock was released, said after it ran`,
				!result.ok && /; the lock was released$/.test(result.detail),
			);
			ok(
				`${label}: no spawn, shield, reserve or withdraw`,
				r.shield.up === 0 && !r.calls.some((c) => /^(spawn|reserve|withdraw|observe)/.test(c)),
			);
		}
		// A dead socket file (probed dead) is dormant: the launch proceeds.
		const dead = rig({ backend: "pi", socket: [{ kind: "socket-file", socketPath: SOCK }], probe: "dead" });
		const pending = resumeInPlace(GID, dead.deps);
		await tick();
		await tick();
		ok(
			"a socket file probed dead is spawned on",
			dead.calls.some((c) => c.startsWith("spawn:/bin/pi ")),
		);
		dead.child.start();
		await tick();
		dead.child.end(0);
		await pending;
		// A record defect is the identity leaf's own cause-rich throw, not a refusal; the lock is released.
		const broken = rig({ backend: "pi", identity: [new Error("stale or foreign transcript")] });
		await expect(resumeInPlace(GID, broken.deps)).rejects.toThrow("stale or foreign transcript");
		expect(broken.calls).toEqual([`lock:${GID}`, `classify:${GID}`, `identity:${GID}`, `unlock:${GID}`]);
		// No `pi` on PATH is asked after the identity and before the socket: nothing is probed for a launch that cannot start.
		const noPi = rig({ backend: "pi", runtime: new LaunchPreconditionError("runtime-unresolved", "no pi on PATH") });
		const refused = await resumeInPlace(GID, noPi.deps);
		ok("runtime-unresolved for pi", !refused.ok && refused.reason === "runtime-unresolved");
		expect(noPi.calls).toEqual([`lock:${GID}`, `classify:${GID}`, `identity:${GID}`, "runtime:pi", `unlock:${GID}`]);
	});
});

describe("resume-in-place: Claude Code", () => {
	it("[QK:RIP-CLAUDE-ORDER] a Claude Code record: classify, identity, `claude` on PATH, the dead owner bound to the re-read record, `--resume <record session>` spawned in the record's cwd, the receiver observed under the lock and joined on THIS child's pid — a marker another process armed is not the citizen coming back — then unlock and wait", async () => {
		const rearmed = { ownerPid: 7000, ownerStartKey: "linux:new", attachIncarnation: "arm-2" };
		const r = rig({
			backend: "claude-code",
			// first read, the binding re-read, then the observation's re-read of a record that carries arm-2
			identity: [CLAUDE_IDENTITY, CLAUDE_IDENTITY, { ...CLAUDE_IDENTITY, attachIncarnation: "arm-2" }],
			receiver: [
				marker("dead"),
				marker("dead"),
				// armed by a live process that is NOT this call's child: not yet.
				marker("live", { ...rearmed, ownerPid: 9999 }),
				marker("live", rearmed),
			],
		});
		const pending = resumeInPlace(GID, r.deps);
		await tick();
		r.child.start(7000);
		await tick();
		r.wakeSleep();
		await tick();
		ok("a marker armed by another pid did not end the wait", !r.calls.includes(`unlock:${GID}`));
		r.wakeSleep();
		await tick();
		ok("unlocked once THIS child armed the marker", r.calls.at(-1) === `unlock:${GID}`);
		r.child.end(0);
		const result = await pending;
		expect(r.calls).toEqual([
			`lock:${GID}`,
			`classify:${GID}`,
			`identity:${GID}`,
			"runtime:claude",
			`receiver:${GID}`,
			`identity:${GID}`,
			"shield",
			`spawn:/bin/claude --resume ${NATIVE} @/record-cwd`,
			`receiver:${GID}`,
			"sleep:500",
			`receiver:${GID}`,
			"sleep:500",
			`receiver:${GID}`,
			`identity:${GID}`,
			`unlock:${GID}`,
			"unshield",
		]);
		ok("a Claude Code result", result.ok && result.backend === "claude-code");
		if (!result.ok || result.backend !== "claude-code") return;
		expect(result.observation).toEqual({ kind: "receiver-armed", ownerPid: 7000, waitedMs: 1000 });
		expect(result.nativeSessionId).toBe(NATIVE);
		expect(result.cwd).toBe("/record-cwd");
	});

	it("[QK:RIP-CLAUDE-NOT-DORMANT-REFUSES] an absent, corrupt or mismatched marker, a live or unprovable owner, a record that moved between the reads and a binding the marker does not carry each refuse by name — no spawn, no shield, nothing reserved", async () => {
		const cases: [string, Script, string][] = [
			["absent", { receiver: [{ kind: "absent" }] }, "target-receiver-absent"],
			["corrupt", { receiver: [{ kind: "corrupt" }] }, "target-receiver-corrupt"],
			[
				"another session",
				{ receiver: [marker("dead", { nativeSessionId: "0b0b0b0b-0000-4000-8000-00000000ffff" })] },
				"target-receiver-mismatch",
			],
			["live", { receiver: [marker("live")] }, "target-live"],
			["uncertain", { receiver: [marker("uncertain")] }, "target-indeterminate"],
			[
				"record moved",
				{ identity: [CLAUDE_IDENTITY, { ...CLAUDE_IDENTITY, createdAt: "2026-11-25T00:00:00.000Z" }] },
				"target-receiver-unbound",
			],
			[
				"later attach",
				{ identity: [CLAUDE_IDENTITY, { ...CLAUDE_IDENTITY, attachIncarnation: "arm-2" }] },
				"target-receiver-unbound",
			],
			["marker unbound", { receiver: [marker("dead", { attachIncarnation: null })] }, "target-receiver-unbound"],
		];
		for (const [label, script, reason] of cases) {
			const r = rig({ backend: "claude-code", identity: [CLAUDE_IDENTITY], ...script });
			const result = await resumeInPlace(GID, r.deps);
			ok(`${label}: ${reason}`, !result.ok && result.reason === reason && result.reservation === "none");
			ok(
				`${label}: no spawn, shield, reserve or socket question`,
				r.shield.up === 0 && !r.calls.some((c) => /^(spawn|reserve|withdraw|observe|socket)/.test(c)),
			);
			ok(`${label}: unlocked last`, r.calls.at(-1) === `unlock:${GID}`);
		}
	});
});

describe("resume-in-place: nothing reserved for pi and Claude Code", () => {
	it("[QK:RIP-NOTHING-RESERVED] for pi and Claude Code a failed exec is launch-failed with reservation `none` and no withdraw; the child ending ends the observation as child-exited with its own status; a child with no pid is never joined; and the child's environment carries neither scrubbed name and no adopt name", async () => {
		for (const [backend, identity] of [
			["pi", PI_IDENTITY],
			["claude-code", CLAUDE_IDENTITY],
		] as const) {
			const failed = rig({ backend, identity: [identity] });
			const failing = resumeInPlace(GID, failed.deps);
			await tick();
			await tick();
			failed.child.fail("spawn EACCES");
			const refusedAtLaunch = await failing;
			ok(
				`${backend}: launch-failed, nothing reserved, nothing withdrawn`,
				!refusedAtLaunch.ok &&
					refusedAtLaunch.reason === "launch-failed" &&
					refusedAtLaunch.reservation === "none" &&
					/EACCES/.test(refusedAtLaunch.detail) &&
					/nothing was reserved or written/.test(refusedAtLaunch.detail) &&
					!failed.calls.some((c) => /^(withdraw|reserve)/.test(c)),
			);
			ok(`${backend}: shield down, lock released`, failed.shield.down === 1 && failed.calls.at(-1) === `unlock:${GID}`);

			const r = rig({ backend, identity: [identity], receiver: [marker("dead")] });
			const pending = resumeInPlace(GID, r.deps);
			await tick();
			await tick();
			const input = (r.child as any).lastInput as { env: NodeJS.ProcessEnv };
			ok(`${backend}: scrubbed`, !("PI_SESSION_ID" in input.env) && !("PI_AGENT_ID" in input.env));
			ok(
				`${backend}: inherited, and no adopt name`,
				input.env.KEEP === "yes" &&
					!Object.keys(input.env).some((k) => k === "PI_CODING_AGENT_DIR" || k.startsWith("ENTWURF_META_")),
			);
			r.child.start();
			await tick();
			ok(`${backend}: sleeping in the observation`, r.calls.at(-1) === "sleep:500");
			r.child.end(5);
			const result = await pending;
			ok(
				`${backend}: child-exited with the child's status`,
				result.ok && result.backend === backend && result.observation.kind === "child-exited" && result.exitCode === 5,
			);
			ok(
				`${backend}: nothing read or withdrawn after the exit`,
				r.calls.at(-1) === "unshield" && !r.calls.some((c) => /^(withdraw|observe)/.test(c)),
			);
		}
		// A child that reports no pid cannot be joined to a marker: no wait runs, and nothing is closed.
		const r = rig({ backend: "claude-code", identity: [CLAUDE_IDENTITY] });
		const pending = resumeInPlace(GID, r.deps);
		await tick();
		await tick();
		r.child.emit("spawn");
		await tick();
		ok("no wait ran", !r.calls.some((c) => c.startsWith("sleep:")));
		r.child.end(0);
		const result = await pending;
		ok(
			"pane-process-unread",
			result.ok && result.backend === "claude-code" && result.observation.kind === "pane-process-unread",
		);
	});
});

describe("resume-in-place: an unseen pi or Claude Code child keeps the lock", () => {
	it("[QK:RIP-UNSEEN-KEEPS-LOCK] a pi or Claude Code child that was not seen coming back — the wait ran out, or it reported no pid — and is still running keeps the per-gid lock until it ends, then releases it exactly once; one that WAS seen, one that already ended, and every pi-durable child release at the observation as before", async () => {
		// pi: the socket never answers; the wait runs out (30s of fake clock) while the child lives.
		const pi = rig({ backend: "pi" });
		const pending = resumeInPlace(GID, pi.deps);
		await tick();
		pi.child.start();
		await tick();
		for (let i = 0; i < 61 && !pi.calls.includes("unshield"); i += 1) {
			pi.wakeSleep();
			await tick();
		}
		ok("the wait ran out", pi.calls.filter((c) => c === "sleep:500").length === 60);
		ok("pi: still locked after the observation ended unobserved", !pi.calls.includes(`unlock:${GID}`));
		ok("pi: shield still up", pi.shield.down === 0);
		pi.child.end(0);
		const piResult = await pending;
		ok(
			"pi: unobserved in the receipt",
			piResult.ok && piResult.backend === "pi" && piResult.observation.kind === "resume-unobserved",
		);
		ok(
			"pi: released exactly once, after the child ended",
			pi.calls.filter((c) => c === `unlock:${GID}`).length === 1 &&
				pi.calls.indexOf("unshield") < pi.calls.indexOf(`unlock:${GID}`),
		);
		// Claude Code: a child with no pid cannot be joined; no wait runs, and the lock stays until it ends.
		const cc = rig({ backend: "claude-code", identity: [CLAUDE_IDENTITY] });
		const ccPending = resumeInPlace(GID, cc.deps);
		await tick();
		await tick();
		cc.child.emit("spawn");
		await tick();
		await tick();
		ok("claude-code: still locked while the unjoined child runs", !cc.calls.includes(`unlock:${GID}`));
		cc.child.end(0);
		await ccPending;
		ok("claude-code: released once after the exit", cc.calls.filter((c) => c === `unlock:${GID}`).length === 1);
		// A release that fails after the exit is still the deferred error, with the child's status.
		const bad = rig({ backend: "claude-code", identity: [CLAUDE_IDENTITY], release: "not-owned" });
		const badPending = resumeInPlace(GID, bad.deps).catch((err) => err);
		await tick();
		await tick();
		bad.child.emit("spawn");
		await tick();
		bad.child.end(4);
		const err = await badPending;
		ok(
			"a failed late release is deferred with the status",
			err instanceof ResumeInPlaceDeferredError && err.exitCode === 4,
		);
		// pi-durable: not-yet-adopted at the deadline still releases at the observation (its reservation stands).
		const pd = rig({ observe: [{ class: "not-yet-adopted" }] });
		const pdPending = resumeInPlace(GID, pd.deps);
		await tick();
		pd.child.start();
		await tick();
		for (let i = 0; i < 61 && !pd.calls.includes(`unlock:${GID}`); i += 1) {
			pd.wakeSleep();
			await tick();
		}
		ok(
			"pi-durable: unlocked at the observation, child still running",
			pd.calls.includes(`unlock:${GID}`) && pd.shield.down === 0,
		);
		pd.child.end(0);
		await pdPending;
	});
});

describe("resume-in-place: the child", () => {
	it("[QK:RIP-LISTENERS-AT-SPAWN] spawn, error and exit listeners are attached synchronously inside the spawn seam's return, before any await, and the shield is up before the spawn", async () => {
		const r = rig();
		const pending = resumeInPlace(GID, r.deps);
		await tick();
		expect([...r.child.attachedBeforeReturn].sort()).toEqual(["error", "exit", "spawn"]);
		ok("shield before spawn", r.calls.indexOf("shield") < r.calls.findIndex((c) => c.startsWith("spawn:")));
		r.child.start();
		await tick();
		r.child.end(0);
		await pending;
	});

	it("[QK:RIP-SPAWN-ERROR-NONE-CREATED] an `error` before `spawn` is launch-failed with the reservation withdrawn as none-created and the shield taken down; nothing was observed", async () => {
		const r = rig();
		const pending = resumeInPlace(GID, r.deps);
		await tick();
		r.child.fail("spawn ENOENT");
		const result = await pending;
		ok("launch-failed", !result.ok && result.reason === "launch-failed" && /ENOENT/.test(result.detail));
		ok("withdrawn as none-created", !result.ok && result.reservation === "withdrawn-none-created");
		ok("shield down", r.shield.up === 1 && r.shield.down === 1);
		ok("no observation, lock released", !r.calls.includes("observe") && r.calls.includes(`unlock:${GID}`));
		ok(
			"withdraw after unshield, before unlock",
			r.calls.indexOf("unshield") < r.calls.indexOf(`withdraw:${RESERVATION.generation}`),
		);
	});

	it("[QK:RIP-FIRST-READ-ADOPTED-NO-ORPHAN] a first observation read of `adopted` and a child exiting on the next turn leaves no unhandled rejection; the result is kept-adopted with the child's code", async () => {
		const r = rig({ observe: [{ class: "adopted" }] });
		let result: Awaited<ReturnType<typeof resumeInPlace>> | undefined;
		const unhandled = await unhandledDuring(async () => {
			const pending = resumeInPlace(GID, r.deps);
			await tick();
			r.child.start();
			await tick();
			ok("no sleep was taken", !r.calls.some((c) => c.startsWith("sleep:")));
			queueMicrotask(() => r.child.end(0));
			result = await pending;
			await tick();
		});
		expect(unhandled).toEqual([]);
		ok(
			"kept-adopted",
			result?.ok === true &&
				result.backend === "pi-durable" &&
				result.afterExit === "kept-adopted" &&
				result.adoption.kind === "adopted",
		);
	});

	it("[QK:RIP-CHILD-EXIT-ENDS-WAIT] the child ending during the observation ends it as child-exited; the claim is read once more, and a claim still reserved is withdrawn as after-child-ended — never as none-created; the exit code is the child's", async () => {
		const r = rig({ observe: [{ class: "not-yet-adopted" }] });
		const pending = resumeInPlace(GID, r.deps);
		await tick();
		r.child.start();
		await tick();
		ok("sleeping after the first read", r.calls.at(-1) === "sleep:500");
		r.child.end(3);
		const result = await pending;
		ok("ok with child-exited", result.ok && result.backend === "pi-durable" && result.adoption.kind === "child-exited");
		ok(
			"withdrawn after the child ended",
			result.ok && result.backend === "pi-durable" && result.afterExit === "withdrawn-after-child-ended",
		);
		ok("exit code 3", result.ok && result.exitCode === 3 && result.exit.code === 3);
		ok("unlocked before the final read", r.calls.indexOf(`unlock:${GID}`) < r.calls.lastIndexOf("observe"));
		ok("exactly one withdraw", r.calls.filter((c) => c.startsWith("withdraw:")).length === 1);
	});

	it("[QK:RIP-DEFERRED-UNTIL-EXIT] a lock release that is not `released` — or throws — while the child lives is held back: no throw, no withdraw, the shield stays up until the child ends, then one error carrying the child's status and the claim's disposition — with no clear-by-hand advice", async () => {
		for (const release of ["not-owned" as const, new Error("EIO: unlink failed")]) {
			const r = rig({ release, observe: [{ class: "adopted" }] });
			let settled = "pending";
			const pending = resumeInPlace(GID, r.deps).then(
				() => {
					settled = "returned";
				},
				(err) => {
					settled = "threw";
					return err;
				},
			);
			await tick();
			r.child.start();
			await tick();
			await tick();
			ok(`${String(release)}: still pending after the failed release`, settled === "pending");
			ok(
				`${String(release)}: the release was attempted once`,
				r.calls.filter((c) => c === `unlock:${GID}`).length === 1,
			);
			ok(`${String(release)}: shield still up`, r.shield.up === 1 && r.shield.down === 0);
			r.child.end(null, "SIGTERM");
			const err = (await pending) as unknown;
			ok(`${String(release)}: threw after exit`, settled === "threw");
			ok(`${String(release)}: a deferred error`, err instanceof ResumeInPlaceDeferredError);
			if (!(err instanceof ResumeInPlaceDeferredError)) continue;
			ok(
				`${String(release)}: carries the child's status`,
				err.exit.signal === "SIGTERM" && err.exitCode === 128 + os.constants.signals.SIGTERM,
			);
			ok(
				`${String(release)}: names the release outcome`,
				err.causes.length === 1 &&
					(release instanceof Error ? /threw \(EIO: unlink failed\)/ : /not-owned/).test(err.causes[0] as string),
			);
			ok(`${String(release)}: kept-adopted`, err.afterExit === "kept-adopted");
			ok(`${String(release)}: no clear-by-hand advice`, !/by hand/i.test(err.message));
			ok(`${String(release)}: shield down after exit`, r.shield.down === 1);
		}
	});

	it("[QK:RIP-RELEASE-IS-DATA] before a child exists, a release that returns not-owned or throws is a fact appended to the refusal's text after it ran — the refusal returns (no throw), nothing is reserved or spawned, and no text says `released` when it was not", async () => {
		for (const release of ["not-owned" as const, new Error("EACCES: lock dir")]) {
			const r = rig({ backend: "codex", release });
			const result = await resumeInPlace(GID, r.deps);
			ok(
				`${String(release)}: the refusal returned`,
				!result.ok && result.reason === RESUME_SAME_TERMINAL_UNSUPPORTED_BACKEND,
			);
			ok(
				`${String(release)}: the release fact is in the text, and 'released' is not claimed`,
				!result.ok &&
					/; and then releasing the lock for /.test(result.detail) &&
					(release instanceof Error ? /threw \(EACCES: lock dir\)/ : /"not-owned"/).test(result.detail) &&
					!/the lock was released/.test(result.detail),
			);
			expect(r.calls).toEqual([`lock:${GID}`, `classify:${GID}`, `unlock:${GID}`]);
		}
		// With a good release the same refusal says so, after the fact.
		const fine = await resumeInPlace(GID, rig({ backend: "codex" }).deps);
		ok("a release that worked is said after it ran", !fine.ok && /; the lock was released$/.test(fine.detail));
	});

	it("[QK:RIP-MIRROR-EXIT] the exit code is the child's code, or 128 + the signal's number from os.constants.signals; no code and no signal is 1", () => {
		expect(mirroredExitCode(0, null)).toBe(0);
		expect(mirroredExitCode(7, null)).toBe(7);
		expect(mirroredExitCode(null, "SIGINT")).toBe(128 + os.constants.signals.SIGINT);
		expect(mirroredExitCode(null, "SIGKILL")).toBe(128 + os.constants.signals.SIGKILL);
		expect(mirroredExitCode(null, "SIGTSTP")).toBe(128 + os.constants.signals.SIGTSTP);
		expect(mirroredExitCode(null, null)).toBe(1);
	});

	it("[QK:RIP-SILENT-MODULE] the module writes to no stream, and the child's bytes are the rail's own: the adopt argv, the record cwd, the two scrubbed names gone, the five adopt names set, the rest inherited; production spawns with stdio inherited", async () => {
		const source = fs.readFileSync(
			path.join(path.dirname(fileURLToPath(import.meta.url)), "resume-in-place.ts"),
			"utf8",
		);
		const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
		ok("no stdout/stderr/console write", !/process\.(stdout|stderr)\.write|console\./.test(code));
		ok("production stdio is inherit", /stdio: "inherit"/.test(code));
		const r = rig();
		const pending = resumeInPlace(GID, r.deps);
		await tick();
		const input = (r.child as any).lastInput as { env: NodeJS.ProcessEnv; args: string[]; cwd: string };
		ok("scrubbed", !("PI_SESSION_ID" in input.env) && !("PI_AGENT_ID" in input.env));
		ok("inherited", input.env.KEEP === "yes" && input.env.PATH === "/bin");
		expect(input.env.PI_CODING_AGENT_DIR).toBe("/agent");
		expect(input.env.ENTWURF_META_SESSIONS_DIR).toBe("/meta/meta-sessions");
		expect(input.env.ENTWURF_META_RECEIVERS_DIR).toBe("/meta/meta-receivers");
		expect(input.cwd).toBe("/project");
		expect(input.args.slice(0, 2)).toEqual(["pi-durable", "--entwurf-adopt"]);
		r.child.start();
		await tick();
		r.child.end(0);
		await pending;
	});
});
