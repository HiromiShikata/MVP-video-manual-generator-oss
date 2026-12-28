import type { WorkOccurrence } from "../work/WorkOccurrence";

export interface WorkerWorkingSeconds {
	workerUserId: string;
	workingSeconds: number;
}

export interface WorkUserStatistics {
	workId: string;
	workName: string;
	workerUserId: string;
	dailyOccurrenceCount: number;
	dailyTimeSpentSeconds: number;
	workingTimeSharePercent: number;
}

export interface WorkUserStatisticsSource {
	workId: string;
	workName: string;
	occurrences: WorkOccurrence[];
}

export interface WorkUserStatisticsInput {
	analyzedRecordingDayCount: number;
	workingSecondsByWorker: readonly WorkerWorkingSeconds[];
	works: WorkUserStatisticsSource[];
}

export type WorkUserStatisticsResult =
	| { status: "ok"; statistics: WorkUserStatistics[] }
	| { status: "error"; reason: "noAnalyzedDay" | "noRecordedWorkingTime" };

export const computeWorkUserStatistics = (
	input: WorkUserStatisticsInput,
): WorkUserStatisticsResult => {
	if (
		!Number.isInteger(input.analyzedRecordingDayCount) ||
		input.analyzedRecordingDayCount < 1
	)
		return { status: "error", reason: "noAnalyzedDay" };
	if (
		input.workingSecondsByWorker.some((worker) => !(worker.workingSeconds > 0))
	)
		return { status: "error", reason: "noRecordedWorkingTime" };

	const workingSecondsByWorkerUserId = new Map(
		input.workingSecondsByWorker.map((worker) => [
			worker.workerUserId,
			worker.workingSeconds,
		]),
	);
	const hasOccurrenceWithoutWorkingTime = input.works.some((work) =>
		work.occurrences.some(
			(occurrence) =>
				!workingSecondsByWorkerUserId.has(occurrence.workerUserId),
		),
	);
	if (hasOccurrenceWithoutWorkingTime)
		return { status: "error", reason: "noRecordedWorkingTime" };

	const statistics = input.works.flatMap((work) =>
		input.workingSecondsByWorker.map((worker): WorkUserStatistics => {
			const workerOccurrences = work.occurrences.filter(
				(occurrence) => occurrence.workerUserId === worker.workerUserId,
			);
			const workSeconds = workerOccurrences.reduce(
				(totalWorkSeconds, occurrence) =>
					totalWorkSeconds +
					(occurrence.endOffsetSeconds - occurrence.startOffsetSeconds),
				0,
			);
			return {
				workId: work.workId,
				workName: work.workName,
				workerUserId: worker.workerUserId,
				dailyOccurrenceCount:
					workerOccurrences.length / input.analyzedRecordingDayCount,
				dailyTimeSpentSeconds: workSeconds / input.analyzedRecordingDayCount,
				workingTimeSharePercent: (workSeconds / worker.workingSeconds) * 100,
			};
		}),
	);

	return { status: "ok", statistics };
};
