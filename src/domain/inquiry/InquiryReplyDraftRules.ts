import type { Role } from "../role/Role";
import type { InquiryReplyDraftId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";
import { canWriteWorkNote } from "../work/WorkNote";
import type { Inquiry } from "./Inquiry";
import type {
	InquiryReplyDraft,
	InquiryReplyDraftAuthor,
	InquiryReplyDraftManualStep,
} from "./InquiryReplyDraft";

export const isSamePublishedManualStep = (
	left: InquiryReplyDraftManualStep,
	right: InquiryReplyDraftManualStep,
): boolean =>
	left.tenantId === right.tenantId &&
	left.manualId === right.manualId &&
	left.manualVersionNumber === right.manualVersionNumber &&
	left.stepNumber === right.stepNumber;

export type AiInquiryReplyDraftResult =
	| { status: "aiDraftCreated"; draft: InquiryReplyDraft; inquiry: Inquiry }
	| {
			status: "needsPersonReply";
			reason:
				| "noManualEvidence"
				| "citationNotPublished"
				| "citationFromOtherTenant";
			inquiry: Inquiry;
	  }
	| { status: "error"; reason: "emptyReplyText" };

export const createAiInquiryReplyDraft = (input: {
	inquiryReplyDraftId: InquiryReplyDraftId;
	inquiry: Inquiry;
	replyText: string;
	createdAt: UtcIso8601;
	citedManualSteps: InquiryReplyDraftManualStep[];
	publishedManualSteps: InquiryReplyDraftManualStep[];
}): AiInquiryReplyDraftResult => {
	const needsPerson = (
		reason:
			| "noManualEvidence"
			| "citationNotPublished"
			| "citationFromOtherTenant",
	): AiInquiryReplyDraftResult => ({
		status: "needsPersonReply",
		reason,
		inquiry: { ...input.inquiry, status: "needsPersonReply" },
	});

	if (input.replyText.trim() === "")
		return { status: "error", reason: "emptyReplyText" };
	if (input.citedManualSteps.length === 0)
		return needsPerson("noManualEvidence");
	if (
		input.citedManualSteps.some(
			(cited) => cited.tenantId !== input.inquiry.tenantId,
		)
	)
		return needsPerson("citationFromOtherTenant");
	const allCitationsPublished = input.citedManualSteps.every((cited) =>
		input.publishedManualSteps.some((published) =>
			isSamePublishedManualStep(cited, published),
		),
	);
	if (!allCitationsPublished) return needsPerson("citationNotPublished");

	const author: InquiryReplyDraftAuthor = { kind: "ai" };
	return {
		status: "aiDraftCreated",
		draft: {
			inquiryReplyDraftId: input.inquiryReplyDraftId,
			inquiryId: input.inquiry.inquiryId,
			tenantId: input.inquiry.tenantId,
			author,
			replyText: input.replyText.trim(),
			createdAt: input.createdAt,
			citedManualSteps: input.citedManualSteps,
			approvedByUserId: null,
		},
		inquiry: { ...input.inquiry, status: "aiDraftCreated" },
	};
};

export type PersonInquiryReplyDraftResult =
	| { status: "ok"; draft: InquiryReplyDraft }
	| { status: "error"; reason: "emptyReplyText" };

export const createPersonInquiryReplyDraft = (input: {
	inquiryReplyDraftId: InquiryReplyDraftId;
	inquiry: Inquiry;
	personUserId: UserId;
	replyText: string;
	createdAt: UtcIso8601;
}): PersonInquiryReplyDraftResult => {
	const replyText = input.replyText.trim();
	if (replyText === "") return { status: "error", reason: "emptyReplyText" };
	return {
		status: "ok",
		draft: {
			inquiryReplyDraftId: input.inquiryReplyDraftId,
			inquiryId: input.inquiry.inquiryId,
			tenantId: input.inquiry.tenantId,
			author: { kind: "person", userId: input.personUserId },
			replyText,
			createdAt: input.createdAt,
			citedManualSteps: [],
			approvedByUserId: null,
		},
	};
};

export type InquiryReplyDraftApprovalResult =
	| { status: "ok"; draft: InquiryReplyDraft }
	| {
			status: "error";
			reason: "aiCannotApprove" | "approverNotAuthorized";
	  };

export const approveInquiryReplyDraft = (input: {
	draft: InquiryReplyDraft;
	approver: { kind: "ai" } | { kind: "person"; user: User };
	roles: Role[];
}): InquiryReplyDraftApprovalResult => {
	if (input.approver.kind === "ai")
		return { status: "error", reason: "aiCannotApprove" };
	const { user } = input.approver;
	if (
		user.tenantId !== input.draft.tenantId ||
		!canWriteWorkNote({ user, roles: input.roles })
	)
		return { status: "error", reason: "approverNotAuthorized" };
	return {
		status: "ok",
		draft: { ...input.draft, approvedByUserId: user.userId },
	};
};
