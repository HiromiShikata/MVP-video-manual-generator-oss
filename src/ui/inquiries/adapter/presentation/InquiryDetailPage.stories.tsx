import type { Meta, StoryObj } from "@storybook/react";
import { InquiryDetailPage } from "./InquiryDetailPage";
import {
	sampleAiReplyDraft,
	sampleApprovedReplyDraft,
	sampleInquiryDetail,
} from "./inquirySamples";

const handlers = {
	onChangePersonReplyText: () => undefined,
	onApprove: () => undefined,
	onSavePersonReply: () => undefined,
};

const meta = {
	title: "Inquiries/InquiryDetailPage",
	component: InquiryDetailPage,
	args: {
		inquiry: sampleInquiryDetail.inquiry,
		replyDrafts: [sampleAiReplyDraft],
		loading: false,
		loadError: null,
		canApprove: true,
		approvingDraftId: null,
		approveError: null,
		personReplyText: "",
		personReplySaving: false,
		personReplyError: null,
		draftFailure: null,
		...handlers,
	},
} satisfies Meta<typeof InquiryDetailPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AiDraftWaitingApproval: Story = {};
export const ApproverNotPermitted: Story = {
	args: { canApprove: false },
};
export const Approved: Story = {
	args: {
		inquiry: { ...sampleInquiryDetail.inquiry, status: "replyApproved" },
		replyDrafts: [sampleApprovedReplyDraft],
	},
};
export const NeedsPersonReply: Story = {
	args: {
		inquiry: { ...sampleInquiryDetail.inquiry, status: "needsPersonReply" },
		replyDrafts: [],
		personReplyText: "架空の担当者の回答を入力中です",
	},
};
export const PersonReplySaveFailed: Story = {
	args: {
		inquiry: { ...sampleInquiryDetail.inquiry, status: "needsPersonReply" },
		replyDrafts: [],
		personReplyText: "架空の担当者の回答を入力中です",
		personReplyError: new Error(
			"通信に失敗しました。時間をおいてもう一度お試しください",
		),
	},
};
export const DraftFailure: Story = {
	args: {
		inquiry: { ...sampleInquiryDetail.inquiry, status: "needsPersonReply" },
		replyDrafts: [],
		draftFailure: {
			kind: "dailyLimitReached",
			availableAt: "2027-01-01T00:00:00.000Z",
		},
	},
};
export const NotPermittedToView: Story = {
	args: {
		inquiry: null,
		replyDrafts: [],
		loadError: new Error("この問い合わせを表示する権限がありません"),
	},
};
