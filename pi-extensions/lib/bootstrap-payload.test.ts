/**
 * The `{v,task}` bootstrap grammar after its move out of the retired OMP entry (2026-11-29).
 *
 * The oracle is a fixture generated from `pi-extensions/meta-bridge-omp.ts` at a12ac891, before that
 * module was removed: the constants and the decoder's answer for every row. It is never regenerated
 * from this leaf, so a change to the moved code is measured against what pi-durable was built on.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
	BOOTSTRAP_FLAG,
	BOOTSTRAP_TASK_MAX_CHARS,
	BOOTSTRAP_VERSION,
	buildBootstrapPayload,
	decodeBootstrapPayload,
} from "./bootstrap-payload.ts";

interface OracleRow {
	name: string;
	raw: unknown;
	result: { ok: boolean; reason?: string; value?: { task?: string; taskRepeatX?: number } };
}
const ORACLE = JSON.parse(
	fs.readFileSync(new URL("./fixtures/bootstrap-payload/decode-table-a12ac891.json", import.meta.url), "utf8"),
) as {
	constants: {
		flag: string;
		version: number;
		taskMaxChars: number;
		compositionFlag: string;
		compositionVersion: number;
	};
	builtPayload: string;
	rows: OracleRow[];
};

function rawOf(row: OracleRow): unknown {
	const raw = row.raw as Record<string, unknown> | string | number | null;
	if (raw !== null && typeof raw === "object") {
		if (raw.undefined === true) return undefined;
		if (typeof raw.repeatX === "number") return JSON.stringify({ v: 2, task: "x".repeat(raw.repeatX - 17) });
	}
	return raw;
}

describe("bootstrap payload leaf", () => {
	it("[QK:BOOTSTRAP-PAYLOAD-CONSTANTS-UNCHANGED] the flag, version and task cap are the ones the retired entry and the launcher both carried", () => {
		expect(BOOTSTRAP_FLAG).toBe(ORACLE.constants.flag);
		expect(BOOTSTRAP_FLAG).toBe(ORACLE.constants.compositionFlag);
		expect(BOOTSTRAP_VERSION).toBe(ORACLE.constants.version);
		expect(BOOTSTRAP_VERSION).toBe(ORACLE.constants.compositionVersion);
		expect(BOOTSTRAP_TASK_MAX_CHARS).toBe(ORACLE.constants.taskMaxChars);
	});

	it("[QK:BOOTSTRAP-PAYLOAD-DECODE-TABLE] every oracle row decodes to the same accept or refusal it did before the move", () => {
		expect(ORACLE.rows.length).toBeGreaterThanOrEqual(20);
		for (const row of ORACLE.rows) {
			const got = decodeBootstrapPayload(rawOf(row));
			const want = row.result;
			if (want.value?.taskRepeatX !== undefined) {
				expect(got, row.name).toEqual({ ok: true, value: { task: "x".repeat(want.value.taskRepeatX) } });
			} else {
				expect(got, row.name).toEqual(want);
			}
		}
	});

	it("[QK:BOOTSTRAP-PAYLOAD-BUILD-BYTES] the built payload is byte-identical to the one the launcher built before the move", () => {
		expect(buildBootstrapPayload("built task")).toBe(ORACLE.builtPayload);
		const decoded = decodeBootstrapPayload(buildBootstrapPayload("built task"));
		expect(decoded).toEqual({ ok: true, value: { task: "built task" } });
	});
});
