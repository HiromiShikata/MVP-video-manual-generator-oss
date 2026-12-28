import { describe, expect, it } from "vitest";
import type { OpenAiFetch } from "./OpenAiManualStepWriter";
import { OpenAiRequestError } from "./OpenAiManualStepWriter";
import {
	OpenAiRecordingScreenReader,
	openAiRecordingScreenReadingModel,
	openAiScreenReadingFramesPerRequest,
} from "./OpenAiRecordingScreenReader";

const frame = (offsetSeconds: number) => ({
	recordingId: "rec-1",
	offsetSeconds,
	imageBytes: new Uint8Array([0, 255, 1]),
	imageMimeType: "image/png",
});

const responseFor = (body: unknown) => ({
	ok: true,
	status: 200,
	text: async () =>
		JSON.stringify({
			output: [
				{
					content: [{ type: "output_text", text: JSON.stringify(body) }],
				},
			],
		}),
});

describe("OpenAiRecordingScreenReader", () => {
	it("returns no readings without calling OpenAI for empty input", async () => {
		const calls: Parameters<OpenAiFetch>[] = [];
		const fetch: OpenAiFetch = async (url, init) => {
			calls.push([url, init]);
			return responseFor({ readings: [] });
		};
		const reader = new OpenAiRecordingScreenReader({
			apiKey: "test-key",
			fetch,
		});

		await expect(reader.readRecordingScreens([])).resolves.toEqual([]);
		expect(calls).toEqual([]);
	});

	it("sends at most ten ordered frames with the strict screen-reading schema", async () => {
		const calls: Parameters<OpenAiFetch>[] = [];
		const fetch: OpenAiFetch = async (url, init) => {
			calls.push([url, init]);
			const request = JSON.parse(init.body) as {
				input: Array<{
					role: string;
					content: Array<{ type: string; text?: string }>;
				}>;
			};
			expect(request.input).toEqual([
				{
					role: "user",
					content: expect.arrayContaining([
						{ type: "input_text", text: expect.any(String) },
						{ type: "input_image", image_url: expect.any(String) },
					]),
				},
			]);
			const offsets = request.input[0].content
				.filter((item) => item.type === "input_text")
				.map((item) => Number(item.text?.replace("offsetSeconds: ", "")));
			return responseFor({
				readings: offsets.reverse().map((offsetSeconds) => ({
					offsetSeconds,
					screenDescription: `screen ${offsetSeconds}`,
				})),
			});
		};
		const reader = new OpenAiRecordingScreenReader({
			apiKey: "test-key",
			fetch,
		});
		const frames = Array.from({ length: 11 }, (_, index) => frame(10 - index));

		const readings = await reader.readRecordingScreens(frames);

		expect(readings).toEqual(
			Array.from({ length: 11 }, (_, offsetSeconds) => ({
				offsetSeconds,
				screenDescription: `screen ${offsetSeconds}`,
			})),
		);
		expect(calls).toHaveLength(2);
		const [url, init] = calls[0];
		expect(url).toBe("https://api.openai.com/v1/responses");
		expect(init.method).toBe("POST");
		expect(init.headers).toEqual({
			authorization: "Bearer test-key",
			"content-type": "application/json",
		});
		const request = JSON.parse(init.body) as Record<string, unknown>;
		expect(request.store).toBe(false);
		expect(request.model).toBe(openAiRecordingScreenReadingModel);
		expect(request.instructions).toEqual(expect.any(String));
		expect((request.instructions as string).length).toBeGreaterThan(0);
		expect(request.text).toEqual({
			format: {
				type: "json_schema",
				name: "recording_screen_readings",
				strict: true,
				schema: {
					type: "object",
					additionalProperties: false,
					required: ["readings"],
					properties: {
						readings: {
							type: "array",
							items: {
								type: "object",
								additionalProperties: false,
								required: ["offsetSeconds", "screenDescription"],
								properties: {
									offsetSeconds: { type: "number" },
									screenDescription: { type: "string" },
								},
							},
						},
					},
				},
			},
		});
		const input = request.input as Array<{
			role: string;
			content: Array<Record<string, string>>;
		}>;
		expect(input).toHaveLength(1);
		expect(input[0].role).toBe("user");
		expect(input[0].content).toHaveLength(
			openAiScreenReadingFramesPerRequest * 2,
		);
		expect(input[0].content[0]).toEqual({
			type: "input_text",
			text: "offsetSeconds: 0",
		});
		expect(input[0].content[1]).toEqual({
			type: "input_image",
			image_url: "data:image/png;base64,AP8B",
		});
	});

	it("rejects a reading whose offset was not sent in its request", async () => {
		const reader = new OpenAiRecordingScreenReader({
			apiKey: "k",
			fetch: async () =>
				responseFor({
					readings: [{ offsetSeconds: 9, screenDescription: "x" }],
				}),
		});

		await expect(reader.readRecordingScreens([frame(3)])).rejects.toThrow(
			"offsetSeconds",
		);
	});

	it.each([
		{ caseName: "invalid JSON", outputText: "not-json" },
		{ caseName: "missing readings", outputText: JSON.stringify({}) },
		{
			caseName: "invalid reading fields",
			outputText: JSON.stringify({
				readings: [{ offsetSeconds: "3", screenDescription: "x" }],
			}),
		},
	])("rejects a response with $caseName", async ({ outputText }) => {
		const reader = new OpenAiRecordingScreenReader({
			apiKey: "k",
			fetch: async () => ({
				ok: true,
				status: 200,
				text: async () =>
					JSON.stringify({
						output: [{ content: [{ type: "output_text", text: outputText }] }],
					}),
			}),
		});

		await expect(reader.readRecordingScreens([frame(3)])).rejects.toThrow();
	});

	it("surfaces the HTTP status when the responses request fails", async () => {
		const reader = new OpenAiRecordingScreenReader({
			apiKey: "k",
			fetch: async () => ({
				ok: false,
				status: 429,
				text: async () => "denied",
			}),
		});

		const failure = await reader
			.readRecordingScreens([frame(3)])
			.catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(OpenAiRequestError);
		expect((failure as OpenAiRequestError).status).toBe(429);
	});
});
