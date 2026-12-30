import type { SkillNextRequirement } from "../../../domain/skill/skillLevelRules";

export const formatMinutes = (seconds: number | null): string =>
	seconds === null ? "-分" : `${Math.round(seconds / 60)}分`;

export const formatDateOnly = (isoUtc: string | null): string =>
	isoUtc === null ? "-" : isoUtc.slice(0, 10);

export const formatSkillNextRequirement = (
	requirement: SkillNextRequirement,
): string => {
	switch (requirement.kind) {
		case "readCurrentManual":
			return "手順書を読む";
		case "recordOccurrences":
			return `あと ${requirement.remainingOccurrenceCount} 回の実施`;
		case "referenceDurationUnavailable":
			return "基準の時間が出るまで待つ";
		case "reduceDurationToLimit":
			return `1 回の時間を ${formatMinutes(requirement.limitSeconds)} 以内にする`;
		case "shareManual":
			return "自分の共有を手順書にする";
		case "none":
			return "なし";
	}
};
