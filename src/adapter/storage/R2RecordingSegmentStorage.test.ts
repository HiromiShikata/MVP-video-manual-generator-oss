import { describe, expect, it } from "vitest";
import type { RecordingId } from "@/domain/shared/ids";
import { createR2RecordingSegmentStorage } from "./R2RecordingSegmentStorage";
import { recordingSegmentObjectKey } from "./recordingSegmentObjectKey";

const bucket = () => {
	const objects = new Map<string, Uint8Array>();
	return {
		objects,
		put: async (key: string, value: Uint8Array) => {
			objects.set(key, value);
		},
		get: async (key: string) =>
			objects.has(key)
				? {
						arrayBuffer: async () => {
							const object = objects.get(key);
							if (object === undefined) throw new Error("expected an object");
							return object.buffer;
						},
					}
				: null,
	};
};

describe("R2RecordingSegmentStorage", () => {
	it("writes and reads through the canonical object key", async () => {
		const fakeBucket = bucket();
		const storage = createR2RecordingSegmentStorage(fakeBucket);
		const recordingId = "recording-7" as RecordingId;
		const sequence = 12;
		const bytes = new Uint8Array([5, 6]);
		await storage.putSegmentBytes(recordingId, sequence, bytes);
		const expectedKey = recordingSegmentObjectKey(recordingId, sequence);
		expect(fakeBucket.objects.has(expectedKey)).toBe(true);
		expect(await storage.getSegmentBytes(recordingId, sequence)).toEqual(bytes);
	});
});
