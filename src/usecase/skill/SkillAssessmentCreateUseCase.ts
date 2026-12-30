import { canConfirmSkillAssessment } from "../../domain/permission/skillProficiencyPermission";
import {
	parseSkillAssessmentId,
	parseSkillId,
	parseUserId,
} from "../../domain/shared/ids";
import { createSkillAssessment } from "../../domain/skill/SkillAssessment";
import type { User } from "../../domain/user/User";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
	targetUser,
} from "./skillSupport";

export const createSkillAssessmentCreateUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: {
		viewer: User;
		skillId: string;
		assessedUserId: string;
		assessmentKind: "selfReport" | "supervisorConfirmation";
		skillLevel: number;
		commentText: string | null;
	}) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const skillId = parseSkillId(input.skillId);
		const assessedUserId = parseUserId(input.assessedUserId);
		if (skillId === null || assessedUserId === null)
			return { status: "badRequest" as const, reason: "invalidId" };
		const skill = await deps.skillRepository.findSkillById({
			tenantId: input.viewer.tenantId,
			skillId,
		});
		if (skill === null) return { status: "notFound" as const };
		const assessedUser = await targetUser(deps, input.viewer, assessedUserId);
		if (
			assessedUser === null ||
			assessedUser.tenantId !== input.viewer.tenantId
		)
			return { status: "forbidden" as const };
		const { positions, roles } = await directoryData(
			deps,
			input.viewer.tenantId,
		);
		const permissionViewer = {
			...input.viewer,
			userOrganizations: input.viewer.userOrganizations ?? [],
		};
		const permissionAssessedUser = {
			...assessedUser,
			userOrganizations: assessedUser.userOrganizations ?? [],
		};
		const isAssessorPermittedToConfirm =
			input.assessmentKind === "supervisorConfirmation" &&
			canConfirmSkillAssessment({
				viewer: permissionViewer,
				assessedUser: permissionAssessedUser,
				positions,
				roles,
			});
		if (
			input.assessmentKind === "supervisorConfirmation" &&
			!isAssessorPermittedToConfirm
		)
			return { status: "forbidden" as const };
		if (
			input.assessmentKind === "selfReport" &&
			input.viewer.userId !== assessedUser.userId
		)
			return { status: "forbidden" as const };
		const skillAssessmentId = parseSkillAssessmentId(deps.newId());
		if (skillAssessmentId === null)
			return { status: "badRequest" as const, reason: "invalidId" };
		const created = createSkillAssessment({
			skillAssessmentId,
			skillId: skill.skillId,
			assessedUserId: assessedUser.userId,
			assessorUserId: input.viewer.userId,
			assessmentKind: input.assessmentKind,
			isAssessorPermittedToConfirm,
			skillLevel: input.skillLevel,
			commentText: input.commentText ?? "",
			assessedAt: deps.now(),
		});
		if (created.status === "error")
			return { status: "badRequest" as const, reason: created.reason };
		await deps.skillAssessmentRepository?.appendSkillAssessment({
			tenantId: input.viewer.tenantId,
			assessment: created.assessment,
		});
		return {
			status: "ok" as const,
			skillAssessmentId: created.assessment.skillAssessmentId,
		};
	};
