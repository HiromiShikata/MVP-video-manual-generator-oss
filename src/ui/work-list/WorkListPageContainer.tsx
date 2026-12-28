import { WorkListPage } from "./WorkListPage";
import { useWorks } from "./useWorks";

export const WorkListPageContainer = () => {
	const workListState = useWorks();
	return <WorkListPage {...workListState} />;
};
