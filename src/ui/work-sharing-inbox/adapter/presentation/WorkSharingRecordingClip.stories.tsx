import type { Meta, StoryObj } from "@storybook/react";
import { WorkSharingRecordingClip } from "./WorkSharingRecordingClip";

const meta: Meta<typeof WorkSharingRecordingClip> = {
	title: "Work Sharing Inbox/WorkSharingRecordingClip",
	component: WorkSharingRecordingClip,
};

export default meta;
type Story = StoryObj<typeof WorkSharingRecordingClip>;

export const Default: Story = {
	args: {
		recordingId: "recording-1216",
		startOffsetSeconds: 120,
		endOffsetSeconds: 5460,
		hasRecordingVideo: true,
	},
};
