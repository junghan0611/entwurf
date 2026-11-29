/**
 * check-harness-admission-parity — the edge between two parity loops that were each closed and
 * had nothing between them (#87 Bundle C).
 *
 * ── The defect this owns ──
 *
 * Two gates already held their own halves tight:
 *
 *   `check-entwurf-capabilities`            registry  ==  META_CITIZEN_BACKENDS
 *   `fresh-call-surfaces.contract.test.ts`  surfaces  ==  FRESH_CALL_BACKENDS
 *
 * and NO file imported both constants. So a harness could be admitted as a full D6 citizen —
 * birth, MCP hand, receive, a garden id on its own status line — while `entwurf_fresh_call`
 * could not open it, and every gate in the repo stayed green. `docs/adding-a-harness.md` step 9
 * says a backend is **supported** only when it can be opened as one visible fresh sibling, but
 * that sentence had no consumer: the honest prose in `DELIVERY.md` ("Visible fresh is NOT
 * implemented, so OMP is not a supported harness under step 9") sat there being true while a
 * release package containing that backend passed the whole floor.
 *
 * `[측정]` 2026-08-30, on the Bundle A+B candidate: registry carried six backends, all D6;
 * `FRESH_CALL_BACKENDS` carried three. The omp row read `unsupported` in the docs and shipped
 * anyway. GLG's finding: **an `unsupported` label is not a partial-release permit.**
 *
 * ── The rule ──
 *
 * Every backend a meta-record may name is exactly one of
 *   (a) openable by `entwurf_fresh_call` — it walked step 9;
 *   (b) a PRE-#82 admission, named here AND described as such in the delivery matrix; or
 *   (c) a landlord home (#160 S6): the vendor owns the lifecycle and Entwurf only addresses an
 *       existing pinned home — a CLOSED list, documented, with its own receipt step in the
 *       release MUST tier (section 5); or
 *   (d) a RETIRED backend (OMP, 2026-11-29): support was removed, its records stay readable, and
 *       no route reaches or leaves one — the product's own `RETIRED_BACKENDS`, documented
 *       (section 6). It was step-9 supported until its removal; it is listed here so that a
 *       readable record set is never mistaken for an admission gap.
 *
 * There is no fifth state. A post-#82 harness that is a citizen but none of these makes this
 * gate red, which is what stops the release package rather than only the docs.
 *
 * ── Why the exception is a literal here plus a sentence there ──
 *
 * Same shape `check-release-gate-outcomes` cell 7 already uses for aggregate omissions, and for
 * the same reason it states: *an exclusion that only this gate believes in is how the omission
 * would come back.* The pair is deliberately redundant — the literal makes the exception a
 * decision someone had to type, and the doc sentence makes it a thing an operator can read
 * without opening this file. Neither half alone is the contract.
 *
 * This introduces NO new authority: the capability registry keeps its schema (there is no
 * `supported` field and there must not be one — a self-declared grade is exactly what step 9
 * refuses), and the fresh set stays the composition's own constant.
 *
 * Pure parse over shipped source + docs. No backend, no network, no subprocess.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RETIRED_BACKENDS } from "../pi-extensions/lib/entwurf-v2-contract.ts";
import { META_SENDER_BACKENDS } from "../pi-extensions/lib/meta-sender-identity.ts";
import { META_CITIZEN_BACKENDS, type MetaCitizenBackend } from "../pi-extensions/lib/meta-session.ts";
import { FRESH_CALL_BACKENDS } from "../pi-extensions/lib/mux-fresh-call.ts";
import { RESUME_BACKENDS } from "../pi-extensions/lib/resume-launch-identity.ts";

const REPO_DIR = fileURLToPath(new URL("..", import.meta.url));

let passed = 0;
function ok(label: string, cond: boolean): void {
	assert.ok(cond, label);
	console.log(`  ok    ${label}`);
	passed++;
}

/**
 * Backends admitted BEFORE the #82 step 9 contract, which `docs/adding-a-harness.md` step 9
 * preserves explicitly: "a pre-contract backend that has not walked this step remains
 * legacy/probe evidence and must not be described as supported until it is re-evaluated here."
 * Copilot is the first admission made UNDER that contract (step 9's worked example), so nothing
 * admitted after it qualifies for this list.
 *
 * `claude-code` and `pi` are also pre-contract and are deliberately absent: they are fresh-
 * openable, so they need no exception. An exception is for a backend that CANNOT be opened —
 * never a convenience for one that simply has not been wired yet.
 *
 * Each value is the file and the sentence in it that carries the exception for a reader. The
 * sentence must be the one that says WHY the backend is not step-9 supported; a row that merely
 * mentions the backend is not an exception.
 */
const PRE_82_LEGACY: Partial<Record<MetaCitizenBackend, [file: string, sentence: string]>> = {
	antigravity: [
		"DELIVERY.md",
		"Admitted before the #82 step 9 contract and not re-evaluated under it, so it is legacy citizen evidence, not a step-9 supported harness",
	],
};

