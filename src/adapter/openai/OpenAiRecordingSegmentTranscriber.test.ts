import { describe, expect, it } from "vitest";
import {
	type FetchFunction,
	OpenAiRecordingSegmentTranscriber,
	OpenAiTranscriptionRequestError,
} from "./OpenAiRecordingSegmentTranscriber";

const segment = {
	recordingId: "rec-1",
	segmentSequenceNumber: 2,
	audioBytes: new Uint8Array([1, 2, 3]),
	audioMimeType: "audio/webm",
};

const respondingWith =
	(
		status: number,
		body: unknown,
		calls: Array<Parameters<FetchFunction>>,
	): FetchFunction =>
	async (url, init) => {
		calls.push([url, init]);
		return {
			ok: status >= 200 && status < 300,
			status,
			json: async () => body,
			text: async () => JSON.stringify(body),
		};
	};

describe("OpenAiRecordingSegmentTranscriber", () => {
	it("sends the segment audio with the model and the API key to the transcription endpoint", async () => {
		const calls: Array<Parameters<FetchFunction>> = [];
		const transcriber = new OpenAiRecordingSegmentTranscriber({
			apiKey: "test-key",
			model: "gpt-transcribe",
			fetchFunction: respondingWith(200, { text: "hello" }, calls),
		});

		await transcriber.transcribeRecordingSegment(segment);

		expect(calls).toHaveLength(1);
		const [url, init] = calls[0];
		expect(url).toBe("https://api.openai.com/v1/audio/transcriptions");
		expect(init.method).toBe("POST");
		expect(init.headers).toEqual({ Authorization: "Bearer test-key" });
		expect(init.body.get("model")).toBe("gpt-transcribe");
		expect(init.body.get("response_format")).toBe("json");
		const file = init.body.get("file") as File;
		expect(file.name).toBe("recording-rec-1-2.webm");
		expect(file.type).toBe("audio/webm");
		expect(file.size).toBe(segment.audioBytes.byteLength);
	});

	it.each([
		{
			caseName: "text field",
			body: { text: "会議の内容" },
			expected: "会議の内容",
		},
		{ caseName: "empty text", body: { text: "" }, expected: "" },
	])("returns the $caseName of the response", async ({ body, expected }) => {
		const transcriber = new OpenAiRecordingSegmentTranscriber({
			apiKey: "k",
			model: "m",
			fetchFunction: respondingWith(200, body, []),
		});

		await expect(transcriber.transcribeRecordingSegment(segment)).resolves.toBe(
			expected,
		);
	});

	it.each([
		{ caseName: "a response without text", body: { error: "x" } },
		{ caseName: "a non-object response", body: "plain" },
	])("rejects $caseName", async ({ body }) => {
		const transcriber = new OpenAiRecordingSegmentTranscriber({
			apiKey: "k",
			model: "m",
			fetchFunction: respondingWith(200, body, []),
		});

		await expect(
			transcriber.transcribeRecordingSegment(segment),
		).rejects.toThrow("OpenAI transcription response has no text field");
	});

	it.each([
		{ caseName: "authentication failure", httpStatus: 401 },
		{ caseName: "rate limit", httpStatus: 429 },
		{ caseName: "server failure", httpStatus: 500 },
	])("surfaces the HTTP status of an $caseName", async ({ httpStatus }) => {
		const transcriber = new OpenAiRecordingSegmentTranscriber({
			apiKey: "k",
			model: "m",
			fetchFunction: respondingWith(httpStatus, { error: "denied" }, []),
		});

		const failure = await transcriber
			.transcribeRecordingSegment(segment)
			.catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(OpenAiTranscriptionRequestError);
		expect((failure as OpenAiTranscriptionRequestError).httpStatus).toBe(
			httpStatus,
		);
	});
});
