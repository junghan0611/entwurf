/**
 * proc-witness — the own-process coordinates a Pi's `get_info` carries (#178 G3).
 *
 * Deterministic: the reader is driven with fake file reads. No procfs, no child process.
 *
 *   PIOWN-WITNESS-PROCFS   read from the literal /proc/self, omitted when it cannot be read whole
 */

import { describe, expect, test } from "vitest";
import { type ProcWitnessDeps, readProcWitness } from "./proc-witness.ts";

function ok(label: string, cond: boolean): void {
	expect(cond, label).toBe(true);
}

const PID = 4242;
const stat = (pid: number, start: string | number = 777): string =>
	`${pid} (node (x) y) S 1 ${pid} ${pid} 0 -1 ${"0 ".repeat(13)}${start} 0 0\n`;

function deps(
	over: Partial<ProcWitnessDeps> & { files?: Record<string, string>; links?: Record<string, string> } = {},
) {
	const read: string[] = [];
	const files: Record<string, string> = over.files ?? { "/proc/self/stat": stat(PID) };
	const links: Record<string, string> = over.links ?? {
		"/proc/self/ns/pid": "pid:[4026531836]",
		"/proc/self/ns/mnt": "mnt:[4026531841]",
	};
	const from = (table: Record<string, string>) => (p: string) => {
		read.push(p);
		const v = table[p];
		if (v === undefined) throw Object.assign(new Error(`ENOENT: ${p}`), { code: "ENOENT" });
		return v;
	};
	const d: ProcWitnessDeps = {
		platform: over.platform ?? "linux",
		pid: over.pid ?? PID,
		readFile: over.readFile ?? from(files),
		readlink: over.readlink ?? from(links),
	};
	return { d, read };
}

describe("a process's own witness", () => {
	test("[QK:PIOWN-WITNESS-PROCFS] the witness is read from the literal /proc/self, and omitted when it cannot be read whole", () => {
		// The numbered path would answer too, with another process's tick: only the literal `self` is read.
		const both = deps({ files: { "/proc/self/stat": stat(PID), [`/proc/${PID}/stat`]: stat(PID, 999) } });
		ok(
			"the four coordinates",
			JSON.stringify(readProcWitness(both.d)) ===
				JSON.stringify({ pid: PID, startKey: "linux:777", pidNs: "pid:[4026531836]", mntNs: "mnt:[4026531841]" }),
		);
		ok(
			`exactly the three self paths were read (got ${both.read.join()})`,
			both.read.join() === "/proc/self/stat,/proc/self/ns/pid,/proc/self/ns/mnt",
		);

		ok("a stat that cannot be read: omitted", readProcWitness(deps({ files: {} }).d) === undefined);
		ok(
			"procfs names another pid than the runtime: omitted",
			readProcWitness(deps({ files: { "/proc/self/stat": stat(PID + 1) } }).d) === undefined,
		);
		ok(
			"a start tick that is not a number: omitted",
			readProcWitness(deps({ files: { "/proc/self/stat": stat(PID, "x") } }).d) === undefined,
		);
		ok(
			"a namespace link that cannot be read: omitted",
			readProcWitness(deps({ links: { "/proc/self/ns/pid": "pid:[4026531836]" } }).d) === undefined,
		);
		ok(
			"an empty namespace link: omitted",
			readProcWitness(deps({ links: { "/proc/self/ns/pid": "", "/proc/self/ns/mnt": "mnt:[1]" } }).d) === undefined,
		);
		const elsewhere = deps({ platform: "darwin" });
		ok(
			"not Linux: omitted, and nothing is read",
			readProcWitness(elsewhere.d) === undefined && elsewhere.read.length === 0,
		);
	});
});
