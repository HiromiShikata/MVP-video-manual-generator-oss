import { describe, expect, it } from "vitest";
import { defaultWorkSkillOrganizationIds } from "./defaultWorkSkillOrganizationIds";

describe("defaultWorkSkillOrganizationIds", () => {
	it.each([
		{
			name: "uses the recorders' departments in people order without duplicates",
			input: {
				recorderUserIds: ["user-1", "user-2"],
				people: [
					{ userId: "user-2", organizationId: "org-b" },
					{ userId: "user-1", organizationId: "org-a" },
					{ userId: "user-2", organizationId: "org-b" },
					{ userId: "viewer-1", organizationId: "org-c" },
				],
			},
			expected: ["org-b", "org-a"],
		},
		{
			name: "keeps every department of one recorder",
			input: {
				recorderUserIds: ["user-1"],
				people: [
					{ userId: "user-1", organizationId: "org-a" },
					{ userId: "user-1", organizationId: "org-b" },
					{ userId: "viewer-1", organizationId: "org-c" },
				],
			},
			expected: ["org-a", "org-b"],
		},
		{
			name: "returns none when no recorder is in people",
			input: {
				recorderUserIds: ["user-1"],
				people: [{ userId: "viewer-1", organizationId: "org-c" }],
			},
			expected: [],
		},
		{
			name: "returns none when there are no recorders",
			input: {
				recorderUserIds: [],
				people: [{ userId: "user-1", organizationId: "org-a" }],
			},
			expected: [],
		},
	])("$name", ({ input, expected }) => {
		expect(defaultWorkSkillOrganizationIds(input)).toEqual(expected);
	});
});
