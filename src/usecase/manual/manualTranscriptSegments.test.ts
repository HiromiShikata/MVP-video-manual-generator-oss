import { describe, expect, it } from "vitest";
import type { RecordingId } from "../../domain/shared/ids";
import { selectManualTranscriptSegments } from "./manualTranscriptSegments";

const recordingId = "recording-1" as RecordingId;

describe("selectManualTranscriptSegments", () => {
	it.each([
		{
			label: "overlap in the middle of a recording",
			segments: [
				{
					segmentSequenceNumber: 1,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 5,
				},
				{
					segmentSequenceNumber: 2,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 10,
				},
				{
					segmentSequenceNumber: 3,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 5,
				},
			],
			occurrences: [
				{
					recordingId,
					startOffsetSeconds: 7,
					endOffsetSeconds: 12,
				},
			],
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
			segments: [
				{
					segmentSequenceNumber: 1,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 4,
				},
			],
			occurrences: [
				{
					recordingId,
					startOffsetSeconds: 0,
					endOffsetSeconds: 1,
				},
			],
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
				{
					segmentSequenceNumber: 4,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 3,
				},
				{
					segmentSequenceNumber: 5,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 7,
				},
			],
			occurrences: [
				{
					recordingId,
					startOffsetSeconds: 3,
					endOffsetSeconds: 4,
				},
			],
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
			segments: [
				{
					segmentSequenceNumber: 1,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 5,
				},
			],
			occurrences: [
				{
					recordingId,
					startOffsetSeconds: 5,
					endOffsetSeconds: 10,
				},
			],
			expected: [],
		},
		{
			label: "returns no segments for no occurrences",
			segments: [
				{
					segmentSequenceNumber: 1,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 5,
				},
			],
			occurrences: [],
			expected: [],
		},
		{
			label: "excludes a missing-duration segment and every later segment",
			segments: [
				{
					segmentSequenceNumber: 1,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 5,
				},
				{
					segmentSequenceNumber: 2,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
				},
				{
					segmentSequenceNumber: 3,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 5,
				},
			],
			occurrences: [
				{
					recordingId,
					startOffsetSeconds: 0,
					endOffsetSeconds: 20,
				},
			],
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
				{
					segmentSequenceNumber: 3,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 5,
				},
				{
					segmentSequenceNumber: 1,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 5,
				},
				{
					segmentSequenceNumber: 2,
					segmentByteSize: 100,
					receivedAt: "2026-12-29T00:00:00.000Z",
					durationSeconds: 5,
				},
			],
			occurrences: [
				{
					recordingId,
					startOffsetSeconds: 0,
					endOffsetSeconds: 20,
				},
			],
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
