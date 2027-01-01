import type { Meta, StoryObj } from "@storybook/react";
import { InquiryReplyDraftCard } from "./InquiryReplyDraftCard";
import { sampleAiReplyDraft, sampleApprovedReplyDraft } from "./inquirySamples";

const meta = {
	title: "Inquiries/InquiryReplyDraftCard",
	component: InquiryReplyDraftCard,
	args: {
		draft: sampleAiReplyDraft,
		canApprove: true,
		approving: false,
		onApprove: () => undefined,
	},
} satisfies Meta<typeof InquiryReplyDraftCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WaitingApproval: Story = {};
export const NotPermittedToApprove: Story = { args: { canApprove: false } };
export const Approved: Story = { args: { draft: sampleApprovedReplyDraft } };
