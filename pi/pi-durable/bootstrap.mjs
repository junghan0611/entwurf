#!/usr/bin/env node
// Durable host bootstrap for Entwurf's pi-durable contact (#129). PACKAGED: this file ships in the
// package `files`, and every Entwurf module it imports is the COMPILED closure that ships beside it
// (`mcp/entwurf-bridge/dist/…`) — an installed package never imports checkout TypeScript. The bridge
// the contact spawns is derived from that same closure, never from argv. A checkout runs it the same
// way, after `pnpm run build-bridge`; `plugins/pi-durable/bootstrap.mjs` re-exports this file.
//
// The same shape as upstream `experimental/durable/main.ts` (parse, open, run the TUI, close),
// with these differences:
// - Entwurf's tools-only extension is handed to `openDurable`;
// - a NEW session is opened with an explicit model and an explicit width, never a default (below);
// - the citizen is born once `openDurable` returns, with the owned runtime's `submitToRoot` so its
//   doorbell can announce mail to the root conversation, and its `onFailed` so a session that
//   fails and closes itself retires that doorbell at once;
// - a launcher's first input, when given, is admitted to the root ONCE, after that birth;
// - the TUI is handed the native view with the garden id on every conversation label
//   (`withGardenIdentity`);
// - every open takes the owner fence (#157 B3) — built once here from the compiled closure — inside
//   the session directory before its native lease; a refusal opens nothing.
// Nothing of the native registry, controller or TUI is rebuilt here.
//
// The durable app itself is this package's CARRIER (./carrier/, emitted from Entwurf's owned source
// pi/pi-durable/src — upstream publishes no experimental app), and it runs under the carrier's resolver,
// which maps the app's pi-coding-agent internals to the published package the carrier resolves.
// `entwurf pi-durable` (run.sh) verifies the carrier and its SDK set (pi-durable-runtime.ts) and
// execs:
//
//   node --import <entwurf>/pi/pi-durable/carrier-resolver.mjs \
//        <entwurf>/pi/pi-durable/bootstrap.mjs \
//        --provider <provider> --model <model id> --width task-wide [--entwurf-bootstrap <json>]
//   ... bootstrap.mjs --continue
//   ... bootstrap.mjs --resume
//   ... bootstrap.mjs --session <native id>
//
// Explicit means the native API, not a vendor argv: upstream's durable main takes only
// `--continue`, so `--provider`/`--model` reach pi's own `findInitialAgentModel` through the
// owned runtime's `model` option, for a new session only, and an unresolvable pair fails the open
// before any citizen is born (the native session directory may already exist by then). The model
// must be one registered catalog model of that provider, named by its canonical id or by
// `id:<level>` as pi's own parser reads a thinking level: a typo, a partial or case-variant match, a
// provider-prefixed id or an unregistered custom-id fallback is refused by the owned runtime as
// `explicit-model-not-exact`, before the birth and the first input.
// `--width task-wide` is the one width: no tool filter, so the model is offered exactly the tools
// the installed extensions register. It is a statement of what is OFFERED, not an approval or
// sandbox policy; the native app has no approval prompt, so a narrower width would be a sibling
// that can never reach its task's tools, and none is offered.
// `--entwurf-bootstrap` is the existing fixed `{v,task}` payload grammar (lib/bootstrap-payload.ts,
// read-only reuse): unknown keys — a target or a nonce included — are refused; the caller's
// address rides the process env only.
// `--continue` opens the newest session for this directory as upstream does (not a chosen
// record), so every flag that only a new session can honour is refused beside it by name.
// `--session <native id>` (#157 G3 B-L1) reopens exactly that native session of this directory as it
// was saved, through the owned runtime's `session` option, with no interactive session picker or
// picker-specific TTY check; the normal TUI still runs. The id is the native session directory name, never a garden id: a native CLI selector, not an address. It is
// held to the owned `isSessionName` grammar before operator-native module evaluation, TUI load, open
// or birth; that scope is lexical (the selection stays under this cwd's session root by name), not
// physical symlink confinement. A well-formed id this directory does not hold is the runtime's own
// refusal, after the TUI module loads and before any TUI runs. `--continue`, `--resume` and
// `--session` are mutually exclusive, and every new-session flag is refused beside each of them.
//
// `--native-module <absolute file>` (#130 P2) names ONE operator module, for a new, a continued, a
// resumed or a named session. It is an ordinary ES module: its own top-level evaluation (top-level await included) is
// its initialization, and its default export is a native durable Extension, handed to `openDurable`
// by reference after the contact. Initialization runs before the TUI or the runtime is imported —
// the runtime creates the provider runtime before it installs any extension (carrier/runtime.js
// 153-159), so an extension object cannot carry an environment phase. Entwurf checks only what the
// ingress needs: a default export object with a name, no extension name the app installs itself (a
// same-name install REPLACES), and no tool name of the contact or of recall. Every other field is the native
// registry's to validate. The module is trusted operator code: the identity carriers and the
// process directory are compared across its initialization and a change is refused by name — a
// mistake guard, not a sandbox, and nothing is rolled back. Nothing is discovered: no ambient or
// default directory, setting, environment variable or profile names a module.
//
// `--native-module-dir <absolute directory>` (#134) is the paired form, exclusive with the file
// ingress: the operator-named directory is read ONCE, top level only, and a name is a module exactly
// when it matches `*.extension.mjs` and does not start with a dot. Every other name (helpers, tests,
// subdirectories, directory symlinks) is ignored unopened; a matching name must resolve to a regular
// file. The modules initialize one by one in byte-wise name order, each under the same guards; two
// modules naming one extension or one tool are refused by name, because the native registry would
// REPLACE the first extension or keep both tools. A refusal at module k leaves modules before it
// evaluated: nothing is rolled back. No watch, no recursion, nothing persisted.
//
// `--entwurf-adopt <json>` (#157 B3 I-3) opens the one native session a parent reserved for this process. The
// payload is closed: exactly `{v:1, gardenId, metaRoot, sourceGeneration}`, and any other key or value is refused. It
// is exclusive with `--continue`, `--resume`, `--session` and every new-session flag. The garden record under
// `metaRoot` is the address. Its native session id is the session, held to the same grammar as `--session`.
// Before anything loads, the four `ENTWURF_META_*_DIR` values this process actually received must be `metaRoot`'s
// standard children (the launch's fixed projection). The contact's roots are those four, whatever a seam passes.
// The open takes the adoption fence of that context, which re-reads the record and its location inside its own
// holds. The selection read here is never handed to the fence as evidence.
//
// Without that resolver the carrier's first pi-coding-agent internal import fails by name (an
// unsupported entwurf-pi-dist: URL scheme), and that failure is the honest one.
import { readdirSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { decodeBootstrapPayload } from "../../mcp/entwurf-bridge/dist/pi-extensions/lib/bootstrap-payload.js";
import { readAddressableMetaIdentity } from "../../mcp/entwurf-bridge/dist/pi-extensions/lib/meta-session.js";
import { createPiDurableOwnerFence } from "../../mcp/entwurf-bridge/dist/pi-extensions/lib/pi-durable-owner-fence.js";
import {
	closeAll,
	createPiDurableContact,
	failAfterCleanup,
	PI_DURABLE_BACKEND,
	PI_DURABLE_EXTENSION_NAME,
	PI_DURABLE_TOOL_NAMES,
	piDurableGardenIds,
	withGardenIdentity,
} from "../../mcp/entwurf-bridge/dist/pi-extensions/meta-bridge-pi-durable.js";

import recall from "./extensions/entwurf-recall.mjs";

const RUNTIME = "./carrier/runtime.js";
const TUI = "./carrier/tui.js";
const SESSIONS = "./carrier/sessions.js";
/** The session-name grammar alone: no imports and no I/O, so reading it loads nothing an operator module may prepare. */
const SESSION_NAME = "./carrier/session-name.js";

/**
 * The owner fence every ordinary open of this process hands the runtime (#157 B3); an adoption hands its own (below).
 * Building it reads and writes nothing.
 */
const OWNER_FENCE = createPiDurableOwnerFence();

/** The entwurf-bridge of THIS package closure: the one the contact spawns as its MCP hand. */
export const PACKAGED_BRIDGE_ENTRY = fileURLToPath(
	new URL("../../mcp/entwurf-bridge/dist/mcp/entwurf-bridge/src/index.js", import.meta.url),
);

/** Flags that take a value. Anything else but `--continue`/`-c` and `--resume` is an unknown argument — a
 * bridge entry included: the launch argv cannot point the contact at another bridge. */
const VALUE_FLAGS = [
	"--provider",
	"--model",
	"--width",
	"--entwurf-bootstrap",
	"--native-module",
	"--native-module-dir",
	"--session",
	"--entwurf-adopt",
];
/** Flags only a NEW session can honour. */
const FRESH_ONLY_FLAGS = ["--provider", "--model", "--width", "--entwurf-bootstrap"];
/** The closed adopt context's keys, sorted: nothing else rides it (#157 B3 I-3). */
const ADOPT_KEYS = ["gardenId", "metaRoot", "sourceGeneration", "v"];
/** Each contact root of an adoption: the env name its launch carries it in, and its standard child of `metaRoot`. */
const ADOPT_ROOTS = {
	sessionsDir: ["ENTWURF_META_SESSIONS_DIR", "meta-sessions"],
	mailboxDir: ["ENTWURF_META_MAILBOX_DIR", "meta-mailbox"],
	sendersDir: ["ENTWURF_META_SENDERS_DIR", "meta-senders"],
	receiversDir: ["ENTWURF_META_RECEIVERS_DIR", "meta-receivers"],
};

/**
 * Extension names the durable app installs itself — the contact, recall, then the carrier's own
 * (`coding-tools` pi-durable/tools, `pi-prompt` carrier/prompt.js:70, `subagent`
 * carrier/subagent.js:25). The native registry REPLACES an installed extension of the same name.
 */
const RESERVED_EXTENSION_NAMES = [PI_DURABLE_EXTENSION_NAME, recall.name, "coding-tools", "pi-prompt", "subagent"];
/** Tool names Entwurf's own extensions register: the contact's, then recall's. */
const RESERVED_TOOL_NAMES = [...PI_DURABLE_TOOL_NAMES, ...recall.tools.map((tool) => tool.name)];
/** A directory entry that is an operator module: `*.extension.mjs`, not a dotfile. */
const MODULE_ENTRY = /^[^.].*\.extension\.mjs$/;
/** The identity carriers a module's initialization must leave as it found them, every ENTWURF_* included. */
const IDENTITY_KEYS = ["PI_SESSION_ID", "PI_CODING_AGENT_DIR", "HOME"];

/** A refusal with a stable name first, so a launcher and an operator can tell the repairs apart. */
function refuse(reason, detail) {
	return Object.assign(new Error(`${reason}: ${detail}`), { reason });
}

const nonEmpty = (value) => typeof value === "string" && value.trim().length > 0;

const messageOf = (error) => (error instanceof Error ? error.message : String(error));

/**
 * `--entwurf-adopt`'s closed context, decoded before anything loads. The key set and `v` are this grammar's own.
 * The garden id, the generation and the absolute root are the adoption fence's checks, run here by building the
 * fence, which reads and writes nothing.
 */
function decodeAdoptContext(text) {
	let value;
	try {
		value = JSON.parse(text);
	} catch (error) {
		throw Object.assign(refuse("adopt-context-invalid", "--entwurf-adopt is not JSON"), { cause: error });
	}
	if (
		typeof value !== "object" ||
		value === null ||
		Array.isArray(value) ||
		Object.keys(value).sort().join(",") !== ADOPT_KEYS.join(",")
	) {
		throw refuse("adopt-context-invalid", "--entwurf-adopt is exactly {v, gardenId, metaRoot, sourceGeneration}");
	}
	if (value.v !== 1) throw refuse("adopt-context-invalid", "--entwurf-adopt is version 1");
	const { gardenId, metaRoot, sourceGeneration } = value;
	let fence;
	try {
		fence = createPiDurableOwnerFence({ adoption: { gardenId, metaRoot, sourceGeneration } });
	} catch (error) {
		throw Object.assign(refuse("adopt-context-invalid", messageOf(error)), { cause: error });
	}
	return { gardenId, metaRoot, sourceGeneration, fence };
}

/** An adoption's contact roots: the standard children of its `metaRoot`, the shape the parent's reserve required. */
function adoptRoots(metaRoot) {
	return Object.fromEntries(Object.entries(ADOPT_ROOTS).map(([key, [, child]]) => [key, join(metaRoot, child)]));
}

/** The four meta roots this process actually received must be the context's; no ambient root stands in for them. */
function requireAdoptRootEnv(metaRoot) {
	const mismatched = Object.values(ADOPT_ROOTS)
		.filter(([name, child]) => process.env[name] !== join(metaRoot, child))
		.map(([name]) => name);
	if (mismatched.length > 0) {
		throw refuse("adopt-root-mismatch", `${mismatched.join(", ")} must be the standard children of ${metaRoot}`);
	}
}

/** The native session the garden record names. The record is the address, read through the addressable reader. */
function adoptedSession({ gardenId, metaRoot }) {
	let record;
	try {
		record = readAddressableMetaIdentity(gardenId, join(metaRoot, ADOPT_ROOTS.sessionsDir[1]));
	} catch (error) {
		throw Object.assign(refuse("adopt-record-unaddressable", `${gardenId}: ${messageOf(error)}`), { cause: error });
	}
	if (record.backend !== PI_DURABLE_BACKEND) {
		throw refuse("adopt-record-not-pi-durable", `${gardenId} is a ${record.backend} record`);
	}
	return record.nativeSessionId;
}

/** The identity carriers present now: names and values, compared in memory and never printed. */
function identitySnapshot() {
	return Object.fromEntries(
		Object.entries(process.env).filter(([key]) => IDENTITY_KEYS.includes(key) || key.startsWith("ENTWURF_")),
	);
}

/** Keys changed, added or removed between two snapshots, sorted. */
function identityChanges(before, after) {
	return [...new Set([...Object.keys(before), ...Object.keys(after)])]
		.filter((key) => before[key] !== after[key])
		.sort();
}

/** The operator's module path: absolute, resolving to a regular file. Decided before anything loads. */
function nativeModuleFile(value) {
	if (!isAbsolute(value))
		throw refuse("native-module-path-not-absolute", `--native-module takes an absolute path, got ${value}`);
	let file;
	try {
		file = realpathSync(value);
	} catch (error) {
		throw Object.assign(refuse("native-module-path-invalid", `${value} does not resolve`), { cause: error });
	}
	if (!statSync(file).isFile()) throw refuse("native-module-path-invalid", `${value} is not a regular file`);
	return file;
}

/**
 * The operator's module directory: absolute, resolving to a directory, read once at the top level. The
 * matching entries in byte-wise name order, each resolved to a regular file and none twice. Decided
 * before anything loads.
 */
function nativeModuleDirFiles(named) {
	if (!isAbsolute(named))
		throw refuse("native-module-path-not-absolute", `--native-module-dir takes an absolute path, got ${named}`);
	let dir;
	try {
		dir = realpathSync(named);
	} catch (error) {
		throw Object.assign(refuse("native-module-path-invalid", `${named} does not resolve`), { cause: error });
	}
	if (!statSync(dir).isDirectory()) throw refuse("native-module-path-invalid", `${named} is not a directory`);
	const names = readdirSync(dir)
		.filter((name) => MODULE_ENTRY.test(name))
		.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
	if (names.length === 0) {
		throw refuse("native-module-dir-empty", `${named} holds no *.extension.mjs module at its top level`);
	}
	const seen = new Map();
	return names.map((name) => {
		let file;
		try {
			file = realpathSync(join(dir, name));
		} catch (error) {
			throw Object.assign(refuse("native-module-path-invalid", `${name} in ${named} does not resolve`), {
				cause: error,
			});
		}
		if (!statSync(file).isFile()) {
			throw refuse(
				"native-module-path-invalid",
				`${name} in ${named} matches *.extension.mjs but is not a regular file`,
			);
		}
		if (seen.has(file)) {
			throw refuse("native-module-dir-duplicate-target", `${seen.get(file)} and ${name} in ${named} are the same file`);
		}
		seen.set(file, name);
		return file;
	});
}

/** The module's default export, checked only for what the ingress needs and returned BY REFERENCE. */
function nativeExtensionOf(extension, file) {
	if (typeof extension === "function") {
		throw refuse(
			"native-module-export-invalid",
			`${file} exports a function by default — a classic ExtensionAPI factory is not a native durable extension; export the Extension object ({ name, tools?, … })`,
		);
	}
	if (typeof extension !== "object" || extension === null || Array.isArray(extension)) {
		throw refuse("native-module-export-invalid", `${file} has no default export object`);
	}
	if (!nonEmpty(extension.name)) throw refuse("native-module-export-invalid", `${file}'s default export has no name`);
	if (RESERVED_EXTENSION_NAMES.includes(extension.name)) {
		throw refuse(
			"native-module-name-reserved",
			`${file} names its extension ${extension.name}, which the durable app installs itself; the same name would replace it`,
		);
	}
	const taken = (Array.isArray(extension.tools) ? extension.tools : [])
		.map((tool) => tool?.name)
		.filter((name) => RESERVED_TOOL_NAMES.includes(name));
	if (taken.length > 0) {
		throw refuse("native-module-name-reserved", `${file} registers ${taken.join(", ")}, Entwurf's own tool name`);
	}
	return extension;
}

/**
 * Initialize the operator's module and return its native Extension. The identity carriers and the
 * process directory are read BEFORE its first line runs and compared once its evaluation completes.
 */
async function loadNativeModule(file) {
	const before = identitySnapshot();
	const cwd = process.cwd();
	let namespace;
	try {
		namespace = await import(pathToFileURL(file).href);
	} catch (error) {
		throw Object.assign(
			refuse("native-module-import-failed", `${file}: ${error instanceof Error ? error.message : String(error)}`),
			{ cause: error },
		);
	}
	const changed = identityChanges(before, identitySnapshot());
	if (changed.length > 0) {
		throw refuse(
			"native-module-env-identity-changed",
			`initializing ${file} changed ${changed.join(", ")}; a module sets its own environment, never an identity carrier`,
		);
	}
	if (process.cwd() !== cwd) {
		throw refuse("native-module-cwd-changed", `initializing ${file} moved the process out of ${cwd}`);
	}
	return nativeExtensionOf(namespace.default, file);
}

/**
 * Initialize the operator's modules in order. A later module that names an extension or a tool an
 * earlier one already did is refused by name: the native registry would replace that extension, or keep
 * both tools, without a word.
 */
async function loadNativeModules(files) {
	const extensions = [];
	const owners = new Map();
	for (const file of files) {
		const extension = await loadNativeModule(file);
		const names = [
			`extension ${extension.name}`,
			...(Array.isArray(extension.tools) ? extension.tools : []).map((tool) => `tool ${tool?.name}`),
		];
		for (const name of names) {
			if (owners.has(name)) {
				throw refuse("native-module-name-duplicate", `${file} and ${owners.get(name)} both name ${name}`);
			}
		}
		for (const name of names) owners.set(name, file);
		extensions.push(extension);
	}
	return extensions;
}

/**
 * Open the durable app with the contact installed, then birth the citizen and arm its doorbell on
 * the root conversation, then admit the first input (when given) to the root once. On any failure
 * the contact is told why (waiting tools reject by name), everything opened is closed again, and a
 * cleanup failure is reported beside the cause instead of replacing it.
 *
 * `model` and `firstInput` apply to a new session only; with `continueSession` they are refused
 * before anything opens. `contact` carries extra `createPiDurableContact` options (explicit garden
 * roots; tests also pass a connector). `open` replaces the runtime's `openDurable` for tests.
 * `bridgeEntry` defaults to this package's own compiled bridge; only a programmatic caller (the
 * checkout-only gates, which drive a private bundle) passes another one — never the launch argv.
 * `extensions` are the operator's native extensions (`--native-module` or `--native-module-dir`),
 * installed after the contact and recall, by reference. Recall (`extensions/entwurf-recall.mjs`) is part of every
 * open — new, continued, chosen, named or adopted — with nothing to turn on.
 * `adopt` is a decoded `--entwurf-adopt` context (#157 B3 I-3). Its fence admits the open, in place of the ordinary
 * one, and its `metaRoot`'s four standard roots are the contact's, spread last so no seam replaces them.
 *
 * @param {{
 *   bridgeEntry?: string,
 *   continueSession?: boolean,
 *   session?: string,
 *   cwd?: string,
 *   model?: { provider: string, model: string },
 *   firstInput?: string,
 *   extensions?: readonly object[],
 *   contact?: Record<string, unknown>,
 *   adopt?: { gardenId: string, metaRoot: string, sourceGeneration: string, fence: object },
 *   open?: (options: { cwd: string, continueSession: boolean, session?: string, extensions: readonly object[], model?: { provider: string, model: string }, fence: object }) => Promise<any>,
 * }} options
 * @returns {Promise<{ durable: any, contact: any, attachment: { gardenId: string } & Record<string, any>, firstInput?: any, close(): Promise<void> }>}
 *   (stated, because the compiled closure carries no declarations: a cleanup path that rethrows
 *   through `failAfterCleanup` never resolves)
 */
export async function openDurableCitizen({
	bridgeEntry = PACKAGED_BRIDGE_ENTRY,
	continueSession = false,
	session,
	cwd = process.cwd(),
	model,
	firstInput,
	extensions = [],
	contact: contactOptions = {},
	adopt,
	open,
}) {
	if (continueSession && (model !== undefined || firstInput !== undefined)) {
		throw refuse(
			"fresh-only-argument-with-continue",
			"an explicit model and a first input apply only to a new session; a continued session is reopened as it was saved",
		);
	}
	if (session !== undefined && (continueSession || model !== undefined || firstInput !== undefined)) {
		throw refuse(
			"fresh-only-argument-with-resume",
			"a chosen session is reopened as it was saved: no --continue, explicit model or first input",
		);
	}
	if (model !== undefined && !(nonEmpty(model.provider) && nonEmpty(model.model))) {
		throw refuse("explicit-model-incomplete", "an explicit model names both its provider and its model id");
	}
	if (firstInput !== undefined && !nonEmpty(firstInput)) {
		throw refuse("first-input-empty", "a first input is a non-empty task");
	}
	const openDurable = open ?? (await import(RUNTIME)).openDurable;
	const fence = adopt === undefined ? OWNER_FENCE : adopt.fence;
	const contact = createPiDurableContact({
		...contactOptions,
		bridgeEntry,
		...(adopt === undefined ? {} : adoptRoots(adopt.metaRoot)),
	});
	let durable;
	try {
		durable = await openDurable({
			cwd,
			continueSession,
			...(session === undefined ? {} : { session }),
			extensions: [contact.extension, recall, ...extensions],
			...(model === undefined ? {} : { model }),
			fence,
		});
	} catch (error) {
		contact.fail(error);
		throw error;
	}
	let attachment;
	try {
		attachment = await contact.attach(durable.view.current().session, {
			submitToRoot: durable.submitToRoot,
			onFailed: durable.onFailed,
		});
	} catch (error) {
		return failAfterCleanup(
			error,
			() => contact.close(),
			() => durable.close(),
		);
	}
	// After the birth, so a callback the input asks for finds a citizen. Admission, not the answer:
	// the turn runs under the TUI. A refused admission is the cause, never a notice.
	let first;
	if (firstInput !== undefined) {
		try {
			first = await durable.submitToRoot({
				type: "input",
				content: firstInput,
				requestId: `entwurf-first-input:${attachment.gardenId}`,
			});
		} catch (error) {
			return failAfterCleanup(
				error,
				() => contact.close(),
				() => durable.close(),
			);
		}
	}
	let closing;
	return {
		durable,
		contact,
		attachment,
		...(first === undefined ? {} : { firstInput: first }),
		close() {
			closing ??= closeAll(
				() => contact.close(),
				() => durable.close(),
			);
			return closing;
		},
	};
}

function parseArgs(argv) {
	let continueSession = false;
	let resume = false;
	const values = new Map();
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--continue" || arg === "-c") {
			continueSession = true;
			continue;
		}
		if (arg === "--resume") {
			resume = true;
			continue;
		}
		if (!VALUE_FLAGS.includes(arg)) throw new Error(`Unknown argument: ${arg}`);
		if (values.has(arg)) throw refuse("argument-repeated", `${arg} is given more than once`);
		const value = argv[++i];
		if (value === undefined || value === "" || value.startsWith("-")) {
			throw refuse("argument-value-missing", `${arg} needs a value`);
		}
		values.set(arg, value);
	}
	if (resume && continueSession) {
		throw refuse(
			"resume-continue-exclusive",
			"--resume chooses a session and --continue opens the newest one; give one of them",
		);
	}
	const session = values.get("--session");
	if (session !== undefined && continueSession) {
		throw refuse(
			"session-continue-exclusive",
			"--session names the session to reopen and --continue opens the newest one; give one of them",
		);
	}
	if (session !== undefined && resume) {
		throw refuse(
			"session-resume-exclusive",
			"--session names the session to reopen and --resume chooses one from a list; give one of them",
		);
	}
	const fresh = FRESH_ONLY_FLAGS.filter((flag) => values.has(flag));
	const adoptArg = values.get("--entwurf-adopt");
	if (adoptArg !== undefined) {
		const others = [
			...(continueSession ? ["--continue"] : []),
			...(resume ? ["--resume"] : []),
			...(session === undefined ? [] : ["--session"]),
			...fresh,
		];
		if (others.length > 0) {
			throw refuse(
				"adopt-exclusive",
				`${others.join(", ")} cannot be given with --entwurf-adopt: an adoption opens exactly the reserved session`,
			);
		}
	}
	const adopt = adoptArg === undefined ? undefined : decodeAdoptContext(adoptArg);
	if (session !== undefined && fresh.length > 0) {
		throw refuse(
			"fresh-only-argument-with-session",
			`${fresh.join(", ")} apply only to a new session; --session reopens the named session as it was saved`,
		);
	}
	if (resume && fresh.length > 0) {
		throw refuse(
			"fresh-only-argument-with-resume",
			`${fresh.join(", ")} apply only to a new session; --resume reopens the chosen session as it was saved`,
		);
	}
	if (continueSession && fresh.length > 0) {
		throw refuse(
			"fresh-only-argument-with-continue",
			`${fresh.join(", ")} apply only to a new session; --continue reopens this directory's newest session as it was saved`,
		);
	}
	const moduleArg = values.get("--native-module");
	const dirArg = values.get("--native-module-dir");
	if (moduleArg !== undefined && dirArg !== undefined) {
		throw refuse(
			"native-module-ingress-exclusive",
			"--native-module and --native-module-dir are two forms of one ingress; name the file or the directory",
		);
	}
	const nativeModule =
		moduleArg !== undefined
			? { nativeModules: [nativeModuleFile(moduleArg)] }
			: dirArg !== undefined
				? { nativeModules: nativeModuleDirFiles(dirArg) }
				: {};
	if (continueSession) return { continueSession, ...nativeModule };
	if (resume) return { resume, ...nativeModule };
	if (session !== undefined) return { session, ...nativeModule };
	if (adopt !== undefined) return { adopt, ...nativeModule };
	const provider = values.get("--provider");
	if (provider === undefined) {
		throw refuse(
			"explicit-provider-required",
			"a new session names its provider with --provider; a model is never resolved to a provider by inference",
		);
	}
	const model = values.get("--model");
	if (model === undefined) throw refuse("explicit-model-required", "a new session names its model with --model");
	const width = values.get("--width");
	if (width !== "task-wide") {
		throw refuse(
			width === undefined ? "width-required" : "width-unsupported",
			"a new session is opened with --width task-wide: every tool the installed extensions register is offered",
		);
	}
	const payload = values.get("--entwurf-bootstrap");
	let firstInput;
	if (payload !== undefined) {
		const decoded = decodeBootstrapPayload(payload);
		if (!decoded.ok) throw refuse("bootstrap-payload-rejected", decoded.reason);
		firstInput = decoded.value.task;
	}
	return {
		continueSession,
		model: { provider, model },
		...(firstInput === undefined ? {} : { firstInput }),
		...nativeModule,
	};
}

