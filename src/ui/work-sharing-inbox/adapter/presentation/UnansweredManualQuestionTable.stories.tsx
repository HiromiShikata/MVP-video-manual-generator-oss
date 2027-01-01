import type { Meta, StoryObj } from "@storybook/react";
import { UnansweredManualQuestionTable } from "./UnansweredManualQuestionTable";

const meta = {
	title: "Work Sharing Inbox/UnansweredManualQuestionTable",
	component: UnansweredManualQuestionTable,
	args: { onAnswerQuestion: () => undefined },
} satisfies Meta<typeof UnansweredManualQuestionTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unanswered: Story = {
	args: {
		questions: [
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
	},
};
