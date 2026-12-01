import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { mintMetaIdentity } from "./meta-session.ts";

const entry = fileURLToPath(new URL("../../scripts/openclaw-address.ts", import.meta.url));
const claim = { scope: "lab", agentId: "main", sessionKey: "agent:main:shared" };
const claimBytes = JSON.stringify(claim);

function fixture(root: string) {
	const agent = path.join(root, "agent");
	const store = path.join(agent, "meta-sessions");
	mkdirSync(store, { recursive: true });
	const declaration = path.join(agent, "openclaw-citizens.json");
	writeFileSync(
		declaration,
		JSON.stringify({
			version: 1,
			gateways: [{ scope: "lab", url: "ws://127.0.0.1:18974" }],
			allow: [claim],
		}),
	);
	const write = (sessionKey: string) => {
		const record = mintMetaIdentity({ backend: "openclaw", nativeSessionId: `openclaw:lab:${sessionKey}`, cwd: root });
		writeFileSync(path.join(store, `${record.gardenId}.meta.json`), JSON.stringify(record));
		return record.gardenId;
	};
	const call = (input: string, argv = ["--decl", declaration]) =>
		spawnSync(process.execPath, [entry, ...argv], {
			env: { HOME: root, PI_CODING_AGENT_DIR: agent },
			input,
			encoding: "utf8",
			timeout: 5000,
		});
	const good = (input: string, gardenId: string | null) => {
		const c = call(input);
		expect([c.status, c.stdout, c.stderr]).toEqual([0, `${JSON.stringify({ gardenId })}\n`, ""]);
	};
	const bad = (status: number, reason: string, input = claimBytes, argv?: string[]) => {
		const c = call(input, argv);
		expect([c.status, c.stdout, c.stderr]).toEqual([status, "", `openclaw-address: ${reason}\n`]);
	};
	const snapshot = () =>
		readdirSync(agent, { encoding: "utf8", recursive: true })
			.sort()
			.map((file) => [file, file === "meta-sessions" ? null : readFileSync(path.join(agent, file), "utf8")]);
	return { declaration, write, good, bad, snapshot };
}

test("[QK:OPENCLAW-ADDRESS-DECLARED-ONLY] a real record outside the declaration yields no address", () => {
	const root = mkdtempSync(path.join(tmpdir(), "entwurf-oc-address-declared-"));
	try {
		const { good, write } = fixture(root);
		const privateKey = "agent:main:private";
		write(claim.sessionKey);
		write(privateKey);
		good(JSON.stringify({ ...claim, sessionKey: privateKey }), null);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("read-only entry distinguishes exact hit, absence, invalid input and store failure without writing", () => {
	const root = mkdtempSync(path.join(tmpdir(), "entwurf-oc-address-"));
	try {
		const { declaration, write, good, bad, snapshot } = fixture(root);
		good(claimBytes, null);
		const a = write(claim.sessionKey);
		const before = snapshot();
		good(claimBytes, a);
		bad(2, "invalid claim", JSON.stringify({ ...claim, cwd: root }));
		bad(2, "invalid claim", JSON.stringify({ ...claim, sessionKey: "agent:other:private" }));
		bad(2, "invalid claim", "not json");
		bad(2, "declaration path must exactly match this host's openclaw-citizens.json", claimBytes, [
			"--decl",
			path.join(root, "other.json"),
		]);
		bad(2, "usage: entwurf openclaw-address --decl <this host's absolute openclaw-citizens.json>", claimBytes, []);
		expect(snapshot()).toEqual(before);
		write(claim.sessionKey);
		bad(1, "store unavailable or ambiguous");
		writeFileSync(declaration, "not json");
		bad(2, "invalid declaration");
		rmSync(declaration);
		bad(2, "declaration is missing");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
