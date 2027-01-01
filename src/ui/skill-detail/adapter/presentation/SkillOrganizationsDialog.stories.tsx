import type { Meta, StoryObj } from "@storybook/react";
import { SkillOrganizationsDialog } from "./SkillOrganizationsDialog";

const meta = {
	title: "skill-detail/SkillOrganizationsDialog",
	component: SkillOrganizationsDialog,
	decorators: [
		(Story) => {
			document.documentElement.dataset.brand = "on";
			return <Story />;
		},
	],
	args: {
		organizations: [
			{ organizationId: "general", organizationName: "総務部" },
			{ organizationId: "accounting", organizationName: "経理部" },
			{ organizationId: "facility", organizationName: "施設部" },
		],
		selectedOrganizationIds: ["accounting"],
		saveDisabled: false,
		onToggle: () => {},
		onClose: () => {},
		onSave: () => {},
	},
} satisfies Meta<typeof SkillOrganizationsDialog>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
