#!/usr/bin/env node
/**
 * Generator of the SDK 1.11.0 SQLite goldens that `pi-durable-sdk1110-migration.test.ts` opens with the root SDK 1.12,
 * and of the rollback receipts that test cannot make itself because CI never imports SDK 1.11.0 once the root is 1.12.
 * The sdk1100 generator's shape (fixtures/pi-durable-sdk1100), one SDK generation later, plus a write by SDK 1.11.0 after
 * each 1.12.0 step.
 *
 *   node generate.mjs --sdk1110-root <abs dir of an installed @earendil-works/pi-durable 1.11.0 package> \
 *     --sdk1120-root <abs dir of an installed @earendil-works/pi-durable 1.12.0 package> \
 *     --out <abs empty dir outside this repository>
 *
 * Writes `<out>/public/` (the dumps and golden.manifest.json — copy those into this directory) and
 * `<out>/receipt.json` (realpaths, pids, start keys, file hashes, reports: private, never committed).
 *
 * What changes between the two SDKs (inherited from the published packages, not measured here): the SQLite schema
 * stays at version 3 and every definition version this conversation stores stays where it was (pi.live 4, pi.tool 5,
 * pi.generation 3, pi.compaction 1). Whether an SDK 1.12.0 open stores anything SDK 1.11.0 does not take back, by
 * reading and by writing, is what this generator measures.
 *
 * The parent imports no SDK. Every SDK step runs in its own child process that imports exactly one SDK version,
 * the package named by --sdk1110-root or --sdk1120-root and the chord/pi-ai of that same version beside it, through
 * their published exports, so no Node graph ever holds two SDK versions. The model is pi-ai's own faux provider:
 * no network, no credential, no operator path. A child's HOME is inside <out>, its cwd is /, and its environment
 * is PATH, HOME and TMPDIR only.
 *
 * The SDK 1.11.0 writer (public SDK 1.11.0 API only; no row is written by hand) runs one root conversation:
 *   1. one answered turn (request id `sdk1110:1`);
 *   2. a manual compaction whose summarization the model refuses, which leaves `pi.live.compactionFailure`;
 *   3. a second turn (`sdk1110:2`) whose tool call holds, and a second manual compaction whose summarization holds,
 *      so the run, its running tool slot and the running compaction status are all in `pi.live`, beside a
 *      pi.generation and a pi.tool task;
 * and then either closes the Harness normally (`close`) or is SIGKILLed once (`kill`).
 *
 * After the writer is gone, its database file set is copied untouched to <out>/pristine/<scenario>/ and never opened
 * again. Every other step works on its own copy of that pristine set:
 *   derived/     dumped (node:sqlite, read-only) into the public logical dump the CI test restores;
 *   restored/    opened by SDK 1.11.0 and read: its own reading of the pristine file (the rollback target), and
 *                which tables its own open rewrites (crash recovery, so the 1.12 rewrites below have a control);
 *   read1120/    opened by SDK 1.12.0, read, no scheduling started, no work submitted; then by SDK 1.11.0 again;
 *   abort1120/   opened by SDK 1.12.0, which aborts the held run (every task ends), then by SDK 1.11.0 again;
 *   resume1120/  opened by SDK 1.12.0, which resumes scheduling until the next generation and the compaction both
 *                hold at the model and then closes; then opened by SDK 1.11.0.
 *   <step>-back-write/  each step's file as SDK 1.12.0 left it, where SDK 1.11.0 aborts what is left and answers one
 *                new turn. Not covered: a file in which SDK 1.12.0 itself finished a new turn;
 *   control-write/  the same SDK 1.11.0 writes on a pristine copy SDK 1.12.0 never opened;
 *   withdrawn1110/, withdrawn1120/  (close only) what `Conversation.abort()` answers under each SDK with one plain and
 *                one `onAbort: "keep"` followUp queued;
 *   backup-reopen/  a pristine copy opened by SDK 1.11.0 at the end: what restoring a backup returns to.
 * The pristine hashes are taken again at the end to show none of these steps touched them.
 *
 * Not reproducible byte for byte, from two sources that ignore the `now` the Harness is given: the SDK mints the
 * pi.provider session id as a UUIDv7 from the wall clock, and pi-ai's faux provider stamps every assistant message's
 * `api` as `faux:<wall-clock ms>:<Math.random() base 36>`. So each generation's dumps carry their own id and api
 * (and with them the time it ran).
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const VERSIONS = { 1110: "1.11.0", 1120: "1.12.0" };
const HELD = ["close", "kill"];
const SCENARIOS = HELD;
const STEP_MS = 15_000;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../../..");
// The summarization request's system prompt opens with this (SDK 1.11.0 and 1.12.0 harness/compaction.js).
const SUMMARY_PROMPT = "You are a context summarization assistant";
const TOOL = "sdk1110_hold";

const die = (message) => {
	process.stderr.write(`[pi-durable-sdk1110-golden] ${message}\n`);
	process.exit(1);
};
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const messageOf = (error) => (error instanceof Error ? error.message : String(error));
/** A report argument as JSON can carry it: an error by its message, an object with its `error` field so. */
const plain = (value) =>
	value instanceof Error
		? value.message
		: value?.error instanceof Error
			? { ...value, error: value.error.message }
			: value;

