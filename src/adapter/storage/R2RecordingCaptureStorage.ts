import type { RecordingId } from "../../domain/shared/ids";
import type { RecordingCaptureStorage } from "../../usecase/recordingCapture/recordingCaptureAppend";
import {
	recordingAudioObjectKey,
	recordingFrameObjectKey,
} from "./recordingCaptureObjectKey";

type R2BucketLike = {
	put(key: string, value: Uint8Array): Promise<unknown>;
};

export const createR2RecordingCaptureStorage = (
	bucket: unknown,
): RecordingCaptureStorage => {
	const typedBucket = bucket as R2BucketLike;
	return {
		putAudioSegment: async (
			recordingId: RecordingId,
			segmentSequenceNumber,
			bytes,
		) => {
			await typedBucket.put(
				recordingAudioObjectKey(recordingId, segmentSequenceNumber),
				bytes,
			);
		},
		putFrame: async (recordingId, offsetSeconds, bytes) => {
			await typedBucket.put(
				recordingFrameObjectKey(recordingId, offsetSeconds),
				bytes,
			);
		},
	};
};
