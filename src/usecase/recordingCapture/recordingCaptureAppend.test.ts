import { describe, expect, it } from "vitest";
import type { Recording } from "@/domain/recording/Recording";
import type { RecordingId, TenantId, UserId } from "@/domain/shared/ids";
import type { User } from "@/domain/user/User";
import {
	recordingAudioSegmentAppend,
	recordingFrameAppend,
} from "./recordingCaptureAppend";

const recordingId = "recording-1" as RecordingId;
const viewer: User = {
	userId: "recorder" as UserId,
	tenantId: "tenant" as TenantId,
	displayName: "Recorder",
	loginEmail: "recorder@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};
const openRecording: Recording = {
	recordingId,
	recorderUserId: viewer.userId,
	startedAt: "2026-12-23T00:00:00Z",
	recordingStatus: "recording",
	stoppedAt: null,
};

const dependencies = (recording: Recording | null = openRecording) => {
	const objects = new Map<string, Uint8Array>();
	return {
		objects,
		recordingRepository: {
			findRecordingById: async () => recording,
		},
		recordingCaptureStorage: {
			putAudioSegment: async (
				id: RecordingId,
				sequence: number,
				bytes: Uint8Array,
			) => objects.set(`audio/${id}/${sequence}`, bytes),
			putFrame: async (
				id: RecordingId,
				offsetSeconds: number,
				bytes: Uint8Array,
			) => objects.set(`frame/${id}/${offsetSeconds}`, bytes),
		},
	};
};

describe("recording capture append", () => {
	it.each([
		{ name: "unknown recording", recording: null, reason: "notFound" },
		{
			name: "another user's recording",
			recording: { ...openRecording, recorderUserId: "other" as UserId },
			reason: "notRecorder",
		},
		{
			name: "stopped recording",
			recording: { ...openRecording, recordingStatus: "saved" as const },
			reason: "recordingNotOpen",
		},
	])("rejects capture append for $name", async ({ recording, reason }) => {
		const deps = dependencies(recording);
		const result = await recordingAudioSegmentAppend(deps, viewer, {
			recordingId,
			segmentSequenceNumber: 1,
			bytes: new Uint8Array([1]),
		});
		expect(result).toEqual({ status: "error", reason });
		expect(deps.objects).toEqual(new Map());
	});

	it("stores audio and frames for the recorder and overwrites duplicate positions", async () => {
		const deps = dependencies();
		const firstAudio = new Uint8Array([1, 2]);
		const secondAudio = new Uint8Array([3]);
		const firstFrame = new Uint8Array([4]);
		const secondFrame = new Uint8Array([5, 6]);

		expect(
			await recordingAudioSegmentAppend(deps, viewer, {
				recordingId,
				segmentSequenceNumber: 1,
				bytes: firstAudio,
			}),
		).toEqual({ status: "ok" });
		expect(
			await recordingAudioSegmentAppend(deps, viewer, {
				recordingId,
				segmentSequenceNumber: 1,
				bytes: secondAudio,
			}),
		).toEqual({ status: "ok" });
		expect(
			await recordingFrameAppend(deps, viewer, {
				recordingId,
				offsetSeconds: 0,
				bytes: firstFrame,
			}),
		).toEqual({ status: "ok" });
		expect(
			await recordingFrameAppend(deps, viewer, {
				recordingId,
				offsetSeconds: 0,
				bytes: secondFrame,
			}),
		).toEqual({ status: "ok" });
		expect(deps.objects.get("audio/recording-1/1")).toBe(secondAudio);
		expect(deps.objects.get("frame/recording-1/0")).toBe(secondFrame);
	});
});