function args(argv) {
	const out = {};
	for (let i = 0; i < argv.length; i += 2) {
		const key = argv[i];
		const value = argv[i + 1];
		if (!key?.startsWith("--") || value === undefined) die(`bad argument list: ${argv.join(" ")}`);
		out[key.slice(2)] = value;
	}
	return out;
}

/** The published `import` target of `name`'s `subpath`, from the copy beside the pi-durable package. */
function exportOf(sdkRoot, version, name, subpath) {
	const dir = name === "pi-durable" ? sdkRoot : path.join(path.dirname(sdkRoot), name);
	const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
	if (pkg.name !== `@earendil-works/${name}` || pkg.version !== version) {
		die(`${dir} is ${pkg.name}@${pkg.version}, not @earendil-works/${name}@${version}`);
	}
	const target = pkg.exports?.[subpath]?.import;
	if (typeof target !== "string") die(`${pkg.name} exports no import target for ${subpath}`);
	return { file: fs.realpathSync(path.join(dir, target)), dir: fs.realpathSync(dir), version: pkg.version };
}

function sdkSet(sdkRoot, version) {
	return {
		durable: exportOf(sdkRoot, version, "pi-durable", "."),
		sqlite: exportOf(sdkRoot, version, "pi-durable", "./storage/sqlite/node"),
		context: exportOf(sdkRoot, version, "chord", "./context"),
		ai: exportOf(sdkRoot, version, "pi-ai", "."),
	};
}

