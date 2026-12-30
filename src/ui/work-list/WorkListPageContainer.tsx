import { useWorkSkillMapping } from "./useWorkSkillMapping";
import { useWorks } from "./useWorks";
import { WorkListPage } from "./WorkListPage";

export const WorkListPageContainer = ({
	skillMapEnabled = false,
}: {
	skillMapEnabled?: boolean;
}) => {
	const workListState = useWorks();
	const skillMapping = useWorkSkillMapping(skillMapEnabled);
	return (
		<WorkListPage
			{...workListState}
			skillMap={
				skillMapEnabled
					? {
							selectedWorkIds: skillMapping.selectedWorkIds,
							onToggleWork: skillMapping.toggleWork,
							skills: skillMapping.skills,
							errorMessage: skillMapping.errorMessage,
							onSubmit: (target) => {
								void skillMapping.submit(target);
							},
						}
					: undefined
			}
		/>
	);
};
