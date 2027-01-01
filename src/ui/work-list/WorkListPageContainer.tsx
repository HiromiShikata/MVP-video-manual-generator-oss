import { useWorkSkillMapping } from "./useWorkSkillMapping";
import { useWorks } from "./useWorks";
import { WorkListPage } from "./WorkListPage";

export const WorkListPageContainer = ({
	skillMapEnabled = false,
}: {
	skillMapEnabled?: boolean;
}) => {
	const workListState = useWorks();
	const skillMapping = useWorkSkillMapping(
		skillMapEnabled,
		workListState.data?.status === "analyzed" ? workListState.data.rows : [],
	);
	return (
		<WorkListPage
			{...workListState}
			skillMap={
				skillMapEnabled
					? {
							selectedWorkIds: skillMapping.selectedWorkIds,
							onToggleWork: skillMapping.toggleWork,
							skills: skillMapping.skills,
							organizations: skillMapping.organizations,
							defaultOrganizationIds: skillMapping.defaultOrganizationIds,
							errorMessage: skillMapping.errorMessage,
							onSubmit: (target, organizationIds) => {
								void skillMapping.submit(target, organizationIds);
							},
						}
					: undefined
			}
		/>
	);
};
