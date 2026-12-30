import type { Meta, StoryObj } from "@storybook/react";
import { SkillMapPage } from "./SkillMapPage";
import {
	sampleOrganizations,
	samplePeople,
	sampleSkills,
} from "./skillMapSamples";

const skillMapPageMeta = {
	title: "Skill Map/SkillMapPage",
	component: SkillMapPage,
	args: {
		skills: sampleSkills,
		people: samplePeople,
		hiddenPersonCount: 0,
		organizations: sampleOrganizations,
		selectedOrganizationId: null,
		canExportProficiency: true,
		exportCsvHref: "/api/skill-assessments/export",
		onSelectOrganization: () => {},
		onSelectSkill: () => {},
	},
} satisfies Meta<typeof SkillMapPage>;

export default skillMapPageMeta;
type SkillMapPageStory = StoryObj<typeof skillMapPageMeta>;

export const Default: SkillMapPageStory = {};

export const FilteredToGeneralAffairs: SkillMapPageStory = {
	args: {
		selectedOrganizationId: "org-general",
		people: samplePeople.filter(
			(person) => person.organizationId === "org-general",
		),
		hiddenPersonCount: 3,
	},
};

export const WithoutExportPermission: SkillMapPageStory = {
	args: { canExportProficiency: false },
};

export const NoSkills: SkillMapPageStory = {
	args: { skills: [], people: [] },
};

export const NoPeople: SkillMapPageStory = {
	args: { people: [] },
};
