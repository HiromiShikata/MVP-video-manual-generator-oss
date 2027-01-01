import type { SkillAssessmentKind } from "../../../domain/skill/SkillAssessment";
import type { SkillLevel } from "../../../domain/skill/SkillLevel";
import type { SkillNextRequirement } from "../../../domain/skill/skillLevelRules";

export type SkillMapAssessmentPayload = {
	skillAssessmentId: string;
	assessmentKind: SkillAssessmentKind;
	skillLevel: SkillLevel;
	commentText: string | null;
	assessedByUserId: string;
	assessedByUserName: string;
	assessedAt: string;
};

export type SkillPersonPayload = {
	userId: string;
	userName: string;
	organizationId: string;
	organizationName: string;
	confirmed: SkillMapAssessmentPayload | null;
	selfReport: SkillMapAssessmentPayload | null;
	candidateLevel: SkillLevel | null;
	occurrenceCount: number;
	medianDurationSeconds: number | null;
	lastPerformedAt: string | null;
	manualReadAt: string | null;
	nextRequirement: SkillNextRequirement;
	questionCount: number;
	manualUsageCount?: number;
};

export type SkillMapSkillPayload = {
	skillId: string;
	skillName: string;
	independentPersonCount: number;
	manual: { manualId: string; manualVersionNumber: number } | null;
};

export type SkillMapPersonPayload = {
	userId: string;
	userName: string;
	organizationId: string;
	organizationName: string;
	levels: {
		skillId: string;
		confirmedLevel: SkillLevel | null;
		candidateLevel: SkillLevel | null;
		occurrenceCount: number;
		medianDurationSeconds: number | null;
	}[];
};

export type SkillMapOrganizationPayload = {
	organizationId: string;
	organizationName: string;
};

export type SkillMapResponse = {
	skills: SkillMapSkillPayload[];
	people: SkillMapPersonPayload[];
	organizations: SkillMapOrganizationPayload[];
	canManageProficiency: boolean;
	canExportProficiency: boolean;
};

export type SkillDetailResponse = {
	skillId: string;
	skillName: string;
	independentPersonCount: number;
	referenceDurationSeconds: number | null;
	durationLimitSeconds: number | null;
	manual: {
		manualId: string;
		manualVersionNumber: number;
		readPersonCount: number;
		usageUserCount?: number;
		usageCount?: number;
		mostFrequentStuckStepNumber?: number | null;
		mostFrequentStuckCount?: number;
	} | null;
	works: { workId: string; workName: string }[];
	people: SkillPersonPayload[];
	assessmentHistory: (SkillMapAssessmentPayload & {
		assessedUserId: string;
		assessedUserName: string;
	})[];
	canManageProficiency: boolean;
};

export type UserSkillsResponse = {
	userId: string;
	userName: string;
	organizationName: string;
	isViewer: boolean;
	skills: (Omit<
		SkillPersonPayload,
		"userId" | "userName" | "organizationId" | "organizationName"
	> & {
		skillId: string;
		skillName: string;
		manual: { manualId: string; manualVersionNumber: number } | null;
	})[];
	assessmentHistory: (SkillMapAssessmentPayload & {
		skillId: string;
		skillName: string;
	})[];
};
