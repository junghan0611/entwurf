#!/usr/bin/env node
/** Local read-only entry for an already admitted OpenClaw conversation; not an authority check. */
import { readFileSync } from "node:fs";
import { type OpenclawAddressKey, readOpenclawAddress } from "../pi-extensions/lib/openclaw-address.ts";
import {
	type OpenclawCitizensDeclaration,
	openclawCitizensPath,
	readOpenclawCitizens,
	requireOpenclawAgentId,
	requireOpenclawScope,
	requireOpenclawSessionKey,
} from "../pi-extensions/lib/openclaw-citizens.ts";

function fail(code: 1 | 2, reason: string): never {
	console.error(`openclaw-address: ${reason}`);
	process.exit(code);
}

function readKey(): OpenclawAddressKey {
	const input: unknown = JSON.parse(readFileSync(0, "utf8"));
	if (
		!input ||
		typeof input !== "object" ||
		Array.isArray(input) ||
		Object.keys(input).length !== 3 ||
		!("scope" in input) ||
		!("agentId" in input) ||
		!("sessionKey" in input)
	)
		throw new Error("invalid claim shape");
	const agentId = requireOpenclawAgentId(input.agentId);
	return {
		scope: requireOpenclawScope(input.scope),
		agentId,
		sessionKey: requireOpenclawSessionKey(input.sessionKey, agentId),
	};
}

const [flag, declPath, ...extra] = process.argv.slice(2);
if (flag !== "--decl" || !declPath || extra.length !== 0)
	fail(2, "usage: entwurf openclaw-address --decl <this host's absolute openclaw-citizens.json>");
const own = openclawCitizensPath();
if (declPath !== own) fail(2, "declaration path must exactly match this host's openclaw-citizens.json");

let declaration: OpenclawCitizensDeclaration | null;
try {
	declaration = readOpenclawCitizens(own);
} catch {
	fail(2, "invalid declaration");
}
if (!declaration) fail(2, "declaration is missing");
let key: OpenclawAddressKey;
try {
	key = readKey();
} catch {
	fail(2, "invalid claim");
}
let gardenId: string | null;
try {
	gardenId = readOpenclawAddress(declaration, key);
} catch {
	fail(1, "store unavailable or ambiguous");
}
process.stdout.write(`${JSON.stringify({ gardenId })}\n`);
