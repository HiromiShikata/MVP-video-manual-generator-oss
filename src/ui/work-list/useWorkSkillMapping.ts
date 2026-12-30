import { useCallback, useEffect, useState } from "react";
import {
	addWorksToSkill,
	createSkillWithWorks,
	fetchSkillSummaries,
	type SkillSummaryValue,
} from "../skill/skillRequests";
import type { WorkSkillMapTarget } from "./WorkSkillMapPanel";

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : "追加できませんでした";

export const useWorkSkillMapping = (enabled: boolean) => {
	const [selectedWorkIds, setSelectedWorkIds] = useState<string[]>([]);
	const [skills, setSkills] = useState<SkillSummaryValue[]>([]);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const loadSkills = useCallback(() => {
		if (!enabled) {
			setSkills([]);
			return;
		}
		fetchSkillSummaries(fetch).then(setSkills, (error: unknown) =>
			setErrorMessage(messageOf(error)),
		);
	}, [enabled]);
	useEffect(() => {
		loadSkills();
	}, [loadSkills]);
	const toggleWork = useCallback(
		(workId: string) =>
			setSelectedWorkIds((current) =>
				current.includes(workId)
					? current.filter((selectedId) => selectedId !== workId)
					: [...current, workId],
			),
		[],
	);
	const submit = useCallback(
		async (target: WorkSkillMapTarget) => {
			try {
				if (target.kind === "existing")
					await addWorksToSkill(fetch, {
						skillId: target.skillId,
						workIds: selectedWorkIds,
					});
				else
					await createSkillWithWorks(fetch, {
						skillName: target.skillName,
						workIds: selectedWorkIds,
					});
				setSelectedWorkIds([]);
				setErrorMessage(null);
				loadSkills();
			} catch (error) {
				setErrorMessage(messageOf(error));
			}
		},
		[loadSkills, selectedWorkIds],
	);
	return { selectedWorkIds, toggleWork, skills, submit, errorMessage };
};
