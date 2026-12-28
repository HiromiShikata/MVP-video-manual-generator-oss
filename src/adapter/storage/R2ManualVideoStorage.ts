import { editedManualVideoObjectKey } from "../../domain/manual/manualVideoSource";
import type { ManualVideoStore } from "../../usecase/manual/manualPorts";

type R2BucketLike = {
	put(key: string, value: Uint8Array): Promise<unknown>;
	get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
};

export type R2ManualVideoStorage = ManualVideoStore & {
	readManualVideo(input: {
		manualId: string;
		manualVersionNumber: number;
		voiceAllowed: boolean;
	}): Promise<Uint8Array<ArrayBuffer> | null>;
};

export const createR2ManualVideoStorage = (
	bucket: unknown,
): R2ManualVideoStorage => {
	const typedBucket = bucket as R2BucketLike;
	return {
		saveManualVideo: async ({
			manualId,
			manualVersionNumber,
			bytes,
			voiceIncluded,
		}) => {
			await typedBucket.put(
				editedManualVideoObjectKey(
					manualId,
					manualVersionNumber,
					voiceIncluded,
				),
				bytes,
			);
		},
		readManualVideo: async ({
			manualId,
			manualVersionNumber,
			voiceAllowed,
		}) => {
			const keys = voiceAllowed
				? [
						editedManualVideoObjectKey(manualId, manualVersionNumber, true),
						editedManualVideoObjectKey(manualId, manualVersionNumber, false),
					]
				: [editedManualVideoObjectKey(manualId, manualVersionNumber, false)];
			for (const key of keys) {
				const object = await typedBucket.get(key);
				if (object !== null) return new Uint8Array(await object.arrayBuffer());
			}
			return null;
		},
	};
};
