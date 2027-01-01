import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "../../../currentUser";
import { InquiryDetailPageContainer } from "./InquiryDetailPageContainer";

const currentUser: CurrentUser = {
	displayName: "架空 利用者 A",
	tenantName: "架空組織",
	organizationNames: [],
	positionNames: [],
	roleKind: "tenantDefined",
	permissionCodes: [],
};
const inquiry = {
	inquiryId: "inquiry-sample-1",
	inquiryText: "架空の質問",
	askedByUserId: "user-sample-a",
	askedByDisplayName: "架空 利用者 A",
	askedAt: "2026-12-01T01:00:00.000Z",
	status: "needsPersonReply" as const,
};

afterEach(() => {
	vi.unstubAllGlobals();
	window.history.replaceState({}, "", "/");
});

describe("InquiryDetailPageContainer", () => {
	it("reads daily-limit draft failure from the URL and shows it on the saved inquiry", async () => {
		window.history.replaceState(
			{},
			"",
			"/inquiries/inquiry-sample-1?draftFailure=dailyLimitReached&availableAt=2027-01-01T00%3A00%3A00.000Z",
		);
		vi.stubGlobal(
			"fetch",
			async () =>
				new Response(JSON.stringify({ inquiry, replyDrafts: [] }), {
					status: 200,
				}),
		);
		render(
			<InquiryDetailPageContainer
				inquiryId="inquiry-sample-1"
				currentUser={currentUser}
			/>,
		);
		const alert = await waitFor(() => {
			const element = document.querySelector('[role="alert"]');
			if (element === null) throw new Error("alert is not shown yet");
			return element;
		});
		expect(alert.textContent).toContain(
			"問い合わせは保存しました。回答案は作れませんでした。",
		);
		expect(alert.textContent).toContain("AI の利用上限");
		expect(alert.textContent).toContain("2027-01-01 00:00 以降に使えます");
		expect(screen.queryByText(/根拠のマニュアルがないため/)).toBeNull();
	});
});
