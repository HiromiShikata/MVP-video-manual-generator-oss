import { describe, expect, it } from "vitest";
import { selectManualTranscriptSegments } from "./manualTranscriptSegments";

describe("selectManualTranscriptSegments", () => {
	it.each([
		{
			label: "overlap in the middle of a recording",
			segments: [
				{ segmentSequenceNumber: 1, durationSeconds: 5 },
				{ segmentSequenceNumber: 2, durationSeconds: 10 },
				{ segmentSequenceNumber: 3, durationSeconds: 5 },
			],
			occurrences: [{ startOffsetSeconds: 7, endOffsetSeconds: 12 }],
			expected: [
				{
					segmentSequenceNumber: 2,
					startOffsetSeconds: 5,
					endOffsetSeconds: 15,
				},
			],
		},
		{
			label: "the first segment starts at zero",
			segments: [{ segmentSequenceNumber: 1, durationSeconds: 4 }],
			occurrences: [{ startOffsetSeconds: 0, endOffsetSeconds: 1 }],
			expected: [
				{
					segmentSequenceNumber: 1,
					startOffsetSeconds: 0,
					endOffsetSeconds: 4,
				},
			],
		},
		{
			label: "starts at the sum of earlier durations",
			segments: [
				{ segmentSequenceNumber: 4, durationSeconds: 3 },
				{ segmentSequenceNumber: 5, durationSeconds: 7 },
			],
			occurrences: [{ startOffsetSeconds: 3, endOffsetSeconds: 4 }],
			expected: [
				{
					segmentSequenceNumber: 5,
					startOffsetSeconds: 3,
					endOffsetSeconds: 10,
				},
			],
		},
		{
			label: "excludes a segment that only touches an occurrence boundary",
			segments: [{ segmentSequenceNumber: 1, durationSeconds: 5 }],
			occurrences: [{ startOffsetSeconds: 5, endOffsetSeconds: 10 }],
			expected: [],
		},
		{
			label: "returns no segments for no occurrences",
			segments: [{ segmentSequenceNumber: 1, durationSeconds: 5 }],
			occurrences: [],
			expected: [],
		},
		{
			label: "excludes a missing-duration segment and every later segment",
			segments: [
				{ segmentSequenceNumber: 1, durationSeconds: 5 },
				{ segmentSequenceNumber: 2 },
				{ segmentSequenceNumber: 3, durationSeconds: 5 },
			],
			occurrences: [{ startOffsetSeconds: 0, endOffsetSeconds: 20 }],
			expected: [
				{
					segmentSequenceNumber: 1,
					startOffsetSeconds: 0,
					endOffsetSeconds: 5,
				},
			],
		},
		{
			label: "orders output by sequence number",
			segments: [
				{ segmentSequenceNumber: 3, durationSeconds: 5 },
				{ segmentSequenceNumber: 1, durationSeconds: 5 },
				{ segmentSequenceNumber: 2, durationSeconds: 5 },
			],
			occurrences: [{ startOffsetSeconds: 0, endOffsetSeconds: 20 }],
			expected: [
				{
					segmentSequenceNumber: 1,
					startOffsetSeconds: 0,
					endOffsetSeconds: 5,
				},
				{
					segmentSequenceNumber: 2,
					startOffsetSeconds: 5,
					endOffsetSeconds: 10,
				},
				{
					segmentSequenceNumber: 3,
					startOffsetSeconds: 10,
					endOffsetSeconds: 15,
				},
			],
		},
	])("$label", ({ segments, occurrences, expected }) => {
		expect(selectManualTranscriptSegments({ segments, occurrences })).toEqual(
			expected,
		);
	});
});
