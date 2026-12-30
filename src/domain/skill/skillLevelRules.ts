import type { SkillLevel } from "./SkillLevel";
import {
	SKILL_DURATION_LIMIT_RATIO,
	SKILL_REQUIRED_OCCURRENCE_COUNT,
} from "./SkillLevel";

export interface SkillLevelEvidence {
	occurrenceCount: number;
	personMedianDurationSeconds: number | null;
	referenceDurationSeconds: number | null;
	hasReadCurrentManual: boolean;
	hasSharedManual: boolean;
}

export type SkillNextRequirement =
	| { kind: "readCurrentManual" }
	| { kind: "recordOccurrences"; remainingOccurrenceCount: number }
	| { kind: "referenceDurationUnavailable" }
	| {
			kind: "reduceDurationToLimit";
			currentMedianSeconds: number;
			limitSeconds: number;
	  }
	| { kind: "shareManual" }
	| { kind: "none" };

const isWithinDurationLimit = (evidence: SkillLevelEvidence): boolean =>
	evidence.personMedianDurationSeconds !== null &&
	evidence.referenceDurationSeconds !== null &&
	evidence.personMedianDurationSeconds <=
		evidence.referenceDurationSeconds * SKILL_DURATION_LIMIT_RATIO;

export const calculateSkillLevelCandidate = (
	evidence: SkillLevelEvidence,
): SkillLevel | null => {
	const hasRequiredOccurrences =
		evidence.occurrenceCount >= SKILL_REQUIRED_OCCURRENCE_COUNT;
	if (hasRequiredOccurrences && evidence.hasSharedManual) return 4;
	if (hasRequiredOccurrences && isWithinDurationLimit(evidence)) return 3;
	if (evidence.occurrenceCount >= 1) return 2;
	if (evidence.hasReadCurrentManual) return 1;
	return null;
};

export const calculateNextSkillRequirement = (
	evidence: SkillLevelEvidence,
): SkillNextRequirement => {
	const candidate = calculateSkillLevelCandidate(evidence);
	if (candidate === 4) return { kind: "none" };
	if (candidate === 3) return { kind: "shareManual" };
	if (candidate === 2) {
		if (evidence.occurrenceCount < SKILL_REQUIRED_OCCURRENCE_COUNT)
			return {
				kind: "recordOccurrences",
				remainingOccurrenceCount:
					SKILL_REQUIRED_OCCURRENCE_COUNT - evidence.occurrenceCount,
			};
		const { personMedianDurationSeconds, referenceDurationSeconds } = evidence;
		if (
			personMedianDurationSeconds === null ||
			referenceDurationSeconds === null
		)
			return { kind: "referenceDurationUnavailable" };
		return {
			kind: "reduceDurationToLimit",
			currentMedianSeconds: personMedianDurationSeconds,
			limitSeconds: referenceDurationSeconds * SKILL_DURATION_LIMIT_RATIO,
		};
	}
	if (candidate === 1)
		return { kind: "recordOccurrences", remainingOccurrenceCount: 1 };
	return { kind: "readCurrentManual" };
};
