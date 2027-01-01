import type { Meta, StoryObj } from "@storybook/react";
import { SkillMapPage } from "./SkillMapPage";
import {
	accountingPeople,
	accountingSkills,
	facilityOrganizations,
	facilityPeople,
	facilitySkills,
	sampleOrganizations,
	samplePeople,
	sampleSkills,
} from "./skillMapSamples";

const skillMapPageMeta = {
	title: "Skill Map/SkillMapPage",
	component: SkillMapPage,
	decorators: [
		(Story) => {
			document.documentElement.dataset.brand = "on";
			return <Story />;
		},
	],
	args: {
		skills: sampleSkills,
		people: samplePeople,
		organizations: sampleOrganizations,
		selectedOrganizationId: "org-general",
		canExportProficiency: true,
		exportCsvHref: "/api/skill-assessments/export",
		onSelectOrganization: () => {},
		onSelectSkill: () => {},
	},
} satisfies Meta<typeof SkillMapPage>;

export default skillMapPageMeta;
type SkillMapPageStory = StoryObj<typeof skillMapPageMeta>;

export const Default: SkillMapPageStory = {};

export const Accounting: SkillMapPageStory = {
	args: {
		selectedOrganizationId: "org-accounting",
		skills: accountingSkills,
		people: accountingPeople,
	},
};

export const FacilityManualWork: SkillMapPageStory = {
	args: {
		organizations: facilityOrganizations,
		selectedOrganizationId: "org-facility",
		skills: facilitySkills,
		people: facilityPeople,
	},
};

export const NoDepartment: SkillMapPageStory = {
	args: {
		organizations: [],
		selectedOrganizationId: null,
		skills: [],
		people: [],
	},
};

export const LongNames: SkillMapPageStory = {
	args: {
		skills: sampleSkills.map((skill, index) =>
			index === 0
				? {
						...skill,
						skillName: "年末調整の書類の回収と内容の確認および差し戻し",
					}
				: skill,
		),
		people: samplePeople.map((person, index) =>
			index === 0
				? { ...person, userName: "勅使河原 由美子クリスティーナ" }
				: person,
		),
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
