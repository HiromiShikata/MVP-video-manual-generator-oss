import { useEffect, useState } from "react";
import { userFacingErrorMessage } from "../app/userFacingErrorMessage";
import { routePathOf } from "../app-shell/routes";
import { LIST_LOAD_FAILED_MESSAGE } from "../listLoad";
import { SkillMapPage } from "./adapter/presentation/SkillMapPage";
import { useSkillMap } from "./adapter/repository/useSkillMap";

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

export function SkillMapScreen({
	onSelectSkill,
}: {
	onSelectSkill: (skillId: string) => void;
}) {
	const [organizationId, setOrganizationId] = useState<string | null>(() =>
		organizationIdOfSearch(window.location.search),
	);
	const state = useSkillMap(organizationId);

	useEffect(() => {
		const handlePopState = () =>
			setOrganizationId(organizationIdOfSearch(window.location.search));
		window.addEventListener("popstate", handlePopState);
		return () => window.removeEventListener("popstate", handlePopState);
	}, []);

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
					{state.error === null
						? "読み込み中"
						: userFacingErrorMessage(state.error, LIST_LOAD_FAILED_MESSAGE)}
				</p>
			</section>
		);

	return (
		<SkillMapPage
			skills={state.data.skills}
			people={state.data.people}
			organizations={state.data.organizations}
			selectedOrganizationId={
				organizationId ?? state.data.selectedOrganizationId ?? null
			}
			canExportProficiency={state.data.canExportProficiency}
			exportCsvHref={`/api/skill-assessments/export${organizationId === null ? "" : `?organizationId=${encodeURIComponent(organizationId)}`}`}
			onSelectOrganization={selectOrganization}
			onSelectSkill={onSelectSkill}
		/>
	);
}
