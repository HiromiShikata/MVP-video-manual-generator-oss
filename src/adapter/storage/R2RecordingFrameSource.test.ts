import { describe, expect, it } from "vitest";
import { createR2RecordingFrameSource } from "./R2RecordingFrameSource";

describe("R2RecordingFrameSource", () => {
	it("reads frames in ascending offset order and keeps recording isolation", async () => {
		const objects = new Map([
			["recordings/r/frames/000010.jpg", Uint8Array.from([10])],
			["recordings/r/frames/000002.jpg", Uint8Array.from([2])],
			["recordings/other/frames/000001.jpg", Uint8Array.from([99])],
		]);
		const bucket = {
			list: async ({ prefix }: { prefix: string }) => ({
				objects: [...objects.keys()]
					.filter((key) => key.startsWith(prefix))
					.map((key) => ({ key })),
				truncated: false,
			}),
			get: async (key: string) => {
				const value = objects.get(key);
				return value === undefined
					? null
					: { arrayBuffer: async () => value.buffer as ArrayBuffer };
			},
		};

		await expect(
			createR2RecordingFrameSource(bucket).readRecordingFrames("r"),
		).resolves.toEqual([
			{
				recordingId: "r",
				offsetSeconds: 2,
				imageBytes: Uint8Array.from([2]),
				imageMimeType: "image/jpeg",
			},
			{
				recordingId: "r",
				offsetSeconds: 10,
				imageBytes: Uint8Array.from([10]),
				imageMimeType: "image/jpeg",
			},
		]);
	});

	it("reads only the first frame of each 60-second bucket for analysis", async () => {
		const offsets = [0, 5, 10, 55, 60, 65, 120];
		const bucket = {
			list: async ({ prefix }: { prefix: string }) => ({
				objects: offsets.map((offset) => ({
					key: `${prefix}${String(offset).padStart(6, "0")}.jpg`,
				})),
				truncated: false,
			}),
			get: async () => ({
				arrayBuffer: async () => Uint8Array.from([1]).buffer as ArrayBuffer,
			}),
		};

		const result =
			await createR2RecordingFrameSource(bucket).readRecordingFrames("r");

		expect(result.map((frame) => frame.offsetSeconds)).toEqual([0, 60, 120]);
	});

	it("follows pagination beyond the first thousand frames", async () => {
		const calls: Array<{ prefix: string; cursor?: string }> = [];
		const firstPage = Array.from({ length: 1000 }, (_, index) => ({
			key: `recordings/r/frames/${String((index + 1) * 60).padStart(6, "0")}.jpg`,
		}));
		const bucket = {
			list: async (input: { prefix: string; cursor?: string }) => {
				calls.push(input);
				return input.cursor === undefined
					? { objects: firstPage, truncated: true, cursor: "next" }
					: {
							objects: [{ key: "recordings/r/frames/001001.jpg" }],
							truncated: false,
						};
			},
			get: async () => ({
				arrayBuffer: async () => Uint8Array.from([1]).buffer as ArrayBuffer,
			}),
		};

		const result =
			await createR2RecordingFrameSource(bucket).readRecordingFrames("r");

		expect(result).toHaveLength(1001);
		expect(calls).toEqual([
			{ prefix: "recordings/r/frames/" },
			{ prefix: "recordings/r/frames/", cursor: "next" },
		]);
	});
});
