import type { RecordingId } from "../../domain/shared/ids";

export const recordingSegmentObjectKey = (
	recordingId: RecordingId,
	segmentSequenceNumber: number,
): string =>
	`recordings/${recordingId}/${String(segmentSequenceNumber).padStart(6, "0")}.webm`;
