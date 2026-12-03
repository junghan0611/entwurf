/**
 * resume-in-place — the same-terminal pi-durable resume (#180), proven beside the module with fakes.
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
 *   RIP-BACKEND-BEFORE-PATH        any non-pi-durable record is the named refusal under the lock, before the
 *                                  runtime is looked up or a transcript could be opened; nothing is reserved
 *                                  or spawned and the lock is released — PATH cannot mask the answer (D2);
 *                                  the hint names entwurf_resume_call for pi/Claude Code only, none for codex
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
 *   RIP-SILENT-MODULE              the module writes to no stream and the child's bytes are the rail's own
 *                                  (argv, scrubbed names, adopt five, record cwd, stdio inherited in production)
 */

import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { AcquireLockResult, LockClaim } from "./entwurf-v2-lock.ts";
import { LaunchPreconditionError } from "./launch-runtime.ts";
import type { PiDurableReservation, PiDurableReservationObservation } from "./pi-durable-owner-fence.ts";
import {
	mirroredExitCode,
	RESUME_NO_TTY,
	RESUME_SAME_TERMINAL_UNSUPPORTED_BACKEND,
	ResumeInPlaceDeferredError,
	type ResumeInPlaceDeps,
	resumeInPlace,
	type SpawnedChild,
} from "./resume-in-place.ts";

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
	/** What `withdraw` does. */
	withdraw?: Error;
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
	const deps: ResumeInPlaceDeps = {
		isTTY: { stdin: true, stdout: true, stderr: true, ...script.tty },
		env: { PATH: "/bin", PI_SESSION_ID: "scrub-me", PI_AGENT_ID: "scrub-me", KEEP: "yes" },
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
		resolveRuntime: () => {
			calls.push("runtime");
			if (script.runtime instanceof Error) throw script.runtime;
			return script.runtime ?? "/bin/entwurf";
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
		ok("ok", result.ok);
		if (!result.ok) return;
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

	it("[QK:RIP-BACKEND-BEFORE-PATH] a record of any backend but pi-durable is the named refusal under the lock, before PATH is searched, a transcript could be opened or anything is reserved or spawned; the lock is released and the answer says the record was read and the lock held; the hint names entwurf_resume_call for pi and Claude Code alone, and a codex record gets the refusal with no hint and no fallback", async () => {
		for (const backend of ["pi", "claude-code", "codex"]) {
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
				`${backend}: the hint is truthful — entwurf_resume_call for pi and Claude Code, no verb for codex`,
				!result.ok &&
					(backend === "codex"
						? !/entwurf_resume_call/.test(result.detail) && /no same-id resume on any surface/.test(result.detail)
						: /entwurf_resume_call reopens it beside this terminal/.test(result.detail)),
			);
			expect(r.calls).toEqual([`lock:${GID}`, `classify:${GID}`, `unlock:${GID}`]);
			ok(`${backend}: no shield, no spawn, no reserve`, r.shield.up === 0 && r.child.attachedBeforeReturn.length === 0);
		}
		// With a pi-durable record and no runtime, the runtime refusal comes after the classify and before any write.
		const r = rig({ runtime: new LaunchPreconditionError("runtime-unresolved", "no entwurf on PATH") });
		const result = await resumeInPlace(GID, r.deps);
		ok("runtime-unresolved", !result.ok && result.reason === "runtime-unresolved" && result.reservation === "none");
		expect(r.calls).toEqual([`lock:${GID}`, `classify:${GID}`, "runtime", `unlock:${GID}`]);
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
			result?.ok === true && result.afterExit === "kept-adopted" && result.adoption.kind === "adopted",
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
		ok("ok with child-exited", result.ok && result.adoption.kind === "child-exited");
		ok("withdrawn after the child ended", result.ok && result.afterExit === "withdrawn-after-child-ended");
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
			const r = rig({ backend: "pi", release });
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
		const fine = await resumeInPlace(GID, rig({ backend: "pi" }).deps);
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
