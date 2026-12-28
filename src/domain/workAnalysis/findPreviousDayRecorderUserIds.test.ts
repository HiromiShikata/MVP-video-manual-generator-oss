import { describe, expect, it } from "vitest";
import type { Recording } from "../recording/Recording";
import type { RecordingId, UserId } from "../shared/ids";
import { findPreviousDayRecorderUserIds } from "./findPreviousDayRecorderUserIds";

const recording = (
	recordingId: string,
	recorderUserId: string,
	startedAt: string,
	stoppedAt: string | null,
	recordingStatus: Recording["recordingStatus"] = "saved",
): Recording => ({
	recordingId: recordingId as RecordingId,
	recorderUserId: recorderUserId as UserId,
	startedAt,
	stoppedAt,
	recordingStatus,
});

describe("findPreviousDayRecorderUserIds", () => {
	it.each([
		{
			name: "returns every recorder of the target JST day, sorted and unique",
			recordings: [
				recording(
					"r1",
					"user-b",
					"2026-12-23T02:30:00Z",
					"2026-12-23T02:31:00Z",
				),
				recording(
					"r2",
					"user-a",
					"2026-12-23T14:59:59Z",
					"2026-12-23T15:01:59Z",
				),
				recording(
					"r3",
					"user-b",
					"2026-12-23T03:10:00Z",
					"2026-12-23T03:11:00Z",
				),
			],
			expected: { status: "found", recorderUserIds: ["user-a", "user-b"] },
		},
		{
			name: "excludes recordings that started on another JST day",
			recordings: [
				recording(
					"r1",
					"user-a",
					"2026-12-23T15:00:00Z",
					"2026-12-23T15:00:30Z",
				),
				recording(
					"r2",
					"user-b",
					"2026-12-22T23:00:00Z",
					"2026-12-22T23:10:00Z",
				),
			],
			expected: { status: "found", recorderUserIds: ["user-b"] },
		},
		{
			name: "excludes recordings that are not saved",
			recordings: [
				recording("r1", "user-a", "2026-12-23T15:30:00Z", null, "recording"),
				recording(
					"r2",
					"user-b",
					"2026-12-23T15:30:00Z",
					"2026-12-23T15:31:00Z",
					"failed",
				),
			],
			expected: { status: "notFound" },
		},
		{
			name: "reports not found when no recording exists",
			recordings: [],
			expected: { status: "notFound" },
		},
		{
			name: "rejects an invalid recording start time",
			recordings: [
				recording("r1", "user-a", "not-a-time", "2026-12-23T15:31:00Z"),
			],
			expected: { status: "error", reason: "invalidRecordingTime" },
		},
	])("$name", ({ recordings, expected }) => {
		expect(
			findPreviousDayRecorderUserIds({
				recordings,
				targetJstCalendarDate: "2026-12-23",
			}),
		).toEqual(expected);
	});
});
