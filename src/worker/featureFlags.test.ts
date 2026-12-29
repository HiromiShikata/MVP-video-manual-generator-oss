import { describe, expect, it } from "vitest";
import { USER_EDIT_FEATURE_FLAG } from "../featureFlags";
import { isFeatureFlagEnabled, parseFeatureFlags } from "./featureFlags";

describe("parseFeatureFlags", () => {
	it.each([
		{ name: "unset value enables nothing", value: undefined, expected: [] },
		{ name: "empty value enables nothing", value: "", expected: [] },
		{ name: "one name", value: "e2e-base", expected: ["e2e-base"] },
		{
			name: "names are trimmed and blank entries are ignored",
			value: " alpha , beta ,, ",
			expected: ["alpha", "beta"],
		},
	])("$name", ({ value, expected }) => {
		expect([...parseFeatureFlags(value)]).toEqual(expected);
	});
});

describe("isFeatureFlagEnabled", () => {
	it.each([
		{
			name: "listed flag is on",
			value: "alpha,beta",
			flag: "beta",
			expected: true,
		},
		{
			name: "unlisted flag is off",
			value: "alpha",
			flag: "beta",
			expected: false,
		},
		{
			name: "no flags means off",
			value: undefined,
			flag: "alpha",
			expected: false,
		},
	])("$name", ({ value, flag, expected }) => {
		expect(isFeatureFlagEnabled(parseFeatureFlags(value), flag)).toBe(expected);
	});
});

it("exports the user edit feature flag", () => {
	expect(USER_EDIT_FEATURE_FLAG).toBe("user-edit");
});
