/** Read-only address join. The caller must first establish authority for this exact conversation. */
import {
	defaultMetaSessionsDir,
	listAllMetaIdentities,
	makeStoreRecordReader,
	readActiveStoreEntries,
} from "./meta-session.ts";
import {
	composeOpenclawNativeSessionId,
	type OpenclawCitizensDeclaration,
	selectOpenclawScope,
} from "./openclaw-citizens.ts";

export interface OpenclawAddressKey {
	scope: string;
	agentId: string;
	sessionKey: string;
}

export function readOpenclawAddress(
	declaration: OpenclawCitizensDeclaration,
	key: OpenclawAddressKey,
	dir = defaultMetaSessionsDir(),
): string | null {
	const nativeId = composeOpenclawNativeSessionId(key.scope, key.agentId, key.sessionKey);
	if (!("gateway" in selectOpenclawScope(declaration, key.scope, key.agentId, key.sessionKey))) return null;

	// Read the certified active store once, without probing a rail or creating a record. OpenClaw V3
	// identity is key-stable: the request's physical incarnation is not part of this record key.
	const { identities } = listAllMetaIdentities(readActiveStoreEntries(dir), makeStoreRecordReader(dir), {
		mode: "strict",
	});
	const hits = identities.filter((record) => record.nativeSessionId === nativeId);
	// Strict listing already rejects repeated native IDs. Keep the explicit join cardinality
	// check here as defense in depth if that reader's contract ever changes.
	if (hits.length > 1) throw new Error("ambiguous OpenClaw address");
	const hit = hits[0];
	return hit?.backend === "openclaw" && !hit.renewing ? hit.gardenId : null;
}
