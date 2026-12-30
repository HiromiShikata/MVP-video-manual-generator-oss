export type SkillLevel = 1 | 2 | 3 | 4;

export const skillLevels: readonly SkillLevel[] = [1, 2, 3, 4];

export const isSkillLevel = (value: number): value is SkillLevel =>
	(skillLevels as readonly number[]).includes(value);

export const SKILL_REQUIRED_OCCURRENCE_COUNT = 3;

export const SKILL_DURATION_LIMIT_RATIO = 2;
