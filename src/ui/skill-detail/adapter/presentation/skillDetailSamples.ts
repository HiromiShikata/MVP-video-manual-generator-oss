import type {
	SkillDetailResponse,
	SkillPersonPayload,
} from "../../../skill-map/domain/skillMapPayload";

export const skillDetailSampleManual: NonNullable<
	SkillDetailResponse["manual"]
> = {
	manualId: "manual-invoice",
	manualVersionNumber: 3,
	readPersonCount: 8,
	usageUserCount: 5,
	usageCount: 12,
	mostFrequentStuckStepNumber: 3,
	mostFrequentStuckCount: 2,
};

const confirmedAssessment = (
	skillLevel: 1 | 2 | 3 | 4,
	assessedAt: string,
): SkillPersonPayload["confirmed"] => ({
	skillAssessmentId: `assessment-${skillLevel}-${assessedAt}`,
	assessmentKind: "supervisorConfirmation",
	skillLevel,
	commentText: null,
	assessedByUserId: "user-takahashi",
	assessedByUserName: "高橋 健太",
	assessedAt,
});

const personOf = (
	overrides: Partial<SkillPersonPayload> &
		Pick<SkillPersonPayload, "userId" | "userName" | "organizationName">,
): SkillPersonPayload => ({
	organizationId: "org-general",
	confirmed: null,
	selfReport: null,
	candidateLevel: null,
	occurrenceCount: 0,
	medianDurationSeconds: null,
	lastPerformedAt: null,
	manualReadAt: null,
	nextRequirement: { kind: "none" },
	questionCount: 0,
	...overrides,
});

export const skillDetailSamplePeople: SkillPersonPayload[] = [
	personOf({
		userId: "user-sato",
		userName: "佐藤 結衣",
		organizationName: "総務部",
		confirmed: confirmedAssessment(3, "2026-12-26T01:00:00.000Z"),
		candidateLevel: 3,
		occurrenceCount: 6,
		medianDurationSeconds: 660,
		lastPerformedAt: "2026-12-24T01:00:00.000Z",
		manualReadAt: "2026-12-10T01:00:00.000Z",
		questionCount: 1,
	}),
	personOf({
		userId: "user-suzuki",
		userName: "鈴木 美咲",
		organizationName: "総務部",
		candidateLevel: 2,
		occurrenceCount: 4,
		medianDurationSeconds: 1560,
		lastPerformedAt: "2026-12-25T01:00:00.000Z",
		manualReadAt: "2026-12-10T01:00:00.000Z",
		nextRequirement: { kind: "shareManual" },
	}),
	personOf({
		userId: "user-hayashi",
		userName: "林 翔太",
		organizationName: "総務部",
		candidateLevel: 1,
		occurrenceCount: 0,
		manualReadAt: "2026-12-10T01:00:00.000Z",
		nextRequirement: { kind: "recordOccurrences", remainingOccurrenceCount: 1 },
	}),
];

const manualUsageCounts = [3, 1, 0];

export const skillDetailSamplePeopleWithManualUsage: SkillPersonPayload[] =
	skillDetailSamplePeople.map((person, index) => ({
		...person,
		manualUsageCount: manualUsageCounts[index] ?? 0,
	}));
