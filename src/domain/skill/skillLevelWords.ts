import type { SkillLevel } from "./SkillLevel";

/** The four skill level words shown on screen and in the CSV. The stored value stays 1 to 4. */
export const skillLevelWords: Record<SkillLevel, string> = {
	1: "教育済み",
	2: "教えればできる",
	3: "一人でできる",
	4: "指導できる",
};
