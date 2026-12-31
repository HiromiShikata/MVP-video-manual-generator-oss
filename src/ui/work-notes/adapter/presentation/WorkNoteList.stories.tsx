import type { Meta, StoryObj } from "@storybook/react";
import { WorkNoteList } from "./WorkNoteList";
import { sampleNotes } from "./workNoteSamples";

const meta = {
	title: "Work Notes/WorkNoteList",
	component: WorkNoteList,
	args: { notes: sampleNotes },
} satisfies Meta<typeof WorkNoteList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TextAndVoice: Story = {};
