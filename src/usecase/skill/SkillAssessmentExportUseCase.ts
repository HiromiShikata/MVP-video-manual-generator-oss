import {
	canExportProficiency,
	canViewSkillProficiencyOf,
} from "../../domain/permission/skillProficiencyPermission";
import { findLatestConfirmedSkillAssessment } from "../../domain/skill/SkillAssessment";
import type { User } from "../../domain/user/User";
import {
	buildSkillAssessmentCsv,
	type SkillAssessmentCsvRow,
} from "./skillAssessmentCsv";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
} from "./skillSupport";

export const createSkillAssessmentExportUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; organizationId: string | null }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const { users, positions, roles } = await directoryData(
			deps,
			input.viewer.tenantId,
		);
		if (!canExportProficiency({ viewer: input.viewer, roles }))
			return { status: "forbidden" as const };
		const organizations =
			(await deps.organizationRepository?.listOrganizations({
				tenantId: input.viewer.tenantId,
			})) ?? [];
		const skills = await deps.skillRepository.listSkills({
			tenantId: input.viewer.tenantId,
		});
		const rows: SkillAssessmentCsvRow[] = [];
		for (const person of users.filter(
			(user) =>
				canViewSkillProficiencyOf({
					viewer: input.viewer,
					target: user,
					positions,
					roles,
				}) &&
				(input.organizationId === null ||
					user.userOrganizationPositions.some(
						(position) => position.organizationId === input.organizationId,
					)),
		)) {
			for (const skill of skills) {
				const assessment = findLatestConfirmedSkillAssessment({
					assessments:
						(await deps.skillAssessmentRepository?.listSkillAssessments({
							tenantId: input.viewer.tenantId,
							skillId: skill.skillId,
						})) ?? [],
					skillId: skill.skillId,
					assessedUserId: person.userId,
				});
				if (assessment === null) continue;
				rows.push({
					personName: person.displayName,
					organizationName:
						organizations.find(
							(organization) =>
								organization.organizationId ===
								person.userOrganizationPositions[0]?.organizationId,
						)?.organizationName ?? "",
					skillName: skill.skillName,
					confirmedLevel: assessment.skillLevel,
					confirmedBy:
						users.find((user) => user.userId === assessment.assessorUserId)
							?.displayName ?? assessment.assessorUserId,
					confirmedAt: assessment.assessedAt,
				});
			}
		}
		return { status: "ok" as const, csv: buildSkillAssessmentCsv(rows) };
	};
