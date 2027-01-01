import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatUtcDateTime } from "../../../work-sharing-inbox/adapter/presentation/format";
import { sampleManualDraft } from "../presentation/manualDraftSamples";
import { ManualDraftContainer } from "./ManualDraftContainer";

const jsonResponse = (status: number, body: unknown): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

const stubFetch = (handler: (url: string, init?: RequestInit) => Response) => {
	const calls: { url: string; method: string; body?: unknown }[] = [];
	vi.stubGlobal(
		"fetch",
		async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			calls.push({
				url,
				method: init?.method ?? "GET",
				body: init?.body ? JSON.parse(String(init.body)) : undefined,
			});
			return handler(url, init);
		},
	);
	return calls;
};

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("ManualDraftContainer", () => {
	it("shows the not-found state when the draft is not the viewer's", async () => {
		stubFetch(() => new Response("{}", { status: 404 }));
		render(<ManualDraftContainer manualDraftId="draft-sample-invoice" />);
		expect(
			await screen.findByRole("heading", {
				name: "マニュアルの案が見つかりません",
			}),
		).toBeTruthy();
	});

	it("enables save after an edit and saves the trimmed payload with PUT", async () => {
		const calls = stubFetch(() =>
			jsonResponse(200, { manualDraft: sampleManualDraft }),
		);
		render(<ManualDraftContainer manualDraftId="draft-sample-invoice" />);
		const title = await screen.findByLabelText("手順 1 の見出し");
		expect(
			screen.getByRole("button", { name: "保存" }).hasAttribute("disabled"),
		).toBe(true);
		fireEvent.change(title, { target: { value: "  架空の見出し  " } });
		expect(
			screen.getByRole("button", { name: "保存" }).hasAttribute("disabled"),
		).toBe(false);
		expect(
			screen.getByRole("button", { name: "公開" }).hasAttribute("disabled"),
		).toBe(true);
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "保存" }));
		});
		await waitFor(() =>
			expect(screen.getByRole("status").textContent).toBe("保存しました"),
		);
		const put = calls.find((call) => call.method === "PUT");
		expect(put?.url).toBe("/api/manual-drafts/draft-sample-invoice");
		expect(put?.body).toEqual({
			prerequisites: ["架空の請求書の控えが手元にある"],
			steps: [
				{
					stepTitle: "架空の見出し",
					stepBody: "請求書の金額の欄を先に見る。",
					workNoteIds: ["note-sample-1"],
				},
				{
					stepTitle: "取引先の名前を照合する",
					stepBody: "取引先の名前を台帳と照合する。",
					workNoteIds: ["note-sample-2", "note-sample-3"],
				},
			],
			completionCriteria: ["金額と取引先の名前が台帳と一致している"],
		});
	});

	it("shows the daily limit with the next available time when publishing is refused", async () => {
		stubFetch((_url, init) => {
			if (init?.method === "POST")
				return jsonResponse(429, {
					error: "dailyLimitReached",
					availableAt: "2027-01-02T00:00:00.000Z",
				});
			return jsonResponse(200, { manualDraft: sampleManualDraft });
		});
		render(<ManualDraftContainer manualDraftId="draft-sample-invoice" />);
		await screen.findByLabelText("手順 1 の見出し");
		fireEvent.click(screen.getByRole("button", { name: "公開" }));
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "公開する" }));
		});
		await waitFor(() =>
			expect(screen.getByRole("alert").textContent).toContain(
				"AI の利用上限に達しました",
			),
		);
		expect(screen.getByRole("alert").textContent).toContain(
			formatUtcDateTime("2027-01-02T00:00:00.000Z", "device"),
		);
	});
});
