import type { Meta, StoryObj } from "@storybook/react";
import { UserSkillsPage } from "./UserSkillsPage";
import { userSkillsSample, userSkillsSampleHistory } from "./userSkillsSamples";

const userSkillsPageMeta = {
	title: "User Skills/UserSkillsPage",
	component: UserSkillsPage,
	decorators: [
		(Story) => {
			document.documentElement.dataset.brand = "on";
			return <Story />;
		},
	],
	args: {
		userName: "林 翔太",
		organizationName: "経理部",
		isViewer: true,
		skills: userSkillsSample,
		assessmentHistory: userSkillsSampleHistory,
		actionMessage: null,
		actionErrorMessage: null,
		onSelfReport: () => {},
	},
} satisfies Meta<typeof UserSkillsPage>;

export default userSkillsPageMeta;
type UserSkillsPageStory = StoryObj<typeof userSkillsPageMeta>;

export const Viewer: UserSkillsPageStory = {};

export const OtherPerson: UserSkillsPageStory = {
	args: { isViewer: false, userName: "佐藤 結衣" },
};

export const NoSkillsAndNoHistory: UserSkillsPageStory = {
	args: { skills: [], assessmentHistory: [] },
};
