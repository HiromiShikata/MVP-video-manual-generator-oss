import type { Meta, StoryObj } from "@storybook/react";
import { SkillRequestsSections } from "./SkillRequestsSections";

const meta = {
	title: "Work Sharing Inbox/SkillRequestsSections",
	component: SkillRequestsSections,
	args: {
		onShareSkillRequest: () => undefined,
		onAnswerQuestion: () => undefined,
	},
} satisfies Meta<typeof SkillRequestsSections>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { sharingRequests: [], questions: [] } };

export const Populated: Story = {
	args: {
		sharingRequests: [
			{
				skillSharingRequestId: "sharing-1",
				skillId: "skill-1",
				skillName: "勤怠の締め",
				requesterUserId: "user-1",
				requesterUserName: "高橋 健太",
				requestedAt: "2026-12-22T00:00:00Z",
			},
		],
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
