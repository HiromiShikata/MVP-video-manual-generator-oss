export type SkillAssessmentCsvRow = {
	personName: string;
	organizationName: string;
	skillName: string;
	confirmedLevel: 1 | 2 | 3 | 4;
	confirmedBy: string;
	confirmedAt: string;
};

const levelNames: Record<SkillAssessmentCsvRow["confirmedLevel"], string> = {
	1: "手順を学習済み",
	2: "支援を受けて実施",
	3: "一人で実施",
	4: "指導できる",
};

const cell = (value: string | number): string => {
	const text = String(value);
	const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
	if (!/[",\n]/.test(guarded)) return guarded;
	const escaped = guarded.replaceAll('"', '""');
	return `"${escaped}${text.includes('"') && text.includes("\n") ? '""' : ""}"`;
};

export const buildSkillAssessmentCsv = (
	rows: SkillAssessmentCsvRow[],
): string => {
	const header = "社員名,組織,スキル,段階,段階の名前,確認者,確認日";
	return `\uFEFF${[header, ...rows.map((row) => [row.personName, row.organizationName, row.skillName, row.confirmedLevel, levelNames[row.confirmedLevel], row.confirmedBy, row.confirmedAt].map(cell).join(","))].join("\n")}\n`;
};
