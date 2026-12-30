import { describe, expect, it } from "vitest";
import type { SkillId } from "../shared/ids";
import type { SkillWork } from "./Skill";
import { selectWorkIdsToAutoLink } from "./skillWorkLinking";

const skillId = "skill-1" as SkillId;

describe("automatic linking of works to a skill by name", () => {
	it.each([
		{
			title: "links a work whose name matches after trimming and NFKC",
			skillName: "Expense check",
			works: [{ workId: "a:work:1", workName: "　Ｅｘｐｅｎｓｅ check " }],
			skillWorks: [] as SkillWork[],
			excludedWorkNames: [] as string[],
			expected: ["a:work:1"],
		},
		{
			title: "does not link a work with a different name",
			skillName: "Expense check",
			works: [{ workId: "a:work:1", workName: "Expense approval" }],
			skillWorks: [] as SkillWork[],
			excludedWorkNames: [] as string[],
			expected: [],
		},
		{
			title: "does not link a work whose name was excluded from the skill",
			skillName: "Expense check",
			works: [{ workId: "b:work:1", workName: "Expense check" }],
			skillWorks: [] as SkillWork[],
			excludedWorkNames: ["Expense check"],
			expected: [],
		},
		{
			title: "does not link a work that the skill already holds",
			skillName: "Expense check",
			works: [{ workId: "a:work:1", workName: "Expense check" }],
			skillWorks: [
				{ skillId, workId: "a:work:1", linkStatus: "linked" } as SkillWork,
			],
			excludedWorkNames: [] as string[],
			expected: [],
		},
		{
			title: "links only the matching works among several",
			skillName: "Expense check",
			works: [
				{ workId: "a:work:1", workName: "Expense check" },
				{ workId: "a:work:2", workName: "Leave check" },
				{ workId: "a:work:3", workName: "EXPENSE CHECK" },
			],
			skillWorks: [] as SkillWork[],
			excludedWorkNames: [] as string[],
			expected: ["a:work:1"],
		},
	])(
		"$title",
		({ skillName, works, skillWorks, excludedWorkNames, expected }) => {
			expect(
				selectWorkIdsToAutoLink({
					skillName,
					works,
					skillWorks,
					excludedWorkNames,
				}),
			).toEqual(expected);
		},
	);
});
