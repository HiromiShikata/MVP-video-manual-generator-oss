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
	const manualVersionsById = new Map<string, number>();
	const allVersions = await deps.manualRepository.listManualVersionsByTenantId({
		tenantId,
	});
	for (const manual of manuals) {
		const versions = allVersions.filter(
			(version) => version.manualId === manual.manualId,
		);
		if (versions.length > 0)
			manualVersionsById.set(
				manual.manualId,
				Math.max(...versions.map((version) => version.manualVersionNumber)),
			);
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
		const manual = manuals.find((candidate) =>
			linkedWorkIds.includes(candidate.workId),
		);
		if (manual !== undefined && manualVersionsById.has(manual.manualId)) {
			const currentVersionNumber = manualVersionsById.get(manual.manualId);
			if (currentVersionNumber === undefined) continue;
			const readAtByUserId = new Map(
				allReadings
					.filter(
						(reading) =>
							reading.manualId === manual.manualId &&
							reading.manualVersionNumber === currentVersionNumber,
					)
					.map((reading) => [reading.readerUserId, reading.completedAt]),
			);
			const questionCount = allQuestionCounts
				.filter((count) => count.skillId === skill.skillId)
				.reduce((total, count) => total + count.questionCount, 0);
			manualBySkillId.set(skill.skillId, {
				manualId: manual.manualId,
				manualVersionNumber: currentVersionNumber,
				readAtByUserId,
				questionCountByUserId: new Map(
					users.map((user) => [user.userId, questionCount]),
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
		: {
				skillAssessmentId: assessment.skillAssessmentId,
				assessmentKind: assessment.assessmentKind,
				skillLevel: assessment.skillLevel,
				commentText:
					assessment.commentText === "" ? null : assessment.commentText,
				assessedByUserId: assessment.assessorUserId,
				assessedByUserName:
					users.find((user) => user.userId === assessment.assessorUserId)
						?.displayName ?? assessment.assessorUserId,
				assessedAt: assessment.assessedAt,
			};
