import type { Meta, StoryObj } from "@storybook/react";
import { SkillLevelBadge } from "./SkillLevelBadge";

const skillLevelBadgeMeta = {
	title: "Skill Map/SkillLevelBadge",
	component: SkillLevelBadge,
	decorators: [
		(Story) => {
			document.documentElement.dataset.brand = "on";
			return <Story />;
		},
	],
	args: { level: 3, kind: "confirmed" },
} satisfies Meta<typeof SkillLevelBadge>;

export default skillLevelBadgeMeta;
type SkillLevelBadgeStory = StoryObj<typeof skillLevelBadgeMeta>;

export const ConfirmedLevelOne: SkillLevelBadgeStory = { args: { level: 1 } };
export const ConfirmedLevelFour: SkillLevelBadgeStory = { args: { level: 4 } };
export const CandidateLevelThree: SkillLevelBadgeStory = {
	args: { level: 3, kind: "candidate" },
};
