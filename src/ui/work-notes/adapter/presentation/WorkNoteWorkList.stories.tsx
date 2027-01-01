import type { Meta, StoryObj } from "@storybook/react";
import { WorkNoteWorkList } from "./WorkNoteWorkList";
import { sampleWorks } from "./workNoteSamples";

const meta = {
	title: "Work Notes/WorkNoteWorkList",
	component: WorkNoteWorkList,
	args: {
		works: sampleWorks,
		selectedWorkId: "work-sample-invoice",
		onSelectWork: () => undefined,
	},
} satisfies Meta<typeof WorkNoteWorkList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Selected: Story = {};
export const NoneSelected: Story = { args: { selectedWorkId: null } };
