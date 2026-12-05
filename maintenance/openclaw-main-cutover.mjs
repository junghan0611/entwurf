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
	readOpenclawCitizens,
} from "../mcp/entwurf-bridge/dist/pi-extensions/lib/openclaw-citizens.js";

const [gid, digest, ...extra] = process.argv.slice(2);
if (extra.length || gid !== "20261201T060723-afb809" || !/^[a-f0-9]{64}$/.test(digest ?? ""))
	throw Error("expected exact legacy GPT garden id and independently measured V3 sha256");
const scope = "oracle-native",
	agent = "gpt",
	key = "agent:gpt:entwurf";
const decl = readOpenclawCitizens(openclawCitizensPath());
if (
	!decl ||
	!decl.gateways.some((g) => g.scope === scope) ||
	decl.allow.some((a) => a.scope === scope && a.agentId === agent)
)
	throw Error("close only the exact GPT Home declaration first");
const dir = defaultMetaSessionsDir();
const cert = certifyActiveStoreDir(dir);
if (cert.defects.length) throw Error("uncertified active store");
const row = cert.records.find((r) => r.identity.gardenId === gid);
if (
	row?.identity.backend !== "openclaw" ||
	row.identity.nativeSessionId !== `openclaw:${scope}:${key}` ||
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
	throw Error("expected one exact legacy GPT record");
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
