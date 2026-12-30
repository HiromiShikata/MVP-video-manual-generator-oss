import { normalizeNameForMatch } from "./normalizeNameForMatch";
import type { SkillWork } from "./Skill";

export interface WorkNameCandidate {
	workId: string;
	workName: string;
}

export const selectWorkIdsToAutoLink = ({
	skillName,
	works,
	skillWorks,
	excludedWorkNames,
}: {
	skillName: string;
	works: WorkNameCandidate[];
	skillWorks: SkillWork[];
	excludedWorkNames: string[];
}): string[] => {
	const skillNameKey = normalizeNameForMatch(skillName);
	const excludedNameKeys = new Set(
		excludedWorkNames.map(normalizeNameForMatch),
	);
	const knownWorkIds = new Set(skillWorks.map((skillWork) => skillWork.workId));
	return works
		.filter((work) => {
			const workNameKey = normalizeNameForMatch(work.workName);
			return (
				!knownWorkIds.has(work.workId) &&
				workNameKey === skillNameKey &&
				!excludedNameKeys.has(workNameKey)
			);
		})
		.map((work) => work.workId);
};
