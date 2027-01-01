import type { Meta, StoryObj } from "@storybook/react";
import { SkillSharingRequestDialog } from "./SkillSharingRequestDialog";

const skillSharingRequestDialogMeta = {
	title: "Skill Map/SkillSharingRequestDialog",
	component: SkillSharingRequestDialog,
	decorators: [
		(Story) => {
			document.documentElement.dataset.brand = "on";
			return <Story />;
		},
	],
	args: {
		skillName: "請求書の登録",
		people: [
			{
				userId: "user-sato",
				userName: "佐藤 結衣",
				organizationName: "経理部",
			},
			{
				userId: "user-ito",
				userName: "伊藤 さくら",
				organizationName: "経理部",
			},
		],
		submitting: false,
		errorMessage: null,
		onSubmit: () => {},
		onClose: () => {},
	},
} satisfies Meta<typeof SkillSharingRequestDialog>;

export default skillSharingRequestDialogMeta;
type SkillSharingRequestDialogStory = StoryObj<
	typeof skillSharingRequestDialogMeta
>;

export const Default: SkillSharingRequestDialogStory = {};

export const WithConflictError: SkillSharingRequestDialogStory = {
	args: { errorMessage: "未回答の依頼があります" },
};
