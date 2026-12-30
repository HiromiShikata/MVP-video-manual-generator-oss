import type { Meta, StoryObj } from "@storybook/react";
import { samplePeople } from "../../../skill-map/adapter/presentation/skillMapSamples";
import { SkillDetailPage } from "./SkillDetailPage";

const skillDetailPageMeta = {
	title: "Skill Detail/SkillDetailPage",
	component: SkillDetailPage,
	args: {
		skillName: "請求書の登録",
		independentPersonCount: 1,
		referenceDurationSeconds: 660,
		durationLimitSeconds: 1320,
		manual: {
			manualId: "manual-invoice",
			manualVersionNumber: 2,
			readPersonCount: 3,
		},
		works: [
			{ workId: "work-1", workName: "請求書の登録" },
			{ workId: "work-2", workName: "請求書の取り込み" },
		],
		people: samplePeople.map((person) => ({
			userId: person.userId,
			userName: person.userName,
			organizationId: person.organizationId,
			organizationName: person.organizationName,
			confirmed: null,
			selfReport: null,
			candidateLevel: person.levels[0]?.candidateLevel ?? null,
			occurrenceCount: 3,
			medianDurationSeconds: 600,
			lastPerformedAt: "2026-12-20T03:00:00.000Z",
			manualReadAt: "2026-12-10T01:00:00.000Z",
			nextRequirement: { kind: "none" as const },
		})),
		hiddenPersonCount: 0,
		canManageProficiency: true,
		assessmentHistory: [],
		actionErrorMessage: null,
		onBackToSkillMap: () => {},
		onRemoveWork: () => {},
		onConfirmLevel: () => {},
		onRequestSharing: () => {},
	},
} satisfies Meta<typeof SkillDetailPage>;

export default skillDetailPageMeta;
type SkillDetailPageStory = StoryObj<typeof skillDetailPageMeta>;

export const Default: SkillDetailPageStory = {};

export const ViewOnly: SkillDetailPageStory = {
	args: { canManageProficiency: false },
};

export const NoPeopleNoWorks: SkillDetailPageStory = {
	args: { people: [], works: [], manual: null, assessmentHistory: [] },
};
