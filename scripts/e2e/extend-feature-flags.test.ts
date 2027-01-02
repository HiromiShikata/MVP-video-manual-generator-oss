import { expect, it } from "vitest";
import { extendFeatureFlags } from "./extend-feature-flags";

const cases: {
	name: string;
	featureFlags: string | undefined;
	expected: string;
}[] = [
	{ name: "unset flags", featureFlags: undefined, expected: "" },
	{ name: "empty flags", featureFlags: "", expected: "" },
	{
		name: "a base flag",
		featureFlags: "manual",
		expected: "manual,manual-step-scenes,manual-regeneration-failure",
	},
	{
		name: "a base flag with its extension",
		featureFlags: "manual,manual-step-scenes",
		expected: "manual,manual-step-scenes,manual-regeneration-failure",
	},
	{
		name: "the recording flag",
		featureFlags: "recording",
		expected: "recording,recording-player",
	},
	{
		name: "multiple flags with a base flag",
		featureFlags: "recording,manual",
		expected:
			"recording,recording-player,manual,manual-step-scenes,manual-regeneration-failure",
	},
	{
		name: "duplicate base flags",
		featureFlags: "manual,manual",
		expected: "manual,manual-step-scenes,manual-regeneration-failure",
	},
];

for (const testCase of cases)
	it(`extends ${testCase.name}`, () => {
		expect(extendFeatureFlags(testCase.featureFlags)).toBe(testCase.expected);
	});
