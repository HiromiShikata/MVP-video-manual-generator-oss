import {
	type ManualUsage,
	summarizeManualUsages,
} from "../../domain/manual/ManualUsage";
import {
	canRegisterSkill,
	canViewSkillProficiencyOf,
} from "../../domain/permission/skillProficiencyPermission";
import {
	parseManualId,
	parseSkillId,
	type TenantId,
} from "../../domain/shared/ids";
import { findLatestConfirmedSkillAssessment } from "../../domain/skill/SkillAssessment";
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

const manualUsagesOf = async (
	deps: SkillUseCaseDependencies,
	tenantId: TenantId,
	manualId: string | null,
): Promise<ManualUsage[] | null> => {
	if (deps.manualUsageRepository === undefined) return null;
	const typedManualId = manualId === null ? null : parseManualId(manualId);
	if (typedManualId === null) return [];
	return deps.manualUsageRepository.listManualUsagesByManual({
		tenantId,
		manualId: typedManualId,
	});
};

const countUsagesByUserId = (usages: ManualUsage[]): Map<string, number> => {
	const counts = new Map<string, number>();
	for (const usage of usages)
		counts.set(usage.userId, (counts.get(usage.userId) ?? 0) + 1);
	return counts;
};

export const createSkillGetUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; skillId: string }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const skillId = parseSkillId(input.skillId);
		if (skillId === null)
			return { status: "badRequest" as const, reason: "invalidId" };
		const skill = await deps.skillRepository.findSkillById({
			tenantId: input.viewer.tenantId,
			skillId,
		});
		if (skill === null) return { status: "notFound" as const };
		const { users, positions, roles } = await directoryData(
			deps,
			input.viewer.tenantId,
		);
		const visiblePeople = users.filter(
			(user) =>
				canViewSkillProficiencyOf({
					viewer: input.viewer,
					target: user,
					positions,
					roles,
				}) && user.accountStatus === "active",
		);
		const skills = [skill];
		const snapshot = await loadSkillEvidenceSnapshot(
			deps,
			input.viewer,
			skills,
			visiblePeople,
		);
		const manual = snapshot.manualBySkillId.get(skill.skillId) ?? null;
		const works = (snapshot.worksBySkillId.get(skill.skillId) ?? []).map(
			(work) => ({ workId: work.workId, workName: "" }),
		);
		const workNames =
			deps.workLookup?.listWorksByTenantId === undefined
				? []
				: await deps.workLookup.listWorksByTenantId({
						tenantId: input.viewer.tenantId,
					});
		for (const work of works) {
			const workName = workNames.find(
				(candidate) => candidate.workId === work.workId,
			)?.workName;
			if (workName === undefined && deps.workLookup !== undefined)
				throw new Error("Referenced work is missing");
			work.workName = workName ?? "";
		}
		const manualUsages = await manualUsagesOf(
			deps,
			input.viewer.tenantId,
			manual?.manualId ?? null,
		);
		const usageCountByUserId =
			manualUsages === null ? null : countUsagesByUserId(manualUsages);
		const typedManualId =
			manual === null ? null : parseManualId(manual.manualId);
		const manualUsageSummary =
			manualUsages === null || manual === null || typedManualId === null
				? null
				: summarizeManualUsages({
						manualId: typedManualId,
						latestManualVersionNumber: manual.manualVersionNumber,
						usages: manualUsages,
					});
		const people = visiblePeople.map((person) => {
			const evidence = snapshot.evidenceBySkillAndUser.get(
				`${skill.skillId}:${person.userId}`,
			) ?? {
				occurrenceCount: 0,
				personMedianDurationSeconds: null,
				referenceDurationSeconds: null,
				hasReadCurrentManual: false,
				hasSharedManual: false,
			};
			const confirmed = latestAssessment(
				snapshot.assessments,
				skill.skillId,
				person.userId,
				"supervisorConfirmation",
			);
			const selfReport = latestAssessment(
				snapshot.assessments,
				skill.skillId,
				person.userId,
				"selfReport",
			);
			const selectedPosition = person.userOrganizationPositions[0];
			const occurrence =
				snapshot.countedOccurrencesBySkillId
					.get(skill.skillId)
					?.filter((item) => item.workerUserId === person.userId) ?? [];
			return {
				userId: person.userId,
				userName: person.displayName,
				organizationId: selectedPosition?.organizationId ?? "",
				organizationName:
					positions.length >= 0 ? (deps.organizationRepository ? "" : "") : "",
				confirmed: assessmentPayload(confirmed, users),
				selfReport: assessmentPayload(selfReport, users),
				candidateLevel: calculateSkillLevelCandidate(evidence),
				occurrenceCount: evidence.occurrenceCount,
				medianDurationSeconds: evidence.personMedianDurationSeconds,
				lastPerformedAt:
					occurrence
						.map((item) => item.recordingStartedAt)
						.filter((value) => value !== undefined)
						.sort()
						.at(-1) ?? null,
				manualReadAt: manual?.readAtByUserId.get(person.userId) ?? null,
				nextRequirement: calculateNextSkillRequirement(evidence),
				questionCount: manual?.questionCountByUserId.get(person.userId) ?? 0,
				...(usageCountByUserId === null
					? {}
					: { manualUsageCount: usageCountByUserId.get(person.userId) ?? 0 }),
			};
		});
		const organizationNames = new Map(
			(
				(await deps.organizationRepository?.listOrganizations({
					tenantId: input.viewer.tenantId,
				})) ?? []
			).map((organization) => [
				organization.organizationId,
				organization.organizationName,
			]),
		);
		for (const person of people)
			person.organizationName =
				organizationNames.get(person.organizationId) ?? "";
		const assessmentHistory = snapshot.assessments
			.filter((assessment) => assessment.skillId === skill.skillId)
			.filter((assessment) =>
				visiblePeople.some(
					(person) => person.userId === assessment.assessedUserId,
				),
			)
			.sort((first, second) =>
				second.assessedAt.localeCompare(first.assessedAt),
			)
			.map((assessment) => ({
				...(assessmentPayload(assessment, users) ?? {}),
				assessedUserId: assessment.assessedUserId,
				assessedUserName: (() => {
					const assessedUser = users.find(
						(user) => user.userId === assessment.assessedUserId,
					);
					if (assessedUser === undefined)
						throw new Error("Referenced assessed user is missing");
					return assessedUser.displayName;
				})(),
			}));
		const independentPersonCount = visiblePeople.filter(
			(person) =>
				(findLatestConfirmedSkillAssessment({
					assessments: snapshot.assessments,
					skillId: skill.skillId,
					assessedUserId: person.userId,
				})?.skillLevel ?? 0) >= 3,
		).length;
		const referenceDurationSeconds =
			snapshot.evidenceBySkillAndUser.get(
				`${skill.skillId}:${visiblePeople[0]?.userId}`,
			)?.referenceDurationSeconds ?? null;
		return {
			status: "ok" as const,
			skillId: skill.skillId,
			skillName: skill.skillName,
			independentPersonCount,
			referenceDurationSeconds,
			durationLimitSeconds:
				referenceDurationSeconds === null ? null : referenceDurationSeconds * 2,
			manual:
				manual === null
					? null
					: {
							manualId: manual.manualId,
							manualVersionNumber: manual.manualVersionNumber,
							readPersonCount: visiblePeople.filter((person) =>
								manual.readAtByUserId.has(person.userId),
							).length,
							...(manualUsageSummary === null
								? {}
								: {
										usageUserCount: manualUsageSummary.distinctUserCount,
										usageCount: manualUsageSummary.usageCount,
										mostFrequentStuckStepNumber:
											manualUsageSummary.mostFrequentStuckStepNumber,
										mostFrequentStuckCount:
											manualUsageSummary.mostFrequentStuckCount,
									}),
						},
			works,
			people,
			assessmentHistory,
			canManageProficiency: canRegisterSkill({ viewer: input.viewer, roles }),
		};
	};
