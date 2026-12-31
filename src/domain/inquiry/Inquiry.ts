import type { InquiryId, TenantId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";

export type InquiryStatus =
	"aiDraftCreated" | "needsPersonReply" | "replyApproved";

export interface Inquiry {
	inquiryId: InquiryId;
	tenantId: TenantId;
	inquiryText: string;
	askedByUserId: UserId;
	askedAt: UtcIso8601;
	status: InquiryStatus;
}
