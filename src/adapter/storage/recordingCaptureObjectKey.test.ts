import { describe, expect, it } from "vitest";
import type { RecordingId } from "@/domain/shared/ids";
import {
	recordingAudioObjectKey,
	recordingAudioObjectPrefix,
	recordingFrameObjectKey,
	recordingFrameObjectPrefix,
} from "./recordingCaptureObjectKey";

describe("recording capture object keys", () => {
	it.each([
		{ sequence: 1, suffix: "000001" },
		{ sequence: 42, suffix: "000042" },
		{ sequence: 123456, suffix: "123456" },
	])("formats audio sequence $sequence", ({ sequence, suffix }) => {
		expect(
			recordingAudioObjectKey("recording-7" as RecordingId, sequence),
		).toBe(`recordings/recording-7/audio/${suffix}.webm`);
	});

	it.each([
		{ offsetSeconds: 0, suffix: "000000" },
		{ offsetSeconds: 42, suffix: "000042" },
		{ offsetSeconds: 123456, suffix: "123456" },
	])("formats frame offset $offsetSeconds", ({ offsetSeconds, suffix }) => {
		expect(
			recordingFrameObjectKey("recording-7" as RecordingId, offsetSeconds),
		).toBe(`recordings/recording-7/frames/${suffix}.jpg`);
	});

	it("uses recording-scoped prefixes", () => {
		const id = "recording-7" as RecordingId;
		expect(recordingAudioObjectPrefix(id)).toBe(
			"recordings/recording-7/audio/",
		);
		expect(recordingFrameObjectPrefix(id)).toBe(
			"recordings/recording-7/frames/",
		);
	});
});
