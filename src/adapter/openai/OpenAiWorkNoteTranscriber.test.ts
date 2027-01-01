import { describe, expect, it, vi } from "vitest";
import { OpenAiTranscriptionRequestError } from "./OpenAiRecordingSegmentTranscriber";
import { OpenAiWorkNoteTranscriber } from "./OpenAiWorkNoteTranscriber";

const okResponse = (body: unknown) => ({
	ok: true,
	status: 200,
	json: async () => body,
	text: async () => JSON.stringify(body),
});

describe("OpenAiWorkNoteTranscriber", () => {
	it("posts the audio to the transcription endpoint and returns the text", async () => {
		const fetchFunction = vi.fn(async () => okResponse({ text: "hello" }));
		const transcriber = new OpenAiWorkNoteTranscriber({
			apiKey: "test-key",
			fetchFunction,
			apiBaseUrl: "https://example.test",
		});

		const text = await transcriber.transcribeWorkNoteAudio({
			audioBytes: new Uint8Array([1, 2, 3]),
			audioMimeType: "audio/webm;codecs=opus",
		});

		expect(text).toBe("hello");
		const [url, init] = fetchFunction.mock.calls[0] as unknown as [
			string,
			{ method: string; headers: Record<string, string>; body: FormData },
		];
		expect(url).toBe("https://example.test/v1/audio/transcriptions");
		expect(init.method).toBe("POST");
		expect(init.headers).toEqual({ Authorization: "Bearer test-key" });
		expect(init.body.get("model")).toBe("gpt-transcribe");
		expect(init.body.get("response_format")).toBe("json");
		const file = init.body.get("file") as File;
		expect(file.name).toBe("work-note.webm");
		expect(file.type).toBe("audio/webm");
	});

	it("rejects an audio type it does not support before calling the API", async () => {
		const fetchFunction = vi.fn();
		const transcriber = new OpenAiWorkNoteTranscriber({
			apiKey: "k",
			fetchFunction,
		});

		await expect(
			transcriber.transcribeWorkNoteAudio({
				audioBytes: new Uint8Array([1]),
				audioMimeType: "audio/flac",
			}),
		).rejects.toThrow("unsupported work note audio type");
		expect(fetchFunction).not.toHaveBeenCalled();
	});

	it("raises the HTTP status of a failed transcription", async () => {
		const transcriber = new OpenAiWorkNoteTranscriber({
			apiKey: "k",
			fetchFunction: async () => ({
				ok: false,
				status: 429,
				json: async () => ({}),
				text: async () => "rate limited",
			}),
		});

		const error = await transcriber
			.transcribeWorkNoteAudio({
				audioBytes: new Uint8Array([1]),
				audioMimeType: "audio/mp4",
			})
			.catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(OpenAiTranscriptionRequestError);
		expect((error as OpenAiTranscriptionRequestError).httpStatus).toBe(429);
	});

	it.each([
		{
			apiBaseUrl: undefined,
			expected: "https://api.openai.com/v1/audio/transcriptions",
		},
		{
			apiBaseUrl: "http://127.0.0.1:8797",
			expected: "http://127.0.0.1:8797/v1/audio/transcriptions",
		},
	])("sends to $expected", async ({ apiBaseUrl, expected }) => {
		const fetchFunction = vi.fn(async () => okResponse({ text: "hello" }));
		const transcriber = new OpenAiWorkNoteTranscriber({
			apiKey: "k",
			fetchFunction,
			apiBaseUrl,
		});

		await transcriber.transcribeWorkNoteAudio({
			audioBytes: new Uint8Array([1]),
			audioMimeType: "audio/webm",
		});

		expect(fetchFunction).toHaveBeenCalledWith(expected, expect.anything());
	});
});
