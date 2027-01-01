import type { Meta, StoryObj } from "@storybook/react";
import { SkillDetailPage } from "./SkillDetailPage";
import { skillDetailSamplePeople } from "./skillDetailSamples";

const skillDetailPageMeta = {
	title: "Skill Detail/SkillDetailPage",
	component: SkillDetailPage,
	decorators: [
		(Story) => {
			document.documentElement.dataset.brand = "on";
			return <Story />;
		},
	],
	args: {
		skillName: "請求書の登録",
		organizations: [
			{ organizationId: "org-accounting", organizationName: "経理部" },
		],
		independentPersonCount: 4,
		referenceDurationSeconds: 720,
		durationLimitSeconds: 1440,
		manual: {
			manualId: "manual-invoice",
			manualVersionNumber: 3,
			readPersonCount: 8,
		},
		works: [
			{ workId: "work-register", workName: "請求書を登録する" },
			{ workId: "work-receive", workName: "請求書の受領と登録" },
		],
		people: skillDetailSamplePeople,
		canManageProficiency: true,
		actionMessage: null,
		actionErrorMessage: null,
		onRemoveWork: () => {},
		onConfirmLevel: () => {},
		onOpenSharingRequest: () => {},
	},
} satisfies Meta<typeof SkillDetailPage>;

export default skillDetailPageMeta;
type SkillDetailPageStory = StoryObj<typeof skillDetailPageMeta>;

export const Default: SkillDetailPageStory = {};

export const WithoutManagePermission: SkillDetailPageStory = {
	args: { canManageProficiency: false },
};

export const NoWorksAndNoPeople: SkillDetailPageStory = {
	args: { works: [], people: [], manual: null },
};
