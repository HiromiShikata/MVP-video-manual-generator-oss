import type { RecordingId } from "../../domain/shared/ids";
import {
	recordingFrameObjectKey,
	recordingFrameObjectPrefix,
} from "./recordingCaptureObjectKey";

type R2BucketLike = {
	list(input: { prefix: string; cursor?: string }): Promise<{
		objects: { key: string }[];
		truncated: boolean;
		cursor?: string;
	}>;
	get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
};

export type RecordingFrameReader = {
	listRecordingFrameOffsets(input: { recordingId: RecordingId }): Promise<
		number[]
	>;
	readRecordingFrame(input: {
		recordingId: RecordingId;
		offsetSeconds: number;
	}): Promise<Uint8Array<ArrayBuffer> | null>;
};

export const createR2RecordingFrameReader = (
	bucket: unknown,
): RecordingFrameReader => {
	const typedBucket = bucket as R2BucketLike;
	const listKeys = async (recordingId: RecordingId): Promise<string[]> => {
		const keys: string[] = [];
		let cursor: string | undefined;
		while (true) {
			const page = await typedBucket.list(
				cursor === undefined
					? { prefix: recordingFrameObjectPrefix(recordingId) }
					: {
							prefix: recordingFrameObjectPrefix(recordingId),
							cursor,
						},
			);
			keys.push(...page.objects.map((object) => object.key));
			if (!page.truncated) return keys;
			if (page.cursor === undefined) throw new Error("Missing R2 list cursor");
			cursor = page.cursor;
		}
	};
	return {
		listRecordingFrameOffsets: async ({ recordingId }) =>
			(await listKeys(recordingId))
				.map((key) =>
					Number(key.slice(recordingFrameObjectPrefix(recordingId).length, -4)),
				)
				.sort((a, b) => a - b),
		readRecordingFrame: async ({ recordingId, offsetSeconds }) => {
			const object = await typedBucket.get(
				recordingFrameObjectKey(recordingId, offsetSeconds),
			);
			return object === null
				? null
				: new Uint8Array(await object.arrayBuffer());
		},
	};
};
