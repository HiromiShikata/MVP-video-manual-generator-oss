import { describe, expect, it } from "vitest";
import type { RecordingId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualSource } from "../../usecase/manual/manualPorts";
import type { ManualFrame } from "../../usecase/manual/manualStepFrames";
import {
	buildOpenAiManualStepRequestBody,
	type OpenAiFetch,
	OpenAiManualStepWriter,
	OpenAiRequestError,
	openAiManualStepModel,
	parseManualStepDraft,
} from "./OpenAiManualStepWriter";

type ManualSourceWithScenes = ManualSource & {
	frames: ManualFrame[];
	transcripts: {
		recordingId: RecordingId;
		startOffsetSeconds: number;
		endOffsetSeconds: number;
		text: string;
	}[];
};

type RequestInputPart = {
	type: string;
	text?: string;
	image_url?: string;
};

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
			heading: "Save the file",
			instruction: "Click save",
			sceneRecordingId: "recording-1",
			sceneRecordingOffsetSeconds: 12,
		},
	],
};

const originManualStepDraftSchema = {
	type: "object",
	additionalProperties: false,
	required: ["prerequisites", "completionCriteria", "steps"],
	properties: {
		prerequisites: { type: "array", items: { type: "string" } },
		completionCriteria: { type: "string" },
		steps: {
			type: "array",
			items: {
				type: "object",
				additionalProperties: false,
				required: [
					"instruction",
					"sceneRecordingId",
					"sceneRecordingOffsetSeconds",
				],
				properties: {
					instruction: { type: "string" },
					sceneRecordingId: { type: "string" },
					sceneRecordingOffsetSeconds: { type: "number" },
				},
			},
		},
	},
} as const;

const originInstructions = [
	"You write an operation manual from a recorded screen-sharing session.",
	"Write one numbered step per single operation, in the order performed.",
	"Each step names the recording and the offset in seconds, within a work occurrence, where the operation is visible.",
	"sceneRecordingOffsetSeconds MUST lie between startOffsetSeconds and endOffsetSeconds of an occurrence with the same recordingId.",
	"rejectedSteps were out of range and must be corrected.",
	"prerequisites MUST be an empty array when the messages state none.",
	"Use only the recording ids given in the occurrences. Do not invent operations that the messages do not describe.",
	"When feedbackTexts is not empty, they are the reader's feedback on the previous version of this manual: reflect each of them in the new steps.",
	"The reader-facing text in instruction, prerequisites, and completionCriteria must contain only the work procedure; omit recording references, offsets, seconds, placeholders, and any detail not determinable from the messages.",
	"Return the prerequisites, the completion criteria and the steps as the JSON schema requires.",
].join("\n");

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

const createWriter = (fetch: OpenAiFetch, stepScenesEnabled?: boolean) =>
	new OpenAiManualStepWriter({
		apiKey: "test-key",
		model: openAiManualStepModel,
		fetch,
		...(stepScenesEnabled === undefined ? {} : { stepScenesEnabled }),
	} as ConstructorParameters<typeof OpenAiManualStepWriter>[0] & {
		stepScenesEnabled?: boolean;
	});

const requestPayload = (input: RequestInputItem[]): Record<string, unknown> => {
	const payloads = input
		.flatMap((item) => ("content" in item ? item.content : [item]))
		.filter(
			(part) => part.type === "input_text" && (part.text ?? "").startsWith("{"),
		)
		.map((part) => JSON.parse(part.text ?? "") as Record<string, unknown>)
		.filter((payload) => "messages" in payload);
	if (payloads.length !== 1) {
		throw new Error(`expected one payload part, found ${payloads.length}`);
	}
	return payloads[0] as Record<string, unknown>;
};

