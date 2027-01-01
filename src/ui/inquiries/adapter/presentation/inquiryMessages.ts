import { formatUtcDateTime } from "../../../work-sharing-inbox/adapter/presentation/format";
import { InquiryApiError } from "../../domain/inquiryApiError";
import type { InquiryStatus } from "../../domain/inquiryPayload";

export const formatInquiryTime = (value: string): string => {
	return formatUtcDateTime(value, "device");
};

export const describeInquiryError = (error: Error): string => {
	if (
		error instanceof InquiryApiError &&
		error.status === 429 &&
		error.availableAt !== null
	)
		return `${error.message}。${formatUtcDateTime(error.availableAt, "device")} 以降に使えます`;
	return error.message;
};

export const inquiryStatusLabel: Record<InquiryStatus, string> = {
	aiDraftCreated: "回答案あり",
	needsPersonReply: "担当者の確認が必要",
	replyApproved: "回答済み",
};
