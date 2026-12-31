import type {
	SkillMapOrganizationPayload,
	SkillMapPersonPayload,
	SkillMapSkillPayload,
} from "../../domain/skillMapPayload";

export const sampleOrganizations: SkillMapOrganizationPayload[] = [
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
			{
				skillId: "skill-invoice",
				confirmedLevel: 3,
				candidateLevel: null,
				occurrenceCount: 6,
				medianDurationSeconds: 660,
			},
			{
				skillId: "skill-expense",
				confirmedLevel: 4,
				candidateLevel: null,
				occurrenceCount: 5,
				medianDurationSeconds: 420,
			},
			{
				skillId: "skill-attendance",
				confirmedLevel: null,
				candidateLevel: 2,
				occurrenceCount: 2,
				medianDurationSeconds: 1800,
			},
		],
	},
	{
		userId: "user-tanaka",
		userName: "田中 真一",
		organizationId: "org-general",
		organizationName: "総務部",
		levels: [
			{
				skillId: "skill-invoice",
				confirmedLevel: 4,
				candidateLevel: null,
				occurrenceCount: 9,
				medianDurationSeconds: 600,
			},
			{
				skillId: "skill-expense",
				confirmedLevel: null,
				candidateLevel: 3,
				occurrenceCount: 3,
				medianDurationSeconds: 720,
			},
			{
				skillId: "skill-supplies",
				confirmedLevel: null,
				candidateLevel: 1,
				occurrenceCount: 0,
				medianDurationSeconds: null,
			},
		],
	},
	{
		userId: "user-ito",
		userName: "伊藤 さくら",
		organizationId: "org-accounting",
		organizationName: "経理部",
		levels: [
			{
				skillId: "skill-invoice",
				confirmedLevel: 4,
				candidateLevel: null,
				occurrenceCount: 10,
				medianDurationSeconds: 540,
			},
			{
				skillId: "skill-expense",
				confirmedLevel: 3,
				candidateLevel: null,
				occurrenceCount: 6,
				medianDurationSeconds: 480,
			},
			{
				skillId: "skill-supplies",
				confirmedLevel: null,
				candidateLevel: 4,
				occurrenceCount: 4,
				medianDurationSeconds: 300,
			},
		],
	},
	{
		userId: "user-nakamura",
		userName: "中村 葵",
		organizationId: "org-accounting",
		organizationName: "経理部",
		levels: [
			{
				skillId: "skill-invoice",
				confirmedLevel: null,
				candidateLevel: 2,
				occurrenceCount: 1,
				medianDurationSeconds: 840,
			},
			{
				skillId: "skill-attendance",
				confirmedLevel: 2,
				candidateLevel: null,
				occurrenceCount: 2,
				medianDurationSeconds: 3600,
			},
		],
	},
];
