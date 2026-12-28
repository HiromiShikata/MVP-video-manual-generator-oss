import type { Meta, StoryObj } from "@storybook/react";
import { WorkSharingSessionScreen } from "./WorkSharingSessionScreen";
import { approvedDesignConversation } from "./WorkSharingSessionScreen.fixtures";

const meta: Meta<typeof WorkSharingSessionScreen> = {
	title: "Work Sharing Session/WorkSharingSessionScreen",
	component: WorkSharingSessionScreen,
	args: {
		breadcrumbTitle: "月次の部門別損益の集計",
		sharingMode: "voice",
		sharingMethod: "replayRecording",
		onChangeSharingMethod: () => undefined,
		mediaSlot: null,
		timelineStartLabel: "14:00",
		timelineEndLabel: "15:00",
		timelineProgressPercent: 30,
		messages: approvedDesignConversation,
		elapsedLabel: "08:12",
		microphoneActive: true,
		paused: false,
		chatDraft: "",
		onChatDraftChange: () => undefined,
		onSendChatMessage: () => undefined,
		onTogglePause: () => undefined,
		onEndSharing: () => undefined,
	},
};

export default meta;
type Story = StoryObj<typeof WorkSharingSessionScreen>;

export const VoiceReplayRecording: Story = {};

export const VoiceScreenShare: Story = {
	args: { sharingMethod: "newScreenShare" },
};

export const VoicePaused: Story = {
	args: { paused: true, microphoneActive: false },
};

export const ChatReplayRecording: Story = {
	args: { sharingMode: "chat", chatDraft: "確認します" },
};

export const ChatWithoutMessages: Story = {
	args: { sharingMode: "chat", messages: [] },
};

export const ChatAiReplyPending: Story = {
	args: { sharingMode: "chat", aiReplyPending: true },
};
