import { describe, expect, it } from "vitest";
import { parseVideoEditRange } from "./parseVideoEditRange";

describe("parseVideoEditRange", () => {
	it.each([
		{
			name: "valid range inside the recording",
			input: {
				startText: "00:10",
				endText: "01:00",
				recordingDurationSeconds: 600,
			},
			expected: { status: "ok", startOffsetSeconds: 10, endOffsetSeconds: 60 },
		},
		{
			name: "range ending exactly at the recording length",
			input: {
				startText: "09:00",
				endText: "10:00",
				recordingDurationSeconds: 600,
			},
			expected: {
				status: "ok",
				startOffsetSeconds: 540,
				endOffsetSeconds: 600,
			},
		},
		{
			name: "start equal to end",
			input: {
				startText: "00:05",
				endText: "00:05",
				recordingDurationSeconds: 600,
			},
			expected: { status: "error", reason: "startNotBeforeEnd" },
		},
		{
			name: "start after end",
			input: {
				startText: "00:09",
				endText: "00:05",
				recordingDurationSeconds: 600,
			},
			expected: { status: "error", reason: "startNotBeforeEnd" },
		},
		{
			name: "end beyond recording length",
			input: {
				startText: "00:00",
				endText: "10:01",
				recordingDurationSeconds: 600,
			},
			expected: { status: "error", reason: "beyondRecordingLength" },
		},
		{
			name: "text that is not mm:ss",
			input: {
				startText: "1030",
				endText: "01:00",
				recordingDurationSeconds: 600,
			},
			expected: { status: "error", reason: "invalidTimeText" },
		},
		{
			name: "seconds out of range",
			input: {
				startText: "00:60",
				endText: "01:00",
				recordingDurationSeconds: 600,
			},
			expected: { status: "error", reason: "invalidTimeText" },
		},
		{
			name: "recording length unknown",
			input: {
				startText: "00:10",
				endText: "00:20",
				recordingDurationSeconds: null,
			},
			expected: { status: "error", reason: "recordingLengthUnknown" },
		},
	])("$name", ({ input, expected }) => {
		expect(parseVideoEditRange(input)).toEqual(expected);
	});
});
