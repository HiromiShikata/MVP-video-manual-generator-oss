import { describe, expect, it } from "vitest";
import { SETTINGS_FEATURE_FLAG, SKILL_MAP_FEATURE_FLAG } from "./featureFlags";

describe("skill-map feature flag", () => {
	it("uses the flag name skill-map", () => {
		expect(SKILL_MAP_FEATURE_FLAG).toBe("skill-map");
	});
});

describe("settings feature flag", () => {
	it("uses the settings flag code", () => {
		expect(SETTINGS_FEATURE_FLAG).toBe("settings");
	});
});
