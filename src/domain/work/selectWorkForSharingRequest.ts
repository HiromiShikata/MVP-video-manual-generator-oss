import type { Work } from "./Work";

export const selectWorkForSharingRequest = (works: Work[]): Work | null => {
	if (works.length === 0) return null;
	return works.reduce((selectedWork, candidateWork) =>
		candidateWork.dailyTimeSpentSeconds > selectedWork.dailyTimeSpentSeconds
			? candidateWork
			: selectedWork,
	);
};
