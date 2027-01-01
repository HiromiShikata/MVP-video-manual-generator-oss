export const INQUIRY_TEXT_MAXIMUM_CHARACTERS = 2000;
export const REPLY_TEXT_MAXIMUM_CHARACTERS = 4000;

export type InquiryStatus =
	"aiDraftCreated" | "needsPersonReply" | "replyApproved";

export type InquiryResponse = {
	inquiryId: string;
	inquiryText: string;
	askedByUserId: string;
	askedByDisplayName: string;
	askedAt: string;
	status: InquiryStatus;
};

export type InquiryReplyDraftAuthor =
	{ kind: "ai" } | { kind: "person"; userId: string };

export type InquiryCitedManualStepResponse = {
	manualId: string;
	manualName: string | null;
	manualVersionNumber: number;
	stepNumber: number;
	stepTitle: string;
};

export type InquiryReplyDraftResponse = {
	inquiryReplyDraftId: string;
	inquiryId: string;
	author: InquiryReplyDraftAuthor;
	replyText: string;
	createdAt: string;
	citedManualSteps: InquiryCitedManualStepResponse[];
	approvedByUserId: string | null;
	approvedByDisplayName: string | null;
};

export type InquiryListResponse = {
	inquiries: InquiryResponse[];
	total: number;
	limit: number;
	offset: number;
};

export type InquiryDetailResponse = {
	inquiry: InquiryResponse;
	replyDrafts: InquiryReplyDraftResponse[];
};

export type InquiryReplyDraftCreatedResponse = {
	inquiry: InquiryResponse;
	replyDraft: InquiryReplyDraftResponse | null;
};

export type InquiryReplyDraftApprovedResponse = {
	inquiry: InquiryResponse;
	replyDraft: InquiryReplyDraftResponse;
};
