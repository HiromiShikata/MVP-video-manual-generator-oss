import type { SkillNextRequirement } from "../../../domain/skill/skillLevelRules";

export const formatMinutes = (seconds: number | null): string =>
	seconds === null ? "-分" : `${Math.round(seconds / 60)}分`;

const twoDigits = (value: number): string => String(value).padStart(2, "0");

export const formatDateOnly = (isoUtc: string | null): string => {
	if (isoUtc === null) return "-";
	const date = new Date(isoUtc);
	return `${date.getFullYear()}/${twoDigits(date.getMonth() + 1)}/${twoDigits(date.getDate())}`;
};

export const formatOccurrenceAndMedian = (
	occurrenceCount: number,
	medianDurationSeconds: number | null,
): string =>
	medianDurationSeconds === null
		? `${occurrenceCount}回`
		: `${occurrenceCount}回・${Math.round(medianDurationSeconds / 60)}分`;

export const formatSkillNextRequirement = (
	requirement: SkillNextRequirement,
): string => {
	switch (requirement.kind) {
		case "readCurrentManual":
			return "マニュアルを読む";
		case "recordOccurrences":
			return `あと ${requirement.remainingOccurrenceCount} 回の実施`;
		case "referenceDurationUnavailable":
			return "基準の時間が出るまで待つ";
		case "reduceDurationToLimit":
			return `中央値 ${Math.round(requirement.limitSeconds / 60)} 分以内`;
		case "shareManual":
			return "自分の共有を手順書にする";
		case "none":
			return "なし";
	}
};
