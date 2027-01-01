import { InquiryApiError } from "../../domain/inquiryApiError";
import type {
	InquiryDetailResponse,
	InquiryListResponse,
	InquiryReplyDraftApprovedResponse,
	InquiryReplyDraftCreatedResponse,
	InquiryResponse,
} from "../../domain/inquiryPayload";

export type InquiryApiFetcher = (
	input: RequestInfo | URL,
	init?: RequestInit,
) => Promise<Response>;

export { InquiryApiError } from "../../domain/inquiryApiError";

type InquiryAction = "view" | "write" | "approve";

const messageOfFailedStatus = (
	status: number,
	action: InquiryAction,
): string => {
	if (status === 429) return "AI の利用上限に達しました";
	if (status === 400) return "入力内容を確認してください";
	if (action === "approve" && status === 403) return "承認する権限がありません";
	if (action === "approve" && status === 409)
		return "根拠の手順がないため承認できません";
	if (status === 403 || status === 404)
		return "この問い合わせを表示する権限がありません";
	return "通信に失敗しました。時間をおいてもう一度お試しください";
};

const readAvailableAt = async (response: Response): Promise<string | null> => {
	if (response.status !== 429) return null;
	const body = (await response.json().catch(() => null)) as {
		availableAt?: unknown;
	} | null;
	return typeof body?.availableAt === "string" ? body.availableAt : null;
};

const readJsonOrThrow = async <T>(
	response: Response,
	action: InquiryAction,
): Promise<T> => {
	if (!response.ok)
		throw new InquiryApiError(
			response.status,
			messageOfFailedStatus(response.status, action),
			await readAvailableAt(response),
		);
	return (await response.json()) as T;
};

const jsonHeaders = { "Content-Type": "application/json" };

export const fetchInquiries = async (
	fetcher: InquiryApiFetcher = fetch,
): Promise<InquiryListResponse> =>
	readJsonOrThrow<InquiryListResponse>(
		await fetcher("/api/inquiries?limit=100&offset=0"),
		"view",
	);

export const fetchInquiry = async (
	inquiryId: string,
	fetcher: InquiryApiFetcher = fetch,
): Promise<InquiryDetailResponse> =>
	readJsonOrThrow<InquiryDetailResponse>(
		await fetcher(`/api/inquiries/${encodeURIComponent(inquiryId)}`),
		"view",
	);

export const createInquiry = async (
	inquiryText: string,
	fetcher: InquiryApiFetcher = fetch,
): Promise<InquiryResponse> => {
	const response = await fetcher("/api/inquiries", {
		method: "POST",
		headers: jsonHeaders,
		body: JSON.stringify({ inquiryText }),
	});
	const body = await readJsonOrThrow<{ inquiry: InquiryResponse }>(
		response,
		"write",
	);
	return body.inquiry;
};

export const createAiInquiryReplyDraft = async (
	inquiryId: string,
	fetcher: InquiryApiFetcher = fetch,
): Promise<InquiryReplyDraftCreatedResponse> =>
	readJsonOrThrow<InquiryReplyDraftCreatedResponse>(
		await fetcher(
			`/api/inquiries/${encodeURIComponent(inquiryId)}/reply-drafts`,
			{ method: "POST" },
		),
		"write",
	);

export const createPersonInquiryReplyDraft = async (
	inquiryId: string,
	replyText: string,
	fetcher: InquiryApiFetcher = fetch,
): Promise<InquiryReplyDraftCreatedResponse> =>
	readJsonOrThrow<InquiryReplyDraftCreatedResponse>(
		await fetcher(
			`/api/inquiries/${encodeURIComponent(inquiryId)}/reply-drafts`,
			{
				method: "POST",
				headers: jsonHeaders,
				body: JSON.stringify({ replyText }),
			},
		),
		"write",
	);

export const approveInquiryReplyDraft = async (
	inquiryReplyDraftId: string,
	fetcher: InquiryApiFetcher = fetch,
): Promise<InquiryReplyDraftApprovedResponse> =>
	readJsonOrThrow<InquiryReplyDraftApprovedResponse>(
		await fetcher(
			`/api/inquiry-reply-drafts/${encodeURIComponent(inquiryReplyDraftId)}/approve`,
			{ method: "POST" },
		),
		"approve",
	);
