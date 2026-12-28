import type { RecordingId } from "../../domain/shared/ids";

const recordingCapturePrefix = (recordingId: RecordingId): string =>
	`recordings/${recordingId}`;

export const recordingAudioObjectPrefix = (recordingId: RecordingId): string =>
	`${recordingCapturePrefix(recordingId)}/audio/`;

export const recordingFrameObjectPrefix = (recordingId: RecordingId): string =>
	`${recordingCapturePrefix(recordingId)}/frames/`;

export const recordingAudioObjectKey = (
	recordingId: RecordingId,
	segmentSequenceNumber: number,
): string =>
	`${recordingAudioObjectPrefix(recordingId)}${String(segmentSequenceNumber).padStart(6, "0")}.webm`;

export const recordingFrameObjectKey = (
	recordingId: RecordingId,
	offsetSeconds: number,
): string =>
	`${recordingFrameObjectPrefix(recordingId)}${String(offsetSeconds).padStart(6, "0")}.jpg`;
