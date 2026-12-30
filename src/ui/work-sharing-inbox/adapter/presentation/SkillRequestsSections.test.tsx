import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ManualQuestionValue } from "../../../skill/skillRequests";
import { SkillRequestsSections } from "./SkillRequestsSections";

const question: ManualQuestionValue = {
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
};

describe("SkillRequestsSections", () => {
	it("lists the unanswered questions with their count", () => {
		render(
			<SkillRequestsSections
				onAnswerQuestion={() => undefined}
				questions={[question]}
			/>,
		);
		expect(
			screen.getByRole("heading", { name: /未回答の質問/ }),
		).toHaveTextContent("1");
		expect(screen.getByText("3 立替の上限の確認")).toBeInTheDocument();
		expect(screen.getByText("2026/12/14")).toBeInTheDocument();
	});

	it("keeps the heading and shows an empty state when there are no questions", () => {
		render(
			<SkillRequestsSections
				onAnswerQuestion={() => undefined}
				questions={[]}
			/>,
		);
		expect(
			screen.getByRole("heading", { name: /未回答の質問/ }),
		).toBeInTheDocument();
		expect(screen.getByText("未回答の質問はありません")).toBeInTheDocument();
		expect(screen.queryByText("共有の依頼")).toBeNull();
	});

	it("opens the answer form on 答える and sends the answer for that question", () => {
		const onAnswerQuestion = vi.fn();
		render(
			<SkillRequestsSections
				onAnswerQuestion={onAnswerQuestion}
				questions={[question]}
			/>,
		);
		expect(screen.queryByLabelText("回答")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "答える" }));
		fireEvent.change(screen.getByLabelText("回答"), {
			target: { value: "申請先は経理部" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		expect(onAnswerQuestion).toHaveBeenCalledWith(
			"question-1",
			"申請先は経理部",
		);
	});

	it("does not offer 答える for a question the viewer cannot answer", () => {
		render(
			<SkillRequestsSections
				onAnswerQuestion={() => undefined}
				questions={[{ ...question, canAnswer: false }]}
			/>,
		);
		expect(screen.queryByRole("button", { name: "答える" })).toBeNull();
	});
});