/**
 * Landlord homes (#160 S6 §7, GLG 2026-11-15): the second lifecycle domain. The vendor's Gateway
 * owns the bot's lifecycle — waking, generations, memory — and Entwurf opens nothing: it addresses
 * an EXISTING, operator-chosen, pinned home on one fixed key. So fresh, resume and retire do not
 * apply, and the first release owes the landlord-home receipt step in the MUST tier instead of a
 * visible-fresh step. This is not a general exemption: it is a CLOSED list, a backend joins only by
 * its own contract review and its own candidate's acceptance, and a failed fresh never falls back
 * here. Same [file, sentence] shape as the legacy list, for the same reason.
 */
const LANDLORD_HOME: Partial<Record<MetaCitizenBackend, [file: string, sentence: string]>> = {
	openclaw: [
		"DELIVERY.md",
		"Admitted as a landlord home (#160 S6): its Gateway owns the bot's lifecycle and Entwurf only addresses an existing, pinned home on one fixed key, so it is not a fresh-call backend and its first release owes the landlord-home receipt in the MUST tier instead of visible fresh",
	],
};
/** The reviewed closed list. Growing it is a contract change, made here and in the docs together. */
const LANDLORD_HOME_REVIEWED = ["openclaw"];

/**
 * Retired backends (OMP, 2026-11-29): support removed, records kept. Same [file, sentence] shape as
 * the two lists above. The set itself is not typed here a second time — section 6 holds this list
 * equal to the product's `RETIRED_BACKENDS`, the constant dispatch and the sender resolver read.
 */
const RETIRED: Partial<Record<MetaCitizenBackend, [file: string, sentence: string]>> = {
	omp: [
		"DELIVERY.md",
		"Retired on 2026-11-29: OMP support was removed from the product. Its V3 records stay readable and listed, but no Entwurf rail delivers to, replies to or opens an `omp` citizen, so it is a retired backend, not a step-9 supported harness and not an admission gap",
	],
};

const fresh = new Set<string>(FRESH_CALL_BACKENDS);
const legacy = Object.keys(PRE_82_LEGACY);
const home = Object.keys(LANDLORD_HOME);

// ---------------------------------------------------------------------------
// 1. The join itself. This assertion is the entire point of the file: it is the
//    first line in the repo that reads both constants at once.
// ---------------------------------------------------------------------------
const unaccounted = META_CITIZEN_BACKENDS.filter(
	(b) => !fresh.has(b) && !(b in PRE_82_LEGACY) && !(b in LANDLORD_HOME) && !(b in RETIRED),
);
ok(
	"[QK:ADMISSION-FRESH-PARITY] every citizen backend is either openable by entwurf_fresh_call or a declared pre-#82 legacy admission — a post-contract harness that mints records but cannot be opened is not admissible, and an `unsupported` note is not a partial-release permit (docs/adding-a-harness.md step 9). Unaccounted: " +
		(unaccounted.length === 0 ? "none" : unaccounted.join(", ")),
	unaccounted.length === 0,
);

// ---------------------------------------------------------------------------
// 2. The exception must be readable OUTSIDE this file. A literal nobody else
//    carries is how the omission comes back (check-release-gate-outcomes cell 7).
// ---------------------------------------------------------------------------
for (const backend of legacy) {
	const [file, sentence] = PRE_82_LEGACY[backend as MetaCitizenBackend] as [string, string];
	const body = fs.readFileSync(path.join(REPO_DIR, file), "utf8");
	ok(
		`[QK:ADMISSION-LEGACY-DOCUMENTED] ${backend}'s pre-#82 exception is carried by a sentence an operator can read in ${file}, not only by this gate's literal`,
		body.includes(sentence),
	);
}

// ---------------------------------------------------------------------------
// 3. The two states are exclusive, and the exception list has no dead entries.
//    A backend that got wired for fresh while keeping its legacy excuse would
//    leave a stale "cannot be opened" sentence in the matrix pointing at a
//    capability that now exists.
// ---------------------------------------------------------------------------
for (const backend of legacy) {
	ok(
		`[QK:ADMISSION-LEGACY-EXCLUSIVE] ${backend} is excused OR fresh-openable, never both — a backend that walked step 9 must lose its exception and its matrix sentence together`,
		!fresh.has(backend),
	);
	ok(
		`[QK:ADMISSION-LEGACY-SCOPE] ${backend} is still a citizen backend — an exception for a backend no record may name is dead weight that hides the next real one`,
		(META_CITIZEN_BACKENDS as readonly string[]).includes(backend),
	);
}

// ---------------------------------------------------------------------------
// 4. The reverse direction. The fresh set naming something that can never mint a
//    record would be a launchable window with no address to call home from —
//    `freshCall` would open it and the callback could carry no garden id.
// ---------------------------------------------------------------------------
const openableNonCitizens = [...fresh].filter((b) => !(META_CITIZEN_BACKENDS as readonly string[]).includes(b));
ok(
	"[QK:ADMISSION-FRESH-IS-CITIZEN] every fresh-openable backend is also a citizen backend — opening a harness that cannot mint a record would produce a window with no address to call back from. Offenders: " +
		(openableNonCitizens.length === 0 ? "none" : openableNonCitizens.join(", ")),
	openableNonCitizens.length === 0,
);

