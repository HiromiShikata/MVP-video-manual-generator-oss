import { describe, expect, it } from "vitest";
import type { OpenAiFetch } from "./OpenAiManualStepWriter";
import { OpenAiRequestError } from "./OpenAiManualStepWriter";
import {
	OpenAiWorkExtractor,
	openAiWorkExtractionModel,
} from "./OpenAiWorkExtractor";

const recordings = [
	{
		recordingId: "rec-1",
		durationSeconds: 120,
		transcriptText: "経費精算を開く",
		screenReadings: [{ offsetSeconds: 10, screenDescription: "経費精算画面" }],
	},
];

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

describe("OpenAiWorkExtractor", () => {
	it("returns no works without calling OpenAI for empty recordings", async () => {
		const calls: Parameters<OpenAiFetch>[] = [];
		const fetch: OpenAiFetch = async (url, init) => {
			calls.push([url, init]);
			return responseFor({ works: [] });
		};
		const extractor = new OpenAiWorkExtractor({
			apiKey: "test-key",
			fetch,
		});

		await expect(extractor.extractWorks({ recordings: [] })).resolves.toEqual(
			[],
		);
		expect(calls).toEqual([]);
	});

	it("sends recordings to the strict extracted-works schema and returns works", async () => {
		const calls: Parameters<OpenAiFetch>[] = [];
		const fetch: OpenAiFetch = async (url, init) => {
			calls.push([url, init]);
			return responseFor({
				works: [
					{
						workName: "経費精算",
						occurrences: [
							{
								recordingId: "rec-1",
								startOffsetSeconds: 0,
								endOffsetSeconds: 90,
							},
						],
					},
				],
			});
		};
		const extractor = new OpenAiWorkExtractor({
			apiKey: "test-key",
			fetch,
		});

		await expect(extractor.extractWorks({ recordings })).resolves.toEqual([
			{
				workName: "経費精算",
				occurrences: [
					{
						recordingId: "rec-1",
						startOffsetSeconds: 0,
						endOffsetSeconds: 90,
					},
				],
			},
		]);

		expect(calls).toHaveLength(1);
		const [url, init] = calls[0];
		expect(url).toBe("https://api.openai.com/v1/responses");
		expect(init.method).toBe("POST");
		expect(init.headers).toEqual({
			authorization: "Bearer test-key",
			"content-type": "application/json",
		});
		const request = JSON.parse(init.body) as Record<string, unknown>;
		expect(request.store).toBe(false);
		expect(request.model).toBe(openAiWorkExtractionModel);
		expect(request.instructions).toEqual(expect.any(String));
		expect((request.instructions as string).length).toBeGreaterThan(0);
		expect(request.input).toBe(JSON.stringify({ recordings }));
		expect(request.text).toEqual({
			format: {
				type: "json_schema",
				name: "extracted_works",
				strict: true,
				schema: {
					type: "object",
					additionalProperties: false,
					required: ["works"],
					properties: {
						works: {
							type: "array",
							items: {
								type: "object",
								additionalProperties: false,
								required: ["workName", "occurrences"],
								properties: {
									workName: { type: "string" },
									occurrences: {
										type: "array",
										items: {
											type: "object",
											additionalProperties: false,
											required: [
												"recordingId",
												"startOffsetSeconds",
												"endOffsetSeconds",
											],
											properties: {
												recordingId: { type: "string" },
												startOffsetSeconds: { type: "number" },
												endOffsetSeconds: { type: "number" },
											},
										},
									},
								},
							},
						},
					},
				},
			},
		});
	});

	it("leaves out works with no occurrences", async () => {
		const extractor = new OpenAiWorkExtractor({
			apiKey: "k",
			fetch: async () =>
				responseFor({
					works: [
						{ workName: "空の作業", occurrences: [] },
						{
							workName: "残る作業",
							occurrences: [
								{
									recordingId: "rec-1",
									startOffsetSeconds: 1,
									endOffsetSeconds: 2,
								},
							],
						},
					],
				}),
		});

		await expect(extractor.extractWorks({ recordings })).resolves.toEqual([
			{
				workName: "残る作業",
				occurrences: [
					{
						recordingId: "rec-1",
						startOffsetSeconds: 1,
						endOffsetSeconds: 2,
					},
				],
			},
		]);
	});

	it("rejects an occurrence naming a recording that was not sent", async () => {
		const extractor = new OpenAiWorkExtractor({
			apiKey: "k",
			fetch: async () =>
				responseFor({
					works: [
						{
							workName: "経費精算",
							occurrences: [
								{
									recordingId: "unknown",
									startOffsetSeconds: 0,
									endOffsetSeconds: 1,
								},
							],
						},
					],
				}),
		});

		await expect(extractor.extractWorks({ recordings })).rejects.toThrow(
			"recordingId",
		);
	});

	it.each([
		{ caseName: "invalid JSON", outputText: "not-json" },
		{ caseName: "missing works", outputText: JSON.stringify({}) },
		{
			caseName: "invalid work fields",
			outputText: JSON.stringify({ works: [{ workName: 1, occurrences: [] }] }),
		},
		{
			caseName: "invalid occurrence fields",
			outputText: JSON.stringify({
				works: [
					{
						workName: "経費精算",
						occurrences: [
							{
								recordingId: "rec-1",
								startOffsetSeconds: "0",
								endOffsetSeconds: 1,
							},
						],
					},
				],
			}),
		},
	])("rejects a response with $caseName", async ({ outputText }) => {
		const extractor = new OpenAiWorkExtractor({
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

		await expect(extractor.extractWorks({ recordings })).rejects.toThrow();
	});

	it("surfaces the HTTP status when the responses request fails", async () => {
		const extractor = new OpenAiWorkExtractor({
			apiKey: "k",
			fetch: async () => ({
				ok: false,
				status: 500,
				text: async () => "denied",
			}),
		});

		const failure = await extractor
			.extractWorks({ recordings })
			.catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(OpenAiRequestError);
		expect((failure as OpenAiRequestError).status).toBe(500);
	});
});
