import type { Meta, StoryObj } from "@storybook/react";
import { AppShell } from "../../../app-shell/AppShell";
import type { CurrentUser } from "../../../currentUser";
import { UserSkillsPage } from "./UserSkillsPage";
import { userSkillsSample, userSkillsSampleHistory } from "./userSkillsSamples";

const viewer: CurrentUser = {
	userId: "user-hayashi",
	displayName: "林 翔太",
	tenantName: "サンプル株式会社",
	organizationNames: ["経理部"],
	positionNames: [],
	roleKind: "tenantDefined",
	permissionCodes: [],
};

const userSkillsPageInShellMeta = {
	title: "User Skills/UserSkillsPage in shell",
	component: AppShell,
	decorators: [
		(Story) => {
			document.documentElement.dataset.brand = "on";
			document.documentElement.dataset.skillMap = "on";
			return <Story />;
		},
	],
	args: {
		currentUser: viewer,
		activeRoute: "userSkills",
		activeDetailId: "user-hayashi",
		recordingControlSlot: null,
		skillMapEnabled: true,
		productName: "業務手順書メーカー",
		children: (
			<UserSkillsPage
				userName="林 翔太"
				organizationName="経理部"
				isViewer
				skills={userSkillsSample}
				assessmentHistory={userSkillsSampleHistory}
				onSelfReport={() => {}}
			/>
		),
	},
} satisfies Meta<typeof AppShell>;

export default userSkillsPageInShellMeta;
type UserSkillsPageInShellStory = StoryObj<typeof userSkillsPageInShellMeta>;

export const UserSkills: UserSkillsPageInShellStory = {};
