import { describe, expect, it } from "vitest";
import {
	calculateNextSkillRequirement,
	calculateSkillLevelCandidate,
	type SkillLevelEvidence,
} from "./skillLevelRules";

const noActivity: SkillLevelEvidence = {
	occurrenceCount: 0,
	personMedianDurationSeconds: null,
	referenceDurationSeconds: null,
	hasReadCurrentManual: false,
	hasSharedManual: false,
};

const evidence = (
	overrides: Partial<SkillLevelEvidence>,
): SkillLevelEvidence => ({ ...noActivity, ...overrides });

describe("skill level candidate", () => {
	it.each([
		{
			title: "gives no candidate when nothing is recorded or read",
			input: noActivity,
			expected: null,
		},
		{
			title:
				"gives level 1 when the current version is read and nothing is recorded",
			input: evidence({ hasReadCurrentManual: true }),
			expected: 1,
		},
		{
			title: "gives level 2 with one recording occurrence",
			input: evidence({ occurrenceCount: 1, personMedianDurationSeconds: 60 }),
			expected: 2,
		},
		{
			title:
				"gives level 2 with two recording occurrences, below the three required",
			input: evidence({
				occurrenceCount: 2,
				personMedianDurationSeconds: 60,
				referenceDurationSeconds: 60,
			}),
			expected: 2,
		},
		{
			title:
				"gives level 3 with three occurrences and a median exactly twice the reference",
			input: evidence({
				occurrenceCount: 3,
				personMedianDurationSeconds: 200,
				referenceDurationSeconds: 100,
			}),
			expected: 3,
		},
		{
			title:
				"gives level 2 with three occurrences and a median just above twice the reference",
			input: evidence({
				occurrenceCount: 3,
				personMedianDurationSeconds: 200.5,
				referenceDurationSeconds: 100,
			}),
			expected: 2,
		},
		{
			title: "gives level 2 with three occurrences and no reference",
			input: evidence({
				occurrenceCount: 3,
				personMedianDurationSeconds: 50,
				referenceDurationSeconds: null,
			}),
			expected: 2,
		},
		{
			title:
				"gives level 4 with three occurrences and a shared manual, whatever the duration",
			input: evidence({
				occurrenceCount: 3,
				personMedianDurationSeconds: 900,
				referenceDurationSeconds: 100,
				hasSharedManual: true,
			}),
			expected: 4,
		},
		{
			title: "gives level 2 with a shared manual but only two occurrences",
			input: evidence({
				occurrenceCount: 2,
				personMedianDurationSeconds: 50,
				referenceDurationSeconds: 100,
				hasSharedManual: true,
			}),
			expected: 2,
		},
		{
			title:
				"gives level 2 rather than level 1 when the manual is read and occurrences exist",
			input: evidence({
				occurrenceCount: 1,
				personMedianDurationSeconds: 60,
				hasReadCurrentManual: true,
			}),
			expected: 2,
		},
	])("$title", ({ input, expected }) => {
		expect(calculateSkillLevelCandidate(input)).toEqual(expected);
	});
});

describe("next skill requirement", () => {
	it.each([
		{
			title: "asks to read the current manual when nothing is done",
			input: noActivity,
			expected: { kind: "readCurrentManual" },
		},
		{
			title: "asks for one occurrence when only the manual is read",
			input: evidence({ hasReadCurrentManual: true }),
			expected: { kind: "recordOccurrences", remainingOccurrenceCount: 1 },
		},
		{
			title: "asks for the missing occurrences to reach three",
			input: evidence({ occurrenceCount: 2, personMedianDurationSeconds: 50 }),
			expected: { kind: "recordOccurrences", remainingOccurrenceCount: 1 },
		},
		{
			title:
				"reports that no reference exists once three occurrences are recorded",
			input: evidence({
				occurrenceCount: 3,
				personMedianDurationSeconds: 50,
				referenceDurationSeconds: null,
			}),
			expected: { kind: "referenceDurationUnavailable" },
		},
		{
			title: "asks to bring the median within the limit",
			input: evidence({
				occurrenceCount: 3,
				personMedianDurationSeconds: 250,
				referenceDurationSeconds: 100,
			}),
			expected: {
				kind: "reduceDurationToLimit",
				currentMedianSeconds: 250,
				limitSeconds: 200,
			},
		},
		{
			title: "asks for a shared manual once level 3 is reached",
			input: evidence({
				occurrenceCount: 3,
				personMedianDurationSeconds: 150,
				referenceDurationSeconds: 100,
			}),
			expected: { kind: "shareManual" },
		},
		{
			title: "has no requirement at level 4",
			input: evidence({
				occurrenceCount: 3,
				personMedianDurationSeconds: 150,
				referenceDurationSeconds: 100,
				hasSharedManual: true,
			}),
			expected: { kind: "none" },
		},
	])("$title", ({ input, expected }) => {
		expect(calculateNextSkillRequirement(input)).toEqual(expected);
	});
});
