// Offline checkout maintenance fixture. No Gateway or operator store.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { upsertMetaSession } from "../mcp/entwurf-bridge/dist/pi-extensions/lib/meta-session.js";

test("closed exact Home only: fixed intent precedes detach; repeat cannot withdraw a replacement", (t) => {
	const home = fs.mkdtempSync(join(tmpdir(), "oc-cut-fixture-"));
	t.after(() => fs.rmSync(home, { recursive: true, force: true }));
	const dir = join(home, "meta-sessions"),
		gid = "20261201T060723-afb809";
	const put = (key) =>
		upsertMetaSession({
			dir,
			input: { backend: "openclaw", nativeSessionId: `openclaw:oracle-native:${key}`, cwd: home },
		});
	const old = put("agent:gpt:entwurf"),
		peer = put("agent:mini:main"),
		neighbor = fs.readFileSync(peer.path);
	old.record.gardenId = gid;
	fs.unlinkSync(old.path);
	const src = join(dir, `${gid}.meta.json`);
	fs.writeFileSync(src, JSON.stringify(old.record));
	const bytes = fs.readFileSync(src),
		digest = createHash("sha256").update(bytes).digest("hex");
	const invoke = (d) =>
		spawnSync(process.execPath, [fileURLToPath(new URL("./openclaw-main-cutover.mjs", import.meta.url)), gid, d], {
			encoding: "utf8",
			env: { HOME: home, PI_CODING_AGENT_DIR: home, ENTWURF_META_SESSIONS_DIR: dir },
		});
	const declaration = (allow) =>
		fs.writeFileSync(
			join(home, "openclaw-citizens.json"),
			JSON.stringify({ version: 1, gateways: [{ scope: "oracle-native", url: "ws://localhost:1" }], allow }),
		);
	declaration([{ scope: "oracle-native", agentId: "gpt", sessionKey: "agent:gpt:entwurf" }]);
	assert.match(invoke(digest).stderr, /close only/);
	declaration([]);
	assert.match(invoke("0".repeat(64)).stderr, /bytes changed/);
	assert.deepEqual(fs.readFileSync(src), bytes);
	const result = invoke(digest);
	assert.equal(result.status, 0, result.stderr);
	const dest = join(home, `withdrawn-openclaw-main-${gid}-${digest}`);
	assert.equal(JSON.parse(fs.readFileSync(join(dest, "intent.json"))).src, src);
	assert.deepEqual(fs.readFileSync(join(dest, `${gid}.meta.json`)), bytes);
	assert.equal(fs.existsSync(src), false);
	const replacement = put("agent:gpt:main");
	assert.notEqual(replacement.record.gardenId, gid);
	assert.match(invoke(digest).stderr, /expected one exact/);
	// A main Home is never a retirement target, even with its declaration closed and the right digest.
	const mainFile = join(dir, `${replacement.record.gardenId}.meta.json`),
		mainDigest = createHash("sha256").update(fs.readFileSync(mainFile)).digest("hex");
	const refused = spawnSync(
		process.execPath,
		[fileURLToPath(new URL("./openclaw-main-cutover.mjs", import.meta.url)), replacement.record.gardenId, mainDigest],
		{ encoding: "utf8", env: { HOME: home, PI_CODING_AGENT_DIR: home, ENTWURF_META_SESSIONS_DIR: dir } },
	);
	assert.match(refused.stderr, /main Home is not retired/);
	assert.equal(fs.existsSync(mainFile), true);
	assert.equal(put("agent:gpt:main").record.gardenId, replacement.record.gardenId);
	assert.deepEqual(fs.readFileSync(peer.path), neighbor);
});
