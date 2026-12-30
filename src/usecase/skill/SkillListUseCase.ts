import {
	canExportProficiency,
	canRegisterSkill,
	canViewSkillOrganization,
	canViewSkillProficiencyOf,
} from "../../domain/permission/skillProficiencyPermission";
import { findLatestConfirmedSkillAssessment } from "../../domain/skill/SkillAssessment";
import { calculateSkillLevelCandidate } from "../../domain/skill/skillLevelRules";
import type { User } from "../../domain/user/User";
import { loadSkillEvidenceSnapshot } from "./skillEvidenceSnapshot";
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
		const viewablePeople = users.filter(
			(user) =>
				canViewSkillProficiencyOf({
					viewer: input.viewer,
					target: user,
					positions,
					roles,
				}) && user.accountStatus === "active",
		);
		const viewableOrganizationIds = new Set(
			organizations
				.filter((organization) =>
					canViewSkillOrganization({
						viewer: input.viewer,
						organizationId: organization.organizationId,
						people: users,
						positions,
						roles,
					}),
				)
				.map((organization) => organization.organizationId),
		);
		const filterIsViewable =
			input.organizationId === null ||
			viewableOrganizationIds.has(input.organizationId);
		const visiblePeople = viewablePeople.filter(
			(user) =>
				filterIsViewable &&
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
		const snapshot = await loadSkillEvidenceSnapshot(
			deps,
			input.viewer,
			skills,
			visiblePeople,
		);
		const people = visiblePeople.map((person) => {
			const selectedPosition =
				input.organizationId === null
					? person.userOrganizationPositions[0]
					: person.userOrganizationPositions.find(
							(position) => position.organizationId === input.organizationId,
						);
			return {
				userId: person.userId,
				userName: person.displayName,
				organizationId: selectedPosition?.organizationId ?? "",
				organizationName:
					organizations.find(
						(organization) =>
							organization.organizationId === selectedPosition?.organizationId,
					)?.organizationName ?? "",
				levels: skills.map((skill) => {
					const evidence = snapshot.evidenceBySkillAndUser.get(
						`${skill.skillId}:${person.userId}`,
					);
					const confirmed = findLatestConfirmedSkillAssessment({
						assessments: snapshot.assessments,
						skillId: skill.skillId,
						assessedUserId: person.userId,
					});
					return {
						skillId: skill.skillId,
						confirmedLevel: confirmed?.skillLevel ?? null,
						candidateLevel: evidence
							? calculateSkillLevelCandidate(evidence)
							: null,
						occurrenceCount: evidence?.occurrenceCount ?? 0,
						medianDurationSeconds:
							evidence?.personMedianDurationSeconds ?? null,
					};
				}),
			};
		});
		return {
			status: "ok" as const,
			skills: skills.map((skill) => {
				const confirmedPeople = visiblePeople.filter(
					(person) =>
						(findLatestConfirmedSkillAssessment({
							assessments: snapshot.assessments,
							skillId: skill.skillId,
							assessedUserId: person.userId,
						})?.skillLevel ?? 0) >= 3,
				);
				const manual = snapshot.manualBySkillId.get(skill.skillId);
				return {
					skillId: skill.skillId,
					skillName: skill.skillName,
					independentPersonCount: confirmedPeople.length,
					manual:
						manual === null || manual === undefined
							? null
							: {
									manualId: manual.manualId,
									manualVersionNumber: manual.manualVersionNumber,
								},
				};
			}),
			people,
			organizations: organizations
				.filter((organization) =>
					viewableOrganizationIds.has(organization.organizationId),
				)
				.map((organization) => ({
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
