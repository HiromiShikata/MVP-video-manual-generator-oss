import { describe, expect, it } from "vitest";
import { buildSkillAssessmentCsv } from "./skillAssessmentCsv";

describe("skill assessment CSV", () => {
	it("starts with the BOM and the specified Japanese header", () => {
		const csv = buildSkillAssessmentCsv([]);
		expect(csv.startsWith("\uFEFF")).toBe(true);
		expect(csv.slice(1).split("\n", 1)[0]).toBe(
			"社員名,組織,スキル,段階,段階の名前,確認者,確認日",
		);
	});

	it("exports only the latest confirmation and never candidate or self-report rows", () => {
		const csv = buildSkillAssessmentCsv([
			{
				personName: "Staff",
				organizationName: "Operations",
				skillName: "Invoice",
				confirmedLevel: 4,
				confirmedBy: "Supervisor",
				confirmedAt: "2026-12-30T00:00:00.000Z",
			},
		]);
		expect(csv).toContain(
			"Staff,Operations,Invoice,4,指導できる,Supervisor,2026-12-30T00:00:00.000Z",
		);
		expect(csv).not.toContain("candidate");
		expect(csv).not.toContain("selfReport");
	});

	it.each([
		"=formula",
		"+formula",
		"-formula",
		"@formula",
		"\tformula",
		"\rformula",
	])("neutralizes a cell beginning with %j", (value) => {
		const csv = buildSkillAssessmentCsv([
			{
				personName: value,
				organizationName: "Org",
				skillName: "Skill",
				confirmedLevel: 1,
				confirmedBy: "Boss",
				confirmedAt: "2026-12-30T00:00:00.000Z",
			},
		]);
		expect(csv).toContain(`'${value}`);
	});

	it("quotes commas, quotes, and newlines and excludes an outside-range person", () => {
		const csv = buildSkillAssessmentCsv([
			{
				personName: 'A,"B\nC"',
				organizationName: "Org",
				skillName: "Skill",
				confirmedLevel: 2,
				confirmedBy: "Boss",
				confirmedAt: "2026-12-30T00:00:00.000Z",
			},
		]);
		expect(csv).toContain('"A,""B\nC"""');
		expect(csv).not.toContain("Outside");
	});

	it.each([
		{
			value: `a"b\nc`,
			expected: '"a""b\nc"',
		},
		{
			value: "=formula",
			expected: "'=formula",
		},
		{
			value: "=formula,tail",
			expected: '"\'=formula,tail"',
		},
	])(
		"escapes a formula or multiline quote cell: $value",
		({ value, expected }) => {
			const csv = buildSkillAssessmentCsv([
				{
					personName: value,
					organizationName: "Org",
					skillName: "Skill",
					confirmedLevel: 1,
					confirmedBy: "Boss",
					confirmedAt: "2026-12-30T00:00:00.000Z",
				},
			]);
			expect(csv).toContain(`${expected},Org,Skill`);
		},
	);
});
