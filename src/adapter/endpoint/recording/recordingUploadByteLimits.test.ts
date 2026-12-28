import { describe, expect, it } from "vitest";
import { defaultRecordingUploadByteLimits } from "./recordingUploadByteLimits";

describe("defaultRecordingUploadByteLimits", () => {
	it("pins the byte limits derived from the client's segment length, audio bitrate and frame size", () => {
		expect(defaultRecordingUploadByteLimits).toEqual({
			videoSegment: 112_500_000,
			audioSegment: 2_160_000,
			frame: 9_830_400,
		});
	});

	it.each([
		{
			name: "a video segment of 360 seconds at 4 Mbps video and audio",
			limit: defaultRecordingUploadByteLimits.videoSegment,
			clientMaximum: (2_500_000 * 360) / 8,
		},
		{
			name: "an audio segment of 360 seconds at the client's 24 kbps",
			limit: defaultRecordingUploadByteLimits.audioSegment,
			clientMaximum: (24_000 * 360) / 8,
		},
		{
			name: "a frame of 1280 by 2560 pixels at 3 bytes per pixel",
			limit: defaultRecordingUploadByteLimits.frame,
			clientMaximum: 1280 * 2560 * 3,
		},
	])("admits $name", ({ limit, clientMaximum }) => {
		expect(limit).toBeGreaterThanOrEqual(clientMaximum);
	});
});
