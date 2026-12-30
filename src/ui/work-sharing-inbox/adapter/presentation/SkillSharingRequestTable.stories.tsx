import type { Meta, StoryObj } from "@storybook/react";
import { SkillSharingRequestTable } from "./SkillSharingRequestTable";

const meta = {
	title: "Work Sharing Inbox/SkillSharingRequestTable",
	component: SkillSharingRequestTable,
	args: { onShareSkillRequest: () => undefined },
} satisfies Meta<typeof SkillSharingRequestTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unanswered: Story = {
	args: {
		requests: [
			{
				skillSharingRequestId: "sharing-1",
				skillId: "skill-1",
				skillName: "勤怠の締め",
				requesterUserId: "user-1",
				requesterUserName: "高橋 健太",
				requestedAt: "2026-12-22T00:00:00Z",
			},
		],
	},
};
