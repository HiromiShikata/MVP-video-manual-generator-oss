import { useEffect, useState } from "react";
import { routePathOf } from "../app-shell/routes";
import {
	type SkillMapOrganization,
	SkillMapPage,
} from "./adapter/presentation/SkillMapPage";
import { useSkillMap } from "./adapter/repository/useSkillMap";
import type { SkillMapPersonPayload } from "./domain/skillMapPayload";

export const organizationIdOfSearch = (search: string): string | null => {
	const value = new URLSearchParams(search).get("organizationId");
	return value === null || value === "" ? null : value;
};

export const skillMapPathWithOrganization = (
	organizationId: string | null,
): string => {
	const base = routePathOf("skills");
	return organizationId === null
		? base
		: `${base}?organizationId=${encodeURIComponent(organizationId)}`;
};

export const organizationsOf = (
	people: SkillMapPersonPayload[],
): SkillMapOrganization[] => {
	const seen = new Map<string, SkillMapOrganization>();
	for (const person of people)
		if (!seen.has(person.organizationId))
			seen.set(person.organizationId, {
				organizationId: person.organizationId,
				organizationName: person.organizationName,
			});
	return [...seen.values()];
};

export function SkillMapScreen({
	onSelectSkill,
}: {
	onSelectSkill: (skillId: string) => void;
}) {
	const [organizationId, setOrganizationId] = useState<string | null>(() =>
		organizationIdOfSearch(window.location.search),
	);
	const [organizations, setOrganizations] = useState<SkillMapOrganization[]>(
		[],
	);
	const state = useSkillMap(organizationId);

	useEffect(() => {
		const handlePopState = () =>
			setOrganizationId(organizationIdOfSearch(window.location.search));
		window.addEventListener("popstate", handlePopState);
		return () => window.removeEventListener("popstate", handlePopState);
	}, []);

	useEffect(() => {
		if (state.data === null || organizationId !== null) return;
		setOrganizations(organizationsOf(state.data.people));
	}, [state.data, organizationId]);

	const selectOrganization = (nextOrganizationId: string | null) => {
		setOrganizationId(nextOrganizationId);
		window.history.pushState(
			{},
			"",
			skillMapPathWithOrganization(nextOrganizationId),
		);
	};

	if (state.data === null)
		return (
			<section className="flex flex-col gap-4">
				<h1 className="text-2xl font-semibold">スキルマップ</h1>
				<p className="text-neutral-600">
					{state.error === null ? "読み込み中" : state.error.message}
				</p>
			</section>
		);

	return (
		<SkillMapPage
			skills={state.data.skills}
			people={state.data.people}
			hiddenPersonCount={state.data.hiddenPersonCount}
			organizations={organizations}
			selectedOrganizationId={organizationId}
			canExportProficiency={state.data.canExportProficiency}
			exportCsvHref={`/api/skill-assessments/export${organizationId === null ? "" : `?organizationId=${encodeURIComponent(organizationId)}`}`}
			onSelectOrganization={selectOrganization}
			onSelectSkill={onSelectSkill}
		/>
	);
}
