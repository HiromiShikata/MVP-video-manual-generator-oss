import type { Meta, StoryObj } from "@storybook/react";
import { UserSkillsPage } from "./UserSkillsPage";

const sampleSkill = (
	overrides: Partial<Parameters<typeof UserSkillsPage>[0]["skills"][number]>,
) => ({
	skillId: "skill-invoice",
	skillName: "請求書の登録",
	manual: { manualId: "manual-invoice", manualVersionNumber: 2 },
	confirmed: null,
	selfReport: null,
	candidateLevel: 2 as const,
	occurrenceCount: 2,
	medianDurationSeconds: 840,
	lastPerformedAt: "2026-12-20T03:00:00.000Z",
	manualReadAt: "2026-12-10T01:00:00.000Z",
	nextRequirement: {
		kind: "recordOccurrences" as const,
		remainingOccurrenceCount: 1,
	},
	...overrides,
});

const userSkillsPageMeta = {
	title: "User Skills/UserSkillsPage",
	component: UserSkillsPage,
	args: {
		userName: "林 翔太",
		organizationName: "総務部",
		isViewer: true,
		skills: [
			sampleSkill({}),
			sampleSkill({
				skillId: "skill-expense",
				skillName: "経費精算の確認",
				candidateLevel: null,
				confirmed: {
					skillAssessmentId: "assessment-1",
					assessmentKind: "supervisorConfirmation",
					skillLevel: 3,
					commentText: null,
					assessedByUserId: "user-manager",
					assessedByUserName: "高橋 健太",
					assessedAt: "2026-12-18T02:00:00.000Z",
				},
				nextRequirement: { kind: "shareManual" },
			}),
		],
		actionMessage: null,
		actionErrorMessage: null,
		onSelfReport: () => {},
	},
} satisfies Meta<typeof UserSkillsPage>;

export default userSkillsPageMeta;
type UserSkillsPageStory = StoryObj<typeof userSkillsPageMeta>;

export const Viewer: UserSkillsPageStory = {};

export const OthersSkills: UserSkillsPageStory = {
	args: { isViewer: false },
};

export const Empty: UserSkillsPageStory = { args: { skills: [] } };
