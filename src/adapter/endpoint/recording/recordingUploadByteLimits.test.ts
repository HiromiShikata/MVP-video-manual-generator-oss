import { describe, expect, it } from "vitest";
import { defaultRecordingUploadByteLimits } from "./recordingUploadByteLimits";

describe("defaultRecordingUploadByteLimits", () => {
	it("pins the byte limits derived from the client's recorder settings and segment window", () => {
		expect(defaultRecordingUploadByteLimits).toEqual({
			videoSegment: 95_760_000,
			audioSegment: 1_080_000,
			frame: 9_830_400,
		});
	});

	it.each([
		{
			name: "a video segment of 360 seconds at the pinned 2 Mbps video and 128 kbps audio",
			limit: defaultRecordingUploadByteLimits.videoSegment,
			clientMaximum: ((2_000_000 + 128_000) * 360) / 8,
		},
		{
			name: "an audio segment of 360 seconds at the pinned 24 kbps analysis audio",
			limit: defaultRecordingUploadByteLimits.audioSegment,
			clientMaximum: (24_000 * 360) / 8,
		},
		{
			name: "a frame of 1280 pixels wide and 2560 pixels high at 3 bytes per pixel",
			limit: defaultRecordingUploadByteLimits.frame,
			clientMaximum: 1280 * 2560 * 3,
		},
	])("admits $name", ({ limit, clientMaximum }) => {
		expect(limit).toBeGreaterThanOrEqual(clientMaximum);
	});
});
