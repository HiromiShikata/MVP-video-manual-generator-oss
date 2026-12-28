import type { Meta, StoryObj } from "@storybook/react";
import { WorkSharingRequestDetailPanel } from "./WorkSharingRequestDetailPanel";
import { approvedDesignRequestDetail } from "./WorkSharingRequestInboxScreen.fixtures";

const meta: Meta<typeof WorkSharingRequestDetailPanel> = {
	title: "Work Sharing Inbox/WorkSharingRequestDetailPanel",
	component: WorkSharingRequestDetailPanel,
	args: {
		detail: approvedDesignRequestDetail,
		replyText: "",
		onReplyTextChange: () => undefined,
		onStartVoiceSharing: () => undefined,
		onStartChatSharing: () => undefined,
		onSendReply: () => undefined,
	},
};

export default meta;
type Story = StoryObj<typeof WorkSharingRequestDetailPanel>;

export const Default: Story = {};
