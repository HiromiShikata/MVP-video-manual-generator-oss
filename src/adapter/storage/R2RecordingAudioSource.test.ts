import { describe, expect, it } from "vitest";
import { createR2RecordingAudioSource } from "./R2RecordingAudioSource";

const bytes = (value: number) => Uint8Array.from([value]);

describe("R2RecordingAudioSource", () => {
	it("reads only the recording's audio objects in ascending order across pages", async () => {
		const pages = [
			{
				objects: [
					{ key: "recordings/r/audio/000002.webm" },
					{ key: "recordings/r/audio/000001.webm" },
				],
				truncated: true,
				cursor: "next",
			},
			{
				objects: [{ key: "recordings/r/audio/000003.webm" }],
				truncated: false,
			},
		];
		const objects = new Map([
			["recordings/r/audio/000001.webm", bytes(1)],
			["recordings/r/audio/000002.webm", bytes(2)],
			["recordings/r/audio/000003.webm", bytes(3)],
		]);
		const bucket = {
			list: async ({ cursor }: { prefix: string; cursor?: string }) => {
				expect(cursor === undefined ? pages[0] : pages[1]).toBeDefined();
				return cursor === undefined ? pages[0] : pages[1];
			},
			get: async (key: string) => {
				const value = objects.get(key);
				return value === undefined
					? null
					: { arrayBuffer: async () => value.buffer as ArrayBuffer };
			},
		};

		const result =
			await createR2RecordingAudioSource(bucket).readRecordingSegments("r");

		expect(result).toEqual([
			{
				recordingId: "r",
				segmentSequenceNumber: 1,
				audioBytes: bytes(1),
				audioMimeType: "audio/webm",
			},
			{
				recordingId: "r",
				segmentSequenceNumber: 2,
				audioBytes: bytes(2),
				audioMimeType: "audio/webm",
			},
			{
				recordingId: "r",
				segmentSequenceNumber: 3,
				audioBytes: bytes(3),
				audioMimeType: "audio/webm",
			},
		]);
	});

	it("fetches only the requested recording audio segment sequences", async () => {
		const objects = new Map([
			["recordings/r/audio/000001.webm", bytes(1)],
			["recordings/r/audio/000002.webm", bytes(2)],
			["recordings/r/audio/000003.webm", bytes(3)],
		]);
		const getCalls: string[] = [];
		const bucket = {
			list: async () => ({
				objects: [
					{ key: "recordings/r/audio/000001.webm" },
					{ key: "recordings/r/audio/000002.webm" },
					{ key: "recordings/r/audio/000003.webm" },
				],
				truncated: false,
			}),
			get: async (key: string) => {
				getCalls.push(key);
				const value = objects.get(key);
				return value === undefined
					? null
					: { arrayBuffer: async () => value.buffer as ArrayBuffer };
			},
		};

		const result = await createR2RecordingAudioSource(
			bucket,
		).readRecordingSegments("r", [1, 3]);

		expect(getCalls).toEqual([
			"recordings/r/audio/000001.webm",
			"recordings/r/audio/000003.webm",
		]);
		expect(result.map((segment) => segment.segmentSequenceNumber)).toEqual([
			1, 3,
		]);
	});

	it.each([
		{ key: "recordings/r/audio/not-a-sequence.webm", missing: false },
		{ key: "recordings/r/audio/000001.webm", missing: true },
	])(
		"throws with the key for an invalid or missing object",
		async ({ key, missing }) => {
			const bucket = {
				list: async () => ({ objects: [{ key }], truncated: false }),
				get: async () =>
					missing
						? null
						: { arrayBuffer: async () => bytes(1).buffer as ArrayBuffer },
			};
			await expect(
				createR2RecordingAudioSource(bucket).readRecordingSegments("r"),
			).rejects.toThrow(key);
		},
	);
});
