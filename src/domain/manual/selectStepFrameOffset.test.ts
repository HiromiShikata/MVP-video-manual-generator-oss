import { describe, expect, it } from "vitest";
import { selectStepFrameOffset } from "./selectStepFrameOffset";

describe("selectStepFrameOffset", () => {
	it.each([
		{
			label: "selects the greatest frame at or before the step",
			stepOffsetSeconds: 125,
			frameOffsetsSeconds: [0, 60, 120, 180],
			hiddenRanges: [],
			expected: 120,
		},
		{
			label: "returns null before the first frame",
			stepOffsetSeconds: 10,
			frameOffsetsSeconds: [60, 120],
			hiddenRanges: [],
			expected: null,
		},
		{
			label: "hides a step at an inclusive range boundary",
			stepOffsetSeconds: 60,
			frameOffsetsSeconds: [0, 60],
			hiddenRanges: [{ startOffsetSeconds: 30, endOffsetSeconds: 60 }],
			expected: null,
		},
		{
			label: "hides a selected frame inside a range",
			stepOffsetSeconds: 125,
			frameOffsetsSeconds: [0, 120],
			hiddenRanges: [{ startOffsetSeconds: 100, endOffsetSeconds: 130 }],
			expected: null,
		},
	] as const)(
		"$label",
		({ stepOffsetSeconds, frameOffsetsSeconds, hiddenRanges, expected }) => {
			expect(
				selectStepFrameOffset({
					stepOffsetSeconds,
					frameOffsetsSeconds,
					hiddenRanges,
				}),
			).toBe(expected);
		},
	);
});
