import { useWorks } from "./useWorks";
import { WorkListPage } from "./WorkListPage";

export const WorkListPageContainer = () => {
	const workListState = useWorks();
	return <WorkListPage {...workListState} />;
};
