import { describe, expect, it } from "vitest";
import type { RecordingId } from "../../domain/shared/ids";
import { createR2RecordingFrameReader } from "./R2RecordingFrameReader";

describe("R2RecordingFrameReader", () => {
	it("lists padded frame offsets through every page and reads a frame", async () => {
		const calls: Array<{ prefix: string; cursor?: string }> = [];
		const bucket = {
			list: async (input: { prefix: string; cursor?: string }) => {
				calls.push(input);
				return input.cursor === undefined
					? {
							objects: [{ key: "recordings/recording-1/frames/000003.jpg" }],
							truncated: true,
							cursor: "next-page",
						}
					: {
							objects: [{ key: "recordings/recording-1/frames/000120.jpg" }],
							truncated: false,
						};
			},
			get: async (key: string) =>
				key.endsWith("000003.jpg")
					? { arrayBuffer: async () => Uint8Array.from([3]).buffer }
					: null,
		};
		const reader = createR2RecordingFrameReader(bucket);

		expect(
			await reader.listRecordingFrameOffsets({
				recordingId: "recording-1" as RecordingId,
			}),
		).toEqual([3, 120]);
		expect(calls).toEqual([
			{ prefix: "recordings/recording-1/frames/" },
			{ prefix: "recordings/recording-1/frames/", cursor: "next-page" },
		]);
		expect(
			await reader.readRecordingFrame({
				recordingId: "recording-1" as RecordingId,
				offsetSeconds: 3,
			}),
		).toEqual(Uint8Array.from([3]));
		expect(
			await reader.readRecordingFrame({
				recordingId: "recording-1" as RecordingId,
				offsetSeconds: 4,
			}),
		).toBeNull();
	});
});
