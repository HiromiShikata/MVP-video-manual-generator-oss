import type { Meta, StoryObj } from "@storybook/react";
import { SharingConversationPanel } from "./SharingConversationPanel";
import { approvedDesignConversation } from "./WorkSharingSessionScreen.fixtures";

const meta: Meta<typeof SharingConversationPanel> = {
	title: "Work Sharing Session/SharingConversationPanel",
	component: SharingConversationPanel,
	args: {
		title: "月次の部門別損益の集計",
		mode: "chat",
		elapsedLabel: "08:12",
		microphoneActive: false,
		messages: approvedDesignConversation,
		aiReplyPending: false,
		chatDraft: "確認します",
		onChatDraftChange: () => undefined,
		onSendChatMessage: () => undefined,
		onTogglePause: () => undefined,
		pauseLabel: "一時停止",
		onEndSharing: () => undefined,
	},
};

export default meta;
type Story = StoryObj<typeof SharingConversationPanel>;

export const Default: Story = {};

export const Ended: Story = {
	args: { ended: true },
};
