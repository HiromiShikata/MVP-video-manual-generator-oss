import { describe, expect, it } from "vitest";
import { defaultWorkSkillOrganizationIds } from "./defaultWorkSkillOrganizationIds";

describe("defaultWorkSkillOrganizationIds", () => {
	it.each([
		{
			name: "uses the recorders' departments in people order without duplicates",
			input: {
				recorderUserIds: ["user-1", "user-2"],
				viewerUserId: "viewer-1",
				people: [
					{ userId: "user-2", organizationId: "org-b" },
					{ userId: "user-1", organizationId: "org-a" },
					{ userId: "user-2", organizationId: "org-b" },
					{ userId: "viewer-1", organizationId: "org-c" },
				],
			},
			expected: { organizationIds: ["org-b", "org-a"], source: "recorders" },
		},
		{
			name: "keeps every department of one recorder and ignores the viewer when recorders resolve",
			input: {
				recorderUserIds: ["user-1"],
				viewerUserId: "viewer-1",
				people: [
					{ userId: "user-1", organizationId: "org-a" },
					{ userId: "user-1", organizationId: "org-b" },
					{ userId: "viewer-1", organizationId: "org-c" },
				],
			},
			expected: { organizationIds: ["org-a", "org-b"], source: "recorders" },
		},
		{
			name: "falls back to the viewer's departments when no recorder is in people",
			input: {
				recorderUserIds: ["user-1"],
				viewerUserId: "viewer-1",
				people: [
					{ userId: "viewer-1", organizationId: "org-c" },
					{ userId: "viewer-1", organizationId: "org-d" },
				],
			},
			expected: { organizationIds: ["org-c", "org-d"], source: "viewer" },
		},
		{
			name: "uses the viewer's departments when there are no recorders",
			input: {
				recorderUserIds: [],
				viewerUserId: "viewer-1",
				people: [{ userId: "viewer-1", organizationId: "org-c" }],
			},
			expected: { organizationIds: ["org-c"], source: "viewer" },
		},
		{
			name: "returns each viewer department once",
			input: {
				recorderUserIds: [],
				viewerUserId: "viewer-1",
				people: [
					{ userId: "viewer-1", organizationId: "org-c" },
					{ userId: "viewer-1", organizationId: "org-c" },
				],
			},
			expected: { organizationIds: ["org-c"], source: "viewer" },
		},
		{
			name: "returns none when there are no recorders and the viewer is not in people",
			input: {
				recorderUserIds: [],
				viewerUserId: "viewer-1",
				people: [{ userId: "user-1", organizationId: "org-a" }],
			},
			expected: { organizationIds: [], source: "none" },
		},
		{
			name: "returns none when the viewer is unknown and recorders are absent from people",
			input: {
				recorderUserIds: ["user-1"],
				viewerUserId: "viewer-1",
				people: [],
			},
			expected: { organizationIds: [], source: "none" },
		},
		{
			name: "skips the viewer lookup when the viewer id is null",
			input: {
				recorderUserIds: [],
				viewerUserId: null,
				people: [{ userId: "user-1", organizationId: "org-a" }],
			},
			expected: { organizationIds: [], source: "none" },
		},
	])("$name", ({ input, expected }) => {
		expect(defaultWorkSkillOrganizationIds(input)).toEqual(expected);
	});
});
