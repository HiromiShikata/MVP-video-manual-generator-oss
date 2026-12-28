import { WorkAnalysisPending } from "./WorkAnalysisPending";

export default {
	title: "Work Analysis/WorkAnalysisPending",
	component: WorkAnalysisPending,
};

export const TwoOfThreeDays = {
	args: {
		recordedDayCount: 2,
		requiredDayCount: 3,
	},
};
