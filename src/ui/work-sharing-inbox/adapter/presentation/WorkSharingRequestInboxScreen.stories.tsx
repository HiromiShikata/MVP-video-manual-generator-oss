import type { Meta, StoryObj } from "@storybook/react";
import { withEmptyStateFlagOn } from "../../../EmptyListLine";
import { WorkSharingRequestInboxScreen } from "./WorkSharingRequestInboxScreen";
import {
	approvedDesignInboxItems,
	approvedDesignRequestDetail,
} from "./WorkSharingRequestInboxScreen.fixtures";

const meta: Meta<typeof WorkSharingRequestInboxScreen> = {
	title: "Work Sharing Inbox/WorkSharingRequestInboxScreen",
	component: WorkSharingRequestInboxScreen,
	decorators: [withEmptyStateFlagOn],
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

export const Empty: Story = {
	args: {
		items: [],
		selectedDetail: null,
		unreadWorkSharingRequestIds: [],
	},
};

export const WithoutSelection: Story = {
	args: { selectedDetail: null },
};

export const WithoutWorkStatistics: Story = {
	args: {
		selectedDetail: { ...approvedDesignRequestDetail, workStatistics: null },
	},
};
