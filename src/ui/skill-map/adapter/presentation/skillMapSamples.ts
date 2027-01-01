import type {
	SkillMapOrganizationPayload,
	SkillMapPersonPayload,
	SkillMapSkillPayload,
} from "../../domain/skillMapPayload";

export const sampleOrganizations: SkillMapOrganizationPayload[] = [
	{ organizationId: "org-general", organizationName: "総務部" },
	{ organizationId: "org-accounting", organizationName: "経理部" },
	{ organizationId: "org-facility", organizationName: "施設部" },
];

export const skillMapScreenOrganizations = sampleOrganizations.filter(
	({ organizationId }) => organizationId !== "org-facility",
);

export const facilityOrganizations: SkillMapOrganizationPayload[] = [
	...sampleOrganizations,
];

export const sampleSkills: SkillMapSkillPayload[] = [
	{
		skillId: "skill-attendance",
		skillName: "勤怠の締め",
		independentPersonCount: 2,
		manual: { manualId: "manual-attendance", manualVersionNumber: 1 },
	},
	{
		skillId: "skill-supplies",
		skillName: "備品の発注",
		independentPersonCount: 2,
		manual: { manualId: "manual-supplies", manualVersionNumber: 1 },
	},
	{
		skillId: "skill-contract",
		skillName: "契約書の保管",
		independentPersonCount: 0,
		manual: null,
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
				skillId: "skill-attendance",
				confirmedLevel: 3,
				candidateLevel: null,
				occurrenceCount: 6,
				medianDurationSeconds: 660,
			},
			{
				skillId: "skill-supplies",
				confirmedLevel: 4,
				candidateLevel: null,
				occurrenceCount: 5,
				medianDurationSeconds: 420,
			},
			{
				skillId: "skill-contract",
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
				skillId: "skill-attendance",
				confirmedLevel: 4,
				candidateLevel: null,
				occurrenceCount: 9,
				medianDurationSeconds: 600,
			},
			{
				skillId: "skill-supplies",
				confirmedLevel: null,
				candidateLevel: 3,
				occurrenceCount: 3,
				medianDurationSeconds: 720,
			},
		],
	},
	{
		userId: "user-suzuki",
		userName: "鈴木 美咲",
		organizationId: "org-general",
		organizationName: "総務部",
		levels: [
			{
				skillId: "skill-attendance",
				confirmedLevel: 2,
				candidateLevel: null,
				occurrenceCount: 2,
				medianDurationSeconds: 900,
			},
			{
				skillId: "skill-supplies",
				confirmedLevel: 3,
				candidateLevel: null,
				occurrenceCount: 4,
				medianDurationSeconds: 500,
			},
			{
				skillId: "skill-contract",
				confirmedLevel: 1,
				candidateLevel: null,
				occurrenceCount: 0,
				medianDurationSeconds: null,
			},
		],
	},
];

export const accountingSkills: SkillMapSkillPayload[] = [
	{
		skillId: "skill-invoice",
		skillName: "請求書の登録",
		independentPersonCount: 1,
		manual: { manualId: "manual-invoice", manualVersionNumber: 1 },
	},
	{
		skillId: "skill-expense",
		skillName: "経費精算の確認",
		independentPersonCount: 1,
		manual: { manualId: "manual-expense", manualVersionNumber: 1 },
	},
	{
		skillId: "skill-reconcile",
		skillName: "入金の消込",
		independentPersonCount: 0,
		manual: null,
	},
];

export const accountingPeople: SkillMapPersonPayload[] = [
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
				skillId: "skill-reconcile",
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
				skillId: "skill-reconcile",
				confirmedLevel: 2,
				candidateLevel: null,
				occurrenceCount: 2,
				medianDurationSeconds: 3600,
			},
		],
	},
];

export const facilitySkills: SkillMapSkillPayload[] = [
	{
		skillId: "skill-venue",
		skillName: "会場の設営",
		independentPersonCount: 1,
		manual: null,
	},
];

export const facilityPeople: SkillMapPersonPayload[] = [
	{
		userId: "user-kato",
		userName: "加藤 大地",
		organizationId: "org-facility",
		organizationName: "施設部",
		levels: [
			{
				skillId: "skill-venue",
				confirmedLevel: 3,
				candidateLevel: null,
				occurrenceCount: 0,
				medianDurationSeconds: null,
			},
		],
	},
];
