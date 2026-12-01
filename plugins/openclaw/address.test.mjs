import { describe, expect, test, vi } from "vitest";
import { executeAddress, parsePluginConfig } from "./dist/core.js";

const sendConfig = { entwurfBin: "/operator/send-only", declPath: "/operator/openclaw-citizens.json", scope: "desk" };
const config = parsePluginConfig({ ...sendConfig, addressEntwurfBin: "/operator/bin/entwurf" });
const target = { agentId: "desk", sessionKey: "agent:desk:shared", sessionId: "current" };
const ctx = { ...target, sessionTarget: target, isAuthorizedSender: true };
const address = "20261201T135434-f21213";
const none = { text: "No Entwurf address is available for this conversation." };
const ok = () => ({ code: 0, stdout: `${JSON.stringify({ gardenId: address })}\n` });

describe("/entwurf address lookup", () => {
	test("passes the exact host session and configured scope", async () => {
		const run = vi.fn(ok);
		expect(await executeAddress(config, { ...ctx, commandBody: "/entwurf agent:other:private" }, run)).toEqual({
			text: address,
		});
		expect(run).toHaveBeenCalledExactlyOnceWith(
			["/operator/bin/entwurf", "openclaw-address", "--decl", sendConfig.declPath],
			{
				timeoutMs: 5000,
				input: '{"scope":"desk","agentId":"desk","sessionKey":"agent:desk:shared"}',
			},
		);
	});

	test("[QK:OPENCLAW-ADDRESS-CURRENT-SESSION] a mismatched key never reaches the lookup entry", async () => {
		const run = vi.fn(ok);
		expect(await executeAddress(config, { ...ctx, sessionKey: "agent:desk:private" }, run)).toEqual(none);
		expect(run).not.toHaveBeenCalled();
	});

	test("absent, stale, or unauthorized command context never starts lookup", async () => {
		const run = vi.fn(ok);
		expect(await executeAddress(config, { ...ctx, sessionId: "before-reset" }, run)).toEqual(none);
		expect(await executeAddress(config, { ...ctx, sessionTarget: undefined }, run)).toEqual(none);
		expect(await executeAddress(config, { ...ctx, isAuthorizedSender: false }, run)).toEqual(none);
		expect(run).not.toHaveBeenCalled();
	});

	test("parser arguments get text only and the send-only configuration never runs lookup", async () => {
		const run = vi.fn(ok);
		for (const args of ["link", "other words", "agent:desk:private"]) {
			expect(await executeAddress(config, { ...ctx, args }, run)).toEqual({
				text: "Usage: /entwurf (no arguments). This command does not register a conversation.",
			});
		}
		expect(await executeAddress(parsePluginConfig(sendConfig), ctx, run)).toEqual({
			text: "Entwurf address lookup is not configured for this Gateway.",
		});
		expect(await executeAddress(parsePluginConfig(sendConfig), { ...ctx, isAuthorizedSender: false }, run)).toEqual(
			none,
		);
		expect(run).not.toHaveBeenCalled();
		expect(() => parsePluginConfig({ ...sendConfig, addressEntwurfBin: "relative" })).toThrow(/addressEntwurfBin/);
	});

	test("bad/absent outputs never leak transport details or multiple addresses", async () => {
		for (const result of [
			null,
			{ code: 0, stdout: '{"gardenId":null}' },
			{ code: 1, stdout: ok().stdout, stderr: "private store details" },
			{ code: 2, stderr: "private declaration details" },
			{ code: 0, stdout: ok().stdout.repeat(2) },
			{ code: 0, stdout: `{"gardenId":"${address}","secret":"private"}` },
		]) {
			expect(await executeAddress(config, ctx, () => result)).toEqual(none);
		}
		expect(
			await executeAddress(config, ctx, () => {
				throw Error("private wrapper detail");
			}),
		).toEqual(none);
	});
});
