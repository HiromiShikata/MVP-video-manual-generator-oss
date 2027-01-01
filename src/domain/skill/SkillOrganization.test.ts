import { describe, expect, it } from "vitest";
import type { SkillId, TenantId } from "../shared/ids";
import {
	isSameSkillName,
	listSkillIdsOfOrganizations,
	replaceSkillOrganizationIdsWithinViewableRange,
	type SkillOrganization,
	unionSkillOrganizationIds,
	validateSkillOrganizationIds,
} from "./SkillOrganization";

const tenantId = "tenant-1" as TenantId;
const skillA = "skill-a" as SkillId;
const skillB = "skill-b" as SkillId;

describe("validateSkillOrganizationIds", () => {
	it.each([
		{
			title: "accepts one organization",
			input: ["org-general"],
			expected: { status: "ok", organizationIds: ["org-general"] },
		},
		{
			title: "accepts two distinct organizations",
			input: ["org-general", "org-accounting"],
			expected: {
				status: "ok",
				organizationIds: ["org-general", "org-accounting"],
			},
		},
		{
			title: "rejects zero organizations",
			input: [],
			expected: { status: "error", reason: "emptyOrganizationIds" },
		},
		{
			title: "rejects a blank organization id",
			input: ["  "],
			expected: { status: "error", reason: "blankOrganizationId" },
		},
		{
			title: "rejects the same organization twice",
			input: ["org-general", "org-general"],
			expected: { status: "error", reason: "duplicateOrganizationId" },
		},
	])("$title", ({ input, expected }) => {
		expect(validateSkillOrganizationIds(input)).toEqual(expected);
	});
});

describe("isSameSkillName", () => {
	it.each([
		{
			title: "ignores surrounding spaces",
			left: "  勤怠の締め ",
			right: "勤怠の締め",
			expected: true,
		},
		{
			title: "ignores full-width and half-width differences",
			left: "Expense check",
			right: "Ｅｘｐｅｎｓｅ　ｃｈｅｃｋ",
			expected: true,
		},
		{
			title: "treats different names as different",
			left: "勤怠の締め",
			right: "備品の発注",
			expected: false,
		},
	])("$title", ({ left, right, expected }) => {
		expect(isSameSkillName(left, right)).toBe(expected);
	});
});

describe("unionSkillOrganizationIds", () => {
	it.each([
		{
			title: "adds a new organization to the existing ones",
			current: ["org-general"],
			added: ["org-accounting"],
			expected: ["org-general", "org-accounting"],
		},
		{
			title: "keeps one entry when the same organization is added again",
			current: ["org-general", "org-accounting"],
			added: ["org-accounting"],
			expected: ["org-general", "org-accounting"],
		},
		{
			title: "returns the added organizations when nothing exists yet",
			current: [],
			added: ["org-general"],
			expected: ["org-general"],
		},
	])("$title", ({ current, added, expected }) => {
		expect(unionSkillOrganizationIds(current, added)).toEqual(expected);
	});
});

describe("listSkillIdsOfOrganizations", () => {
	const links: SkillOrganization[] = [
		{ skillId: skillA, organizationId: "org-general", tenantId },
		{ skillId: skillA, organizationId: "org-accounting", tenantId },
		{ skillId: skillB, organizationId: "org-accounting", tenantId },
	];
	it.each([
		{
			title: "returns the skills of one organization",
			organizationIds: ["org-general"],
			expected: [skillA],
		},
		{
			title:
				"returns a skill once when a person belongs to two organizations that share it",
			organizationIds: ["org-general", "org-accounting"],
			expected: [skillA, skillB],
		},
		{
			title: "returns no skill for an organization with no skill",
			organizationIds: ["org-empty"],
			expected: [],
		},
		{
			title: "returns no skill for a person with zero organizations",
			organizationIds: [],
			expected: [],
		},
	])("$title", ({ organizationIds, expected }) => {
		expect(listSkillIdsOfOrganizations(links, organizationIds)).toEqual(
			expected,
		);
	});
});

describe("replaceSkillOrganizationIdsWithinViewableRange", () => {
	const viewable = new Set(["org-general", "org-accounting"]);
	it.each([
		{
			title: "replaces the viewable links with the requested organizations",
			currentOrganizationIds: ["org-general"],
			requestedOrganizationIds: ["org-accounting"],
			expected: {
				status: "ok",
				organizationIds: ["org-accounting"],
			},
		},
		{
			title: "keeps a link to an organization outside the viewer's range",
			currentOrganizationIds: ["org-outside", "org-general"],
			requestedOrganizationIds: ["org-accounting"],
			expected: {
				status: "ok",
				organizationIds: ["org-outside", "org-accounting"],
			},
		},
		{
			title: "rejects a requested organization outside the viewer's range",
			currentOrganizationIds: ["org-general"],
			requestedOrganizationIds: ["org-outside"],
			expected: { status: "error", reason: "outsideViewableOrganization" },
		},
		{
			title: "rejects zero requested organizations",
			currentOrganizationIds: ["org-general"],
			requestedOrganizationIds: [],
			expected: { status: "error", reason: "emptyOrganizationIds" },
		},
	])(
		"$title",
		({ currentOrganizationIds, requestedOrganizationIds, expected }) => {
			expect(
				replaceSkillOrganizationIdsWithinViewableRange({
					currentOrganizationIds: currentOrganizationIds,
					requestedOrganizationIds: requestedOrganizationIds,
					viewableOrganizationIds: viewable,
				}),
			).toEqual(expected);
		},
	);
});
