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
			return `録画しながらあと ${requirement.remainingOccurrenceCount} 回行う`;
		case "referenceDurationUnavailable":
			return "上司の確認を受ける";
		case "reduceDurationToLimit":
			return `1回を ${Math.round(requirement.limitSeconds / 60)} 分以内で行う`;
		case "shareManual":
			return "やり方をマニュアルにする";
		case "none":
			return "なし";
	}
};
