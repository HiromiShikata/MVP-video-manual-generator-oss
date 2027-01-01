import { describe, expect, it } from "vitest";
import { InquiryApiError } from "../../domain/inquiryApiError";
import {
	approveInquiryReplyDraft,
	createAiInquiryReplyDraft,
	createInquiry,
	fetchInquiries,
	fetchInquiry,
} from "./inquiryApiClient";

const jsonResponse = (status: number, body: unknown): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

const sampleInquiry = {
	inquiryId: "inquiry-sample-1",
	inquiryText: "架空の機材の点検の順番を教えてください",
	askedByUserId: "user-sample-a",
	askedByDisplayName: "架空 利用者 A",
	askedAt: "2026-12-01T01:00:00.000Z",
	status: "needsPersonReply",
};

describe("inquiryApiClient failure messages", () => {
	it.each([
		{
			name: "a view request denied by the server",
			call: (fetcher: typeof fetch) =>
				fetchInquiry("inquiry-sample-1", fetcher),
			status: 403,
			message: "この問い合わせを表示する権限がありません",
		},
		{
			name: "a view request for a missing inquiry",
			call: (fetcher: typeof fetch) =>
				fetchInquiry("inquiry-sample-1", fetcher),
			status: 404,
			message: "この問い合わせを表示する権限がありません",
		},
		{
			name: "an approval by a viewer without the permission",
			call: (fetcher: typeof fetch) =>
				approveInquiryReplyDraft("draft-sample-1", fetcher),
			status: 403,
			message: "承認する権限がありません",
		},
		{
			name: "an approval of a draft without evidence",
			call: (fetcher: typeof fetch) =>
				approveInquiryReplyDraft("draft-sample-1", fetcher),
			status: 409,
			message: "根拠の手順がないため承認できません",
		},
		{
			name: "an invalid write",
			call: (fetcher: typeof fetch) => createInquiry("", fetcher),
			status: 400,
			message: "入力内容を確認してください",
		},
		{
			name: "an unexpected server failure",
			call: (fetcher: typeof fetch) => fetchInquiries(fetcher),
			status: 500,
			message: "通信に失敗しました。時間をおいてもう一度お試しください",
		},
	])("maps $name (HTTP $status) to a readable error", async (testCase) => {
		const fetcher = (async () =>
			new Response("{}", { status: testCase.status })) as typeof fetch;
		const error = await testCase.call(fetcher).catch((cause: unknown) => cause);
		expect(error).toBeInstanceOf(InquiryApiError);
		expect((error as InquiryApiError).status).toBe(testCase.status);
		expect((error as Error).message).toBe(testCase.message);
	});

	it("keeps the next available time of a 429 response for the AI draft", async () => {
		const fetcher = (async () =>
			jsonResponse(429, {
				error: "dailyLimitReached",
				availableAt: "2027-01-01T00:00:00.000Z",
			})) as typeof fetch;
		const error = await createAiInquiryReplyDraft(
			"inquiry-sample-1",
			fetcher,
		).catch((cause: unknown) => cause);
		expect(error).toBeInstanceOf(InquiryApiError);
		expect((error as InquiryApiError).availableAt).toBe(
			"2027-01-01T00:00:00.000Z",
		);
		expect((error as Error).message).toBe("AI の利用上限に達しました");
	});
});

describe("inquiryApiClient requests", () => {
	it("posts the inquiry text as JSON and returns the saved inquiry", async () => {
		const requests: { url: string; init: RequestInit | undefined }[] = [];
		const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
			requests.push({ url: String(input), init });
			return jsonResponse(201, { inquiry: sampleInquiry });
		}) as typeof fetch;
		const inquiry = await createInquiry(
			"架空の機材の点検の順番を教えてください",
			fetcher,
		);
		expect(inquiry).toEqual(sampleInquiry);
		expect(requests[0].url).toBe("/api/inquiries");
		expect(requests[0].init?.method).toBe("POST");
		expect(JSON.parse(String(requests[0].init?.body))).toEqual({
			inquiryText: "架空の機材の点検の順番を教えてください",
		});
	});

	it("posts the AI draft request without a body", async () => {
		const requests: { url: string; init: RequestInit | undefined }[] = [];
		const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
			requests.push({ url: String(input), init });
			return jsonResponse(200, { inquiry: sampleInquiry, replyDraft: null });
		}) as typeof fetch;
		const result = await createAiInquiryReplyDraft("inquiry-sample-1", fetcher);
		expect(result.replyDraft).toBeNull();
		expect(requests[0].url).toBe(
			"/api/inquiries/inquiry-sample-1/reply-drafts",
		);
		expect(requests[0].init?.method).toBe("POST");
		expect(requests[0].init?.body).toBeUndefined();
	});

	it("reads the inquiry list with the server's pagination", async () => {
		const requests: string[] = [];
		const fetcher = (async (input: RequestInfo | URL) => {
			requests.push(String(input));
			return jsonResponse(200, {
				inquiries: [sampleInquiry],
				total: 1,
				limit: 100,
				offset: 0,
			});
		}) as typeof fetch;
		const body = await fetchInquiries(fetcher);
		expect(body.inquiries).toEqual([sampleInquiry]);
		expect(requests[0]).toBe("/api/inquiries?limit=100&offset=0");
	});
});