describe("OpenAiManualStepWriter request", () => {
	it("builds exactly the origin request when step scenes are disabled", async () => {
		const { fetch, calls } = createFetch({
			status: 200,
			body: JSON.stringify(wrapOutputText(JSON.stringify(validDraft))),
		});

		await createWriter(fetch, false).writeManualStepDraft(source);

		expect(JSON.parse(calls[0]?.init.body ?? "{}")).toEqual({
			model: openAiManualStepModel,
			store: false,
			instructions: originInstructions,
			input: JSON.stringify({
				messages: source.messages,
				occurrences: source.occurrences,
				feedbackTexts: [],
				rejectedSteps: [],
			}),
			text: {
				format: {
					type: "json_schema",
					name: "manual_step_draft",
					strict: true,
					schema: originManualStepDraftSchema,
				},
			},
		});
	});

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
				true,
			),
		) as { instructions: string; input: RequestInputItem[] };
		const input = requestPayload(body.input);

		expect(input.rejectedSteps).toEqual(rejectedSteps);
		expect(body.instructions).toContain(
			"sceneRecordingOffsetSeconds MUST lie between startOffsetSeconds and endOffsetSeconds",
		);
		expect(body.instructions).toContain(
			"rejectedSteps MUST be corrected: each was out of range, had no supplied frame, or shared its frame with another step.",
		);
		expect(body.instructions).toContain(
			"Two steps MUST NOT use the same frame.",
		);
		expect(body.instructions).toContain(
			"For each step, choose the frame in which that step's operation is being performed or has just been completed.",
		);
		expect(body.instructions).toContain(
			"prerequisites MUST be an empty array when the messages state none",
		);
	});

	it("sends an empty rejectedSteps array when none were provided", () => {
		const body = JSON.parse(
			buildOpenAiManualStepRequestBody(source, openAiManualStepModel, true),
		) as { input: RequestInputItem[] };
		expect(requestPayload(body.input).rejectedSteps).toEqual([]);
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

	it("uses the origin schema and instructions when step scenes are disabled", async () => {
		const { fetch, calls } = createFetch({
			status: 200,
			body: JSON.stringify(wrapOutputText(JSON.stringify(validDraft))),
		});

		await createWriter(fetch, false).writeManualStepDraft({
			...source,
			frames: sceneFrames,
			transcripts: sceneTranscripts,
		});

		const body = JSON.parse(calls[0]?.init.body ?? "{}");
		const stepSchema = body.text.format.schema.properties.steps.items;
		expect(stepSchema.required).not.toContain("heading");
		expect(stepSchema.properties).not.toHaveProperty("heading");
		expect(body.instructions).not.toContain(
			"MUST be exactly the recordingId and offsetSeconds of one supplied frame",
		);
	});
});

