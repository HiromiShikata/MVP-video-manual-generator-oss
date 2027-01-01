import type { InquiryStatus } from "../../domain/inquiryPayload";
import { inquiryStatusLabel } from "./inquiryMessages";

const toneClassOf: Record<InquiryStatus, string> = {
	aiDraftCreated: "border-sky-300 bg-sky-50 text-sky-900",
	needsPersonReply: "border-amber-400 bg-amber-50 text-amber-900",
	replyApproved: "border-emerald-300 bg-emerald-50 text-emerald-900",
};

export interface InquiryStatusBadgeProperties {
	status: InquiryStatus;
}

export const InquiryStatusBadge = ({
	status,
}: InquiryStatusBadgeProperties) => (
	<span
		className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-xs font-medium ${toneClassOf[status]}`}
	>
		{inquiryStatusLabel[status]}
	</span>
);
