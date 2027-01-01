import type { Meta, StoryObj } from "@storybook/react";
import { InquiryStatusBadge } from "./InquiryStatusBadge";

const meta = {
	title: "Inquiries/InquiryStatusBadge",
	component: InquiryStatusBadge,
	args: { status: "aiDraftCreated" },
} satisfies Meta<typeof InquiryStatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AiDraftCreated: Story = {};
export const NeedsPersonReply: Story = { args: { status: "needsPersonReply" } };
export const ReplyApproved: Story = { args: { status: "replyApproved" } };