describe("OpenAiManualStepWriter response mapping", () => {
	it("maps the output_text item to a draft with the same prerequisites, completion criteria and steps", async () => {
		const { fetch } = createFetch({
			status: 200,
			body: JSON.stringify(wrapOutputText(JSON.stringify(validDraft))),
		});

		const draft = await createWriter(fetch, true).writeManualStepDraft(source);

		expect(draft).toEqual({
			prerequisites: ["Sign in"],
			completionCriteria: "Saved",
			steps: [
				{
					heading: "Save the file",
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

const sceneFrames: ManualFrame[] = [
	{
		recordingId: "recording-1" as RecordingId,
		offsetSeconds: 12,
		imageDataUrl: "data:image/png;base64,AAAA",
	},
	{
		recordingId: "recording-1" as RecordingId,
		offsetSeconds: 27,
		imageDataUrl: "data:image/jpeg;base64,BBBB",
	},
];

const sceneTranscripts: ManualSourceWithScenes["transcripts"] = [
	{
		recordingId: "recording-1" as RecordingId,
		startOffsetSeconds: 0,
		endOffsetSeconds: 30,
		text: "Open the menu and click save",
	},
];

const sceneSource = (frames: ManualFrame[]): ManualSourceWithScenes => ({
	...source,
	frames,
	transcripts: sceneTranscripts,
});

type RequestInputItem = RequestInputPart | { content: RequestInputPart[] };

const requestParts = (input: RequestInputItem[]): RequestInputPart[] =>
	input.flatMap((item) => ("content" in item ? item.content : [item]));

const parseRequestBody = (frames: ManualFrame[]) =>
	JSON.parse(
		(
			buildOpenAiManualStepRequestBody as unknown as (
				source: ManualSource,
				model: string,
				stepScenesEnabled?: boolean,
			) => string
		)(sceneSource(frames), openAiManualStepModel, true),
	) as {
		input: RequestInputItem[];
		text: {
			format: {
				schema: {
					properties: {
						steps: {
							items: {
								required: string[];
								properties: Record<string, { type: string }>;
							};
						};
					};
				};
			};
		};
	};

describe("OpenAiManualStepWriter scene request", () => {
	it.each(sceneFrames.map((item) => ({ item })))(
		"places the frame at offset $item.offsetSeconds right after its recording and offset text",
		({ item }) => {
			const parts = requestParts(parseRequestBody(sceneFrames).input);
			const imageIndex = parts.findIndex(
				(part) =>
					part.type === "input_image" && part.image_url === item.imageDataUrl,
			);

			expect(imageIndex).toBeGreaterThan(0);
			const labelPart = parts[imageIndex - 1];
			expect(labelPart?.type).toBe("input_text");
			expect(labelPart?.text).toContain(item.recordingId);
			expect(labelPart?.text).toContain(String(item.offsetSeconds));
		},
	);

	it("includes each transcript in a text part with its recording, offsets and text", () => {
		const parts = requestParts(parseRequestBody(sceneFrames).input);
		const [transcript] = sceneTranscripts;

		const matching = parts.filter(
			(part) =>
				part.type === "input_text" &&
				part.text !== undefined &&
				part.text.includes(transcript.recordingId) &&
				part.text.includes(String(transcript.startOffsetSeconds)) &&
				part.text.includes(String(transcript.endOffsetSeconds)) &&
				part.text.includes(transcript.text),
		);

		expect(matching).toHaveLength(1);
	});

	it.each([
		{ title: "two frames", offsets: [12, 27] },
		{ title: "one frame", offsets: [5] },
		{ title: "no frames", offsets: [] as number[] },
	])("lists the frame offsets of the input for $title", ({ offsets }) => {
		const frames: ManualFrame[] = offsets.map((offsetSeconds) => ({
			recordingId: "recording-1" as RecordingId,
			offsetSeconds,
			imageDataUrl: `data:image/png;base64,frame-${offsetSeconds}`,
		}));
		const parts = requestParts(parseRequestBody(frames).input);
		const images = parts.filter((part) => part.type === "input_image");

		expect(images).toHaveLength(offsets.length);
		for (const item of frames) {
			const imageIndex = parts.findIndex(
				(part) => part.image_url === item.imageDataUrl,
			);
			expect(parts[imageIndex - 1]?.text).toContain(String(item.offsetSeconds));
		}
	});

	it.each([
		{ property: "heading" },
		{ property: "instruction" },
		{ property: "sceneRecordingId" },
		{ property: "sceneRecordingOffsetSeconds" },
	])(
		"requires $property in each step item of the JSON schema",
		({ property }) => {
			const stepSchema =
				parseRequestBody(sceneFrames).text.format.schema.properties.steps.items;

			expect(stepSchema.required).toContain(property);
		},
	);

	it("declares heading as a string in each step item of the JSON schema", () => {
		const stepSchema =
			parseRequestBody(sceneFrames).text.format.schema.properties.steps.items;

		expect(stepSchema.properties.heading?.type).toBe("string");
	});
});

describe("parseManualStepDraft headings", () => {
	it("returns each step with its heading string", () => {
		const draft = parseManualStepDraft(JSON.stringify(validDraft), true);

		expect(draft.steps.map((step) => step.heading)).toEqual(["Save the file"]);
	});

	it.each([
		{
			title: "the heading is missing",
			step: {
				instruction: "Click save",
				sceneRecordingId: "recording-1",
				sceneRecordingOffsetSeconds: 12,
			},
		},
		{
			title: "the heading is null",
			step: {
				heading: null,
				instruction: "Click save",
				sceneRecordingId: "recording-1",
				sceneRecordingOffsetSeconds: 12,
			},
		},
		{
			title: "the heading is a number",
			step: {
				heading: 1,
				instruction: "Click save",
				sceneRecordingId: "recording-1",
				sceneRecordingOffsetSeconds: 12,
			},
		},
	])("throws the invalid-shape error when $title", ({ step }) => {
		expect(() =>
			parseManualStepDraft(
				JSON.stringify({ ...validDraft, steps: [step] }),
				true,
			),
		).toThrow("OpenAI manual step has an invalid shape");
	});
});

describe("parseManualStepDraft with step scenes disabled", () => {
	it("rejects null scene fields", () => {
		expect(() =>
			parseManualStepDraft(
				JSON.stringify({
					...validDraft,
					steps: [
						{
							instruction: "Click save",
							sceneRecordingId: null,
							sceneRecordingOffsetSeconds: null,
						},
					],
				}),
				false,
			),
		).toThrow("OpenAI manual step has an invalid shape");
	});
});
