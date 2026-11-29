/**
 * The closed `{v,task}` bootstrap payload — the one first-input grammar a fresh pi-durable sibling
 * is launched with (`--entwurf-bootstrap <json>`), and the decoder its packaged bootstrap reads it
 * with.
 *
 * WHERE THIS CAME FROM. The grammar was born for the OMP birth extension (#87 Bundle C) and lived in
 * `pi-extensions/meta-bridge-omp.ts`; pi-durable (#129) reused it read-only from that module's
 * compiled copy. OMP support was removed (2026-11-29), and the grammar moved here unchanged so the
 * surviving consumer no longer reaches into a retired backend's entry. The flag name, the version
 * number, the closed key set, the task cap and every refusal reason are byte-for-byte what they were;
 * `bootstrap-payload.test.ts` holds that table.
 *
 * A LEAF ON PURPOSE. The packaged durable bootstrap imports this module's compiled `.js` directly, so
 * it must import nothing at runtime: no record store, no env, no filesystem.
 *
 * The caller's address (target garden id + nonce) rides the process env, never this payload — a
 * second copy here would be a second address axis — and the decoder refuses any key it does not
 * know, so `{v, task}` is the whole contract.
 */

/** The argv flag, WITHOUT its leading dashes; the launch composition adds `--`. */
export const BOOTSTRAP_FLAG = "entwurf-bootstrap";

/** Payload grammar version. A payload that does not say exactly this is refused, never best-guessed. */
export const BOOTSTRAP_VERSION = 2;

/** Task ceiling, held equal to the launcher's `TASK_MAX_CHARS` and to the pi-durable first-input cap. */
export const BOOTSTRAP_TASK_MAX_CHARS = 16000;

/** What the launcher put on the flag. */
export interface BootstrapPayload {
	task: string;
}

/** Every way a payload can be refused; each names a different repair. */
export type BootstrapRejectReason =
	| "flag-absent"
	| "flag-not-string"
	| "payload-not-json"
	| "payload-not-object"
	| "version-unsupported"
	| "payload-unknown-key"
	| "task-empty"
	| "task-too-long";

export type BootstrapDecode = { ok: true; value: BootstrapPayload } | { ok: false; reason: BootstrapRejectReason };

/** The wire keys, closed. An unknown key is a refusal, not an ignored extra. */
const BOOTSTRAP_KEYS = new Set(["v", "task"]);

/** Build the payload a launch hands the bootstrap flag. */
export function buildBootstrapPayload(task: string): string {
	return JSON.stringify({ v: BOOTSTRAP_VERSION, task });
}

/** Read the flag value into a payload, or name why not. */
export function decodeBootstrapPayload(raw: unknown): BootstrapDecode {
	if (raw === undefined) return { ok: false, reason: "flag-absent" };
	if (typeof raw !== "string" || raw.length === 0) return { ok: false, reason: "flag-not-string" };
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { ok: false, reason: "payload-not-json" };
	}
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
		return { ok: false, reason: "payload-not-object" };
	}
	const obj = parsed as Record<string, unknown>;
	if (obj.v !== BOOTSTRAP_VERSION) return { ok: false, reason: "version-unsupported" };
	for (const key of Object.keys(obj)) {
		if (!BOOTSTRAP_KEYS.has(key)) return { ok: false, reason: "payload-unknown-key" };
	}
	const task = obj.task;
	if (typeof task !== "string" || task.trim().length === 0) return { ok: false, reason: "task-empty" };
	if (task.length > BOOTSTRAP_TASK_MAX_CHARS) return { ok: false, reason: "task-too-long" };
	return { ok: true, value: { task } };
}
