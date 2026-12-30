import {
	canExportProficiency,
	canRegisterSkill,
	canViewSkillProficiencyOf,
} from "../../domain/permission/skillProficiencyPermission";
import { findLatestConfirmedSkillAssessment } from "../../domain/skill/SkillAssessment";
import { calculateSkillLevelCandidate } from "../../domain/skill/skillLevelRules";
import type { User } from "../../domain/user/User";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
} from "./skillSupport";

export const createSkillListUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; organizationId: string | null }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const { users, positions, roles } = await directoryData(
			deps,
			input.viewer.tenantId,
		);
		const skills = await deps.skillRepository.listSkills({
			tenantId: input.viewer.tenantId,
		});
		const organizations =
			(await deps.organizationRepository?.listOrganizations({
				tenantId: input.viewer.tenantId,
			})) ?? [];
		const visiblePeople = users.filter(
			(user) =>
				(input.organizationId === null ||
					user.userOrganizationPositions.some(
						(position) => position.organizationId === input.organizationId,
					)) &&
				canViewSkillProficiencyOf({
					viewer: input.viewer,
					target: user,
					positions,
					roles,
				}),
		);
		const people = [];
		for (const person of visiblePeople) {
			const levels = [];
			for (const skill of skills) {
				const works = (
					await deps.skillRepository.listSkillWorks({
						tenantId: input.viewer.tenantId,
						skillId: skill.skillId,
					})
				).filter((work) => work.linkStatus === "linked");
				const occurrence =
					(await deps.skillWorkOccurrenceRepository?.listSkillWorkOccurrences({
						tenantId: input.viewer.tenantId,
						workIds: works.map((work) => work.workId),
					})) ?? [];
				const latest = findLatestConfirmedSkillAssessment({
					assessments:
						(await deps.skillAssessmentRepository?.listSkillAssessments({
							tenantId: input.viewer.tenantId,
							skillId: skill.skillId,
						})) ?? [],
					skillId: skill.skillId,
					assessedUserId: person.userId,
				});
				const evidence = {
					occurrenceCount: occurrence.filter(
						(item) => item.workerUserId === person.userId,
					).length,
					personMedianDurationSeconds: null,
					referenceDurationSeconds: null,
					hasReadCurrentManual: false,
					hasSharedManual: false,
				};
				levels.push({
					skillId: skill.skillId,
					confirmedLevel: latest?.skillLevel ?? null,
					candidateLevel: calculateSkillLevelCandidate(evidence),
					occurrenceCount: evidence.occurrenceCount,
					medianDurationSeconds: evidence.personMedianDurationSeconds,
				});
			}
			people.push({
				userId: person.userId,
				userName: person.displayName,
				organizationId:
					person.userOrganizationPositions[0]?.organizationId ?? null,
				organizationName:
					organizations.find(
						(organization) =>
							organization.organizationId ===
							person.userOrganizationPositions[0]?.organizationId,
					)?.organizationName ?? null,
				levels,
			});
		}
		return {
			status: "ok" as const,
			skills:
				deps.userDirectory === undefined
					? []
					: skills.map((skill) => ({
							skillId: skill.skillId,
							skillName: skill.skillName,
							independentPersonCount: 0,
							manual: null,
						})),
			people,
			organizations: organizations.map((organization) => ({
				organizationId: organization.organizationId,
				organizationName: organization.organizationName,
			})),
			canManageProficiency: canRegisterSkill({ viewer: input.viewer, roles }),
			canExportProficiency: canExportProficiency({
				viewer: input.viewer,
				roles,
			}),
		};
	};
