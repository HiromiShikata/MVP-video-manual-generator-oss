import { describe, expect, it } from "vitest";
import type { WorkUserStatistics } from "./computeWorkUserStatistics";
import { selectSharingTargetWork } from "./selectSharingTargetWork";

const statistics = (
	workId: string,
	workerUserId: string,
	workingTimeSharePercent: number,
): WorkUserStatistics => ({
	workId,
	workName: workId,
	workerUserId,
	dailyOccurrenceCount: workingTimeSharePercent === 0 ? 0 : 1,
	dailyTimeSpentSeconds: workingTimeSharePercent === 0 ? 0 : 60,
	workingTimeSharePercent,
});

describe("selectSharingTargetWork", () => {
	it.each([
		{
			name: "selects the largest share of the given recorder",
			statistics: [
				statistics("work-1", "worker-a", 10),
				statistics("work-2", "worker-a", 25),
				statistics("work-3", "worker-b", 90),
			],
			recorderUserId: "worker-a",
			expected: {
				status: "selected",
				statistic: statistics("work-2", "worker-a", 25),
			},
		},
		{
			name: "ignores works of other workers even when their share is larger",
			statistics: [
				statistics("work-1", "worker-a", 10),
				statistics("work-2", "worker-b", 90),
			],
			recorderUserId: "worker-a",
			expected: {
				status: "selected",
				statistic: statistics("work-1", "worker-a", 10),
			},
		},
		{
			name: "breaks a tie with the smallest work id",
			statistics: [
				statistics("work-z", "worker-a", 25),
				statistics("work-a", "worker-a", 25),
			],
			recorderUserId: "worker-a",
			expected: {
				status: "selected",
				statistic: statistics("work-a", "worker-a", 25),
			},
		},
		{
			name: "reports no target when the recorder has no occurrence",
			statistics: [
				statistics("work-1", "worker-a", 0),
				statistics("work-1", "worker-b", 100),
			],
			recorderUserId: "worker-a",
			expected: { status: "noTargetWork" },
		},
		{
			name: "reports no target for empty statistics",
			statistics: [],
			recorderUserId: "worker-a",
			expected: { status: "noTargetWork" },
		},
	])("$name", ({ statistics: input, recorderUserId, expected }) => {
		expect(selectSharingTargetWork(input, recorderUserId)).toEqual(expected);
	});
});
