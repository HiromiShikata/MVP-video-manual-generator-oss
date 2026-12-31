import type { Meta, StoryObj } from "@storybook/react";
import { SkillAssessmentDialog } from "./SkillAssessmentDialog";

const skillAssessmentDialogMeta = {
	title: "Skill Map/SkillAssessmentDialog",
	component: SkillAssessmentDialog,
	args: {
		open: true,
		title: "習熟度を確認",
		personName: "佐藤 結衣",
		organizationName: "総務部",
		summary: [
			{ label: "候補", value: "2" },
			{ label: "録画", value: "6 回" },
			{ label: "中央値", value: "11 分" },
			{ label: "最後", value: "2026/12/24" },
			{ label: "読了", value: "2026/12/10" },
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
