import { describe, expect, it } from "vitest";
import type { WorkAnalysis } from "./WorkAnalysis";

describe("work analysis", () => {
	it("represents a work analysis", () => {
		const analysis: WorkAnalysis = {
			workAnalysisId: "analysis-1",
			tenantId: "tenant-1",
			analyzedAt: "2026-12-23T00:00:00Z",
			analyzedRecordingDayCount: 10,
		};

		expect(analysis).toEqual({
			workAnalysisId: "analysis-1",
			tenantId: "tenant-1",
			analyzedAt: "2026-12-23T00:00:00Z",
			analyzedRecordingDayCount: 10,
		});
	});
});
