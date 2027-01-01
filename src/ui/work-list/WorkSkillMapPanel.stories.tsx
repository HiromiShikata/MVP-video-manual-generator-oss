import type { Meta, StoryObj } from "@storybook/react";
import { WorkSkillMapPanel } from "./WorkSkillMapPanel";

const meta = {
	title: "Work List/WorkSkillMapPanel",
	component: WorkSkillMapPanel,
	args: {
		skills: [
			{ skillId: "skill-1", skillName: "請求書の登録" },
			{ skillId: "skill-2", skillName: "経費精算の確認" },
		],
		organizations: [
			{ organizationId: "org-general", organizationName: "総務部" },
			{ organizationId: "org-accounting", organizationName: "経理部" },
		],
		defaultOrganizationIds: ["org-general"],
		onSubmit: () => undefined,
	},
} satisfies Meta<typeof WorkSkillMapPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoWorkSelected: Story = { args: { selectedWorkCount: 0 } };

export const WorksSelected: Story = { args: { selectedWorkCount: 2 } };

export const AddFailed: Story = {
	args: { selectedWorkCount: 2, errorMessage: "追加できませんでした" },
};
