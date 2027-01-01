import { firstOffsetPerBucket } from "../../domain/recording/frameSampling";
import { recordingEncoding } from "../../domain/recording/recordingEncoding";
import type { RecordingId } from "../../domain/shared/ids";
import type {
	RecordingFrame,
	RecordingFrameSource,
} from "../../usecase/workAnalysis/workAnalysisPorts";
import { recordingFrameObjectPrefix } from "./recordingCaptureObjectKey";

type R2ListResult = {
	objects: { key: string }[];
	truncated: boolean;
	cursor?: string;
};
type R2BucketLike = {
	list(input: { prefix: string; cursor?: string }): Promise<R2ListResult>;
	get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
};

const readRecordingFrames = async (
	bucket: R2BucketLike,
	recordingId: string,
): Promise<RecordingFrame[]> => {
	const prefix = recordingFrameObjectPrefix(recordingId as RecordingId);
	const keys: string[] = [];
	let cursor: string | undefined;
	while (true) {
		const page = await bucket.list(
			cursor === undefined ? { prefix } : { prefix, cursor },
		);
		keys.push(...page.objects.map((object) => object.key));
		if (!page.truncated) break;
		if (page.cursor === undefined)
			throw new Error(`Missing R2 list cursor for ${prefix}`);
		cursor = page.cursor;
	}
	const offsets = keys.map((key) => {
		const match = key.slice(prefix.length).match(/^(\d+)\.jpg$/);
		if (match === null) throw new Error(`Invalid recording frame key: ${key}`);
		const offsetSeconds = Number(match[1]);
		if (!Number.isSafeInteger(offsetSeconds) || offsetSeconds < 0)
			throw new Error(`Invalid recording frame key: ${key}`);
		return { key, offsetSeconds };
	});
	offsets.sort((left, right) => left.offsetSeconds - right.offsetSeconds);
	const keptOffsets = new Set(
		firstOffsetPerBucket(
			offsets.map((offset) => offset.offsetSeconds),
			recordingEncoding.analysisFrameBucketSeconds,
		),
	);
	return Promise.all(
		offsets
			.filter((offset) => keptOffsets.has(offset.offsetSeconds))
			.map(async ({ key, offsetSeconds }) => {
				const object = await bucket.get(key);
				if (object === null)
					throw new Error(`Missing recording frame object: ${key}`);
				return {
					recordingId,
					offsetSeconds,
					imageBytes: new Uint8Array(await object.arrayBuffer()),
					imageMimeType: "image/jpeg",
				};
			}),
	);
};

export const createR2RecordingFrameSource = (
	bucket: unknown,
): RecordingFrameSource => ({
	readRecordingFrames: (recordingId) =>
		readRecordingFrames(bucket as R2BucketLike, recordingId),
});
