import type { RecordingId } from "../../domain/shared/ids";
import type { RecordingSegmentStorage } from "../../domain/usecase/ports";
import { recordingSegmentObjectKey } from "./recordingSegmentObjectKey";

type R2BucketLike = {
	put(key: string, value: Uint8Array): Promise<unknown>;
	get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
};

export type R2RecordingSegmentStorage = RecordingSegmentStorage;

export const createR2RecordingSegmentStorage = (
	bucket: unknown,
): R2RecordingSegmentStorage => {
	const typedBucket = bucket as R2BucketLike;
	return {
		putSegmentBytes: async (recordingId, segmentSequenceNumber, bytes) => {
			await typedBucket.put(
				recordingSegmentObjectKey(recordingId, segmentSequenceNumber),
				bytes,
			);
		},
		getSegmentBytes: async (
			recordingId: RecordingId,
			segmentSequenceNumber,
		) => {
			const object = await typedBucket.get(
				recordingSegmentObjectKey(recordingId, segmentSequenceNumber),
			);
			return object === null
				? null
				: new Uint8Array(await object.arrayBuffer());
		},
	};
};
