import { useCallback, useEffect, useMemo, useState } from "react";
import {
	createSkillWithWorks,
	fetchSkillMapSummary,
	type SkillMapOrganizationOptionValue,
	type SkillMapPersonOptionValue,
	type SkillSummaryValue,
} from "../skill/skillRequests";
import { defaultWorkSkillOrganizationIds } from "./defaultWorkSkillOrganizationIds";
import type { WorkSkillMapTarget } from "./WorkSkillMapPanel";

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : "追加できませんでした";

export type WorkSkillMappingRow = {
	workId: string;
	userStatistics: { userId: string }[];
};

export const useWorkSkillMapping = (
	enabled: boolean,
	rows: WorkSkillMappingRow[] = [],
) => {
	const [selectedWorkIds, setSelectedWorkIds] = useState<string[]>([]);
	const [skills, setSkills] = useState<SkillSummaryValue[]>([]);
	const [organizations, setOrganizations] = useState<
		SkillMapOrganizationOptionValue[]
	>([]);
	const [people, setPeople] = useState<SkillMapPersonOptionValue[]>([]);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const loadSkills = useCallback(() => {
		if (!enabled) {
			setSkills([]);
			return;
		}
		fetchSkillMapSummary(fetch).then(
			(summary) => {
				setSkills(summary.skills);
				setOrganizations(summary.organizations);
				setPeople(summary.people);
			},
			(error: unknown) => setErrorMessage(messageOf(error)),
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
	const defaultOrganizationIds = useMemo(
		() =>
			defaultWorkSkillOrganizationIds({
				recorderUserIds: rows
					.filter((row) => selectedWorkIds.includes(row.workId))
					.flatMap((row) => row.userStatistics.map((stat) => stat.userId)),
				people,
			}),
		[people, rows, selectedWorkIds],
	);
	const submit = useCallback(
		async (target: WorkSkillMapTarget, organizationIds: string[]) => {
			try {
				await createSkillWithWorks(fetch, {
					skillName: target.skillName,
					workIds: selectedWorkIds,
					organizationIds,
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
	return {
		selectedWorkIds,
		toggleWork,
		skills,
		organizations,
		defaultOrganizationIds,
		submit,
		errorMessage,
	};
};