/** sha256 over every dist file of the package (sorted relative path + bytes); a content digest without paths. */
function distDigest(dir) {
	const files = [];
	const walk = (rel) => {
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

// ---------------------------------------------------------------- children: one SDK version each
/** The SDK of one version, its faux model and the fixture extension, as both child roles open a Harness. */
async function load(options) {
	const version = VERSIONS[options.sdk];
	if (version === undefined) die(`unknown --sdk ${options.sdk}`);
	const set = sdkSet(options["sdk-root"], version);
	const durable = await import(pathToFileURL(set.durable.file).href);
	const { openNodeSqliteStorage } = await import(pathToFileURL(set.sqlite.file).href);
	const { BACKGROUND_CONTEXT } = await import(pathToFileURL(set.context.file).href);
	const ai = await import(pathToFileURL(set.ai.file).href);
	const context = BACKGROUND_CONTEXT;
	const emit = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
	const faux = ai.fauxProvider({ provider: "faux", models: [{ id: "scripted" }] });
	const models = ai.createModels();
	models.setProvider(faux.provider);
	const reports = [];
	const tool = { holding: () => {} };
	const extension = durable.defineExtension({
		name: "sdk1110-fixture",
		tools: [
			durable.defineTool({
				name: TOOL,
				description: "Holds until its invocation is aborted.",
				parameters: { type: "object", properties: {} },
				execute: async (_args, _api, invocation) => {
					tool.holding();
					await abortOf(invocation.abortSignal);
					throw invocation.abortSignal.reason ?? new Error("aborted");
				},
			}),
		],
	});
	const registry = durable.createRegistry();
	registry.install(extension);
	const open = async (db, clock) =>
		durable.Harness.open(
			await openNodeSqliteStorage(db),
			{
				models,
				registry,
				now: () => clock++,
				// A one-token recent tail: the first answered turn already has something to compact.
				settings: { compaction: { keepRecentTokens: 1 } },
				onReport: (...reported) => reports.push(reported.map(plain)),
			},
			context,
		);
	return { set, durable, ai, context, emit, faux, tool, reports, open };
}

/** Resolves once `signal` aborts; never, without one (the caller's own step timeout then reports a hang). */
function abortOf(signal) {
	return new Promise((resolve) => {
		if (signal === undefined) return;
		if (signal.aborted) resolve();
		else signal.addEventListener("abort", () => resolve(), { once: true });
	});
}

function within(label, promise) {
	return Promise.race([
		promise,
		new Promise((_resolve, reject) =>
			setTimeout(() => reject(new Error(`${label}: no result within ${STEP_MS} ms`)), STEP_MS),
		),
	]);
}

/** Live tasks as the Harness inspects them, without their inputs or checkpoints. */
const tasksOf = (inspection) =>
	inspection.tasks.map(({ record, state }) => ({
		kind: record.kind,
		version: record.version,
		state: state.kind,
		...(state.migrates === undefined ? {} : { migrates: state.migrates }),
		...(state.reason === undefined ? {} : { reason: state.reason }),
	}));

async function closeAndExit(harness, context, emit, reports, faux) {
	try {
		await within("close", harness.close(context));
	} catch (error) {
		emit({ event: "close-hang", error: messageOf(error) });
		process.exit(3);
	}
	emit({ event: "closed", reports, modelCalls: faux.state.callCount });
	process.exit(0);
}

async function seed(options) {
	const { set, durable, ai, context, emit, faux, tool, reports, open } = await load(options);
	if (set.durable.version !== VERSIONS[1110]) die("the writer is SDK 1.11.0 only");
	const timestamp = 1_800_000_000_000;
	let stage = "answer";
	let summaryHolding;
	const summaryHeld = new Promise((resolve) => {
		summaryHolding = resolve;
	});
	const toolHeld = new Promise((resolve) => {
		tool.holding = resolve;
	});
	const reply = async (transcript, streamOptions) => {
		if (String(transcript.messages?.[0]?.content ?? "").startsWith(SUMMARY_PROMPT)) {
			if (stage === "refuse") {
				return ai.fauxAssistantMessage("", {
					stopReason: "error",
					errorMessage: "SDK1110-COMPACTION-REFUSED",
					timestamp,
				});
			}
			summaryHolding();
			await abortOf(streamOptions?.signal);
			return ai.fauxAssistantMessage("", { stopReason: "aborted", errorMessage: "SDK1110-SUMMARY-ABORTED", timestamp });
		}
		if (stage === "answer") return ai.fauxAssistantMessage("SDK1110-ANSWER", { timestamp });
		return ai.fauxAssistantMessage(ai.fauxToolCall(TOOL, {}, { id: "sdk1110-call" }), {
			stopReason: "toolUse",
			timestamp,
		});
	};
	faux.setResponses(Array.from({ length: 16 }, () => reply));

	const harness = await open(options.db, 1_800_000_000_000);
	const root = await harness.root(context, { agent: { model: { provider: "faux", modelId: "scripted" } } });

	const first = await root.submit({ type: "input", content: "SDK1110-HELLO", requestId: "sdk1110:1" }, context);
	const answered = await within("first answer", first.wait(context));
	if (answered.status !== "done") die(`the first turn ended ${JSON.stringify(answered)}`);

	stage = "refuse";
	const refused = await root.compact(undefined, context);
	await within("refused compaction", harness.waitForTask(refused, context));
	const afterRefusal = await harness.snapshot(durable.LiveDoc, root.id, context);
	if (afterRefusal?.compactionFailure?.trigger !== "manual") {
		die(`the refused compaction left ${JSON.stringify(afterRefusal)}`);
	}

	stage = "hold";
	await root.submit({ type: "input", content: "SDK1110-HOLD", requestId: "sdk1110:2" }, context);
	await within("tool hold", toolHeld);
	await root.compact(undefined, context);
	await within("summary hold", summaryHeld);
	const live = await harness.snapshot(durable.LiveDoc, root.id, context);
	emit({
		event: "holding",
		pid: process.pid,
		versions: { durable: set.durable.version },
		live,
		tasks: tasksOf(await harness.inspect(context)),
	});
	if (options.scenario === "kill") {
		setInterval(() => {}, 60_000); // held until the parent kills this process
		return;
	}
	await closeAndExit(harness, context, emit, reports, faux);
}

/**
 * Open a copy, read `pi.live` and the live tasks, optionally write, and close.
 *   --action abort   aborts the root conversation: the first write, after which no task is live;
 *   --action resume  resumes scheduling and waits until the next generation request and the compaction's
 *                    summarization request both hold at the model, then closes with them held.
 * A refusal is the result, not a failure: it names the step and the message.
 */
async function probe(options) {
	let step = "import";
	try {
		const { durable, ai, context, emit, faux, reports, open } = await load(options);
		let answering = false;
		const held = { summary: () => {}, generation: () => {} };
		const bothHeld = Promise.all([
			new Promise((resolve) => {
				held.summary = resolve;
			}),
			new Promise((resolve) => {
				held.generation = resolve;
			}),
		]);
		faux.setResponses(
			Array.from({ length: 16 }, () => async (transcript, streamOptions) => {
				if (answering) return ai.fauxAssistantMessage("SDK1110-BACK-ANSWER", { timestamp: 1_800_000_000_000 });
				if (String(transcript.messages?.[0]?.content ?? "").startsWith(SUMMARY_PROMPT)) held.summary();
				else held.generation();
				await abortOf(streamOptions?.signal);
				return ai.fauxAssistantMessage("", {
					stopReason: "aborted",
					errorMessage: "SDK1110-PROBE-ABORTED",
					timestamp: 1_800_000_000_000,
				});
			}),
		);
		step = "open";
		const harness = await open(options.db, 1_800_000_100_000);
		step = "root";
		const root = await harness.root(context);
		step = "snapshot";
		const live = await harness.snapshot(durable.LiveDoc, root.id, context);
		step = "inspect";
		const tasks = tasksOf(await harness.inspect(context));
		const result = { event: "probe", ok: true, live, tasks };
		if (options.action === "abort") {
			step = "abort";
			await within("abort", root.abort(context));
			step = "snapshot after abort";
			result.liveAfter = await harness.snapshot(durable.LiveDoc, root.id, context);
			step = "inspect after abort";
			result.tasksAfter = tasksOf(await harness.inspect(context));
		}
		if (options.action === "resume") {
			step = "resume";
			harness.resume();
			await within("generation and summary hold", bothHeld);
			step = "snapshot after resume";
			result.liveAfter = await harness.snapshot(durable.LiveDoc, root.id, context);
			step = "inspect after resume";
			result.tasksAfter = tasksOf(await harness.inspect(context));
		}
		if (options.action === "settle-and-turn") {
			// The writes a user who went back would make: end whatever is left, then one new answered turn.
			step = "abort before turn";
			await within("abort", root.abort(context));
			result.tasksAfterAbort = tasksOf(await harness.inspect(context));
			answering = true;
			step = "submit turn";
			const turn = await root.submit({ type: "input", content: "SDK1110-BACK", requestId: "sdk1110:back" }, context);
			step = "turn";
			result.turn = await within("turn", turn.wait(context));
			step = "snapshot after turn";
			result.liveAfter = await harness.snapshot(durable.LiveDoc, root.id, context);
			result.tasksAfter = tasksOf(await harness.inspect(context));
			result.modelCallsForTurn = faux.state.callCount;
		}
		if (options.action === "withdrawn") {
			// One small case: the running input, a queued followUp, and one its sender asked to keep.
			step = "submit queued";
			const running = await root.submit({ type: "input", content: "SDK1110-HOLD", requestId: "sdk1110:2" }, context);
			const plain = await root.submit(
				{ type: "input", content: "SDK1110-PLAIN", whenBusy: "followUp", requestId: "sdk1110:plain" },
				context,
			);
			const keep = await root.submit(
				{ type: "input", content: "SDK1110-KEEP", whenBusy: "followUp", onAbort: "keep", requestId: "sdk1110:keep" },
				context,
			);
			const all = { running, plain, keep };
			const statuses = async () =>
				Object.fromEntries(await Promise.all(Object.entries(all).map(async ([k, s]) => [k, await s.status(context)])));
			result.ids = Object.fromEntries(Object.entries(all).map(([k, s]) => [k, s.id]));
			result.before = { statuses: await statuses(), inbox: await harness.snapshot(durable.InboxDoc, root.id, context) };
			step = "abort";
			const answer = await within("abort", root.abort(context));
			result.abortAnswer = answer === undefined ? null : answer;
			step = "after abort";
			result.after = { statuses: await statuses(), inbox: await harness.snapshot(durable.InboxDoc, root.id, context) };
			result.tasksAfter = tasksOf(await harness.inspect(context));
		}
		step = "close";
		await within("close", harness.close(context));
		emit({ ...result, reports, modelCalls: faux.state.callCount });
	} catch (error) {
		process.stdout.write(`${JSON.stringify({ event: "probe", ok: false, step, error: messageOf(error) })}\n`);
	}
	process.exit(0);
}

// ---------------------------------------------------------------- parent: orchestrate, copy, dump
function startKey(pid) {
	const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
	return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
}

/** One child: `extra` are its role arguments. `onEvent` may return "kill" to SIGKILL the verified spawn handle. */
function runChild(options, extra, onEvent = () => undefined) {
	const home = path.join(options.out, "home");
	fs.mkdirSync(home, { recursive: true });
	const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...extra], {
		cwd: "/",
		env: { PATH: process.env.PATH ?? "", HOME: home, TMPDIR: home },
		stdio: ["ignore", "pipe", "pipe"],
	});
	const events = [];
	let stderr = "";
	let buffer = "";
	const receipt = { argv: extra, pid: child.pid, startKey: startKey(child.pid), events };
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => {
			child.kill("SIGKILL");
			reject(new Error(`${extra.join(" ")}: no result within ${STEP_MS * 4} ms; stderr: ${stderr}`));
		}, STEP_MS * 4);
		child.stderr.on("data", (data) => {
			stderr += data;
		});
		child.stdout.on("data", (data) => {
			buffer += data;
			let newline = buffer.indexOf("\n");
			while (newline >= 0) {
				const event = JSON.parse(buffer.slice(0, newline));
				buffer = buffer.slice(newline + 1);
				events.push(event);
				if (onEvent(event) === "kill") {
					// The one test-owned target: this spawn handle's pid, with its start key unchanged.
					if (event.pid !== child.pid || startKey(child.pid) !== receipt.startKey) {
						child.kill("SIGKILL");
						reject(new Error("kill target does not match the spawned writer"));
						return;
					}
					receipt.killedAt = new Date().toISOString();
					child.kill("SIGKILL");
				}
				newline = buffer.indexOf("\n");
			}
		});
		child.on("exit", (code, signal) => {
			clearTimeout(timer);
			receipt.exit = { code, signal };
			receipt.stderr = stderr;
			receipt.writerGone = !fs.existsSync(`/proc/${child.pid}`) || startKey(child.pid) !== receipt.startKey;
			resolve(receipt);
		});
	});
}

