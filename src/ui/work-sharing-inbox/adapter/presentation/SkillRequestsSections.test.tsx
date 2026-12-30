import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type {
	ManualQuestionValue,
	SkillSharingRequestValue,
} from "../../../skill/skillRequests";
import { SkillRequestsSections } from "./SkillRequestsSections";

const sharingRequest: SkillSharingRequestValue = {
	skillSharingRequestId: "sharing-1",
	skillId: "skill-1",
	skillName: "勤怠の締め",
	requesterUserId: "user-1",
	requesterUserName: "高橋 健太",
	requestedAt: "2026-12-22T00:00:00Z",
};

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
	it("lists the sharing requests and the unanswered questions with their counts", () => {
		render(
			<SkillRequestsSections
				onAnswerQuestion={() => undefined}
				onShareSkillRequest={() => undefined}
				questions={[question]}
				sharingRequests={[sharingRequest]}
			/>,
		);
		expect(
			screen.getByRole("heading", { name: /共有の依頼/ }),
		).toHaveTextContent("1");
		expect(
			screen.getByRole("heading", { name: /未回答の質問/ }),
		).toHaveTextContent("1");
		expect(screen.getByText("勤怠の締め")).toBeInTheDocument();
		expect(screen.getByText("高橋 健太")).toBeInTheDocument();
		expect(screen.getByText("3 立替の上限の確認")).toBeInTheDocument();
		expect(screen.getByText("2026/12/22")).toBeInTheDocument();
	});

	it("keeps both headings and shows an empty state for each empty list", () => {
		render(
			<SkillRequestsSections
				onAnswerQuestion={() => undefined}
				onShareSkillRequest={() => undefined}
				questions={[]}
				sharingRequests={[]}
			/>,
		);
		expect(
			screen.getByRole("heading", { name: /共有の依頼/ }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: /未回答の質問/ }),
		).toBeInTheDocument();
		expect(screen.getByText("共有の依頼はありません")).toBeInTheDocument();
		expect(screen.getByText("未回答の質問はありません")).toBeInTheDocument();
	});

	it("passes the sharing request id to 共有する", () => {
		const onShareSkillRequest = vi.fn();
		render(
			<SkillRequestsSections
				onAnswerQuestion={() => undefined}
				onShareSkillRequest={onShareSkillRequest}
				questions={[]}
				sharingRequests={[sharingRequest]}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "共有する" }));
		expect(onShareSkillRequest).toHaveBeenCalledWith("sharing-1");
	});

	it("opens the answer form on 答える and sends the answer for that question", () => {
		const onAnswerQuestion = vi.fn();
		render(
			<SkillRequestsSections
				onAnswerQuestion={onAnswerQuestion}
				onShareSkillRequest={() => undefined}
				questions={[question]}
				sharingRequests={[]}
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
});
