import type {
	InquiryId,
	InquiryReplyDraftId,
	ManualId,
	TenantId,
	UserId,
} from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";

export type InquiryReplyDraftAuthor =
	{ kind: "ai" } | { kind: "person"; userId: UserId };

export interface InquiryReplyDraftManualStep {
	tenantId: TenantId;
	manualId: ManualId;
	manualVersionNumber: number;
	stepNumber: number;
}

export interface InquiryReplyDraft {
	inquiryReplyDraftId: InquiryReplyDraftId;
	inquiryId: InquiryId;
	tenantId: TenantId;
	author: InquiryReplyDraftAuthor;
	replyText: string;
	createdAt: UtcIso8601;
	citedManualSteps: InquiryReplyDraftManualStep[];
	approvedByUserId: UserId | null;
}
