import { describe, expect, it } from "vitest";
import type { SkillAssessmentId, SkillId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import {
	countPeopleConfirmedAtLevelOrAbove,
	createSkillAssessment,
	findLatestConfirmedSkillAssessment,
	type SkillAssessment,
	type SkillAssessmentCreationInput,
} from "./SkillAssessment";
import type { SkillLevel } from "./SkillLevel";

const skillId = "skill-1" as SkillId;
const otherSkillId = "skill-2" as SkillId;
const supervisor = "supervisor" as UserId;
const staff = "staff" as UserId;
const otherStaff = "other-staff" as UserId;

const baseInput = (
	overrides: Partial<SkillAssessmentCreationInput>,
): SkillAssessmentCreationInput => ({
	skillAssessmentId: "assessment-1" as SkillAssessmentId,
	skillId,
	assessedUserId: staff,
	assessorUserId: supervisor,
	assessmentKind: "supervisorConfirmation",
	isAssessorPermittedToConfirm: true,
	skillLevel: 3,
	commentText: "",
	assessedAt: "2026-12-30T00:00:00.000Z" as UtcIso8601,
	...overrides,
});

const confirmation = (
	assessedUserId: UserId,
	skillLevel: SkillLevel,
	assessedAt: string,
	id: string,
	targetSkillId: SkillId = skillId,
): SkillAssessment => ({
	skillAssessmentId: id as SkillAssessmentId,
	skillId: targetSkillId,
	assessedUserId,
	assessorUserId: supervisor,
	assessmentKind: "supervisorConfirmation",
	skillLevel,
	commentText: "",
	assessedAt: assessedAt as UtcIso8601,
});

describe("skill assessment creation", () => {
	it.each([
		{
			title: "rejects a supervisor confirming their own level",
			input: baseInput({ assessedUserId: supervisor }),
			expected: { status: "error", reason: "selfConfirmationRejected" },
		},
		{
			title: "rejects a self report written by another person",
			input: baseInput({
				assessmentKind: "selfReport",
				assessorUserId: supervisor,
			}),
			expected: { status: "error", reason: "selfReportByOtherUserRejected" },
		},
		{
			title: "rejects a level outside 1 to 4",
			input: baseInput({ skillLevel: 5 }),
			expected: { status: "error", reason: "invalidSkillLevel" },
		},
		{
			title: "rejects a fractional level",
			input: baseInput({ skillLevel: 2.5 }),
			expected: { status: "error", reason: "invalidSkillLevel" },
		},
		{
			title: "accepts a supervisor confirmation of another person",
			input: baseInput({ skillLevel: 2 }),
			expected: {
				status: "ok",
				assessment: {
					skillAssessmentId: "assessment-1",
					skillId,
					assessedUserId: staff,
					assessorUserId: supervisor,
					assessmentKind: "supervisorConfirmation",
					skillLevel: 2,
					commentText: "",
					assessedAt: "2026-12-30T00:00:00.000Z",
				},
			},
		},
		{
			title: "accepts a self report by the person",
			input: baseInput({
				assessmentKind: "selfReport",
				assessedUserId: staff,
				assessorUserId: staff,
				skillLevel: 1,
			}),
			expected: {
				status: "ok",
				assessment: {
					skillAssessmentId: "assessment-1",
					skillId,
					assessedUserId: staff,
					assessorUserId: staff,
					assessmentKind: "selfReport",
					skillLevel: 1,
					commentText: "",
					assessedAt: "2026-12-30T00:00:00.000Z",
				},
			},
		},
	])("$title", ({ input, expected }) => {
		expect(createSkillAssessment(input)).toEqual(expected);
	});

	it.each([
		{
			title: "rejects an unpermitted supervisor confirmation by another user",
			input: baseInput({ isAssessorPermittedToConfirm: false }),
			expected: { status: "error", reason: "confirmationNotPermitted" },
		},
		{
			title:
				"accepts a self report by the person without confirmation permission",
			input: baseInput({
				assessmentKind: "selfReport",
				assessedUserId: staff,
				assessorUserId: staff,
				isAssessorPermittedToConfirm: false,
			}),
			expected: { status: "ok" },
		},
		{
			title: "accepts a permitted supervisor confirmation by another user",
			input: baseInput({ isAssessorPermittedToConfirm: true }),
			expected: { status: "ok" },
		},
	])("$title", ({ input, expected }) => {
		expect(createSkillAssessment(input)).toMatchObject(expected);
	});
});

describe("latest confirmed skill level", () => {
	const assessments: SkillAssessment[] = [
		confirmation(staff, 2, "2026-12-01T00:00:00.000Z", "a1"),
		confirmation(staff, 3, "2026-12-10T00:00:00.000Z", "a2"),
		confirmation(staff, 1, "2026-12-05T00:00:00.000Z", "a3"),
		confirmation(otherStaff, 4, "2026-12-02T00:00:00.000Z", "a4"),
		confirmation(staff, 4, "2026-12-20T00:00:00.000Z", "a5", otherSkillId),
		{
			...confirmation(staff, 4, "2026-12-30T00:00:00.000Z", "a6"),
			assessmentKind: "selfReport",
			assessorUserId: staff,
		},
	];

	it.each([
		{
			title:
				"returns the confirmation with the latest assessedAt, not the last appended",
			skillId,
			assessedUserId: staff,
			expectedId: "a2",
		},
		{
			title: "ignores self reports",
			skillId,
			assessedUserId: otherStaff,
			expectedId: "a4",
		},
		{
			title: "returns null when the person has no confirmation for the skill",
			skillId,
			assessedUserId: "nobody" as UserId,
			expectedId: null,
		},
	])("$title", ({ skillId: targetSkillId, assessedUserId, expectedId }) => {
		const latest = findLatestConfirmedSkillAssessment({
			assessments,
			skillId: targetSkillId,
			assessedUserId,
		});
		expect(latest?.skillAssessmentId ?? null).toEqual(expectedId);
	});

	it.each([
		{ minimumLevel: 3 as SkillLevel, expected: 2 },
		{ minimumLevel: 2 as SkillLevel, expected: 2 },
		{ minimumLevel: 4 as SkillLevel, expected: 1 },
	])(
		"counts people whose latest confirmed level is at least $minimumLevel",
		({ minimumLevel, expected }) => {
			expect(
				countPeopleConfirmedAtLevelOrAbove({
					assessments,
					skillId,
					minimumLevel,
				}),
			).toEqual(expected);
		},
	);
});