/** A local `YYYY-MM-DD HH:MM` for a list line. */
function localTime(ms) {
	const date = new Date(ms);
	const two = (n) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/**
 * `--resume` (#143): this directory's durable sessions, most recently written first, each by what its files and
 * the record store already say — creation time, garden id, last write, whether another process holds it. No
 * session database is opened to list them, and nothing is named that the store does not hold. Resolves the
 * chosen session's id, or undefined when the choice was cancelled; never a fallback to another session.
 */
async function chooseSession(cwd, sessionsDir, pick) {
	const { listSessions } = await import(SESSIONS);
	const sessions = await listSessions(cwd);
	if (sessions.length === 0) throw refuse("resume-no-session", `no durable session exists for ${cwd}`);
	const { gardens, unreadable } = piDurableGardenIds(
		sessions.map((session) => session.id),
		sessionsDir,
	);
	const items = sessions.map((session) => ({
		value: session.id,
		label: `${localTime(session.createdAt)}  ${gardens.get(session.id) ?? "no record"}`,
		description: [
			session.lastWriteAt === undefined ? "never written" : `last write ${localTime(session.lastWriteAt)}`,
			session.id,
			...(session.openElsewhere ? ["open elsewhere"] : []),
		].join(" · "),
	}));
	const title =
		unreadable === 0 ? "Resume durable session:" : `Resume durable session (${unreadable} unreadable record(s)):`;
	const id = await pick(title, items);
	if (id === undefined) return undefined;
	const chosen = sessions.find((session) => session.id === id);
	if (chosen === undefined) throw refuse("session-not-found", `${id} is not one of the listed sessions`);
	if (chosen.openElsewhere) {
		throw refuse("session-open-elsewhere", `${id} is open in another process; close it there first`);
	}
	return chosen.id;
}

/**
 * Parse, initialize the operator's module, load the TUI, open, run, close. `loadTui`, `open`,
 * `contact` and `pick` (the `--resume` list's choice) are test seams; `bridgeEntry` is the
 * checkout-only gates' private bundle, as in `openDurableCitizen` — never the launch argv.
 *
 * @param {readonly string[]} argv
 * @param {{
 *   loadTui?: () => Promise<{ runDurableTui: (...args: any[]) => Promise<void>, pickDurableSession?: (title: string, items: object[]) => Promise<string | undefined> }>,
 *   open?: (options: any) => Promise<any>,
 *   contact?: Record<string, unknown>,
 *   bridgeEntry?: string,
 *   pick?: (title: string, items: { value: string, label: string, description: string }[]) => Promise<string | undefined>,
 * }} [seams]
 */
export async function main(argv, { loadTui = () => import(TUI), open, contact, bridgeEntry, pick } = {}) {
	// Every argument refusal but the `--session` grammar is decided here, before any module, the TUI or
	// the app loads.
	const { nativeModules = [], resume = false, ...args } = parseArgs(argv);
	// `--entwurf-adopt` (#157 B3 I-3): the roots this process received are checked against the context before
	// anything else is read. The session is the one the garden record names, under the `--session` grammar below.
	if (args.adopt !== undefined) {
		requireAdoptRootEnv(args.adopt.metaRoot);
		args.session = adoptedSession(args.adopt);
	}
	// `--session` is held to the owned session-name grammar the runtime selects by, before operator-native
	// module evaluation, TUI load, open or birth. Only the import-free grammar file is read for it — never
	// the session store, whose SDK config import fixes package state from the environment an operator
	// module may still prepare. The shape is lexical — it names a directory under this cwd's session root
	// by name only, which is not physical symlink confinement.
	if (args.session !== undefined) {
		const { isSessionName } = await import(SESSION_NAME);
		if (!isSessionName(args.session)) {
			throw refuse(
				"session-id-malformed",
				`${JSON.stringify(args.session)} is not a durable session id (<13-digit ms>-<uuid>)`,
			);
		}
	}
	// The caller's directory, fixed before any operator code runs and handed to the app explicitly.
	const cwd = process.cwd();
	const extensions = await loadNativeModules(nativeModules);
	// Loaded before anything opens, as upstream main.ts imports it statically: a TUI that cannot
	// load opens no session, mints no citizen and leaves nothing to clean up.
	const tui = await loadTui();
	const { runDurableTui } = tui;
	let session;
	if (resume) {
		session = await chooseSession(
			cwd,
			contact?.sessionsDir,
			pick ??
				((title, items) => {
					if (!process.stdin.isTTY || !process.stdout.isTTY) {
						throw refuse(
							"resume-needs-terminal",
							"--resume lists the sessions to choose from in an interactive terminal",
						);
					}
					return tui.pickDurableSession(title, items);
				}),
		);
		if (session === undefined) {
			process.stderr.write("[pi-durable] resume-cancelled: nothing was opened\n");
			return;
		}
	}
	const citizen = await openDurableCitizen({
		...args,
		...(session === undefined ? {} : { session }),
		cwd,
		extensions,
		bridgeEntry,
		open,
		contact,
	});
	try {
		await runDurableTui(
			withGardenIdentity(citizen.durable.view, citizen.attachment.gardenId),
			citizen.durable.controller,
			citizen.durable.settings,
		);
	} catch (error) {
		return failAfterCleanup(error, () => citizen.close());
	}
	await citizen.close();
}

// Run only when THIS file is the process entry (`node --import <resolver> bootstrap.mjs …`), decided
// by an argv realpath as in meta-bridge-hook-codex.ts — not by the `main` flag on import.meta, which
// Node gained in 24.2.0, above the package's major-24 floor. Importing this file starts nothing.
const invokedDirectly = (() => {
	const entry = process.argv[1];
	if (typeof entry !== "string" || entry.length === 0) return false;
	try {
		return realpathSync(entry) === realpathSync(import.meta.filename);
	} catch {
		// Bounded environment probe: an entry that cannot be resolved is not this file.
		return false;
	}
})();
if (invokedDirectly) await main(process.argv.slice(2));
