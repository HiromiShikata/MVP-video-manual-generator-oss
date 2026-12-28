import type { Meta, StoryObj } from "@storybook/react";
import { WorkSharingRequestInboxScreen } from "./WorkSharingRequestInboxScreen";
import {
	approvedDesignInboxItems,
	approvedDesignRequestDetail,
} from "./WorkSharingRequestInboxScreen.fixtures";

const meta: Meta<typeof WorkSharingRequestInboxScreen> = {
	title: "Work Sharing Inbox/WorkSharingRequestInboxScreen",
	component: WorkSharingRequestInboxScreen,
	args: {
		items: approvedDesignInboxItems,
		selectedDetail: approvedDesignRequestDetail,
		unreadWorkSharingRequestIds: ["request-monthly-profit"],
		replyText: "",
		onSelectWorkSharingRequest: () => undefined,
		onReplyTextChange: () => undefined,
		onStartVoiceSharing: () => undefined,
		onStartChatSharing: () => undefined,
		onSendReply: () => undefined,
	},
};

export default meta;
type Story = StoryObj<typeof WorkSharingRequestInboxScreen>;

export const Default: Story = {};

export const WithoutSelection: Story = {
	args: { selectedDetail: null },
};

export const WithoutWorkStatistics: Story = {
	args: {
		selectedDetail: { ...approvedDesignRequestDetail, workStatistics: null },
	},
};