async function runSeed(options, scenario, dir) {
	fs.mkdirSync(dir, { recursive: true });
	const db = path.join(dir, "session.sqlite");
	const argv = [
		"--role",
		"seed",
		"--sdk",
		"1110",
		"--sdk-root",
		options["sdk1110-root"],
		"--scenario",
		scenario,
		"--db",
		db,
	];
	const receipt = await runChild(options, argv, (event) =>
		scenario === "kill" && event.event === "holding" ? "kill" : undefined,
	);
	const expected = scenario === "kill" ? receipt.exit.signal === "SIGKILL" : receipt.exit.code === 0;
	if (!expected || !receipt.writerGone) {
		die(
			`${scenario}: writer ended ${JSON.stringify(receipt.exit)}; events: ${JSON.stringify(receipt.events)}; stderr: ${receipt.stderr}`,
		);
	}
	const holding = receipt.events.find((event) => event.event === "holding");
	if (holding === undefined) die(`${scenario}: the writer never reached its final turn`);
	return { receipt, holding };
}

async function runProbe(options, sdk, db, action = "read") {
	const argv = [
		"--role",
		"probe",
		"--sdk",
		sdk,
		"--sdk-root",
		options[`sdk${sdk}-root`],
		"--db",
		db,
		"--action",
		action,
	];
	const receipt = await runChild(options, argv);
	const result = receipt.events.find((event) => event.event === "probe");
	if (receipt.exit.code !== 0 || result === undefined) {
		die(`probe ${sdk} ${action} ${db}: ${JSON.stringify(receipt.exit)}; stderr: ${receipt.stderr}`);
	}
	return { receipt, result };
}

