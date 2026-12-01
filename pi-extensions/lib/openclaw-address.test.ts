import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { mintMetaIdentity } from "./meta-session.ts";

const entry = fileURLToPath(new URL("../../scripts/openclaw-address.ts", import.meta.url));

test("read-only entry returns only the exact declared OpenClaw identity from a certified V3 store", () => {
	const root = mkdtempSync(path.join(tmpdir(), "entwurf-oc-address-"));
	try {
		const agent = path.join(root, "agent");
		const store = path.join(agent, "meta-sessions");
		mkdirSync(store, { recursive: true });
		const declaration = path.join(agent, "openclaw-citizens.json");
		const claim = { scope: "lab", agentId: "main", sessionKey: "agent:main:shared" };
		const declarationBytes = JSON.stringify({
			version: 1,
			gateways: [{ scope: "lab", url: "ws://127.0.0.1:18974" }],
			allow: [claim],
		});
		writeFileSync(declaration, declarationBytes);
		const a = mintMetaIdentity({ backend: "openclaw", nativeSessionId: "openclaw:lab:agent:main:shared", cwd: root });
		const b = mintMetaIdentity({ backend: "openclaw", nativeSessionId: "openclaw:lab:agent:main:private", cwd: root });
		const write = (r: typeof a) => writeFileSync(path.join(store, `${r.gardenId}.meta.json`), JSON.stringify(r));
		const call = (input: string, argv = ["--decl", declaration]) =>
			spawnSync(process.execPath, [entry, ...argv], {
				env: { HOME: root, PI_CODING_AGENT_DIR: agent },
				input,
				encoding: "utf8",
				timeout: 5000,
			});
		const claimBytes = JSON.stringify(claim);
		const good = (input: string, gardenId: string | null, message?: string) => {
			const c = call(input);
			expect([c.status, c.stdout, c.stderr], message).toEqual([0, `${JSON.stringify({ gardenId })}\n`, ""]);
		};
		const bad = (status: number, reason: string, input = claimBytes, argv?: string[]) => {
			const c = call(input, argv);
			expect([c.status, c.stdout, c.stderr]).toEqual([status, "", `openclaw-address: ${reason}\n`]);
		};
		good(claimBytes, null);
		write(a);
		write(b);
		const snapshot = () =>
			readdirSync(agent, { encoding: "utf8", recursive: true })
				.sort()
				.map((file) => [file, file === "meta-sessions" ? null : readFileSync(path.join(agent, file), "utf8")]);
		const before = snapshot();
		good(claimBytes, a.gardenId);
		good(JSON.stringify({ ...claim, sessionKey: "agent:main:private" }), null, "[QK:OPENCLAW-ADDRESS-DECLARED-ONLY]");
		bad(2, "invalid claim", JSON.stringify({ ...claim, cwd: root }));
		bad(2, "invalid claim", JSON.stringify({ ...claim, sessionKey: "agent:other:private" }));
		bad(2, "invalid claim", "not json");
		bad(2, "declaration path must exactly match this host's openclaw-citizens.json", claimBytes, [
			"--decl",
			path.join(root, "other.json"),
		]);
		bad(2, "usage: entwurf openclaw-address --decl <this host's absolute openclaw-citizens.json>", claimBytes, []);
		expect(snapshot()).toEqual(before);
		write(mintMetaIdentity({ backend: "openclaw", nativeSessionId: a.nativeSessionId, cwd: root }));
		bad(1, "store unavailable or ambiguous");
		writeFileSync(declaration, "not json");
		bad(2, "invalid declaration");
		rmSync(declaration);
		bad(2, "declaration is missing");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
