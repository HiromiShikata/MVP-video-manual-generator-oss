import type { RecordingId } from "@/domain/shared/ids";
import { describe, expect, it } from "vitest";
import { createR2RecordingCaptureStorage } from "./R2RecordingCaptureStorage";
import {
	recordingAudioObjectKey,
	recordingFrameObjectKey,
} from "./recordingCaptureObjectKey";

describe("R2RecordingCaptureStorage", () => {
	it("writes audio and frame bytes under their canonical keys", async () => {
		const objects = new Map<string, Uint8Array>();
		const bucket = {
			put: async (key: string, value: Uint8Array) => objects.set(key, value),
		};
		const storage = createR2RecordingCaptureStorage(bucket);
		const recordingId = "recording-7" as RecordingId;
		const audio = new Uint8Array([1, 2]);
		const frame = new Uint8Array([3, 4]);

		await storage.putAudioSegment(recordingId, 12, audio);
		await storage.putFrame(recordingId, 42, frame);

		expect(objects.get(recordingAudioObjectKey(recordingId, 12))).toBe(audio);
		expect(objects.get(recordingFrameObjectKey(recordingId, 42))).toBe(frame);
	});
});
