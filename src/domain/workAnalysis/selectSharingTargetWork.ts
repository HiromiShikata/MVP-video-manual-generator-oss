import type { WorkUserStatistics } from "./computeWorkUserStatistics";

export type SharingTargetWorkSelection =
	| { status: "selected"; statistic: WorkUserStatistics }
	| { status: "noTargetWork" };

export const selectSharingTargetWork = (
	statistics: readonly WorkUserStatistics[],
	recorderUserId: string,
): SharingTargetWorkSelection => {
	const targetWork = statistics
		.filter((statistic) => statistic.workerUserId === recorderUserId)
		.reduce<WorkUserStatistics | null>((currentTargetWork, candidateWork) => {
			if (currentTargetWork === null) return candidateWork;
			if (
				candidateWork.workingTimeSharePercent >
				currentTargetWork.workingTimeSharePercent
			)
				return candidateWork;
			if (
				candidateWork.workingTimeSharePercent ===
					currentTargetWork.workingTimeSharePercent &&
				candidateWork.workId < currentTargetWork.workId
			)
				return candidateWork;
			return currentTargetWork;
		}, null);

	return targetWork === null || targetWork.dailyOccurrenceCount === 0
		? { status: "noTargetWork" }
		: { status: "selected", statistic: targetWork };
};
