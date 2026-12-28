import type { UserId } from "../shared/ids";
import type { WorkSharingRequestCreationInput } from "../sharing/WorkSharingRequest";
import type { WorkUserStatistics } from "./computeWorkUserStatistics";
import { selectSharingTargetWork } from "./selectSharingTargetWork";

export interface DailyWorkSharingRequestPlanInput {
	recorderUserIds: readonly string[];
	statistics: readonly WorkUserStatistics[];
	deliveredAt: string;
}

export const planDailyWorkSharingRequests = (
	input: DailyWorkSharingRequestPlanInput,
): WorkSharingRequestCreationInput[] =>
	input.recorderUserIds.flatMap((recorderUserId) => {
		const selection = selectSharingTargetWork(input.statistics, recorderUserId);
		if (selection.status === "noTargetWork") return [];

		const targetStatistic = selection.statistic;
		return [
			{
				workSharingRequestId: `${targetStatistic.workId}:${recorderUserId}:${input.deliveredAt}`,
				recipientUserId: recorderUserId,
				workId: targetStatistic.workId,
				deliveredAt: input.deliveredAt,
				estimatedRequiredMinutes: Math.ceil(
					targetStatistic.dailyTimeSpentSeconds / 60,
				),
				recipientRecordedOnPreviousDayUserIds: [recorderUserId as UserId],
			},
		];
	});
