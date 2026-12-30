import type { SkillAssessmentId, SkillId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { SkillLevel } from "./SkillLevel";
import { isSkillLevel } from "./SkillLevel";

export type SkillAssessmentKind = "selfReport" | "supervisorConfirmation";

export interface SkillAssessment {
	skillAssessmentId: SkillAssessmentId;
	skillId: SkillId;
	assessedUserId: UserId;
	assessorUserId: UserId;
	assessmentKind: SkillAssessmentKind;
	skillLevel: SkillLevel;
	commentText: string;
	assessedAt: UtcIso8601;
}

export interface SkillAssessmentCreationInput {
	skillAssessmentId: SkillAssessmentId;
	skillId: SkillId;
	assessedUserId: UserId;
	assessorUserId: UserId;
	assessmentKind: SkillAssessmentKind;
	isAssessorPermittedToConfirm: boolean;
	skillLevel: number;
	commentText: string;
	assessedAt: UtcIso8601;
}

export type SkillAssessmentCreationResult =
	| { status: "ok"; assessment: SkillAssessment }
	| {
			status: "error";
			reason:
				| "invalidSkillLevel"
				| "selfConfirmationRejected"
				| "confirmationNotPermitted"
				| "selfReportByOtherUserRejected";
	  };

export const createSkillAssessment = (
	input: SkillAssessmentCreationInput,
): SkillAssessmentCreationResult => {
	const skillLevel = input.skillLevel;
	if (!isSkillLevel(skillLevel))
		return { status: "error", reason: "invalidSkillLevel" };
	const isSelfAssessment = input.assessorUserId === input.assessedUserId;
	if (input.assessmentKind === "supervisorConfirmation" && isSelfAssessment)
		return { status: "error", reason: "selfConfirmationRejected" };
	if (
		input.assessmentKind === "supervisorConfirmation" &&
		!input.isAssessorPermittedToConfirm
	)
		return { status: "error", reason: "confirmationNotPermitted" };
	if (input.assessmentKind === "selfReport" && !isSelfAssessment)
		return { status: "error", reason: "selfReportByOtherUserRejected" };
	return {
		status: "ok",
		assessment: {
			skillAssessmentId: input.skillAssessmentId,
			skillId: input.skillId,
			assessedUserId: input.assessedUserId,
			assessorUserId: input.assessorUserId,
			assessmentKind: input.assessmentKind,
			skillLevel,
			commentText: input.commentText,
			assessedAt: input.assessedAt,
		},
	};
};

export const findLatestConfirmedSkillAssessment = ({
	assessments,
	skillId,
	assessedUserId,
}: {
	assessments: SkillAssessment[];
	skillId: SkillId;
	assessedUserId: UserId;
}): SkillAssessment | null => {
	let latest: SkillAssessment | null = null;
	for (const assessment of assessments) {
		if (
			assessment.assessmentKind !== "supervisorConfirmation" ||
			assessment.skillId !== skillId ||
			assessment.assessedUserId !== assessedUserId
		)
			continue;
		if (
			latest === null ||
			Date.parse(assessment.assessedAt) >= Date.parse(latest.assessedAt)
		)
			latest = assessment;
	}
	return latest;
};

export const countPeopleConfirmedAtLevelOrAbove = ({
	assessments,
	skillId,
	minimumLevel,
}: {
	assessments: SkillAssessment[];
	skillId: SkillId;
	minimumLevel: SkillLevel;
}): number => {
	const confirmedUserIds = new Set(
		assessments
			.filter(
				(assessment) =>
					assessment.skillId === skillId &&
					assessment.assessmentKind === "supervisorConfirmation",
			)
			.map((assessment) => assessment.assessedUserId),
	);
	return [...confirmedUserIds].filter((assessedUserId) => {
		const latest = findLatestConfirmedSkillAssessment({
			assessments,
			skillId,
			assessedUserId,
		});
		return latest !== null && latest.skillLevel >= minimumLevel;
	}).length;
};
