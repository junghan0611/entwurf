// Checkout maintenance only. Run under the single-writer, closed-Home window
// in docs/setup-clean-host.md. This never reads a chat or writes a declaration.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
	certifyActiveStoreDir,
	defaultMetaSessionsDir,
} from "../mcp/entwurf-bridge/dist/pi-extensions/lib/meta-session.js";
import {
	checkOpenclawHome,
	openclawCitizensPath,
	parseOpenclawNativeSessionId,
	readOpenclawCitizens,
} from "../mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-citizens.js";

const [gid, digest, ...extra] = process.argv.slice(2);
if (extra.length || !/^\d{8}T\d{6}-[a-f0-9]{6}$/.test(gid ?? "") || !/^[a-f0-9]{64}$/.test(digest ?? ""))
	throw Error("expected the exact garden id to retire and the independently measured V3 sha256 of its record");
const dir = defaultMetaSessionsDir();
const cert = certifyActiveStoreDir(dir);
if (cert.defects.length) throw Error("uncertified active store");
const row = cert.records.find((r) => r.identity.gardenId === gid);
if (row?.identity.backend !== "openclaw") throw Error("expected one exact openclaw record");
// The record names its own Home; nothing about the target is taken from argv but its id.
const { scope, agentId: agent, sessionKey: key } = parseOpenclawNativeSessionId(row.identity.nativeSessionId);
if (key === `agent:${agent}:main`) throw Error("a main Home is not retired by this tool");
const decl = readOpenclawCitizens(openclawCitizensPath());
if (
	!decl ||
	!decl.gateways.some((g) => g.scope === scope) ||
	decl.allow.some((a) => a.scope === scope && a.agentId === agent)
)
	throw Error("close only that bot's Home declaration first");
if (
	!(
		"ok" in
		checkOpenclawHome(
			cert.records.map((r) => r.identity),
			scope,
			agent,
			key,
		)
	)
)
	throw Error("expected one exact openclaw record");
const src = join(dir, row.filename);
if (createHash("sha256").update(readFileSync(src)).digest("hex") !== digest) throw Error("legacy record bytes changed");
// Private exclusive destination on the same store filesystem. Rename is the
// only routing state change; interruption cannot leave half a record in place.
const receiptDir = join(dirname(dir), `withdrawn-openclaw-main-${gid}-${digest}`);
mkdirSync(receiptDir, { mode: 0o700 }); // EEXIST: inspect the previous attempt, never overwrite it.
const dst = join(receiptDir, row.filename);
writeFileSync(join(receiptDir, "intent.json"), JSON.stringify({ gid, src, dst, digest }), { flag: "wx", mode: 0o600 });
renameSync(src, dst);
console.log(JSON.stringify({ withdrawn: gid, record: dst, sha256: digest }));
