import { describe, expect, it } from "vitest";
import type { WorkUserStatistics } from "./computeWorkUserStatistics";
import { planDailyWorkSharingRequests } from "./planDailyWorkSharingRequests";

const statistic = (
	workId: string,
	workerUserId: string,
	workingTimeSharePercent: number,
	dailyTimeSpentSeconds: number,
): WorkUserStatistics => ({
	workId,
	workName: workId,
	workerUserId,
	dailyOccurrenceCount: workingTimeSharePercent === 0 ? 0 : 1,
	dailyTimeSpentSeconds,
	workingTimeSharePercent,
});

const deliveredAt = "2026-12-24T00:00:00Z";

describe("planDailyWorkSharingRequests", () => {
	it.each([
		{
			name: "plans one request per previous-day recorder for that recorder's largest work",
			recorderUserIds: ["worker-a", "worker-b"],
			statistics: [
				statistic("work-1", "worker-a", 60, 1800),
				statistic("work-2", "worker-a", 10, 300),
				statistic("work-2", "worker-b", 80, 1200),
				statistic("work-1", "worker-b", 5, 60),
			],
			expected: [
				{
					workSharingRequestId: `work-1:worker-a:${deliveredAt}`,
					recipientUserId: "worker-a",
					workId: "work-1",
					deliveredAt,
					estimatedRequiredMinutes: 30,
					recipientRecordedOnPreviousDayUserIds: ["worker-a"],
				},
				{
					workSharingRequestId: `work-2:worker-b:${deliveredAt}`,
					recipientUserId: "worker-b",
					workId: "work-2",
					deliveredAt,
					estimatedRequiredMinutes: 20,
					recipientRecordedOnPreviousDayUserIds: ["worker-b"],
				},
			],
		},
		{
			name: "skips a recorder who has no occurrence on the target day",
			recorderUserIds: ["worker-a", "worker-b"],
			statistics: [
				statistic("work-1", "worker-a", 0, 0),
				statistic("work-1", "worker-b", 100, 60),
			],
			expected: [
				{
					workSharingRequestId: `work-1:worker-b:${deliveredAt}`,
					recipientUserId: "worker-b",
					workId: "work-1",
					deliveredAt,
					estimatedRequiredMinutes: 1,
					recipientRecordedOnPreviousDayUserIds: ["worker-b"],
				},
			],
		},
		{
			name: "plans nothing when no recorder exists on the previous day",
			recorderUserIds: [],
			statistics: [statistic("work-1", "worker-a", 100, 60)],
			expected: [],
		},
	])("$name", ({ recorderUserIds, statistics, expected }) => {
		expect(
			planDailyWorkSharingRequests({
				recorderUserIds,
				statistics,
				deliveredAt,
			}),
		).toEqual(expected);
	});
});
