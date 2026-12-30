import type { Meta, StoryObj } from "@storybook/react";
import { AppShell } from "../../../app-shell/AppShell";
import type { CurrentUser } from "../../../currentUser";
import { SkillMapPage } from "./SkillMapPage";
import {
	sampleOrganizations,
	samplePeople,
	sampleSkills,
} from "./skillMapSamples";

const viewer: CurrentUser = {
	userId: "user-takahashi",
	displayName: "高橋 健太",
	tenantName: "サンプル株式会社",
	organizationNames: ["総務部"],
	positionNames: ["課長"],
	roleKind: "tenantDefined",
	permissionCodes: ["manageProficiency", "exportProficiency"],
};

const skillMapScreenInShellMeta = {
	title: "Skill Map/SkillMapScreen in shell",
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
			<SkillMapPage
				skills={sampleSkills}
				people={samplePeople}
				hiddenPersonCount={0}
				organizations={sampleOrganizations}
				selectedOrganizationId={null}
				canExportProficiency
				exportCsvHref="/api/skill-assessments/export"
				onSelectOrganization={() => {}}
				onSelectSkill={() => {}}
			/>
		),
	},
} satisfies Meta<typeof AppShell>;

export default skillMapScreenInShellMeta;
type SkillMapScreenInShellStory = StoryObj<typeof skillMapScreenInShellMeta>;

export const SkillMap: SkillMapScreenInShellStory = {};
