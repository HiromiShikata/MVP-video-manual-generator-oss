import { describe, expect, it } from "vitest";
import { SETTINGS_FEATURE_FLAG } from "./featureFlags";

describe("settings feature flag", () => {
	it("uses the settings flag code", () => {
		expect(SETTINGS_FEATURE_FLAG).toBe("settings");
	});
});
