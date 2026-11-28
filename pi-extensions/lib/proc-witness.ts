/**
 * proc-witness — what a Pi says about its OWN process, for a placement view to join (#178 G3).
 *
 * A control listener's `get_info` already names a pid. A bare pid is a number in the answering
 * process's pid numbering, and a lister in another numbering would read an unrelated local process
 * under it. The witness carries the coordinates a lister compares before it believes the number:
 * the pid and start tick the process reads about itself, and the pid and mount namespaces it is in.
 *
 * READ FROM THE LITERAL `/proc/self`, never `/proc/<process.pid>`: `self` is resolved by the kernel
 * for the reading process, while a number is looked up in whatever procfs is mounted. Plain file
 * reads only. There is no `ps` fallback: a witness that cannot be read is omitted, and the lister
 * then says nothing about this Pi's pane or terminal.
 *
 * Linux only. It is a view input: nothing reads it to deliver, resume, or decide liveness.
 */

import * as fs from "node:fs";

/** The own-process coordinates a control listener reports in `get_info`. */
export interface ProcWitness {
	/** Field 1 of `/proc/self/stat`. */
	pid: number;
	/** `linux:` and field 22 of `/proc/self/stat`. */
	startKey: string;
	/** What `/proc/self/ns/pid` links to. */
	pidNs: string;
	/** What `/proc/self/ns/mnt` links to. */
	mntNs: string;
}

export interface ProcWitnessDeps {
	platform: string;
	/** The pid the runtime reports for this process. */
	pid: number;
	readFile(path: string): string;
	readlink(path: string): string;
}

const productionDeps = (): ProcWitnessDeps => ({
	platform: process.platform,
	pid: process.pid,
	readFile: (p) => fs.readFileSync(p, "utf8"),
	readlink: (p) => fs.readlinkSync(p),
});

/** This process's witness, or undefined when it cannot be read whole and consistent. */
export function readProcWitness(deps: ProcWitnessDeps = productionDeps()): ProcWitness | undefined {
	if (deps.platform !== "linux") return undefined;
	try {
		const stat = deps.readFile("/proc/self/stat");
		const pid = Number(stat.slice(0, stat.indexOf(" ")));
		// The runtime's pid and procfs's must name one process, or this is not a procfs we can speak from.
		if (!Number.isSafeInteger(pid) || pid !== deps.pid) return undefined;
		// comm (field 2) is parenthesized and may hold spaces and parentheses: split after the LAST ')'.
		const starttime = stat
			.slice(stat.lastIndexOf(")") + 1)
			.trim()
			.split(/\s+/)[19];
		if (starttime === undefined || !/^\d+$/.test(starttime)) return undefined;
		const pidNs = deps.readlink("/proc/self/ns/pid");
		const mntNs = deps.readlink("/proc/self/ns/mnt");
		if (pidNs === "" || mntNs === "") return undefined;
		return { pid, startKey: `linux:${starttime}`, pidNs, mntNs };
	} catch {
		// Bounded environment probe: no procfs, or a link this process may not read, is no witness.
		return undefined;
	}
}