function copySet(fromDir, toDir, mode) {
	fs.mkdirSync(toDir, { recursive: true });
	const files = {};
	for (const name of fs.readdirSync(fromDir).sort()) {
		const bytes = fs.readFileSync(path.join(fromDir, name));
		fs.writeFileSync(path.join(toDir, name), bytes, { flag: "wx", mode });
		files[name] = { bytes: bytes.length, sha256: sha256(bytes) };
	}
	return files;
}

/** A writable copy of the pristine set, for one SDK open. */
function workingCopy(out, scenario, name) {
	const dir = path.join(out, name, scenario);
	copySet(path.join(out, "pristine", scenario), dir, 0o600);
	return path.join(dir, "session.sqlite");
}

function literal(value) {
	if (value === null) return "NULL";
	if (typeof value === "bigint") return value.toString();
	// Integers arrive as bigint (setReadBigInts); a number is a REAL, and v2 declares no REAL column.
	if (typeof value === "number") throw new Error(`unsupported REAL value ${value}: the v2 schema has no REAL column`);
	if (typeof value === "string") return `'${value.replaceAll("'", "''")}'`;
	if (value instanceof Uint8Array) return `X'${Buffer.from(value).toString("hex")}'`;
	throw new Error(`unsupported SQLite value ${typeof value}`);
}

function readOnly(dbPath, query) {
	const db = new DatabaseSync(dbPath, { readOnly: true });
	try {
		return query(db);
	} finally {
		db.close();
	}
}

