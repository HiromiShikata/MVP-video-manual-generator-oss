import type { InquiryId, InquiryReplyDraftId, TenantId } from "../shared/ids";
import type { Inquiry } from "./Inquiry";
import type { InquiryReplyDraft } from "./InquiryReplyDraft";

export interface InquiryRepository {
	listInquiriesByTenant(input: { tenantId: TenantId }): Promise<Inquiry[]>;
	findInquiryById(input: {
		tenantId: TenantId;
		inquiryId: InquiryId;
	}): Promise<Inquiry | null>;
	saveInquiry(input: { inquiry: Inquiry }): Promise<void>;
	listInquiryReplyDraftsByInquiry(input: {
		tenantId: TenantId;
		inquiryId: InquiryId;
	}): Promise<InquiryReplyDraft[]>;
	findInquiryReplyDraftById(input: {
		tenantId: TenantId;
		inquiryReplyDraftId: InquiryReplyDraftId;
	}): Promise<InquiryReplyDraft | null>;
	saveInquiryReplyDraft(input: { draft: InquiryReplyDraft }): Promise<void>;
}
