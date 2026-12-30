import { describe, expect, it } from "vitest";
import { SKILL_MAP_FEATURE_FLAG } from "./featureFlags";

describe("skill-map feature flag", () => {
	it("uses the flag name skill-map", () => {
		expect(SKILL_MAP_FEATURE_FLAG).toBe("skill-map");
	});
});
