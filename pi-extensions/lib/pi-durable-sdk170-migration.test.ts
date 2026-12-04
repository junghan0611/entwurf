/**
 * pi-durable storage written by SDK 1.7.0 (schema version 2), opened by the root SDK 1.8 (schema version 3).
 *
 * The goldens are logical dumps SDK 1.7.0 wrote through its public API (fixtures/pi-durable-sdk170, made by its
 * generate.mjs, which ran both SDKs; provenance and every expected reading are in golden.manifest.json). CI never
 * imports SDK 1.7.0: each dump is restored here into a fresh file, which the ROOT SDK opens through the generator's own
 * probe role (`--role probe`, one child per step, pi-ai's faux model, no network, HOME and TMPDIR in the sandbox), and
 * what that open made of the file is compared with what the generator read when SDK 1.8.0 opened the pristine copy.
 *
 * Not re-measured here, receipts in the manifest only: SDK 1.7.0's readings, and its reopening of a file 1.8 migrated
 * (it refuses schema version 3 at open).
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const FIXTURE = path.join(import.meta.dirname, "fixtures", "pi-durable-sdk170");
const GENERATOR = path.join(FIXTURE, "generate.mjs");
const SDK_ROOT = fs.realpathSync(path.join(ROOT, "node_modules", "@earendil-works", "pi-durable"));

type Scenario = "close" | "kill" | "surrogate";
type Action = "read" | "abort" | "resume";

interface Stored {
	schemaVersion: number;
	documents: Record<string, number[]>;
	tasks: { kind: string; version: number; status: string }[];
}

interface Indexed {
	tasksKind: string[];
	submissionsRequestId: string[];
	documentsKindKey: [string, string][];
}

interface Forward {
	ok: boolean;
	step?: string;
	error?: string;
	changedTables: string[];
	storedAfter?: Stored;
	indexedAfter?: Indexed;
	tasksAfter?: unknown;
}

interface ScenarioManifest {
	file: string;
	sha256: string;
	stored: Stored;
	indexed: Indexed;
	read180: { forward: Forward };
	abort180?: { forward: Forward };
	resume180?: { forward: Forward };
}

const manifest = JSON.parse(fs.readFileSync(path.join(FIXTURE, "golden.manifest.json"), "utf8")) as {
	forwardSdk: { version: string; distDigest: { files: number; sha256: string } };
	scenarios: Record<Scenario, ScenarioManifest>;
};

const sha256 = (data: Buffer | string): string => createHash("sha256").update(data).digest("hex");

function readOnly<T>(file: string, query: (db: DatabaseSync) => T): T {
	const db = new DatabaseSync(file, { readOnly: true });
	try {
		return query(db);
	} finally {
		db.close();
	}
}

/** Every user table's rows in rowid order, integers exact, one comparable string per table. */
function logicalRows(file: string): Record<string, string> {
	return readOnly(file, (db) => {
		const out: Record<string, string> = {};
		const tables = db
			.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
			.all() as { name: string }[];
		for (const { name } of tables) {
			const statement = db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`);
			statement.setReadBigInts(true);
			out[name] = JSON.stringify(statement.all(), (_key, value) => (typeof value === "bigint" ? `${value}n` : value));
		}
		return out;
	});
}

const changedTables = (before: Record<string, string>, after: Record<string, string>): string[] =>
	Object.keys({ ...before, ...after }).filter((name) => before[name] !== after[name]);

/** Per document kind, its stored revision versions; per task, its kind, stored version and status. */
function storedVersions(file: string): Stored {
	return readOnly(file, (db) => ({
		schemaVersion: (db.prepare("SELECT version FROM durable_schema WHERE singleton = 1").get() as { version: number })
			.version,
		documents: Object.fromEntries(
			(
				db
					.prepare(
						"SELECT json_extract(d.record, '$.kind') AS kind, group_concat(DISTINCT r.version) AS versions FROM documents d JOIN document_revisions r ON r.document_id = d.id GROUP BY d.kind ORDER BY d.kind",
					)
					.all() as { kind: string; versions: string }[]
			).map((row) => [row.kind, String(row.versions).split(",").map(Number).sort()]),
		),
		tasks: (
			db
				.prepare(
					"SELECT json_extract(record, '$.kind') AS kind, json_extract(record, '$.version') AS version, status FROM tasks ORDER BY id",
				)
				.all() as { kind: string; version: number; status: string }[]
		).map((row) => ({ ...row })),
	}));
}

/** The four indexed-string columns exactly as stored: a JSON string literal keeps its quotes, plain text has none. */
function indexedStrings(file: string): Indexed {
	return readOnly(file, (db) => ({
		tasksKind: (db.prepare("SELECT kind FROM tasks ORDER BY id").all() as { kind: string }[]).map((row) => row.kind),
		submissionsRequestId: (
			db.prepare("SELECT request_id FROM submissions ORDER BY id").all() as { request_id: string }[]
		).map((row) => row.request_id),
		documentsKindKey: (
			db.prepare("SELECT kind, key_value FROM documents ORDER BY id").all() as { kind: string; key_value: string }[]
		).map((row) => [row.kind, row.key_value] as [string, string]),
	}));
}

/** sha256 over every dist file of a package (sorted relative path, NUL, bytes, NUL), as the generator digests it. */
function distDigest(dir: string): { files: number; sha256: string } {
	const files: string[] = [];
	const walk = (rel: string): void => {
		for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
			const next = path.join(rel, entry.name);
			if (entry.isDirectory()) walk(next);
			else if (entry.isFile()) files.push(next);
		}
	};
	walk("dist");
	files.sort();
	const hash = createHash("sha256");
	for (const file of files)
		hash
			.update(`${file}\0`)
			.update(fs.readFileSync(path.join(dir, file)))
			.update("\0");
	return { files: files.length, sha256: hash.digest("hex") };
}

let sandbox: string;

/** A fresh file restored from `scenario`'s dump. */
function restored(scenario: Scenario, name: string): string {
	const dir = path.join(sandbox, name, scenario);
	fs.mkdirSync(dir, { recursive: true });
	const file = path.join(dir, "session.sqlite");
	const db = new DatabaseSync(file);
	try {
		db.exec(fs.readFileSync(path.join(FIXTURE, manifest.scenarios[scenario].file), "utf8"));
	} finally {
		db.close();
	}
	return file;
}

/** The generator's probe role on `file`, run by the root SDK; what it did to the file, read as the generator reads it. */
function forward(scenario: Scenario, action: Action): Forward {
	const file = restored(scenario, action);
	const home = path.join(sandbox, "home");
	fs.mkdirSync(home, { recursive: true });
	const before = logicalRows(file);
	const run = spawnSync(
		process.execPath,
		[GENERATOR, "--role", "probe", "--sdk", "180", "--sdk-root", SDK_ROOT, "--db", file, "--action", action],
		{ cwd: "/", encoding: "utf8", timeout: 90_000, env: { PATH: process.env.PATH ?? "", HOME: home, TMPDIR: home } },
	);
	expect(run.status, run.stderr).toBe(0);
	const probe = run.stdout
		.trim()
		.split("\n")
		.map(
			(line) => JSON.parse(line) as { event: string; ok: boolean; step?: string; error?: string; tasksAfter?: unknown },
		)
		.find((event) => event.event === "probe");
	expect(probe, run.stdout).toBeDefined();
	const after = logicalRows(file);
	if (probe?.ok !== true) {
		return { ok: false, step: probe?.step, error: probe?.error, changedTables: changedTables(before, after) };
	}
	return {
		ok: true,
		changedTables: changedTables(before, after),
		storedAfter: storedVersions(file),
		indexedAfter: indexedStrings(file),
		...(probe.tasksAfter === undefined ? {} : { tasksAfter: probe.tasksAfter }),
	};
}

describe("pi-durable storage SDK 1.7.0 wrote, opened by the root SDK 1.8 (goldens restored from fixtures/pi-durable-sdk170)", () => {
	beforeAll(() => {
		sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "pi-durable-sdk170-migration-"));
	});
	afterAll(() => {
		fs.rmSync(sandbox, { recursive: true, force: true });
	});

	it("[QK:PI-DURABLE-SDK170-MIGRATION-INPUTS] each dump is the one the manifest names and restores to what SDK 1.7.0 stored; the root SDK is the 1.8.0 the goldens were read with", () => {
		for (const scenario of ["close", "kill", "surrogate"] as const) {
			const entry = manifest.scenarios[scenario];
			expect(sha256(fs.readFileSync(path.join(FIXTURE, entry.file))), scenario).toBe(entry.sha256);
			const file = restored(scenario, "inputs");
			expect(storedVersions(file), scenario).toEqual(entry.stored);
			expect(indexedStrings(file), scenario).toEqual(entry.indexed);
		}
		const root = JSON.parse(fs.readFileSync(path.join(SDK_ROOT, "package.json"), "utf8")) as { version: string };
		expect(root.version).toBe(manifest.forwardSdk.version);
		expect(distDigest(SDK_ROOT)).toEqual(manifest.forwardSdk.distDigest);
	});

	it("[QK:PI-DURABLE-SDK170-MIGRATION-READ] an open that only reads migrates the file to schema version 3 and rewrites its indexed strings as plain text, a closed and a killed writer alike", () => {
		for (const scenario of ["close", "kill"] as const) {
			expect(forward(scenario, "read"), scenario).toEqual(manifest.scenarios[scenario].read180.forward);
		}
	}, 120_000);

	it("[QK:PI-DURABLE-SDK170-MIGRATION-ABORT] the migrated run the 1.7.0 writer left held is aborted by 1.8, every task ending", () => {
		for (const scenario of ["close", "kill"] as const) {
			expect(forward(scenario, "abort"), scenario).toEqual(manifest.scenarios[scenario].abort180?.forward);
		}
	}, 120_000);

	it("[QK:PI-DURABLE-SDK170-MIGRATION-RESUME] the migrated run resumes under 1.8 until its next generation and the compaction hold at the model", () => {
		for (const scenario of ["close", "kill"] as const) {
			expect(forward(scenario, "resume"), scenario).toEqual(manifest.scenarios[scenario].resume180?.forward);
		}
	}, 120_000);

	it("[QK:PI-DURABLE-SDK170-MIGRATION-SURROGATE-REFUSED] a stored lone surrogate refuses the whole migration at open, by the CHECK's name, and leaves the file as it was", () => {
		const refused = forward("surrogate", "read");
		expect(refused).toEqual(manifest.scenarios.surrogate.read180.forward);
		expect(refused.ok).toBe(false);
		expect(refused.changedTables).toEqual([]);
	}, 60_000);
});
