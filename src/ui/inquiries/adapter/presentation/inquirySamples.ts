import type {
	InquiryDetailResponse,
	InquiryReplyDraftResponse,
	InquiryResponse,
} from "../../domain/inquiryPayload";

export const sampleInquiries: InquiryResponse[] = [
	{
		inquiryId: "inquiry-sample-1",
		inquiryText: "架空の請求書の差し戻しは、どの欄から確認すると速いですか。",
		askedByUserId: "user-sample-a",
		askedByDisplayName: "架空 利用者 A",
		askedAt: "2026-12-01T01:00:00.000Z",
		status: "aiDraftCreated",
	},
	{
		inquiryId: "inquiry-sample-2",
		inquiryText:
			"架空の出荷の登録で、伝票番号が重複したときの対応を教えてください。",
		askedByUserId: "user-sample-b",
		askedByDisplayName: "架空 利用者 B",
		askedAt: "2026-12-02T01:00:00.000Z",
		status: "needsPersonReply",
	},
	{
		inquiryId: "inquiry-sample-3",
		inquiryText: "架空の経費の精算の締め日を教えてください。",
		askedByUserId: "user-sample-a",
		askedByDisplayName: "架空 利用者 A",
		askedAt: "2026-12-03T01:00:00.000Z",
		status: "replyApproved",
	},
];

export const sampleAiReplyDraft: InquiryReplyDraftResponse = {
	inquiryReplyDraftId: "draft-sample-ai",
	inquiryId: "inquiry-sample-1",
	author: { kind: "ai" },
	replyText:
		"金額の欄を先に確認してください。差し戻しの多くは金額の不一致です。",
	createdAt: "2026-12-01T01:00:05.000Z",
	citedManualSteps: [
		{
			manualId: "manual-sample-invoice",
			manualName: "架空の請求書の確認",
			manualVersionNumber: 2,
			stepNumber: 3,
			stepTitle: "金額の欄を照合する",
		},
	],
	approvedByUserId: null,
	approvedByDisplayName: null,
};

export const sampleApprovedReplyDraft: InquiryReplyDraftResponse = {
	...sampleAiReplyDraft,
	inquiryReplyDraftId: "draft-sample-approved",
	approvedByUserId: "user-sample-approver",
	approvedByDisplayName: "架空 承認者",
};

export const sampleInquiryDetail: InquiryDetailResponse = {
	inquiry: sampleInquiries[0],
	replyDrafts: [sampleAiReplyDraft],
};
