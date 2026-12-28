import type { RecordingId } from "@/domain/shared/ids";
import { describe, expect, it } from "vitest";
import { recordingSegmentObjectKey } from "./recordingSegmentObjectKey";

describe("recordingSegmentObjectKey", () => {
	it.each([
		{ sequence: 1, suffix: "000001" },
		{ sequence: 42, suffix: "000042" },
		{ sequence: 123456, suffix: "123456" },
	])("zero-pads sequence $sequence to six digits", ({ sequence, suffix }) => {
		const key = recordingSegmentObjectKey(
			"recording-7" as RecordingId,
			sequence,
		);
		expect(key).toBe(`recordings/recording-7/${suffix}.webm`);
	});
});
