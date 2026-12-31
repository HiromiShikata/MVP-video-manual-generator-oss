import { canViewSkillProficiencyOf } from "../../domain/permission/skillProficiencyPermission";
import { parseUserId } from "../../domain/shared/ids";
import {
	calculateNextSkillRequirement,
	calculateSkillLevelCandidate,
} from "../../domain/skill/skillLevelRules";
import type { User } from "../../domain/user/User";
import {
	assessmentPayload,
	latestAssessment,
	loadSkillEvidenceSnapshot,
} from "./skillEvidenceSnapshot";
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
		if (target === null) return { status: "notFound" as const };
		const { users, positions, roles } = await directoryData(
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
		const skills = await deps.skillRepository.listSkills({
			tenantId: input.viewer.tenantId,
		});
		const snapshot = await loadSkillEvidenceSnapshot(
			deps,
			input.viewer,
			skills,
			users,
		);
		const organizations =
			(await deps.organizationRepository?.listOrganizations({
				tenantId: input.viewer.tenantId,
			})) ?? [];
		const organizationName =
			organizations.find(
				(organization) =>
					organization.organizationId ===
					target.userOrganizationPositions[0]?.organizationId,
			)?.organizationName ?? "";
		const result = skills.map((skill) => {
			const evidence = snapshot.evidenceBySkillAndUser.get(
				`${skill.skillId}:${target.userId}`,
			) ?? {
				occurrenceCount: 0,
				personMedianDurationSeconds: null,
				referenceDurationSeconds: null,
				hasReadCurrentManual: false,
				hasSharedManual: false,
			};
			const manual = snapshot.manualBySkillId.get(skill.skillId) ?? null;
			return {
				skillId: skill.skillId,
				skillName: skill.skillName,
				manual:
					manual === null
						? null
						: {
								manualId: manual.manualId,
								manualVersionNumber: manual.manualVersionNumber,
							},
				confirmed: assessmentPayload(
					latestAssessment(
						snapshot.assessments,
						skill.skillId,
						target.userId,
						"supervisorConfirmation",
					),
					users,
				),
				selfReport: assessmentPayload(
					latestAssessment(
						snapshot.assessments,
						skill.skillId,
						target.userId,
						"selfReport",
					),
					users,
				),
				candidateLevel: calculateSkillLevelCandidate(evidence),
				occurrenceCount: evidence.occurrenceCount,
				medianDurationSeconds: evidence.personMedianDurationSeconds,
				lastPerformedAt:
					snapshot.countedOccurrencesBySkillId
						.get(skill.skillId)
						?.filter((occurrence) => occurrence.workerUserId === target.userId)
						.map((occurrence) => occurrence.recordingStartedAt)
						.filter((value) => value !== undefined)
						.sort()
						.at(-1) ?? null,
				manualReadAt: manual?.readAtByUserId.get(target.userId) ?? null,
				nextRequirement: calculateNextSkillRequirement(evidence),
				questionCount: manual?.questionCountByUserId.get(target.userId) ?? 0,
			};
		});
		const assessmentHistory = snapshot.assessments
			.filter((assessment) => assessment.assessedUserId === target.userId)
			.sort((first, second) =>
				second.assessedAt.localeCompare(first.assessedAt),
			)
			.map((assessment) => ({
				...(assessmentPayload(assessment, users) ?? {}),
				skillId: assessment.skillId,
				skillName:
					skills.find((skill) => skill.skillId === assessment.skillId)
						?.skillName ?? assessment.skillId,
			}));
		return {
			status: "ok" as const,
			userId: target.userId,
			userName: target.displayName,
			organizationName,
			isViewer: target.userId === input.viewer.userId,
			skills: result,
			assessmentHistory,
		};
	};
