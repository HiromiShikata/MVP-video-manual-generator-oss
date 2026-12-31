import type { Skill, SkillWork } from "../../domain/skill/Skill";
import type { SkillAssessment } from "../../domain/skill/SkillAssessment";
import {
	calculateSkillLevelEvidence,
	calculateSkillReferenceDurationSeconds,
	selectCountedSkillWorkOccurrences,
} from "../../domain/skill/skillOccurrences";
import type { User } from "../../domain/user/User";
import type { SkillUseCaseDependencies } from "./skillSupport";

export type SkillEvidenceSnapshot = {
	worksBySkillId: Map<string, SkillWork[]>;
	countedOccurrencesBySkillId: Map<
		string,
		ReturnType<typeof selectCountedSkillWorkOccurrences>
	>;
	assessments: SkillAssessment[];
	evidenceBySkillAndUser: Map<
		string,
		ReturnType<typeof calculateSkillLevelEvidence>
	>;
	manualBySkillId: Map<
		string,
		{
			manualId: string;
			manualVersionNumber: number;
			readAtByUserId: Map<string, string>;
			questionCountByUserId: Map<string, number>;
		} | null
	>;
};

export const loadSkillEvidenceSnapshot = async (
	deps: SkillUseCaseDependencies,
	viewer: User,
	skills: Skill[],
	users: User[],
): Promise<SkillEvidenceSnapshot> => {
	const tenantId = viewer.tenantId;
	if (
		!deps.skillRepository.listSkillWorksByTenant ||
		!deps.skillWorkOccurrenceRepository?.listSkillWorkOccurrencesByTenant ||
		!deps.skillAssessmentRepository?.listSkillAssessmentsByTenant ||
		!deps.manualReadingRepository?.listManualReadingsByTenant ||
		!deps.manualQuestionRepository?.listManualQuestionCountsByTenant ||
		!deps.skillSharingRequestRepository?.listSkillSharingRequestsByTenant ||
		!deps.manualLookup?.listManualsByTenantId ||
		!deps.manualRepository?.listManualVersionsByTenantId
	)
		throw new Error("Skill evidence batch repositories are required");
	const allWorks = await deps.skillRepository.listSkillWorksByTenant({
		tenantId,
	});
	const worksBySkillId = new Map<string, SkillWork[]>();
	for (const work of allWorks) {
		const works = worksBySkillId.get(work.skillId) ?? [];
		works.push(work);
		worksBySkillId.set(work.skillId, works);
	}
	const allOccurrences =
		await deps.skillWorkOccurrenceRepository.listSkillWorkOccurrencesByTenant({
			tenantId,
		});
	const allAssessments =
		await deps.skillAssessmentRepository.listSkillAssessmentsByTenant({
			tenantId,
		});
	const allReadings =
		await deps.manualReadingRepository.listManualReadingsByTenant({ tenantId });
	const allQuestionCounts =
		await deps.manualQuestionRepository.listManualQuestionCountsByTenant({
			tenantId,
		});
	const allSharingRequests =
		await deps.skillSharingRequestRepository.listSkillSharingRequestsByTenant({
			tenantId,
		});
	const manuals = await deps.manualLookup.listManualsByTenantId({ tenantId });
	const manualVersionsById = new Map<
		string,
		{ manualVersionNumber: number; createdAt: string }
	>();
	const allVersions = await deps.manualRepository.listManualVersionsByTenantId({
		tenantId,
	});
	for (const manual of manuals) {
		const versions = allVersions.filter(
			(version) => version.manualId === manual.manualId,
		);
		if (versions.length > 0) {
			const current = versions.sort(
				(first, second) =>
					second.manualVersionNumber - first.manualVersionNumber,
			)[0];
			manualVersionsById.set(manual.manualId, {
				manualVersionNumber: current.manualVersionNumber,
				createdAt: current.createdAt,
			});
		}
	}
	const evidenceBySkillAndUser = new Map<
		string,
		ReturnType<typeof calculateSkillLevelEvidence>
	>();
	const countedOccurrencesBySkillId = new Map<
		string,
		ReturnType<typeof selectCountedSkillWorkOccurrences>
	>();
	const manualBySkillId = new Map<
		string,
		SkillEvidenceSnapshot["manualBySkillId"] extends Map<string, infer Value>
			? Value
			: never
	>();
	for (const skill of skills) {
		const linkedWorkIds = (worksBySkillId.get(skill.skillId) ?? [])
			.filter((work) => work.linkStatus === "linked")
			.map((work) => work.workId);
		const countedOccurrences = selectCountedSkillWorkOccurrences({
			occurrences: allOccurrences.filter((occurrence) =>
				linkedWorkIds.includes(occurrence.workId),
			),
			linkedWorkIds,
		});
		countedOccurrencesBySkillId.set(skill.skillId, countedOccurrences);
		const sharerUserIds = allSharingRequests
			.filter(
				(request) =>
					request.skillId === skill.skillId &&
					request.requestStatus === "answered",
			)
			.map((request) => request.recipientUserId);
		const referenceDurationSeconds = calculateSkillReferenceDurationSeconds({
			countedOccurrences,
			sharerUserIds,
		});
		for (const user of users) {
			const key = `${skill.skillId}:${user.userId}`;
			const evidence = calculateSkillLevelEvidence({
				countedOccurrences,
				userId: user.userId,
				referenceDurationSeconds,
				hasReadCurrentManual: false,
				hasSharedManual: sharerUserIds.includes(user.userId),
			});
			evidenceBySkillAndUser.set(key, evidence);
		}
		manualBySkillId.set(skill.skillId, null);
		const manualCandidates = manuals
			.filter(
				(candidate) =>
					linkedWorkIds.includes(candidate.workId) &&
					manualVersionsById.has(candidate.manualId),
			)
			.sort((first, second) => {
				const firstVersion = manualVersionsById.get(first.manualId) ?? {
					manualVersionNumber: 0,
					createdAt: "",
				};
				const secondVersion = manualVersionsById.get(second.manualId) ?? {
					manualVersionNumber: 0,
					createdAt: "",
				};
				return (
					secondVersion.createdAt.localeCompare(firstVersion.createdAt) ||
					second.manualId.localeCompare(first.manualId)
				);
			});
		const manual = manualCandidates[0];
		if (manual !== undefined && manualVersionsById.has(manual.manualId)) {
			const currentVersionNumber = manualVersionsById.get(
				manual.manualId,
			)?.manualVersionNumber;
			if (currentVersionNumber === undefined) continue;
			const currentManualVersions = new Map([
				[
					manual.manualId,
					manualVersionsById.get(manual.manualId)?.manualVersionNumber,
				],
			]);
			const readAtByUserId = new Map<string, string>();
			for (const reading of allReadings) {
				if (
					currentManualVersions.get(reading.manualId) !==
					reading.manualVersionNumber
				)
					continue;
				const currentReadAt = readAtByUserId.get(reading.readerUserId);
				if (currentReadAt === undefined || currentReadAt < reading.completedAt)
					readAtByUserId.set(reading.readerUserId, reading.completedAt);
			}
			const questionCounts = new Map(
				allQuestionCounts
					.filter((count) => count.skillId === skill.skillId)
					.map((count) => [count.askedByUserId, count.questionCount]),
			);
			manualBySkillId.set(skill.skillId, {
				manualId: manual.manualId,
				manualVersionNumber: currentVersionNumber,
				readAtByUserId,
				questionCountByUserId: new Map(
					users.map((user) => [
						user.userId,
						questionCounts.get(user.userId) ?? 0,
					]),
				),
			});
			for (const user of users) {
				const key = `${skill.skillId}:${user.userId}`;
				const prior = evidenceBySkillAndUser.get(key);
				if (prior)
					evidenceBySkillAndUser.set(key, {
						...prior,
						hasReadCurrentManual: readAtByUserId.has(user.userId),
					});
			}
		}
	}
	return {
		worksBySkillId,
		countedOccurrencesBySkillId,
		assessments: allAssessments,
		evidenceBySkillAndUser,
		manualBySkillId,
	};
};

export const latestAssessment = (
	assessments: SkillAssessment[],
	skillId: string,
	userId: string,
	kind: SkillAssessment["assessmentKind"],
) => {
	const matching = assessments.filter(
		(assessment) =>
			assessment.skillId === skillId &&
			assessment.assessedUserId === userId &&
			assessment.assessmentKind === kind,
	);
	return matching.length === 0 ? null : matching[matching.length - 1];
};

export const assessmentPayload = (
	assessment: SkillAssessment | null,
	users: User[],
) =>
	assessment === null
		? null
		: (() => {
				const assessor = users.find(
					(user) => user.userId === assessment.assessorUserId,
				);
				if (assessor === undefined)
					throw new Error("Referenced assessor user is missing");
				return {
					skillAssessmentId: assessment.skillAssessmentId,
					assessmentKind: assessment.assessmentKind,
					skillLevel: assessment.skillLevel,
					commentText:
						assessment.commentText === "" ? null : assessment.commentText,
					assessedByUserId: assessment.assessorUserId,
					assessedByUserName: assessor.displayName,
					assessedAt: assessment.assessedAt,
				};
			})();
