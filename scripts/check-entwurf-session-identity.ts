/**
 * check-entwurf-session-identity — deterministic gate for the record-era session
 * identity contract. No backend, no API, no spawn. Pure-string + synthetic-fs.
 *
 *   - T-grammar    the garden-id grammar (session-id.js SSOT): validator +
 *                  generator shape + timestamp format, all on fixed inputs. This
 *                  is the RECORD's gardenId shape now, not pi's session id.
 *   - T-identity   readSessionIdentity: the LAST model_change on the transcript's
 *                  resume path (Pi's leaf → parentId chain) is the model authority,
 *                  one native provider on the whole path, structure refused not
 *                  repaired (#177 M); the session NAME is pi's and is never read
 *                  (#50 C3 — the old name-mirror/`requireEntwurf` refusals are
 *                  asserted GONE, not just untested).
 *   - T-resident   the 🪛 status label (model-lock lifecycle signal).
 *
 * What died here (#50 C3): the whole name grammar (T-titleSlug / T-registry /
 * build-parse round-trip / T-no-logic / T-model-immut — the name is pi's and no
 * code assembles or parses one), the header-scan lookup (T-collision), the
 * transcript analyzer, and the remote scope-lock. The meta-record resolves a
 * garden id to its transcript now (see check-resume-launch-identity, which inherited
 * those cells from the deleted check-entwurf-v2-spawn-production §9).
 *
 * The sessions base is isolated to a temp dir BEFORE the module computes its
 * load-time paths, so the real ~/.pi/agent is never touched.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Isolate env BEFORE importing the module (entwurf-core computes AGENT_DIR at
// module load). Dynamic import after the env is set.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "psa-session-identity-"));
process.env.PI_CODING_AGENT_DIR = tmp;

const {
	isValidSessionId,
	generateSessionId,
	formatSessionTimestamp,
	computeResidentStatusLabel,
	readSessionIdentity,
	SessionIdentityError,
} = await import("../pi-extensions/lib/entwurf-core.ts");

let n = 0;
const ok = (cond: unknown, msg: string) => {
	assert.ok(cond, msg);
	n++;
};
const eq = (a: unknown, b: unknown, msg: string) => {
	assert.equal(a, b, msg);
	n++;
};
const noThrow = (fn: () => void, label: string) => {
	try {
		fn();
	} catch (e) {
		assert.fail(`unexpected throw (${label}): ${e instanceof Error ? e.message : String(e)}`);
	}
	n++;
};

try {
	// ---- T-grammar: sessionId validator ----
	ok(isValidSessionId("20260603T191245-a3f09c"), "valid sessionId");
	ok(!isValidSessionId("20260603T191245-a3f8"), "4-hex suffix rejected");
	ok(!isValidSessionId("20260603T191245-A3F09C"), "uppercase hex rejected");
	ok(!isValidSessionId("20260603191245-a3f09c"), "missing T rejected");
	ok(!isValidSessionId("20260603T191245_a3f09c"), "underscore separator rejected");
	ok(!isValidSessionId("x20260603T191245-a3f09c"), "leading slop rejected");
	ok(!isValidSessionId("20260603T191245-a3f09c "), "trailing space rejected");
	ok(!isValidSessionId(123 as unknown), "non-string rejected");

	// generateSessionId on a FIXED Date: deterministic shape proof — the id is the
	// formatted timestamp prefix + `-` + 6 lowercase hex, and it satisfies the
	// validator. The suffix is 24 random bits, so batch uniqueness is PROBABILISTIC
	// (256 ids collide ~0.19% of runs) and is deliberately NOT asserted here — a
	// deterministic gate must not carry a birthday-bound flake. This gate proves
	// generator grammar/validator wiring ONLY; the fail-closed production repair
	// for a minted-gid collision at the record store is tracked in #66, not here.
	const genId = generateSessionId(new Date(2026, 0, 9, 5, 6, 7));
	ok(/^20260109T050607-[0-9a-f]{6}$/.test(genId), "generated id = fixed timestamp prefix + 6-hex suffix");
	ok(isValidSessionId(genId), "generated id passes the validator");
	eq(formatSessionTimestamp(new Date(2026, 5, 3, 19, 12, 45)), "20260603T191245", "timestamp value (local)");

	// ---- T-identity: resume identity authority = the resume path's LAST model_change (#177 M) ----
	const sessionsBase = path.join(tmp, "sessions");
	const msg = (m: Record<string, unknown>) =>
		`${JSON.stringify({ type: "message", message: { role: "assistant", ...m } })}\n`;
	// The reader follows the chain Pi restores (leaf = last entry in file order, then parentId
	// to the root) and takes that path's LAST model_change; one native provider on the whole
	// path; the last assistant message's model is never consulted; structure is refused, not
	// repaired. The session NAME is pi's — #50 C3 removed the name-mirror integrity throws,
	// asserted below. v1 fixtures (no header version, no ids) stay linear like the SDK's own
	// v1→v2 migration; the tree cells write v3 entries by hand with explicit ids.
	const idDir = path.join(sessionsBase, "--identity-cwd--");
	fs.mkdirSync(idDir, { recursive: true });
	const mc = (provider: string, modelId: string) => `${JSON.stringify({ type: "model_change", provider, modelId })}\n`;
	const sessionLine = (id: string, cwd: string) => `${JSON.stringify({ type: "session", id, cwd })}\n`;
	const infoLine = (name: string) => `${JSON.stringify({ type: "session_info", name })}\n`;
	// v3 (tree-shaped) builders: every entry carries id + parentId exactly as the SDK writes them.
	const session3 = (id: string, cwd: string) => `${JSON.stringify({ type: "session", version: 3, id, cwd })}\n`;
	const mc3 = (id: string, parentId: string | null, provider: string, modelId: string) =>
		`${JSON.stringify({ type: "model_change", id, parentId, provider, modelId })}\n`;
	const msg3 = (id: string, parentId: string | null, m: Record<string, unknown>) =>
		`${JSON.stringify({ type: "message", id, parentId, message: { role: "assistant", content: "x", ...m } })}\n`;
	const label3 = (id: string, parentId: string | null, targetId: string) =>
		`${JSON.stringify({ type: "label", id, parentId, targetId, label: "l" })}\n`;
	const write = (sid: string, body: string): string => {
		const file = path.join(idDir, `2026-06-03T22-00-00-000Z_${sid}.jsonl`);
		fs.writeFileSync(file, body);
		return file;
	};
	const refuses = (fn: () => void, pattern: RegExp, label: string) => {
		let caught: unknown;
		try {
			fn();
		} catch (e) {
			caught = e;
		}
		assert.ok(caught instanceof SessionIdentityError, `${label} — expected SessionIdentityError`);
		assert.match(caught.message, pattern, `${label} — refusal names its cause`);
		n++;
	};

	// ---- T-resume-path (#177 M): the chain Pi restores, its last model_change, one provider ----
	// 7. v3 linear, same provider, a later VERSION: the resume model is the last model_change
	//    (gpt-6-astra → gpt-6.2-astra is the operating shape that was refused before #177 M).
	const idH = "20260603T220000-7777aa";
	const fileH = write(
		idH,
		session3(idH, "/identity/h") +
			mc3("m1", null, "openai-codex", "gpt-6-astra") +
			msg3("a1", "m1", {}) +
			mc3("m2", "a1", "openai-codex", "gpt-6.2-astra") +
			msg3("a2", "m2", {}),
	);
	const recH = readSessionIdentity(fileH);
	eq(
		recH?.modelId,
		"gpt-6.2-astra",
		"[QK:SI-RESUME-PATH-LAST-MODEL] identity: same-provider version change resumes to the LAST model_change on the path, not the first",
	);
	eq(recH?.provider, "openai-codex", "identity(path): provider of the last model_change");

	// 8. v1 linear (no ids): the SDK's v1→v2 migration chains the file in order, so the last
	//    model_change in file order is the last on the path.
	const idI = "20260603T220000-8888aa";
	const fileI = write(
		idI,
		sessionLine(idI, "/identity/i") + mc("openai-codex", "gpt-6-astra") + mc("openai-codex", "gpt-6.2-astra"),
	);
	eq(
		readSessionIdentity(fileI)?.modelId,
		"gpt-6.2-astra",
		"[QK:SI-V1-LINEAR-LAST] identity: a v1 (id-less) file is the linear chain, last model_change wins",
	);

	// 9. /tree: a model_change on an ABANDONED branch is later in the file than the leaf's branch
	//    point, but not on the leaf's chain — the path's model is the one before the branch point.
	//    (Both the same provider so only the walk, not the provider rule, decides.)
	const idJ = "20260603T220000-9999aa";
	const fileJ = write(
		idJ,
		session3(idJ, "/identity/j") +
			mc3("m1", null, "openai-codex", "gpt-6-astra") +
			msg3("a1", "m1", {}) +
			mc3("mx", "a1", "openai-codex", "gpt-6.2-astra") +
			msg3("ax", "mx", {}) +
			msg3("a2", "a1", {}),
	);
	eq(
		readSessionIdentity(fileJ)?.modelId,
		"gpt-6-astra",
		"[QK:SI-TREE-WALK-NOT-FILE-ORDER] identity: the leaf's parentId chain decides, not the last model_change in file order (abandoned /tree branch ignored)",
	);

	// 10. v3: the last ASSISTANT message names another model (same provider) — not consulted.
	//     (Pi's own projection would honour it; the launch's explicit --model overrides that.)
	const idK = "20260603T220000-aaaa11";
	const fileK = write(
		idK,
		session3(idK, "/identity/k") +
			mc3("m1", null, "openai-codex", "gpt-6-astra") +
			msg3("a1", "m1", { provider: "openai-codex", model: "gpt-6.2-astra" }),
	);
	eq(
		readSessionIdentity(fileK)?.modelId,
		"gpt-6-astra",
		"[QK:SI-ASSISTANT-MODEL-IGNORED] identity: an assistant message's model field is an execution result, never the resume selection",
	);

	// 11. one provider on the WHOLE path: A(p1) → B(p2) → A'(p1) is refused even though the
	//     first and last agree — the path passed through another provider (an ACP stay the
	//     bridge may have bound elsewhere is not inferred here, #174 / model-lock).
	const idL = "20260603T220000-bbbb11";
	const fileL = write(
		idL,
		session3(idL, "/identity/l") +
			mc3("m1", null, "openai-codex", "gpt-6-astra") +
			mc3("m2", "m1", "entwurf", "claude-opus-5") +
			mc3("m3", "m2", "openai-codex", "gpt-6.2-astra"),
	);
	refuses(
		() => readSessionIdentity(fileL),
		/crosses providers.*entwurf\/claude-opus-5/,
		"[QK:SI-ONE-PROVIDER-ON-PATH] identity: a path through another provider is refused even when first and last providers agree",
	);
	//     …while X → Y → X INSIDE one provider (the model-lock revert shape) resolves to X.
	const idM = "20260603T220000-cccc11";
	const fileM = write(
		idM,
		session3(idM, "/identity/m") +
			mc3("m1", null, "openai-codex", "gpt-6-astra") +
			mc3("m2", "m1", "openai-codex", "gpt-6.2-astra") +
			mc3("m3", "m2", "openai-codex", "gpt-6-astra"),
	);
	eq(
		readSessionIdentity(fileM)?.modelId,
		"gpt-6-astra",
		"identity: X→Y→X inside one provider resolves to the last (X), no refusal",
	);

	// 11b. the same shape INSIDE the `entwurf` provider is not a version bump: the model names the
	//      ACP backend the bridge bound, and that binding is not inferred here → refused by name.
	const idMM = "20260603T220000-cdcd11";
	const fileMM = write(
		idMM,
		session3(idMM, "/identity/mm") +
			mc3("m1", null, "entwurf", "claude-opus-5-5") +
			mc3("m2", "m1", "entwurf", "claude-sonnet-5-5"),
	);
	refuses(
		() => readSessionIdentity(fileMM),
		/inside the `entwurf` provider/,
		"[QK:SI-ENTWURF-MODEL-CHANGE-REFUSES] identity: a model change inside the entwurf provider is refused, never resumed on the last ACP model",
	);
	eq(recH?.modelChangedOnPath, true, "identity(path): a native version change reports modelChangedOnPath");

	// 12. a path with NO model_change while the file has one elsewhere (a new root after
	//     resetLeaf) → refused by name, never the other branch's / first model.
	const idN = "20260603T220000-dddd11";
	const fileN = write(
		idN,
		session3(idN, "/identity/n") +
			mc3("m1", null, "openai-codex", "gpt-6-astra") +
			msg3("a1", "m1", {}) +
			msg3("r2", null, {}),
	);
	refuses(
		() => readSessionIdentity(fileN),
		/none on its resume path/,
		"[QK:SI-NO-FIRST-MODEL-FALLBACK] identity: a resume path without a model_change is refused, not resolved from another branch's model",
	);

	// 13. a parentId naming no entry: Pi's own walk would stop silently and resume; entwurf
	//     refuses by name (0 such files among 5172 host transcripts on 2026-11-30, NEXT--177).
	const idO = "20260603T220000-eeee11";
	const fileO = write(
		idO,
		session3(idO, "/identity/o") + mc3("m1", null, "openai-codex", "gpt-6-astra") + msg3("a1", "ghost", {}),
	);
	refuses(
		() => readSessionIdentity(fileO),
		/does not contain/,
		"[QK:SI-DANGLING-PARENT-REFUSES] identity: a broken parentId chain is refused, not walked as far as it goes",
	);

	// 14. a version ≥ 2 file with an id-less entry is damage, not a v1 file: refused, never
	//     read linearly.
	const idP = "20260603T220000-ffff11";
	const fileP = write(
		idP,
		session3(idP, "/identity/p") + mc3("m1", null, "openai-codex", "gpt-6-astra") + mc("openai-codex", "gpt-6.2-astra"),
	);
	refuses(
		() => readSessionIdentity(fileP),
		/without an id/,
		"[QK:SI-IDLESS-TREE-REFUSES] identity: a tree-shaped transcript with an id-less entry is refused, not read in file order",
	);

	// 15. a `label` entry as the leaf (Pi's _buildIndex makes the last entry the leaf whatever
	//     its type): the chain continues through its parentId.
	const idQ = "20260603T220000-abab11";
	const fileQ = write(
		idQ,
		session3(idQ, "/identity/q") +
			mc3("m1", null, "openai-codex", "gpt-6-astra") +
			mc3("m2", "m1", "openai-codex", "gpt-6.2-astra") +
			label3("l1", "m2", "m1"),
	);
	eq(readSessionIdentity(fileQ)?.modelId, "gpt-6.2-astra", "identity: a label leaf chains through its parentId");

	// ---- T-identity (pre-#177 cells kept): assistant message, cross-provider, name-blind, null ----
	// 1. v1 linear: one model_change A, a later ASSISTANT message reports model B →
	//    identity is A: the assistant message is an execution result, not a selection.
	const idA = "20260603T220000-1111aa";
	const fileA = write(
		idA,
		sessionLine(idA, "/identity/a") +
			mc("openai-codex", "gpt-5.5") +
			msg({ content: "drifted", model: "claude-opus-5", provider: "entwurf" }),
	);
	const recA = readSessionIdentity(fileA);
	eq(recA?.provider, "openai-codex", "identity: provider = model_change (not assistant message)");
	eq(recA?.modelId, "gpt-5.5", "identity: modelId = model_change (not assistant message)");
	eq(recA?.cwd, "/identity/a", "identity: cwd from header");

	// 2. a later model_change on ANOTHER provider → refused by name (cross-provider path).
	const idB = "20260603T220000-2222bb";
	const fileB = write(
		idB,
		sessionLine(idB, "/identity/b") + mc("entwurf", "claude-opus-5") + mc("openai-codex", "gpt-5.5"),
	);
	refuses(
		() => readSessionIdentity(fileB),
		/crosses providers/,
		"identity: cross-provider model_change on the path → refused",
	);

	// 3. the session NAME is pi's (LOCKED PROTOCOL 2, #50 C3): a name whose
	//    provider/model disagrees with the model_change is NOT entwurf's to
	//    judge — identity must resolve from the transcript alone, no throw.
	const idC = "20260603T220000-3333cc";
	const fileC = path.join(idDir, `2026-06-03T22-00-00-000Z_${idC}.jsonl`);
	const mismatchName = `${idC}==entwurf/claude-opus-5--x__entwurf`;
	fs.writeFileSync(fileC, sessionLine(idC, "/identity/c") + mc("openai-codex", "gpt-5.5") + infoLine(mismatchName));
	noThrow(() => readSessionIdentity(fileC), "identity: name provider/model disagreement is pi's business — no throw");
	eq(readSessionIdentity(fileC)?.modelId, "gpt-5.5", "identity: model still resolves from the model_change");

	// 4. same for a name carrying a different sessionId than the header: the name
	//    is display/search metadata owned by pi; entwurf reads only header + model_change.
	const idD = "20260603T220000-4444dd";
	const fileD = path.join(idDir, `2026-06-03T22-00-00-000Z_${idD}.jsonl`);
	const wrongIdName = "20260603T220000-9999ff==openai-codex/gpt-5.5--x__entwurf";
	fs.writeFileSync(fileD, sessionLine(idD, "/identity/d") + mc("openai-codex", "gpt-5.5") + infoLine(wrongIdName));
	noThrow(() => readSessionIdentity(fileD), "identity: name sessionId disagreement is pi's business — no throw");
	eq(readSessionIdentity(fileD)?.sessionId, idD, "identity: sessionId resolves from the header, never the name");

	// 5. clean session (a name present + single model_change) → identity, no throw.
	const idE = "20260603T220000-5555ee";
	const fileE = write(
		idE,
		sessionLine(idE, "/identity/e") +
			mc("entwurf", "claude-sonnet-5") +
			infoLine("whatever pi named it") +
			msg({ content: "ok", model: "claude-sonnet-5", provider: "entwurf" }),
	);
	noThrow(() => readSessionIdentity(fileE), "identity: clean session does not throw");
	const recE = readSessionIdentity(fileE);
	eq(recE?.provider, "entwurf", "identity(clean): provider");
	eq(recE?.modelId, "claude-sonnet-5", "identity(clean): modelId from the model_change");

	// 6. no model_change → null (caller refuses with its own no-recorded-model result).
	const idF = "20260603T220000-6666ff";
	const fileF = write(
		idF,
		sessionLine(idF, "/identity/f") + msg({ content: "no model_change", model: "x", provider: "y" }),
	);
	eq(readSessionIdentity(fileF), null, "identity: no model_change → null");

	// ---- T-name-blind: the reader takes NO options and never reads the name (#50 C3) ----
	// The old `requireEntwurf` name-tag authorization (0.9.0 "entwurf 여부 = name tag")
	// is deleted, not just unused: resume authorization is record existence
	// (readAddressableMetaIdentity — the record must also hold its nativeSessionId
	// alone, #52) + the header-id ↔ record.nativeSessionId integrity
	// check in resolveResumeLaunchIdentity. A session with no name, a non-canonical
	// name, or no `entwurf` tag resolves identity exactly like any other pi session.
	const idG = "20260603T230000-7777aa";
	const fileG = path.join(idDir, `2026-06-03T23-00-00-000Z_${idG}.jsonl`);
	fs.writeFileSync(
		fileG,
		sessionLine(idG, "/identity/g") + mc("entwurf", "claude-opus-5") + infoLine("not a canonical name"),
	);
	noThrow(() => readSessionIdentity(fileG), "name-blind: non-canonical name resolves like any pi session");
	eq(readSessionIdentity(fileG)?.modelId, "claude-opus-5", "name-blind: identity from model_change only");
	eq(readSessionIdentity.length, 1, "name-blind: readSessionIdentity takes exactly one arg (no opts, compiler-pinned)");

	// ========================================================================
	// T-resident: the resident --entwurf-control session (#50 C2/C3)
	//
	// What used to live here — the garden-id guard (assertGardenNativeSessionId),
	// the resident NAME builder (buildGardenSessionName + the `control` tag, its
	// registry-free contract and its `entwurf`-tag refusal), and later the
	// `requireEntwurf` reader option (C3) — is deleted, not relocated. All of it
	// enforced "pi's session id IS the garden address", which the meta-record now
	// owns; the address is minted by the record and the socket is keyed on it
	// (smoke-pi-attach). The status label is what survives, because it was never
	// about the id GRAMMAR — it signals the model-lock lifecycle.
	// ========================================================================

	const residentSid = "20260604T083632-aa11bb";

	// computeResidentStatusLabel — 🪛 lifecycle signal (no "entwurf" text).
	eq(
		computeResidentStatusLabel({ sessionId: residentSid, sessionFileExists: false }),
		"🪛 ready",
		"status label before first turn (no file) = 🪛 ready",
	);
	eq(
		computeResidentStatusLabel({ sessionId: residentSid, sessionFileExists: true }),
		`🪛 ${residentSid}`,
		"status label after first turn (file exists) = 🪛 <gardenId>",
	);
	ok(
		!computeResidentStatusLabel({ sessionId: residentSid, sessionFileExists: true }).includes("entwurf"),
		"status label never contains the word 'entwurf'",
	);

	// (T-local-only died with assertLocalOnlyEntwurf — #50 C3: its whole rationale
	// was the local-FS header scan; the record store replaced that lookup and the
	// remote question belongs to #11's own design, not a leftover guard.)

	console.log(`[check-entwurf-session-identity] ${n} assertions ok`);
} finally {
	fs.rmSync(tmp, { recursive: true, force: true });
}
