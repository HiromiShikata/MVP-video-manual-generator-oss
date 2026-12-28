import { describe, expect, it } from "vitest";
import type { Work } from "./Work";

describe("work", () => {
	it("represents a work", () => {
		const work: Work = {
			workId: "work-1",
			workAnalysisId: "analysis-1",
			workName: "Prepare report",
			dailyOccurrenceCount: 3,
			dailyTimeSpentSeconds: 900,
		};

		expect(work).toEqual({
			workId: "work-1",
			workAnalysisId: "analysis-1",
			workName: "Prepare report",
			dailyOccurrenceCount: 3,
			dailyTimeSpentSeconds: 900,
		});
	});
});
