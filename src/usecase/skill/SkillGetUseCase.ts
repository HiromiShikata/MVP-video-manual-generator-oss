import type { Manual } from "../../domain/manual/Manual";
import {
	canRegisterSkill,
	canViewSkillProficiencyOf,
} from "../../domain/permission/skillProficiencyPermission";
import { parseManualId, parseSkillId } from "../../domain/shared/ids";
import { findLatestConfirmedSkillAssessment } from "../../domain/skill/SkillAssessment";
import {
	calculateNextSkillRequirement,
	calculateSkillLevelCandidate,
} from "../../domain/skill/skillLevelRules";
import {
	calculateSkillLevelEvidence,
	calculateSkillReferenceDurationSeconds,
	selectCountedSkillWorkOccurrences,
} from "../../domain/skill/skillOccurrences";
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
		const countedOccurrences = selectCountedSkillWorkOccurrences({
			occurrences,
			linkedWorkIds,
		});
		const assessments =
			(await deps.skillAssessmentRepository?.listSkillAssessments({
				tenantId: input.viewer.tenantId,
				skillId: skill.skillId,
			})) ?? [];
		const manualEntries: {
			manual: Manual;
			currentVersionNumber: number;
		}[] = [];
		for (const workId of linkedWorkIds) {
			const manual = await deps.manualRepository?.findManualByWorkId({
				workId,
			});
			if (manual === null || manual === undefined) continue;
			const manualId = parseManualId(manual.manualId);
			if (manualId === null) continue;
			const manualVersions =
				(await deps.manualRepository?.listManualVersionsByManualId({
					manualId,
				})) ?? [];
			if (manualVersions.length === 0) continue;
			manualEntries.push({
				manual,
				currentVersionNumber: Math.max(
					...manualVersions.map((version) => version.manualVersionNumber),
				),
			});
		}
		const manualReadings = new Map<string, Set<string>>();
		for (const entry of manualEntries) {
			const manualId = parseManualId(entry.manual.manualId);
			if (manualId === null) continue;
			const readings =
				(await deps.manualReadingRepository?.listManualReadings({
					tenantId: input.viewer.tenantId,
					manualId,
				})) ?? [];
			manualReadings.set(
				entry.manual.manualId,
				new Set(
					readings
						.filter(
							(reading) =>
								reading.manualVersionNumber === entry.currentVersionNumber,
						)
						.map((reading) => reading.readerUserId),
				),
			);
		}
		const sharingRequests =
			(await deps.skillSharingRequestRepository?.listSkillSharingRequests({
				tenantId: input.viewer.tenantId,
				filter: { skillId: skill.skillId, requestStatus: "answered" },
			})) ?? [];
		const sharerUserIds = sharingRequests.map(
			(request) => request.recipientUserId,
		);
		const visiblePeople = users.filter((user) =>
			canViewSkillProficiencyOf({
				viewer: input.viewer,
				target: user,
				positions,
				roles,
			}),
		);
		const referenceDurationSeconds = calculateSkillReferenceDurationSeconds({
			countedOccurrences,
			sharerUserIds,
		});
		const people = visiblePeople
			.filter((user) => user.accountStatus === "active")
			.map((person) => {
				const evidence = calculateSkillLevelEvidence({
					countedOccurrences,
					userId: person.userId,
					referenceDurationSeconds,
					hasReadCurrentManual: manualEntries.some(
						(entry) =>
							manualReadings.get(entry.manual.manualId)?.has(person.userId) ??
							false,
					),
					hasSharedManual: sharerUserIds.includes(person.userId),
				});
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
					medianDurationSeconds: evidence.personMedianDurationSeconds,
					nextRequirement: calculateNextSkillRequirement(evidence),
				};
			});
		return {
			status: "ok" as const,
			skillId: skill.skillId,
			skillName: skill.skillName,
			referenceDurationSeconds,
			durationLimitSeconds:
				referenceDurationSeconds === null ? null : referenceDurationSeconds * 2,
			manual: manualEntries[0]
				? {
						manualId: manualEntries[0].manual.manualId,
						manualVersionNumber: manualEntries[0].currentVersionNumber,
						readPersonCount: visiblePeople.filter((person) =>
							manualReadings
								.get(manualEntries[0].manual.manualId)
								?.has(person.userId),
						).length,
					}
				: null,
			works,
			people,
			assessmentHistory: assessments
				.filter((assessment) =>
					visiblePeople.some(
						(person) => person.userId === assessment.assessedUserId,
					),
				)
				.map((assessment) => ({
					...assessment,
					commentText:
						assessment.commentText === "" ? null : assessment.commentText,
				})),
			canManageProficiency: canRegisterSkill({ viewer: input.viewer, roles }),
			positions,
		};
	};
