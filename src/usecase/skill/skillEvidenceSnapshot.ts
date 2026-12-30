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
	const allWorks = deps.skillRepository.listSkillWorksByTenant
		? await deps.skillRepository.listSkillWorksByTenant({ tenantId })
		: (
				await Promise.all(
					skills.map((skill) =>
						deps.skillRepository.listSkillWorks({
							tenantId,
							skillId: skill.skillId,
						}),
					),
				)
			).flat();
	const worksBySkillId = new Map<string, SkillWork[]>();
	for (const work of allWorks) {
		const works = worksBySkillId.get(work.skillId) ?? [];
		works.push(work);
		worksBySkillId.set(work.skillId, works);
	}
	const allOccurrences = deps.skillWorkOccurrenceRepository
		?.listSkillWorkOccurrencesByTenant
		? await deps.skillWorkOccurrenceRepository.listSkillWorkOccurrencesByTenant(
				{ tenantId },
			)
		: (
				await Promise.all(
					[...worksBySkillId.values()].map((works) =>
						deps.skillWorkOccurrenceRepository?.listSkillWorkOccurrences({
							tenantId,
							workIds: works.map((work) => work.workId),
						}),
					),
				)
			).flatMap((occurrences) => occurrences ?? []);
	const allAssessments = deps.skillAssessmentRepository
		?.listSkillAssessmentsByTenant
		? await deps.skillAssessmentRepository.listSkillAssessmentsByTenant({
				tenantId,
			})
		: (
				await Promise.all(
					skills.map((skill) =>
						deps.skillAssessmentRepository?.listSkillAssessments({
							tenantId,
							skillId: skill.skillId,
						}),
					),
				)
			).flatMap((assessments) => assessments ?? []);
	const allReadings = deps.manualReadingRepository?.listManualReadingsByTenant
		? await deps.manualReadingRepository.listManualReadingsByTenant({
				tenantId,
			})
		: [];
	const allQuestionCounts = deps.manualQuestionRepository
		?.listManualQuestionCountsByTenant
		? await deps.manualQuestionRepository.listManualQuestionCountsByTenant({
				tenantId,
			})
		: [];
	const allSharingRequests = deps.skillSharingRequestRepository
		?.listSkillSharingRequestsByTenant
		? await deps.skillSharingRequestRepository.listSkillSharingRequestsByTenant(
				{ tenantId },
			)
		: (
				await Promise.all(
					skills.map((skill) =>
						deps.skillSharingRequestRepository?.listSkillSharingRequests({
							tenantId,
							filter: { skillId: skill.skillId, requestStatus: "answered" },
						}),
					),
				)
			).flatMap((requests) => requests ?? []);
	const manualLister = deps.manualLookup as
		| (typeof deps.manualLookup & {
				listManualsByTenantId?: (input: {
					tenantId: typeof tenantId;
				}) => Promise<Array<{ manualId: string; workId: string }>>;
		  })
		| undefined;
	const manuals = manualLister?.listManualsByTenantId
		? await manualLister.listManualsByTenantId({ tenantId })
		: [];
	const manualVersionsById = new Map<string, number>();
	if (deps.manualRepository)
		for (const manual of manuals) {
			const versions = await deps.manualRepository.listManualVersionsByManualId(
				{ manualId: manual.manualId as never },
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
