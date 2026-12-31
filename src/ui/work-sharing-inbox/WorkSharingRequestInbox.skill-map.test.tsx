import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnansweredManualQuestionTable } from "./adapter/presentation/UnansweredManualQuestionTable";
import { WorkSharingRequestInboxPage } from "./index";

describe("WorkSharingRequestInboxPage with the skill-map flag on", () => {
	afterEach(() => vi.restoreAllMocks());

	it("shows the unanswered questions and answers one", async () => {
		const answers: unknown[] = [];
		let answered = false;
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			if (requestUrl.endsWith("/api/work-sharing-requests"))
				return Response.json([]);
			if (requestUrl.endsWith("/api/works")) return Response.json({ rows: [] });
			if (requestUrl.endsWith("/api/manual-questions?status=unanswered"))
				return Response.json({
					questions: answered
						? []
						: [
								{
									manualQuestionId: "question-1",
									manualId: "manual-1",
									manualName: "経費精算の確認",
									manualVersionNumber: 2,
									stepNumber: 3,
									stepTitle: "立替の上限の確認",
									questionText: "立替の上限を超えたとき、どこに申請するか",
									askedByUserId: "user-2",
									askedByUserName: "林 翔太",
									askedAt: "2026-12-14T00:00:00Z",
									answer: null,
									canAnswer: true,
								},
							],
				});
			if (
				requestUrl.endsWith("/api/manual-questions/question-1/answer") &&
				init?.method === "POST"
			) {
				answers.push(JSON.parse(String(init.body)));
				answered = true;
				return Response.json({});
			}
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(<WorkSharingRequestInboxPage skillMapEnabled />);
		await waitFor(() =>
			expect(screen.getByText("3 立替の上限の確認")).toBeInTheDocument(),
		);
		expect(screen.getByRole("heading", { name: "依頼" })).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "答える" }));
		fireEvent.change(screen.getByLabelText("回答"), {
			target: { value: "経理部へ申請" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await waitFor(() =>
			expect(answers).toEqual([{ answerText: "経理部へ申請" }]),
		);
		await waitFor(() =>
			expect(screen.getByText("未回答の質問はありません")).toBeInTheDocument(),
		);
	});

	it("keeps question table labels, names, and dates on one line", () => {
		render(
			<UnansweredManualQuestionTable
				questions={[
					{
						manualQuestionId: "question-1",
						manualId: "manual-1",
						manualName: "経費精算の確認",
						manualVersionNumber: 2,
						stepNumber: 3,
						stepTitle: "立替の上限の確認",
						questionText: "立替の上限を超えたとき、どこに申請するか",
						askedByUserId: "user-2",
						askedByUserName: "林 翔太",
						askedAt: "2026-12-14T00:00:00Z",
						answer: null,
						canAnswer: false,
					},
				]}
				onAnswerQuestion={() => undefined}
			/>,
		);
		const row = screen
			.getAllByRole("row")
			.find((candidate) => candidate.textContent?.includes("経費精算の確認"));
		expect(row).toBeDefined();
		const hasClassToken = (element: Element | null, token: string) =>
			element?.classList.contains(token) ?? false;
		for (const header of screen.getAllByRole("columnheader")) {
			expect(hasClassToken(header, "whitespace-nowrap")).toBe(true);
		}
		for (const cell of (row as HTMLElement).querySelectorAll(
			"td[data-label]",
		)) {
			expect(hasClassToken(cell, "before:whitespace-nowrap")).toBe(true);
		}
		for (const cell of [
			within(row as HTMLElement)
				.getByText("林 翔太")
				.closest("td"),
			within(row as HTMLElement)
				.getByText("2026/12/14")
				.closest("td"),
		]) {
			expect(hasClassToken(cell, "whitespace-nowrap")).toBe(true);
		}
		for (const cell of [
			within(row as HTMLElement)
				.getByText("経費精算の確認")
				.closest("td"),
			within(row as HTMLElement)
				.getByText("3 立替の上限の確認")
				.closest("td"),
			within(row as HTMLElement)
				.getByText("立替の上限を超えたとき、どこに申請するか")
				.closest("td"),
		]) {
			expect(hasClassToken(cell, "whitespace-nowrap")).toBe(false);
		}
	});
});
