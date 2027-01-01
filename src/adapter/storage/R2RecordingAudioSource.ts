import type { RecordingId } from "../../domain/shared/ids";
import type {
	RecordingAudioSource,
	RecordingSegmentAudio,
} from "../../usecase/workAnalysis/workAnalysisPorts";
import { recordingAudioObjectPrefix } from "./recordingCaptureObjectKey";

type R2ListedObject = { key: string };
type R2ListResult = {
	objects: R2ListedObject[];
	truncated: boolean;
	cursor?: string;
};
type R2BucketLike = {
	list(input: { prefix: string; cursor?: string }): Promise<R2ListResult>;
	get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
};

const readRecordingAudio = async (
	bucket: R2BucketLike,
	recordingId: string,
	segmentSequenceNumbers?: number[],
): Promise<RecordingSegmentAudio[]> => {
	const prefix = recordingAudioObjectPrefix(recordingId as RecordingId);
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
	const sequences = keys.map((key) => {
		const match = key.slice(prefix.length).match(/^(\d+)\.webm$/);
		if (match === null) throw new Error(`Invalid recording audio key: ${key}`);
		const sequence = Number(match[1]);
		if (!Number.isSafeInteger(sequence) || sequence < 1)
			throw new Error(`Invalid recording audio key: ${key}`);
		return { key, sequence };
	});
	sequences.sort((left, right) => left.sequence - right.sequence);
	return Promise.all(
		sequences
			.filter(
				({ sequence }) =>
					segmentSequenceNumbers === undefined ||
					segmentSequenceNumbers.includes(sequence),
			)
			.map(async ({ key, sequence }) => {
				const object = await bucket.get(key);
				if (object === null)
					throw new Error(`Missing recording audio object: ${key}`);
				return {
					recordingId,
					segmentSequenceNumber: sequence,
					audioBytes: new Uint8Array(await object.arrayBuffer()),
					audioMimeType: "audio/webm",
				};
			}),
	);
};

export const createR2RecordingAudioSource = (
	bucket: unknown,
): RecordingAudioSource => ({
	readRecordingSegments: (recordingId, segmentSequenceNumbers) =>
		readRecordingAudio(
			bucket as R2BucketLike,
			recordingId,
			segmentSequenceNumbers,
		),
});
