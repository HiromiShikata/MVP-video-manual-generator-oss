import { describe, expect, it, vi } from "vitest";
import { createR2ManualVideoStorage } from "./R2ManualVideoStorage";

describe("R2ManualVideoStorage", () => {
	it("stores edited video bytes under the manual version key", async () => {
		const bucket = {
			put: vi.fn(async (_key: string, _value: Uint8Array) => undefined),
		};
		const storage = createR2ManualVideoStorage(bucket);
		const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);

		await storage.saveManualVideo({
			manualId: "manual-7",
			manualVersionNumber: 12,
			bytes,
			voiceIncluded: true,
		});

		expect(bucket.put).toHaveBeenCalledOnce();
		expect(bucket.put).toHaveBeenCalledWith(
			"manuals/manual-7/versions/12/edited.webm",
			bytes,
		);
		expect(bucket.put.mock.calls[0][0].startsWith("recordings/")).toBe(false);
	});
});

describe("R2ManualVideoStorage readManualVideo", () => {
	it("reads saved edited video bytes and returns null for a missing version", async () => {
		const objects = new Map<string, Uint8Array>();
		const bucket = {
			put: async (key: string, value: Uint8Array) => {
				objects.set(key, value);
			},
			get: async (key: string) => {
				const bytes = objects.get(key);
				return bytes === undefined
					? null
					: { arrayBuffer: async () => bytes.buffer as ArrayBuffer };
			},
		};
		const storage = createR2ManualVideoStorage(bucket);
		const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);

		await storage.saveManualVideo({
			manualId: "manual-7",
			manualVersionNumber: 12,
			bytes,
			voiceIncluded: true,
		});

		expect(
			await storage.readManualVideo({
				manualId: "manual-7",
				manualVersionNumber: 12,
				voiceAllowed: true,
			}),
		).toEqual(bytes);
		expect(
			await storage.readManualVideo({
				manualId: "manual-7",
				manualVersionNumber: 13,
				voiceAllowed: true,
			}),
		).toBeNull();
	});

	it("keeps voice and silent videos in separate objects and filters voice reads", async () => {
		const objects = new Map<string, Uint8Array>();
		const bucket = {
			put: async (key: string, value: Uint8Array) => {
				objects.set(key, value);
			},
			get: async (key: string) => {
				const bytes = objects.get(key);
				return bytes === undefined
					? null
					: { arrayBuffer: async () => bytes.buffer as ArrayBuffer };
			},
		};
		const storage = createR2ManualVideoStorage(bucket);
		await storage.saveManualVideo({
			manualId: "manual-voice",
			manualVersionNumber: 1,
			bytes: Uint8Array.from([1]),
			voiceIncluded: true,
		});
		await storage.saveManualVideo({
			manualId: "manual-voice",
			manualVersionNumber: 1,
			bytes: Uint8Array.from([2]),
			voiceIncluded: false,
		});
		expect(
			await storage.readManualVideo({
				manualId: "manual-voice",
				manualVersionNumber: 1,
				voiceAllowed: false,
			}),
		).toEqual(Uint8Array.from([2]));
		expect(
			objects.has("manuals/manual-voice/versions/1/edited-silent.webm"),
		).toBe(true);
	});
});
