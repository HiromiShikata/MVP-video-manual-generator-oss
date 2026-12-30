import { canRegisterSkill } from "../../domain/permission/skillProficiencyPermission";
import { findLatestConfirmedSkillAssessment } from "../../domain/skill/SkillAssessment";
import { calculateSkillLevelCandidate } from "../../domain/skill/skillLevelRules";
import type { User } from "../../domain/user/User";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
} from "./skillSupport";

export const createSkillGetUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; skillId: string }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const skill = await deps.skillRepository.findSkillById({
			tenantId: input.viewer.tenantId,
			skillId: input.skillId as never,
		});
		if (skill === null) return { status: "notFound" as const };
		const { users, positions, roles } = await directoryData(
			deps,
			input.viewer.tenantId,
		);
		const works = await deps.skillRepository.listSkillWorks({
			tenantId: input.viewer.tenantId,
			skillId: skill.skillId,
		});
		const linkedWorkIds = works
			.filter((work) => work.linkStatus === "linked")
			.map((work) => work.workId);
		const occurrences =
			(await deps.skillWorkOccurrenceRepository?.listSkillWorkOccurrences({
				tenantId: input.viewer.tenantId,
				workIds: linkedWorkIds,
			})) ?? [];
		const assessments =
			(await deps.skillAssessmentRepository?.listSkillAssessments({
				tenantId: input.viewer.tenantId,
				skillId: skill.skillId,
			})) ?? [];
		const people = users
			.filter((user) => user.accountStatus === "active")
			.map((person) => {
				const evidence = {
					occurrenceCount: occurrences.filter(
						(item) => item.workerUserId === person.userId,
					).length,
					personMedianDurationSeconds: null,
					referenceDurationSeconds: null,
					hasReadCurrentManual: false,
					hasSharedManual: false,
				};
				return {
					userId: person.userId,
					userName: person.displayName,
					confirmedLevel:
						findLatestConfirmedSkillAssessment({
							assessments,
							skillId: skill.skillId,
							assessedUserId: person.userId,
						})?.skillLevel ?? null,
					candidateLevel: calculateSkillLevelCandidate(evidence),
					occurrenceCount: evidence.occurrenceCount,
					medianDurationSeconds: null,
				};
			});
		return {
			status: "ok" as const,
			skillId: skill.skillId,
			skillName: skill.skillName,
			referenceDurationSeconds: null,
			durationLimitSeconds: null,
			manual: null,
			works,
			people,
			assessmentHistory: assessments.map((assessment) => ({
				...assessment,
				commentText:
					assessment.commentText === "" ? null : assessment.commentText,
			})),
			canManageProficiency: canRegisterSkill({ viewer: input.viewer, roles }),
			positions,
		};
	};
