import { describe, expect, it } from "vitest";
import type { Work } from "./Work";
import { selectWorkForSharingRequest } from "./selectWorkForSharingRequest";

const work = (workId: string, dailyTimeSpentSeconds: number): Work => ({
	workId,
	workAnalysisId: "analysis-1",
	workName: workId,
	dailyOccurrenceCount: 1,
	dailyTimeSpentSeconds,
});

describe("work selection for sharing request", () => {
	it.each([
		{ works: [], expected: null },
		{
			works: [work("work-1", 100), work("work-2", 300)],
			expected: work("work-2", 300),
		},
		{
			works: [work("work-1", 300), work("work-2", 300)],
			expected: work("work-1", 300),
		},
	])("selects the expected work", ({ works, expected }) => {
		expect(selectWorkForSharingRequest(works)).toEqual(expected);
	});
});
