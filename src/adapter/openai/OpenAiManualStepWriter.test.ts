import { describe, expect, it } from "vitest";
import type { RecordingId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualSource } from "../../usecase/manual/manualPorts";
import {
	buildOpenAiManualStepRequestBody,
	type OpenAiFetch,
	OpenAiManualStepWriter,
	OpenAiRequestError,
	openAiManualStepModel,
} from "./OpenAiManualStepWriter";

const source: ManualSource = {
	messages: [
		{
			speaker: "user",
			messageText: "Click save",
			spokenAt: "2026-12-23T09:00:00Z" as UtcIso8601,
		},
	],
	occurrences: [
		{
			recordingId: "recording-1" as RecordingId,
			startOffsetSeconds: 0,
			endOffsetSeconds: 30,
		},
	],
};

const validDraft = {
	prerequisites: ["Sign in"],
	completionCriteria: "Saved",
	steps: [
		{
			instruction: "Click save",
			sceneRecordingId: "recording-1",
			sceneRecordingOffsetSeconds: 12,
		},
	],
};

const wrapOutputText = (text: string) => ({
	output: [{ type: "message", content: [{ type: "output_text", text }] }],
});

const createFetch = (response: { status: number; body: string }) => {
	const calls: { url: string; init: Parameters<OpenAiFetch>[1] }[] = [];
	const fetch: OpenAiFetch = async (url, init) => {
		calls.push({ url, init });
		return {
			ok: response.status >= 200 && response.status < 300,
			status: response.status,
			text: async () => response.body,
		};
	};
	return { fetch, calls };
};

const createWriter = (fetch: OpenAiFetch) =>
	new OpenAiManualStepWriter({
		apiKey: "test-key",
		model: openAiManualStepModel,
		fetch,
	});

describe("OpenAiManualStepWriter request", () => {
	it("includes rejected steps and instructions for occurrence-bounded offsets and absent prerequisites", () => {
		const rejectedSteps = [
			{
				instruction: "Click save",
				sceneRecordingId: "recording-1" as RecordingId,
				sceneRecordingOffsetSeconds: 42,
			},
		];
		const body = JSON.parse(
			buildOpenAiManualStepRequestBody(
				{ ...source, rejectedSteps } as ManualSource & {
					rejectedSteps: typeof rejectedSteps;
				},
				openAiManualStepModel,
			),
		) as { instructions: string; input: string };
		const input = JSON.parse(body.input) as Record<string, unknown>;

		expect(input.rejectedSteps).toEqual(rejectedSteps);
		expect(body.instructions).toContain(
			"sceneRecordingOffsetSeconds MUST lie between startOffsetSeconds and endOffsetSeconds",
		);
		expect(body.instructions).toContain(
			"rejectedSteps were out of range and must be corrected",
		);
		expect(body.instructions).toContain(
			"prerequisites MUST be an empty array when the messages state none",
		);
	});

	it("sends an empty rejectedSteps array when none were provided", () => {
		const body = JSON.parse(
			buildOpenAiManualStepRequestBody(source, openAiManualStepModel),
		) as { input: string };
		expect(
			(JSON.parse(body.input) as Record<string, unknown>).rejectedSteps,
		).toEqual([]);
	});

	it("posts to the responses endpoint with bearer auth, JSON content type and the chosen model", async () => {
		const { fetch, calls } = createFetch({
			status: 200,
			body: JSON.stringify(wrapOutputText(JSON.stringify(validDraft))),
		});

		await createWriter(fetch).writeManualStepDraft(source);

		expect(calls).toHaveLength(1);
		const [call] = calls;
		expect(call.url).toBe("https://api.openai.com/v1/responses");
		expect(call.init.method).toBe("POST");
		expect(call.init.headers.authorization).toBe("Bearer test-key");
		expect(call.init.headers["content-type"]).toBe("application/json");
		const body = JSON.parse(call.init.body) as {
			model: string;
			store: boolean;
			text: {
				format: {
					type: string;
					strict: boolean;
					schema: { additionalProperties: boolean };
				};
			};
		};
		expect(body.model).toBe(openAiManualStepModel);
		expect(body.store).toBe(false);
		expect(body.text.format.type).toBe("json_schema");
		expect(body.text.format.strict).toBe(true);
		expect(body.text.format.schema.additionalProperties).toBe(false);
	});
});

describe("OpenAiManualStepWriter response mapping", () => {
	it("maps the output_text item to a draft with the same prerequisites, completion criteria and steps", async () => {
		const { fetch } = createFetch({
			status: 200,
			body: JSON.stringify(wrapOutputText(JSON.stringify(validDraft))),
		});

		const draft = await createWriter(fetch).writeManualStepDraft(source);

		expect(draft).toEqual({
			prerequisites: ["Sign in"],
			completionCriteria: "Saved",
			steps: [
				{
					instruction: "Click save",
					sceneRecordingId: "recording-1",
					sceneRecordingOffsetSeconds: 12,
				},
			],
		});
	});

	it.each([
		{ title: "400 Bad Request", status: 400 },
		{ title: "401 Unauthorized", status: 401 },
		{ title: "429 Too Many Requests", status: 429 },
		{ title: "500 Internal Server Error", status: 500 },
	])(
		"throws OpenAiRequestError carrying the status for $title",
		async ({ status }) => {
			const { fetch } = createFetch({ status, body: "{}" });

			const error: unknown = await createWriter(fetch)
				.writeManualStepDraft(source)
				.catch((caught: unknown) => caught);

			expect(error).toBeInstanceOf(OpenAiRequestError);
			expect((error as OpenAiRequestError).status).toBe(status);
		},
	);

	it.each([
		{
			title: "the response has no output array",
			body: {},
		},
		{
			title: "the output holds only a refusal item",
			body: {
				output: [
					{
						type: "message",
						content: [{ type: "refusal", refusal: "cannot comply" }],
					},
				],
			},
		},
		{
			title: "the draft text is not valid JSON",
			body: wrapOutputText("not json"),
		},
		{
			title: "a step lacks the scene recording offset",
			body: wrapOutputText(
				JSON.stringify({
					...validDraft,
					steps: [
						{ instruction: "Click save", sceneRecordingId: "recording-1" },
					],
				}),
			),
		},
		{
			title: "a prerequisite is not a string",
			body: wrapOutputText(
				JSON.stringify({ ...validDraft, prerequisites: [1] }),
			),
		},
	])("rejects a response where $title", async ({ body }) => {
		const { fetch } = createFetch({
			status: 200,
			body: JSON.stringify(body),
		});

		await expect(
			createWriter(fetch).writeManualStepDraft(source),
		).rejects.toThrow();
	});
});
