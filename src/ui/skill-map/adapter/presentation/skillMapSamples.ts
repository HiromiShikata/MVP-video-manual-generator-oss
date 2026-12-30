import type {
	SkillMapPersonPayload,
	SkillMapSkillPayload,
} from "../../domain/skillMapPayload";

export const sampleOrganizations = [
	{ organizationId: "org-general", organizationName: "総務部" },
	{ organizationId: "org-accounting", organizationName: "経理部" },
];

export const sampleSkills: SkillMapSkillPayload[] = [
	{
		skillId: "skill-invoice",
		skillName: "請求書の登録",
		independentPersonCount: 4,
		manual: { manualId: "manual-invoice", manualVersionNumber: 2 },
	},
	{
		skillId: "skill-expense",
		skillName: "経費精算の確認",
		independentPersonCount: 2,
		manual: { manualId: "manual-expense", manualVersionNumber: 1 },
	},
	{
		skillId: "skill-attendance",
		skillName: "勤怠の締め",
		independentPersonCount: 1,
		manual: { manualId: "manual-attendance", manualVersionNumber: 1 },
	},
	{
		skillId: "skill-supplies",
		skillName: "備品の発注",
		independentPersonCount: 2,
		manual: { manualId: "manual-supplies", manualVersionNumber: 1 },
	},
];

export const samplePeople: SkillMapPersonPayload[] = [
	{
		userId: "user-sato",
		userName: "佐藤 結衣",
		organizationId: "org-general",
		organizationName: "総務部",
		levels: [
			{ skillId: "skill-invoice", confirmedLevel: 3, candidateLevel: null },
			{ skillId: "skill-expense", confirmedLevel: 4, candidateLevel: null },
			{ skillId: "skill-attendance", confirmedLevel: null, candidateLevel: 2 },
		],
	},
	{
		userId: "user-tanaka",
		userName: "田中 真一",
		organizationId: "org-general",
		organizationName: "総務部",
		levels: [
			{ skillId: "skill-invoice", confirmedLevel: 4, candidateLevel: null },
			{ skillId: "skill-expense", confirmedLevel: null, candidateLevel: 3 },
		],
	},
	{
		userId: "user-ito",
		userName: "伊藤 さくら",
		organizationId: "org-accounting",
		organizationName: "経理部",
		levels: [
			{ skillId: "skill-invoice", confirmedLevel: 4, candidateLevel: null },
			{ skillId: "skill-expense", confirmedLevel: 3, candidateLevel: null },
			{ skillId: "skill-supplies", confirmedLevel: null, candidateLevel: 4 },
		],
	},
	{
		userId: "user-nakamura",
		userName: "中村 葵",
		organizationId: "org-accounting",
		organizationName: "経理部",
		levels: [
			{ skillId: "skill-invoice", confirmedLevel: null, candidateLevel: 2 },
			{ skillId: "skill-attendance", confirmedLevel: 2, candidateLevel: null },
		],
	},
];
