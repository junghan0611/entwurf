/**
 * hook-model — the decision table for which model a Claude Code hook envelope names (#178 checkpoint 26a).
 *
 * A pure function over an envelope object, exported from `meta-session.ts` (already in the hook's
 * installed closure). The executable hook is never imported here: it runs `main()` on import. The spawned hook → record half is `scripts/check-meta-hook-session-switch.ts`.
 */

import { describe, expect, it } from "vitest";
import { modelFromHookEnvelope } from "./meta-session.ts";

const START = "SessionStart";

describe("which model a Claude Code hook envelope names (#178)", () => {
	it("[QK:CCMODEL-STRING] a SessionStart envelope whose `model` is a non-empty string names that string, verbatim", () => {
		expect(modelFromHookEnvelope({ hook_event_name: START, model: "claude-sonnet-5-5" })).toBe("claude-sonnet-5-5");
		// Verbatim: no trimming, no prefix or suffix stripping, no case change.
		for (const model of [" claude-sonnet-5-5 ", "claude-opus-5-5[1m]", "Provider/Model:v1", "모델"]) {
			expect(modelFromHookEnvelope({ hook_event_name: START, model, source: "compact" })).toBe(model);
		}
	});

	it("[QK:CCMODEL-TABLE] the string shape is believed only on an event that LITERALLY says SessionStart: a missing event name, another event or another spelling names no model", () => {
		const model = "claude-sonnet-5-5";
		for (const env of [
			{ model },
			{ hook_event_name: "UserPromptSubmit", model },
			{ hook_event_name: "CwdChanged", model },
			{ hook_event_name: "sessionstart", model },
			{ hook_event_name: "SessionStart ", model },
			{ hook_event_name: "", model },
			{ hook_event_name: null, model },
			{ hook_event_name: ["SessionStart"], model },
		]) {
			expect(modelFromHookEnvelope(env), JSON.stringify(env)).toBeUndefined();
		}
		// Mixed fields. A valid string on SessionStart wins over `model_id`.
		expect(modelFromHookEnvelope({ hook_event_name: START, model, model_id: "legacy" })).toBe(model);
		// The string is not admitted (no explicit event), so the valid `model_id` is what is named.
		expect(modelFromHookEnvelope({ model, model_id: "legacy" })).toBe("legacy");
		expect(modelFromHookEnvelope({ hook_event_name: "UserPromptSubmit", model, model_id: "legacy" })).toBe("legacy");
		// An invalid `model` beside a valid `model_id` gives `model_id`, on any event.
		for (const invalid of [7, "", {}, { id: "" }, { id: 7 }, null, [], true]) {
			expect(
				modelFromHookEnvelope({ hook_event_name: START, model: invalid, model_id: "legacy" }),
				String(invalid),
			).toBe("legacy");
		}
		// Nothing at all names nothing.
		expect(modelFromHookEnvelope({})).toBeUndefined();
		expect(modelFromHookEnvelope({ hook_event_name: START })).toBeUndefined();
		expect(modelFromHookEnvelope({ hook_event_name: START, source: "resume" })).toBeUndefined();
	});

	it("[QK:CCMODEL-LEGACY-KEPT] the two earlier shapes still name a model on any event, the object's `id` before `model_id`", () => {
		for (const hook_event_name of [START, "UserPromptSubmit", "CwdChanged", undefined]) {
			expect(modelFromHookEnvelope({ hook_event_name, model: { id: "object-id" } }), String(hook_event_name)).toBe(
				"object-id",
			);
			expect(modelFromHookEnvelope({ hook_event_name, model_id: "flat-id" }), String(hook_event_name)).toBe("flat-id");
			expect(
				modelFromHookEnvelope({ hook_event_name, model: { id: "object-id" }, model_id: "flat-id" }),
				String(hook_event_name),
			).toBe("object-id");
		}
	});

	it("[QK:CCMODEL-EMPTY-KEEPS] an empty value names no model: the result is undefined, never an empty string and never null, so the record's model is kept and the registration is not lost to a validator", () => {
		for (const env of [
			{ hook_event_name: START, model: "" },
			{ hook_event_name: START, model: { id: "" } },
			{ hook_event_name: START, model_id: "" },
			{ hook_event_name: START, model: { id: "" }, model_id: "" },
			{ hook_event_name: "UserPromptSubmit", model: { id: "" } },
			{ model_id: "" },
			{ hook_event_name: START, model: null },
			{ hook_event_name: START, model: 7 },
			{ hook_event_name: START, model_id: 7 },
		]) {
			expect(modelFromHookEnvelope(env), JSON.stringify(env)).toBeUndefined();
		}
	});
});
