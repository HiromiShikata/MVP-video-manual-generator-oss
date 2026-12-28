import { describe, expect, it } from "vitest";
import { canRunWorkAnalysis } from "./canRunWorkAnalysis";

describe("work analysis eligibility", () => {
	it.each([
		{
			recordingDaysInJst: ["2026-12-20", "2026-12-21", "2026-12-22"],
			expected: true,
		},
		{
			recordingDaysInJst: [
				"2026-12-20",
				"2026-12-21",
				"2026-12-22",
				"2026-12-23",
			],
			expected: true,
		},
		{
			recordingDaysInJst: [
				"2026-12-01",
				"2026-12-02",
				"2026-12-03",
				"2026-12-04",
				"2026-12-05",
				"2026-12-06",
				"2026-12-07",
				"2026-12-08",
				"2026-12-09",
				"2026-12-10",
			],
			expected: true,
		},
		{
			recordingDaysInJst: ["2026-12-20", "2026-12-20", "2026-12-21"],
			expected: false,
		},
		{ recordingDaysInJst: ["2026-12-20", "2026-12-21"], expected: false },
		{ recordingDaysInJst: [], expected: false },
	])(
		"returns $expected for the distinct recording days",
		({ recordingDaysInJst, expected }) => {
			expect(canRunWorkAnalysis(recordingDaysInJst)).toBe(expected);
		},
	);
});
