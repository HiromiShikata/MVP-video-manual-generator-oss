import { canControlRecording } from "../../domain/recording/canControlRecording";
import type { RecordingId } from "../../domain/shared/ids";
import type { RecordingRepository } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";

export interface RecordingCaptureStorage {
	putAudioSegment(
		recordingId: RecordingId,
		segmentSequenceNumber: number,
		bytes: Uint8Array,
	): Promise<void>;
	putFrame(
		recordingId: RecordingId,
		offsetSeconds: number,
		bytes: Uint8Array,
	): Promise<void>;
}

export type RecordingCaptureAppendOutcome =
	| { status: "ok" }
	| {
			status: "error";
			reason: "notFound" | "notRecorder" | "recordingNotOpen";
	  };

type RecordingCaptureAppendDependencies = {
	recordingRepository: Pick<RecordingRepository, "findRecordingById">;
	recordingCaptureStorage: {
		putAudioSegment(
			recordingId: RecordingId,
			segmentSequenceNumber: number,
			bytes: Uint8Array,
		): Promise<unknown>;
		putFrame(
			recordingId: RecordingId,
			offsetSeconds: number,
			bytes: Uint8Array,
		): Promise<unknown>;
	};
};

const canAppendCapture = async (
	deps: RecordingCaptureAppendDependencies,
	viewer: User,
	recordingId: RecordingId,
): Promise<RecordingCaptureAppendOutcome> => {
	const recording =
		await deps.recordingRepository.findRecordingById(recordingId);
	if (recording === null) return { status: "error", reason: "notFound" };
	if (!canControlRecording({ viewer, recording }))
		return { status: "error", reason: "notRecorder" };
	if (recording.recordingStatus !== "recording")
		return { status: "error", reason: "recordingNotOpen" };
	return { status: "ok" };
};

export const recordingAudioSegmentAppend = async (
	deps: RecordingCaptureAppendDependencies,
	viewer: User,
	input: {
		recordingId: RecordingId;
		segmentSequenceNumber: number;
		bytes: Uint8Array;
	},
): Promise<RecordingCaptureAppendOutcome> => {
	const authorization = await canAppendCapture(deps, viewer, input.recordingId);
	if (authorization.status === "error") return authorization;
	await deps.recordingCaptureStorage.putAudioSegment(
		input.recordingId,
		input.segmentSequenceNumber,
		input.bytes,
	);
	return { status: "ok" };
};

export const recordingFrameAppend = async (
	deps: RecordingCaptureAppendDependencies,
	viewer: User,
	input: {
		recordingId: RecordingId;
		offsetSeconds: number;
		bytes: Uint8Array;
	},
): Promise<RecordingCaptureAppendOutcome> => {
	const authorization = await canAppendCapture(deps, viewer, input.recordingId);
	if (authorization.status === "error") return authorization;
	await deps.recordingCaptureStorage.putFrame(
		input.recordingId,
		input.offsetSeconds,
		input.bytes,
	);
	return { status: "ok" };
};
