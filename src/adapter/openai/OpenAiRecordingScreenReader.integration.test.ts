import { describe, expect, it } from "vitest";
import {
	OpenAiRecordingScreenReader,
	openAiRecordingScreenReadingModel,
} from "./OpenAiRecordingScreenReader";

const apiKey = process.env.OPENAI_API_KEY;
const syntheticImageBytes = Uint8Array.from(
	Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
		"base64",
	),
);

describe.skipIf(
	process.env.RUN_OPENAI_INTEGRATION !== "1" ||
		apiKey === undefined ||
		apiKey === "",
)("OpenAiRecordingScreenReader against the OpenAI Responses API", () => {
	it("reads a synthetic screen frame", async () => {
		const reader = new OpenAiRecordingScreenReader({
			apiKey: apiKey ?? "",
			fetch: (url, init) => fetch(url, init),
		});

		const readings = await reader.readRecordingScreens([
			{
				recordingId: "recording-openai-screen-integration",
				offsetSeconds: 0,
				imageBytes: syntheticImageBytes,
				imageMimeType: "image/png",
			},
		]);

		expect(readings.length).toBeGreaterThan(0);
		expect(readings[0].offsetSeconds).toBe(0);
		expect(readings[0].screenDescription.length).toBeGreaterThan(0);
		expect(openAiRecordingScreenReadingModel).toBe("gpt-6.1-terra");
	}, 60000);
});