/** Every user table's rows in rowid order, integers exact, as one comparable string per table. */
function logicalRows(dbPath) {
	return readOnly(dbPath, (db) => {
		const tables = db
			.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
			.all();
		const out = {};
		for (const { name } of tables) {
			const statement = db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`);
			statement.setReadBigInts(true);
			out[name] = JSON.stringify(statement.all(), (_key, value) => (typeof value === "bigint" ? `${value}n` : value));
		}
		return out;
	});
}

/** Per document kind, the stored revision versions; per live task, its kind, stored version and status. */
function storedVersions(dbPath) {
	return readOnly(dbPath, (db) => ({
		schemaVersion: db.prepare("SELECT version FROM durable_schema WHERE singleton = 1").get()?.version,
		documents: Object.fromEntries(
			db
				.prepare(
					"SELECT json_extract(d.record, '$.kind') AS kind, group_concat(DISTINCT r.version) AS versions FROM documents d JOIN document_revisions r ON r.document_id = d.id GROUP BY d.kind ORDER BY d.kind",
				)
				.all()
				.map((row) => [row.kind, String(row.versions).split(",").map(Number).sort()]),
		),
		tasks: db
			.prepare(
				"SELECT json_extract(record, '$.kind') AS kind, json_extract(record, '$.version') AS version, status FROM tasks ORDER BY id",
			)
			.all()
			.map((row) => ({ ...row })),
	}));
}

/**
 * The four indexed-string columns exactly as stored, in id order. SDK 1.11.0 already stores them as plain text (its
 * schema 3 migration rewrote the JSON string literals); recorded so a later SDK that touches them again shows here.
 */
function indexedStrings(dbPath) {
	return readOnly(dbPath, (db) => ({
		tasksKind: db
			.prepare("SELECT kind FROM tasks ORDER BY id")
			.all()
			.map((row) => row.kind),
		submissionsRequestId: db
			.prepare("SELECT request_id FROM submissions ORDER BY id")
			.all()
			.map((row) => row.request_id),
		documentsKindKey: db
			.prepare("SELECT kind, key_value FROM documents ORDER BY id")
			.all()
			.map((row) => [row.kind, row.key_value]),
	}));
}

/** Logical dump: tables, then rows in rowid order, then indexes, each from sqlite_schema as stored. */
function dump(dbPath, scenario) {
	return readOnly(dbPath, (db) => {
		const schema = db
			.prepare(
				"SELECT type, name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND sql IS NOT NULL ORDER BY rowid",
			)
			.all();
		const lines = [
			`-- @earendil-works/pi-durable ${VERSIONS[1110]} SQLite storage, logical dump, scenario ${scenario}.`,
			"-- Generated by generate.mjs; provenance and hashes live in golden.manifest.json.",
			"BEGIN;",
		];
		for (const row of schema.filter((entry) => entry.type === "table")) lines.push(`${row.sql};`);
		for (const row of schema.filter((entry) => entry.type === "table")) {
			const statement = db.prepare(`SELECT * FROM "${row.name}" ORDER BY rowid`);
			statement.setReadBigInts(true);
			for (const record of statement.all()) {
				const columns = Object.keys(record);
				lines.push(
					`INSERT INTO "${row.name}" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${columns.map((c) => literal(record[c])).join(", ")});`,
				);
			}
		}
		for (const row of schema.filter((entry) => entry.type !== "table")) lines.push(`${row.sql};`);
		lines.push("COMMIT;", "");
		return lines.join("\n");
	});
}

/**
 * Tab-indented JSON with each array of scalars on one line when it fits, as the repository's formatter keeps it. The
 * fit counts the comma that follows the array when it is not its container's last member, as the formatter does.
 */
function formatJson(value) {
	const scalar = String.raw`(?:"(?:[^"\\\n]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)`;
	const array = new RegExp(String.raw`^([^\n]*)\[\n\s*(${scalar}(?:,\n\s*${scalar})*)\n\s*\](,?)`, "gm");
	return `${JSON.stringify(value, null, "\t").replace(array, (whole, head, body, comma) => {
		const line = `${head}[${body.split(/,\n\s*/).join(", ")}]${comma}`;
		return line.replace(/\t/g, "  ").length <= 120 ? line : whole;
	})}\n`;
}

const changedTables = (before, after) =>
	Object.keys({ ...before, ...after }).filter((name) => before[name] !== after[name]);

/** What one SDK made of a file: its live tasks, or the step it refused at and the message. */
const reading = (probe) =>
	probe.result.ok ? { tasks: probe.result.tasks } : { step: probe.result.step, error: probe.result.error };

/** One SDK 1.12.0 step on its own working copy, then SDK 1.11.0 on that same file: the rollback reading. */
async function forwardThenBack(options, out, scenario, name, action) {
	const db = workingCopy(out, scenario, name);
	const before = logicalRows(db);
	const forward = await runProbe(options, "1120", db, action);
	const after = logicalRows(db);
	const step = {
		forward: forward.result.ok
			? {
					ok: true,
					changedTables: changedTables(before, after),
					storedAfter: storedVersions(db),
					indexedAfter: indexedStrings(db),
					...(forward.result.tasksAfter === undefined ? {} : { tasksAfter: forward.result.tasksAfter }),
				}
			: {
					ok: false,
					step: forward.result.step,
					error: forward.result.error,
					changedTables: changedTables(before, after),
				},
	};
	copySet(path.dirname(db), path.join(out, `${name}-back-write`, scenario), 0o600);
	const writeDb = path.join(out, `${name}-back-write`, scenario, "session.sqlite");
	const backBefore = logicalRows(db);
	const back = await runProbe(options, "1110", db);
	step.reopenedBy1110 = { ...reading(back), changedTables: changedTables(backBefore, logicalRows(db)) };
	const writeBefore = logicalRows(writeDb);
	const backWrite = await runProbe(options, "1110", writeDb, "settle-and-turn");
	step.writtenBy1110 = {
		...reading(backWrite),
		...(backWrite.result.ok ? { turn: backWrite.result.turn, tasksAfter: backWrite.result.tasksAfter } : {}),
		changedTables: changedTables(writeBefore, logicalRows(writeDb)),
		storedAfter: storedVersions(writeDb),
	};
	// The documents state that 1.11.0 took these files back: a run where it did not makes no golden.
	if (forward.result.ok) {
		if (!back.result.ok) die(`${scenario} ${name}: SDK 1.11.0 did not reopen: ${JSON.stringify(back.result)}`);
		const turn = backWrite.result.turn;
		if (
			!backWrite.result.ok ||
			turn?.status !== "done" ||
			turn.answer === undefined ||
			backWrite.result.tasksAfter.length
		)
			die(`${scenario} ${name}: SDK 1.11.0 finished no new turn: ${JSON.stringify(backWrite.result)}`);
	}
	return { step, probes: { forward, back, backWrite } };
}

async function generate(options) {
	for (const key of ["sdk1110-root", "sdk1120-root", "out"]) {
		if (!path.isAbsolute(options[key] ?? "")) die(`--${key} must be an absolute path`);
	}
	const out = fs.realpathSync(options.out);
	if (out === REPO || out.startsWith(`${REPO}${path.sep}`)) die("--out must be outside this repository");
	if (fs.readdirSync(out).length > 0) die("--out must be an empty directory");
	options.out = out;
	const sets = {
		1110: sdkSet(options["sdk1110-root"], VERSIONS[1110]),
		1120: sdkSet(options["sdk1120-root"], VERSIONS[1120]),
	};
	const digests = { 1110: distDigest(sets[1110].durable.dir), 1120: distDigest(sets[1120].durable.dir) };
	const publicDir = path.join(out, "public");
	fs.mkdirSync(publicDir);
	const receipt = {
		generatedAt: new Date().toISOString(),
		node: process.version,
		generatorSha256: sha256(fs.readFileSync(fileURLToPath(import.meta.url))),
		sdk: sets,
		distDigest: digests,
		scenarios: {},
	};
	const sdkOf = (version) => ({
		package: "@earendil-works/pi-durable",
		version: VERSIONS[version],
		siblings: {
			"@earendil-works/chord": sets[version].context.version,
			"@earendil-works/pi-ai": sets[version].ai.version,
		},
		distDigest: digests[version],
	});
	const manifest = {
		schemaVersion: 1,
		subject:
			"pi-durable SQLite storage (schema version 3) written by SDK 1.11.0 mid-run (close, kill), restored by pi-durable-sdk1110-migration.test.ts and opened by the root SDK 1.12",
		generator: "generate.mjs (run it with --sdk1110-root, --sdk1120-root and --out; see its header)",
		sdk: sdkOf(1110),
		// Generation-time only: the SDK that made the forward and rollback receipts below. CI reads them, never this SDK.
		forwardSdk: sdkOf(1120),
		scenarios: {},
	};
	const forbidden = [out, os.homedir(), REPO, os.userInfo().username].filter((s) => s.length > 2);
	for (const scenario of SCENARIOS) {
		const live = path.join(out, "live", scenario);
		const { receipt: run, holding } = await runSeed(options, scenario, live);
		run.pristine = copySet(live, path.join(out, "pristine", scenario), 0o400);
		const derived = workingCopy(out, scenario, "derived");
		const sql = dump(derived, scenario);
		const stored = storedVersions(derived);
		const indexed = indexedStrings(derived);
		if (sql.length === 0 || forbidden.some((needle) => sql.includes(needle))) {
			die(`${scenario}: the dump is empty or carries a host-specific string; refusing to write it`);
		}
		if (stored.schemaVersion !== 3)
			die(`${scenario}: SDK ${VERSIONS[1110]} wrote schema version ${stored.schemaVersion}, not 3`);

		// The 1.11.0 reader on its own pristine file: the state a rollback returns to, and what its own open rewrites.
		const restoredDb = workingCopy(out, scenario, "restored");
		const beforeRestore = logicalRows(restoredDb);
		const restored = await runProbe(options, "1110", restoredDb);
		if (!restored.result.ok)
			die(`${scenario}: SDK 1.11.0 refused its own pristine file: ${JSON.stringify(restored.result)}`);
		const restoreChanged = changedTables(beforeRestore, logicalRows(restoredDb));
		const live1110 = restored.result.live;
		if (HELD.includes(scenario) && (live1110?.compactionFailure?.trigger !== "manual" || live1110.run === undefined)) {
			die(`${scenario}: the 1.11.0 pi.live is not the mid-run state this golden needs: ${JSON.stringify(live1110)}`);
		}

		const steps = {};
		// Control: SDK 1.11.0 makes the same writes on its own pristine copy, never opened by 1.12.0.
		const control = await runProbe(options, "1110", workingCopy(out, scenario, "control-write"), "settle-and-turn");
		steps.controlWrite = { ...reading(control), turn: control.result.turn, tasksAfter: control.result.tasksAfter };
		if (scenario === "close") {
			steps.withdrawn = {};
			for (const sdk of ["1110", "1120"]) {
				const seen = await runProbe(options, sdk, workingCopy(out, scenario, `withdrawn${sdk}`), "withdrawn");
				steps.withdrawn[sdk] = seen.result;
			}
		}
		const probes = { restored };
		const record = async (name, action) => {
			const { step, probes: pair } = await forwardThenBack(options, out, scenario, name, action);
			steps[name] = step;
			probes[`${name}:forward`] = pair.forward;
			probes[`${name}:back`] = pair.back;
			probes[`${name}:back-write`] = pair.backWrite;
		};
		// An SDK 1.12.0 open that reads and starts no scheduling, then SDK 1.11.0 on the same file.
		await record("read1120", "read");
		if (HELD.includes(scenario)) {
			if (!steps.read1120.forward.ok)
				die(`${scenario}: SDK 1.12.0 refused the golden: ${JSON.stringify(steps.read1120.forward)}`);
			// The first SDK 1.12.0 write (an abort of the held run), then SDK 1.11.0 on the same file.
			await record("abort1120", "abort");
			if (!steps.abort1120.forward.ok)
				die(`${scenario}: the 1.12.0 abort failed: ${JSON.stringify(steps.abort1120.forward)}`);
			// SDK 1.12.0 resumes the run and closes with a generation held, then SDK 1.11.0 on the same file.
			await record("resume1120", "resume");
			if (!steps.resume1120.forward.ok)
				die(`${scenario}: the 1.12.0 resume failed: ${JSON.stringify(steps.resume1120.forward)}`);
		}

		const file = `sdk1110-${scenario}.sql`;
		fs.writeFileSync(path.join(publicDir, file), sql);
		Object.assign(run, { holding, dump: { file, sha256: sha256(sql), stored, indexed }, probes });
		receipt.scenarios[scenario] = run;
		manifest.scenarios[scenario] = {
			file,
			sha256: sha256(sql),
			stored,
			indexed,
			// SDK 1.11.0's own reading of its pristine file (the oracle the 1.12 reading is compared with).
			live1110,
			tasks1110: restored.result.tasks,
			pristineReopenedBy1110: { changedTables: restoreChanged },
			...steps,
		};
	}
	// The pristine copies were never opened: re-hash them after every probe to prove it.
	for (const scenario of SCENARIOS) {
		const run = receipt.scenarios[scenario];
		const again = {};
		for (const name of Object.keys(run.pristine)) {
			const bytes = fs.readFileSync(path.join(out, "pristine", scenario, name));
			again[name] = { bytes: bytes.length, sha256: sha256(bytes) };
		}
		if (JSON.stringify(again) !== JSON.stringify(run.pristine))
			die(`${scenario}: a pristine copy changed after the probes`);
		run.pristineAfterProbes = again;
		const backup = await runProbe(options, "1110", workingCopy(out, scenario, "backup-reopen"));
		if (
			!backup.result.ok ||
			JSON.stringify(backup.result.tasks) !== JSON.stringify(manifest.scenarios[scenario].tasks1110)
		)
			die(`${scenario}: the backup copy no longer reads as it did: ${JSON.stringify(backup.result)}`);
		run.backupReopen = backup.result;
	}
	const text = formatJson(manifest);
	if (forbidden.some((needle) => text.includes(needle)))
		die("the manifest carries a host-specific string; refusing to write it");
	fs.writeFileSync(path.join(publicDir, "golden.manifest.json"), text);
	fs.writeFileSync(path.join(out, "receipt.json"), `${JSON.stringify(receipt, null, "\t")}\n`);
	process.stdout.write(`${JSON.stringify(manifest.scenarios, null, "\t")}\n`);
}

const options = args(process.argv.slice(2));
if (options.role === "seed") await seed(options);
else if (options.role === "probe") await probe(options);
else await generate(options);
