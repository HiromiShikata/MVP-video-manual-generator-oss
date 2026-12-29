import { describe, expect, it } from "vitest";
import type { RecordingId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { Recording } from "./Recording";
import { startRecording, stopRecording } from "./Recording";

const recordingId = "recording-1" as RecordingId;
const recorderUserId = "user-1" as UserId;
const startedAt = "2026-12-23T00:00:00Z" as UtcIso8601;
const stoppedAt = "2026-12-23T01:00:00Z" as UtcIso8601;

describe("recording lifecycle", () => {
	it("starts a recording", () => {
		expect(startRecording({ recordingId, recorderUserId, startedAt })).toEqual({
			recordingId,
			recorderUserId,
			startedAt,
			recordingStatus: "recording",
			stoppedAt: null,
		});
	});

	it.each([
		{
			name: "at the start time",
			stoppedAt: startedAt,
			expected: { status: "ok" },
		},
		{ name: "after the start time", stoppedAt, expected: { status: "ok" } },
	])(
		"saves a recording when stopped $name",
		({ stoppedAt: caseStoppedAt, expected }) => {
			const recording = startRecording({
				recordingId,
				recorderUserId,
				startedAt,
			});
			expect(stopRecording(recording, caseStoppedAt)).toEqual({
				...expected,
				recording: {
					...recording,
					recordingStatus: "saved",
					stoppedAt: caseStoppedAt,
				},
			});
		},
	);

	it("rejects stopping before the start time", () => {
		const recording = startRecording({
			recordingId,
			recorderUserId,
			startedAt,
		});
		expect(
			stopRecording(recording, "2026-12-22T23:59:59Z" as UtcIso8601),
		).toEqual({ status: "error", reason: "stoppedBeforeStarted" });
	});

	it("rejects stopping an already saved recording", () => {
		const recording = {
			...startRecording({ recordingId, recorderUserId, startedAt }),
			recordingStatus: "saved",
			stoppedAt,
		} as Recording;
		expect(stopRecording(recording, stoppedAt)).toEqual({
			status: "error",
			reason: "notRecording",
		});
	});
});
