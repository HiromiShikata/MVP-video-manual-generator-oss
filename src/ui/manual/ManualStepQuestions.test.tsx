import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
	type ManualStepQuestionItem,
	ManualStepQuestions,
} from "./ManualStepQuestions";

const unansweredQuestion: ManualStepQuestionItem = {
	manualQuestionId: "question-1",
	stepNumber: 1,
	questionText: "フォルダの場所",
	askedByUserName: "林 翔太",
	askedAt: "2026-12-30T00:00:00Z",
	answer: null,
	canAnswer: true,
};

describe("ManualStepQuestions", () => {
	it("keeps the typed question when sending it fails, and closes the form once it succeeds", async () => {
		const onAskQuestion = vi
			.fn<(questionText: string) => Promise<boolean>>()
			.mockResolvedValueOnce(false)
			.mockResolvedValueOnce(true);
		render(
			<ManualStepQuestions
				questions={[]}
				onAskQuestion={onAskQuestion}
				onAnswerQuestion={vi.fn()}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "質問する" }));
		fireEvent.change(screen.getByLabelText("質問"), {
			target: { value: "フォルダの場所" },
		});
		fireEvent.click(screen.getByRole("button", { name: "質問する" }));
		await waitFor(() => expect(onAskQuestion).toHaveBeenCalledTimes(1));
		await waitFor(() =>
			expect(screen.getByLabelText("質問")).toHaveValue("フォルダの場所"),
		);

		fireEvent.click(screen.getByRole("button", { name: "質問する" }));
		await waitFor(() => expect(onAskQuestion).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(screen.queryByLabelText("質問")).toBeNull());
	});

	it("keeps the typed answer when sending it fails, and clears it once it succeeds", async () => {
		const onAnswerQuestion = vi
			.fn<(manualQuestionId: string, answerText: string) => Promise<boolean>>()
			.mockResolvedValueOnce(false)
			.mockResolvedValueOnce(true);
		render(
			<ManualStepQuestions
				questions={[unansweredQuestion]}
				onAskQuestion={vi.fn()}
				onAnswerQuestion={onAnswerQuestion}
			/>,
		);
		fireEvent.change(screen.getByLabelText("回答"), {
			target: { value: "左のフォルダ" },
		});
		fireEvent.click(screen.getByRole("button", { name: "答える" }));
		await waitFor(() => expect(onAnswerQuestion).toHaveBeenCalledTimes(1));
		await waitFor(() =>
			expect(screen.getByLabelText("回答")).toHaveValue("左のフォルダ"),
		);

		fireEvent.click(screen.getByRole("button", { name: "答える" }));
		await waitFor(() => expect(onAnswerQuestion).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(screen.getByLabelText("回答")).toHaveValue(""));
	});
});
