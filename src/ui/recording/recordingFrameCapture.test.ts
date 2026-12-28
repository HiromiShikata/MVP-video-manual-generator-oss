import { describe, expect, it } from "vitest";
import { recordingFrameSize } from "./recordingFrameCapture";

describe("recordingFrameSize", () => {
	it.each([
		{
			name: "scales a 1920x1080 display to 1280x720",
			videoWidth: 1920,
			videoHeight: 1080,
			expected: { width: 1280, height: 720 },
		},
		{
			name: "keeps a 1280x720 display at its size",
			videoWidth: 1280,
			videoHeight: 720,
			expected: { width: 1280, height: 720 },
		},
		{
			name: "scales a 3840x2160 display to 1280x720",
			videoWidth: 3840,
			videoHeight: 2160,
			expected: { width: 1280, height: 720 },
		},
		{
			name: "keeps a tall portrait display within the height bound",
			videoWidth: 1080,
			videoHeight: 2160,
			expected: { width: 1080, height: 2160 },
		},
		{
			name: "scales a tall display taller than the height bound to fit it",
			videoWidth: 1000,
			videoHeight: 4000,
			expected: { width: 640, height: 2560 },
		},
	])("$name", ({ videoWidth, videoHeight, expected }) => {
		expect(recordingFrameSize(videoWidth, videoHeight)).toEqual(expected);
	});
});