// ---------------------------------------------------------------------------
// 5. Landlord homes: a closed, documented, exclusive list of citizen backends
//    that are direct-inject and outside every Entwurf lifecycle verb, each with
//    its first-admission receipt step in the release MUST tier.
// ---------------------------------------------------------------------------
ok(
	`[QK:ADMISSION-HOME-CLOSED] the landlord-home list is exactly the reviewed ${JSON.stringify(LANDLORD_HOME_REVIEWED)} — a backend joins only through its own contract review, never by being typed into the list. Got ${JSON.stringify(home)}`,
	JSON.stringify([...home].sort()) === JSON.stringify(LANDLORD_HOME_REVIEWED),
);
const capabilities = JSON.parse(fs.readFileSync(path.join(REPO_DIR, "pi", "entwurf-capabilities.json"), "utf8")) as {
	backends: Record<string, { wakeMode?: string }>;
};
const releaseGate = (() => {
	const runSh = fs.readFileSync(path.join(REPO_DIR, "run.sh"), "utf8");
	const at = runSh.indexOf("release_gate() {");
	return at < 0 ? "" : runSh.slice(at, runSh.indexOf("\n}\n", at));
})();
for (const backend of home) {
	const [file, sentence] = LANDLORD_HOME[backend as MetaCitizenBackend] as [string, string];
	ok(
		`[QK:ADMISSION-HOME-DOCUMENTED] ${backend}'s landlord-home admission is carried by a sentence an operator can read in ${file}, not only by this gate's literal`,
		fs.readFileSync(path.join(REPO_DIR, file), "utf8").includes(sentence),
	);
	ok(
		`[QK:ADMISSION-HOME-EXCLUSIVE] ${backend} is a landlord home OR fresh-openable OR legacy, never two — the three admissions are disjoint and each is a citizen backend`,
		!fresh.has(backend) &&
			!(backend in PRE_82_LEGACY) &&
			(META_CITIZEN_BACKENDS as readonly string[]).includes(backend),
	);
	ok(
		`[QK:ADMISSION-HOME-SHAPE] ${backend} is direct-inject in the capability registry and outside same-id resume — Entwurf neither opens, reopens nor holds a landlord home's process`,
		capabilities.backends[backend]?.wakeMode === "direct-inject" &&
			!(RESUME_BACKENDS as readonly string[]).includes(backend),
	);
	const steps = releaseGate.split("\n").filter((l) => l.includes(`"$self" check-${backend}-home-receipt`));
	ok(
		`[QK:ADMISSION-HOME-RELEASE-MUST] ${backend}'s first-admission receipt step runs exactly once in release_gate through run_live_step, so a missing receipt is a SKIP the cut refuses — parity green alone is not admission (${steps.length} step(s))`,
		steps.length === 1 && (steps[0]?.trimStart().startsWith("run_live_step ") ?? false),
	);
}

// ---------------------------------------------------------------------------
// 6. Retired backends: exactly the product's own constant, documented, and with
//    every route closed — a retired backend that is still openable, still a
//    sender or still resumable is not retired, and one no record may name has no
//    reason to be listed.
// ---------------------------------------------------------------------------
const retired = Object.keys(RETIRED);
ok(
	`[QK:ADMISSION-RETIRED-IS-PRODUCT-SET] the retired list is exactly the product's RETIRED_BACKENDS — the gate excuses nothing dispatch does not refuse. Got ${JSON.stringify(retired)} vs ${JSON.stringify(RETIRED_BACKENDS)}`,
	JSON.stringify([...retired].sort()) === JSON.stringify([...RETIRED_BACKENDS].sort()),
);
for (const backend of retired) {
	const [file, sentence] = RETIRED[backend as MetaCitizenBackend] as [string, string];
	ok(
		`[QK:ADMISSION-RETIRED-DOCUMENTED] ${backend}'s retirement is carried by a sentence an operator can read in ${file}, not only by this gate's literal`,
		fs.readFileSync(path.join(REPO_DIR, file), "utf8").includes(sentence),
	);
	ok(
		`[QK:ADMISSION-RETIRED-NO-ROUTE] ${backend} is still a citizen backend whose records read, and is outside fresh call, same-id resume, the sender marker scan and both other admissions`,
		(META_CITIZEN_BACKENDS as readonly string[]).includes(backend) &&
			!fresh.has(backend) &&
			!(RESUME_BACKENDS as readonly string[]).includes(backend) &&
			!(META_SENDER_BACKENDS as readonly string[]).includes(backend) &&
			!(backend in PRE_82_LEGACY) &&
			!(backend in LANDLORD_HOME),
	);
}

console.log(`[check-harness-admission-parity] ${passed} assertions ok`);
