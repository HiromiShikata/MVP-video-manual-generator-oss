import type { Meta, StoryObj } from "@storybook/react";
import { SkillAssessmentDialog } from "./SkillAssessmentDialog";

const skillAssessmentDialogMeta = {
	title: "Skill Map/SkillAssessmentDialog",
	component: SkillAssessmentDialog,
	decorators: [
		(Story) => {
			document.documentElement.dataset.brand = "on";
			return <Story />;
		},
	],
	args: {
		open: true,
		title: "習熟度を確認",
		personName: "佐藤 結衣",
		organizationName: "経理部",
		summary: [
			{ label: "行った回数", value: "6 回" },
			{ label: "1回の時間", value: "11 分" },
			{ label: "慣れた人の時間", value: "9 分" },
			{ label: "最後に行った日", value: "2026/12/24" },
			{ label: "マニュアルを読んだ日", value: "2026/12/10" },
			{ label: "質問", value: "1 件" },
		],
		skillName: "請求書の登録",
		candidateLevel: 3,
		submitLabel: "確認する",
		submitting: false,
		errorMessage: null,
		onSubmit: () => {},
		onClose: () => {},
	},
} satisfies Meta<typeof SkillAssessmentDialog>;

export default skillAssessmentDialogMeta;
type SkillAssessmentDialogStory = StoryObj<typeof skillAssessmentDialogMeta>;

export const ConfirmLevel: SkillAssessmentDialogStory = {};

export const SelfReport: SkillAssessmentDialogStory = {
	args: {
		title: "申告する",
		submitLabel: "申告する",
		candidateLevel: null,
	},
};

export const WithError: SkillAssessmentDialogStory = {
	args: { errorMessage: "保存できませんでした" },
};
