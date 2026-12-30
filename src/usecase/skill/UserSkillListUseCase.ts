import { canViewSkillProficiencyOf } from "../../domain/permission/skillProficiencyPermission";
import { parseUserId } from "../../domain/shared/ids";
import { findLatestConfirmedSkillAssessment } from "../../domain/skill/SkillAssessment";
import type { User } from "../../domain/user/User";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
} from "./skillSupport";

export const createUserSkillListUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; userId: string }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const userId = parseUserId(input.userId);
		if (userId === null) return { status: "notFound" as const };
		const target =
			(await deps.userDirectory?.findUserById(userId)) ??
			(input.viewer.userId === input.userId ? input.viewer : null);
		if (target === null)
			return {
				status:
					deps.userDirectory === undefined
						? ("forbidden" as const)
						: ("notFound" as const),
			};
		const { positions, roles } = await directoryData(
			deps,
			input.viewer.tenantId,
		);
		if (
			target.tenantId !== input.viewer.tenantId ||
			!canViewSkillProficiencyOf({
				viewer: input.viewer,
				target,
				positions,
				roles,
			})
		)
			return { status: "forbidden" as const };
		const organizations =
			(await deps.organizationRepository?.listOrganizations({
				tenantId: input.viewer.tenantId,
			})) ?? [];
		const skills = await deps.skillRepository.listSkills({
			tenantId: input.viewer.tenantId,
		});
		const result = [];
		const history = [];
		for (const skill of skills) {
			const assessments =
				(await deps.skillAssessmentRepository?.listSkillAssessments({
					tenantId: input.viewer.tenantId,
					skillId: skill.skillId,
				})) ?? [];
			const latest = findLatestConfirmedSkillAssessment({
				assessments,
				skillId: skill.skillId,
				assessedUserId: target.userId,
			});
			result.push({
				skillId: skill.skillId,
				skillName: skill.skillName,
				confirmedLevel: latest?.skillLevel ?? null,
			});
			history.push(
				...assessments
					.filter((assessment) => assessment.assessedUserId === target.userId)
					.map((assessment) => ({
						...assessment,
						commentText:
							assessment.commentText === "" ? null : assessment.commentText,
					})),
			);
		}
		return {
			status: "ok" as const,
			userId: target.userId,
			userName: target.displayName,
			organizationName:
				organizations.find(
					(organization) =>
						organization.organizationId ===
						target.userOrganizationPositions[0]?.organizationId,
				)?.organizationName ?? null,
			isViewer: target.userId === input.viewer.userId,
			skills: result,
			assessmentHistory: history,
		};
	};
