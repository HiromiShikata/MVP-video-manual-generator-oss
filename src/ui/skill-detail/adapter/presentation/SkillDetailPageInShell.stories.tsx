import type { Meta, StoryObj } from "@storybook/react";
import { AppShell } from "../../../app-shell/AppShell";
import type { CurrentUser } from "../../../currentUser";
import { SkillDetailPage } from "./SkillDetailPage";
import { skillDetailSamplePeople } from "./skillDetailSamples";

const viewer: CurrentUser = {
	userId: "user-takahashi",
	displayName: "高橋 健太",
	tenantName: "サンプル株式会社",
	organizationNames: ["総務部"],
	positionNames: ["課長"],
	roleKind: "tenantDefined",
	permissionCodes: ["manageProficiency", "exportProficiency"],
};

const skillDetailPageInShellMeta = {
	title: "Skill Detail/SkillDetailPage in shell",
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
		activeRoute: "skills",
		recordingControlSlot: null,
		skillMapEnabled: true,
		productName: "業務手順書メーカー",
		children: (
			<SkillDetailPage
				skillName="請求書の登録"
				organizations={[
					{ organizationId: "org-accounting", organizationName: "経理部" },
				]}
				independentPersonCount={4}
				referenceDurationSeconds={720}
				durationLimitSeconds={1440}
				manual={{
					manualId: "manual-invoice",
					manualVersionNumber: 3,
					readPersonCount: 8,
				}}
				works={[
					{ workId: "work-register", workName: "請求書を登録する" },
					{ workId: "work-receive", workName: "請求書の受領と登録" },
				]}
				people={skillDetailSamplePeople}
				canManageProficiency
				onRemoveWork={() => {}}
				onConfirmLevel={() => {}}
				onOpenSharingRequest={() => {}}
				onOpenOrganizationDialog={() => {}}
			/>
		),
	},
} satisfies Meta<typeof AppShell>;

export default skillDetailPageInShellMeta;
type SkillDetailPageInShellStory = StoryObj<typeof skillDetailPageInShellMeta>;

export const SkillDetail: SkillDetailPageInShellStory = {};
