import { afterEach, describe, expect, it, vi } from "vitest";
import * as recordingApiModule from "./recordingApiClient";
import { recordingApiClient } from "./recordingApiClient";

describe("recordingApiClient analysis uploads", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("rejects a refused stop with the status of its response", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(new Response(null, { status: 409 })),
		);
		await expect(
			recordingApiClient.stop("recording-1", 0),
		).rejects.toMatchObject({ status: 409 });
	});

	it("uploads audio bytes to the audio segment route", async () => {
		const response = { ok: true, json: vi.fn().mockResolvedValue({}) };
		const fetchMock = vi.fn().mockResolvedValue(response);
		vi.stubGlobal("fetch", fetchMock);
		const bytes = new Uint8Array([1, 2]);
		await recordingApiClient.uploadAudioSegment("recording", 4, bytes);
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/recordings/recording/audio/4",
			expect.objectContaining({
				method: "PUT",
				headers: { "content-type": "audio/webm" },
				body: bytes.buffer,
			}),
		);
	});

	it("uploads a segment duration with the segment bytes", async () => {
		const response = { ok: true, json: vi.fn().mockResolvedValue({}) };
		const fetchMock = vi.fn().mockResolvedValue(response);
		vi.stubGlobal("fetch", fetchMock);
		const bytes = new Uint8Array([1, 2]);

		await recordingApiClient.uploadSegment("recording", 1, bytes, 12);

		expect(fetchMock).toHaveBeenCalledWith(
			"/api/recordings/recording/segments/1?durationSeconds=12",
			expect.objectContaining({
				method: "PUT",
				headers: { "content-type": "application/octet-stream" },
				body: bytes.buffer,
			}),
		);
	});

	it("uploads JPEG frame bytes to the offset route", async () => {
		const response = { ok: true, json: vi.fn().mockResolvedValue({}) };
		const fetchMock = vi.fn().mockResolvedValue(response);
		vi.stubGlobal("fetch", fetchMock);
		const bytes = new Uint8Array([3, 4]);
		await recordingApiClient.uploadFrame("recording", 120, bytes);
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/recordings/recording/frames/120",
			expect.objectContaining({
				method: "PUT",
				headers: { "content-type": "image/jpeg" },
				body: bytes.buffer,
			}),
		);
	});

	it.each([
		{ method: "uploadSegment", path: "/api/recordings/recording/segments/1" },
		{
			method: "uploadAudioSegment",
			path: "/api/recordings/recording/audio/1",
		},
		{ method: "uploadFrame", path: "/api/recordings/recording/frames/1" },
	] as const)("maps a 4xx response from $method", async ({ method, path }) => {
		const response = { ok: false, status: 400 };
		const fetchMock = vi.fn().mockResolvedValue(response);
		vi.stubGlobal("fetch", fetchMock);

		const outcome = await recordingApiClient[method](
			"recording",
			1,
			new Uint8Array([1]),
		).catch((error: unknown) => error);
		const rejectedError = (
			recordingApiModule as typeof recordingApiModule & {
				RecordingUploadRejectedError: new (
					status: number,
				) => Error & { status: number };
			}
		).RecordingUploadRejectedError;

		expect(fetchMock).toHaveBeenCalledWith(path, expect.anything());
		expect(outcome).toBeInstanceOf(rejectedError);
		expect(outcome).toMatchObject({ status: 400 });
	});
});
