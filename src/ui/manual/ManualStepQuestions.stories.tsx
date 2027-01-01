import type { Meta, StoryObj } from "@storybook/react";
import { ManualStepQuestions } from "./ManualStepQuestions";

const meta = {
	title: "Manual/ManualStepQuestions",
	component: ManualStepQuestions,
	args: {
		onAskQuestion: async () => true,
		onAnswerQuestion: async () => true,
	},
} satisfies Meta<typeof ManualStepQuestions>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoQuestions: Story = { args: { questions: [] } };

export const WithQuestions: Story = {
	args: {
		questions: [
			{
				manualQuestionId: "question-1",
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
			},
			{
				manualQuestionId: "question-2",
				stepNumber: 2,
				questionText: "立替の上限を超えたとき、どこに申請するか",
				askedByUserName: "中村 葵",
				askedAt: "2026-12-19T00:00:00Z",
				answer: null,
				canAnswer: true,
			},
		],
	},
};
