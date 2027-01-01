import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InquiryListPageContainer } from "./InquiryListPageContainer";

const inquiry = {
	inquiryId: "inquiry-sample-1",
	inquiryText: "架空の質問",
	askedByUserId: "user-sample-a",
	askedByDisplayName: "架空 利用者 A",
	askedAt: "2026-12-01T01:00:00.000Z",
	status: "needsPersonReply" as const,
};
const response = (status: number, body: unknown): Response =>
	new Response(JSON.stringify(body), { status });

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("InquiryListPageContainer", () => {
	it.each([
		{
			name: "daily limit",
			body: {
				error: "dailyLimitReached",
				availableAt: "2027-01-01T00:00:00.000Z",
			},
			expected:
				"/inquiries/inquiry-sample-1?draftFailure=dailyLimitReached&availableAt=2027-01-01T00%3A00%3A00.000Z",
		},
		{
			name: "AI failure",
			body: {},
			expected: "/inquiries/inquiry-sample-1?draftFailure=failed",
		},
	])(
		"navigates to the saved inquiry after an AI reply draft $name",
		async ({ body, expected }) => {
			const assign = vi.fn();
			vi.stubGlobal("location", { assign });
			vi.stubGlobal(
				"fetch",
				async (input: RequestInfo | URL, init?: RequestInit) => {
					const url = String(input);
					if (init?.method === "POST" && url.endsWith("/api/inquiries"))
						return response(201, { inquiry });
					if (init?.method === "POST" && url.includes("/reply-drafts"))
						return response(
							body.error === "dailyLimitReached" ? 429 : 500,
							body,
						);
					return response(200, {
						inquiries: [],
						total: 0,
						limit: 100,
						offset: 0,
					});
				},
			);
			render(<InquiryListPageContainer />);
			fireEvent.change(await screen.findByLabelText("問い合わせ内容"), {
				target: { value: "保存する質問" },
			});
			fireEvent.click(screen.getByText("問い合わせる"));
			await waitFor(() => expect(assign).toHaveBeenCalledWith(expected));
			expect(screen.getByLabelText("問い合わせ内容")).toHaveValue("");
		},
	);

	it("keeps typed input only when saving the inquiry itself fails", async () => {
		vi.stubGlobal(
			"fetch",
			async (_input: RequestInfo | URL, init?: RequestInit) =>
				init?.method === "POST"
					? response(500, {})
					: response(200, { inquiries: [], total: 0, limit: 100, offset: 0 }),
		);
		render(<InquiryListPageContainer />);
		const input = await screen.findByRole("textbox", {
			name: "問い合わせ内容",
		});
		fireEvent.change(input, { target: { value: "保存に失敗する質問" } });
		fireEvent.click(screen.getByRole("button", { name: "問い合わせる" }));
		await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
		expect(input).toHaveValue("保存に失敗する質問");
	});

	it("shows inquiry list time in local YYYY-MM-DD HH:mm format", async () => {
		vi.stubGlobal("fetch", async () =>
			response(200, { inquiries: [inquiry], total: 1, limit: 100, offset: 0 }),
		);
		render(<InquiryListPageContainer />);
		expect(await screen.findByText("2026-12-01 01:00")).toBeTruthy();
	});
});
