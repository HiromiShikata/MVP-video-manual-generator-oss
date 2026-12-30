import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { WorkOccurrence } from "../work/WorkOccurrence";
import { SKILL_REQUIRED_OCCURRENCE_COUNT } from "./SkillLevel";
import type { SkillLevelEvidence } from "./skillLevelRules";

export type SkillWorkOccurrence = WorkOccurrence & {
	workAnalysisId: string;
	workAnalyzedAt: UtcIso8601;
	recordingStartedAt?: UtcIso8601;
};

export const selectCountedSkillWorkOccurrences = ({
	occurrences,
	linkedWorkIds,
}: {
	occurrences: SkillWorkOccurrence[];
	linkedWorkIds: string[];
}): SkillWorkOccurrence[] => {
	const linkedWorkIdSet = new Set(linkedWorkIds);
	const linkedOccurrences = occurrences.filter((occurrence) =>
		linkedWorkIdSet.has(occurrence.workId),
	);
	const newestAnalysisByRecordingId = new Map<
		string,
		{ workAnalysisId: string; analyzedAtMilliseconds: number }
	>();
	for (const occurrence of linkedOccurrences) {
		const analyzedAtMilliseconds = Date.parse(occurrence.workAnalyzedAt);
		const current = newestAnalysisByRecordingId.get(occurrence.recordingId);
		if (
			current === undefined ||
			analyzedAtMilliseconds > current.analyzedAtMilliseconds
		)
			newestAnalysisByRecordingId.set(occurrence.recordingId, {
				workAnalysisId: occurrence.workAnalysisId,
				analyzedAtMilliseconds,
			});
	}
	return linkedOccurrences.filter(
		(occurrence) =>
			newestAnalysisByRecordingId.get(occurrence.recordingId)
				?.workAnalysisId === occurrence.workAnalysisId,
	);
};

const calculateDurationSeconds = (occurrence: WorkOccurrence): number =>
	occurrence.endOffsetSeconds - occurrence.startOffsetSeconds;

export const calculateMedianSeconds = (
	values: readonly number[],
): number | null => {
	if (values.length === 0) return null;
	const sorted = [...values].sort((first, second) => first - second);
	const middleIndex = Math.floor(sorted.length / 2);
	if (sorted.length % 2 === 1) return sorted[middleIndex];
	return (sorted[middleIndex - 1] + sorted[middleIndex]) / 2;
};

export const calculateSkillReferenceDurationSeconds = ({
	countedOccurrences,
	sharerUserIds,
}: {
	countedOccurrences: SkillWorkOccurrence[];
	sharerUserIds: readonly string[];
}): number | null => {
	const durations = countedOccurrences
		.filter((occurrence) => sharerUserIds.includes(occurrence.workerUserId))
		.map(calculateDurationSeconds);
	if (durations.length < SKILL_REQUIRED_OCCURRENCE_COUNT) return null;
	return calculateMedianSeconds(durations);
};

export const calculateSkillLevelEvidence = ({
	countedOccurrences,
	userId,
	referenceDurationSeconds,
	hasReadCurrentManual,
	hasSharedManual,
}: {
	countedOccurrences: SkillWorkOccurrence[];
	userId: string;
	referenceDurationSeconds: number | null;
	hasReadCurrentManual: boolean;
	hasSharedManual: boolean;
}): SkillLevelEvidence => {
	const durations = countedOccurrences
		.filter((occurrence) => occurrence.workerUserId === userId)
		.map(calculateDurationSeconds);
	return {
		occurrenceCount: durations.length,
		personMedianDurationSeconds: calculateMedianSeconds(durations),
		referenceDurationSeconds,
		hasReadCurrentManual,
		hasSharedManual,
	};
};
