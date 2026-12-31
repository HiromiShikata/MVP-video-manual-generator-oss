import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ManualReadingControl } from "./ManualReadingControl";
import {
	type ManualStepQuestionItem,
	ManualStepQuestions,
} from "./ManualStepQuestions";

describe("ManualReadingControl", () => {
	it.each([
		{ readAt: null, shown: "未読" },
		{ readAt: "2026-12-10T03:00:00Z", shown: "読了" },
	])("shows the reading state for readAt $readAt", ({ readAt, shown }) => {
		render(
			<ManualReadingControl onMarkRead={() => undefined} readAt={readAt} />,
		);
		expect(screen.getByText(new RegExp(shown))).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "読み終えた" }),
		).toBeInTheDocument();
	});

	it("calls onMarkRead when 読み終えた is pressed", () => {
		const onMarkRead = vi.fn();
		render(<ManualReadingControl onMarkRead={onMarkRead} readAt={null} />);
		fireEvent.click(screen.getByRole("button", { name: "読み終えた" }));
		expect(onMarkRead).toHaveBeenCalledTimes(1);
	});
});

const answeredQuestion: ManualStepQuestionItem = {
	manualQuestionId: "q-answered",
	stepNumber: 2,
	questionText: "取引先が複数あるとき、どれを選ぶのか",
	askedByUserName: "林 翔太",
	askedAt: "2026-12-14T00:00:00Z",
	answer: {
		answerText: "請求書の宛名に合う取引先を選ぶ。",
		answeredByUserName: "田中 真一",
		answeredAt: "2026-12-15T00:00:00Z",
	},
	canAnswer: true,
};

const openQuestion: ManualStepQuestionItem = {
	manualQuestionId: "q-open",
	stepNumber: 2,
	questionText: "立替の上限を超えたとき",
	askedByUserName: "中村 葵",
	askedAt: "2026-12-19T00:00:00Z",
	answer: null,
	canAnswer: true,
};

const readOnlyOpenQuestion: ManualStepQuestionItem = {
	...openQuestion,
	manualQuestionId: "q-read-only",
	canAnswer: false,
};

describe("ManualStepQuestions", () => {
	it("shows the question with its answer and no answer form when answered", () => {
		render(
			<ManualStepQuestions
				onAnswerQuestion={async () => true}
				onAskQuestion={async () => true}
				questions={[answeredQuestion]}
			/>,
		);
		expect(
			screen.getByText("取引先が複数あるとき、どれを選ぶのか"),
		).toBeInTheDocument();
		expect(
			screen.getByText("請求書の宛名に合う取引先を選ぶ。"),
		).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "答える" })).toBeNull();
	});

	it("shows the answer form only for an open question the viewer can answer", () => {
		render(
			<ManualStepQuestions
				onAnswerQuestion={async () => true}
				onAskQuestion={async () => true}
				questions={[openQuestion, readOnlyOpenQuestion]}
			/>,
		);
		expect(screen.getAllByRole("button", { name: "答える" })).toHaveLength(1);
	});

	it("passes the answer for the question it belongs to", () => {
		const onAnswerQuestion = vi.fn();
		render(
			<ManualStepQuestions
				onAnswerQuestion={onAnswerQuestion}
				onAskQuestion={async () => true}
				questions={[openQuestion]}
			/>,
		);
		fireEvent.change(screen.getByLabelText("回答"), {
			target: { value: "締め日の前に確認する" },
		});
		fireEvent.click(screen.getByRole("button", { name: "答える" }));
		expect(onAnswerQuestion).toHaveBeenCalledWith(
			"q-open",
			"締め日の前に確認する",
		);
	});

	it("disables asking while the draft is blank and asks with the trimmed text", async () => {
		const onAskQuestion = vi.fn(async () => true);
		render(
			<ManualStepQuestions
				onAnswerQuestion={async () => true}
				onAskQuestion={onAskQuestion}
				questions={[]}
			/>,
		);
		const askButton = screen.getByRole("button", { name: "質問する" });
		expect(askButton).toBeEnabled();
		fireEvent.click(askButton);
		const questionTextbox = screen.getByRole("textbox", { name: "質問" });
		const submitButton = screen.getByRole("button", { name: "質問する" });
		expect(submitButton).toBeDisabled();
		fireEvent.change(questionTextbox, {
			target: { value: "  どこに申請するか  " },
		});
		expect(submitButton).toBeEnabled();
		fireEvent.click(submitButton);
		expect(onAskQuestion).toHaveBeenCalledWith("  どこに申請するか  ");
		await waitFor(() =>
			expect(screen.queryByRole("textbox", { name: "質問" })).toBeNull(),
		);
	});
});
