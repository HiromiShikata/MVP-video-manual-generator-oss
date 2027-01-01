import type { RecordingId } from "../../domain/shared/ids";
import type {
	ManualSource,
	ManualStepDraft,
	ManualStepWriter,
} from "../../usecase/manual/manualPorts";

export const openAiManualStepModel = "gpt-6.1-terra";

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

const manualStepDraftSchema = {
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
					"heading",
					"instruction",
					"sceneRecordingId",
					"sceneRecordingOffsetSeconds",
				],
				properties: {
					heading: { type: "string" },
					instruction: { type: "string" },
					sceneRecordingId: { type: ["string", "null"] },
					sceneRecordingOffsetSeconds: { type: ["number", "null"] },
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

const instructions = [
	originInstructions.replace(
		"rejectedSteps were out of range and must be corrected.",
		"rejectedSteps MUST be corrected: each was out of range, had no supplied frame, or shared its frame with another step.",
	),
	"Each step with a sceneRecordingId and sceneRecordingOffsetSeconds MUST use exactly the recordingId and offsetSeconds of one supplied frame, and the image shown for the step is that frame.",
	"Two steps MUST NOT use the same frame.",
	"For each step, choose the frame in which that step's operation is being performed or has just been completed.",
	"heading is a short imperative phrase naming the operation.",
	"instruction holds the explanation of the operation and MUST NOT start with a number.",
	"The reader-facing text in heading, instruction, prerequisites, and completionCriteria must contain only the work procedure; omit recording references, offsets, seconds, placeholders, and any detail not determinable from the messages.",
].join("\n");

export type OpenAiFetch = (
	url: string,
	init: { method: "POST"; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export class OpenAiRequestError extends Error {
	constructor(readonly status: number) {
		super(`OpenAI responses request failed with status ${status}`);
		this.name = "OpenAiRequestError";
	}
}

type OpenAiInputPart =
	| { type: "input_text"; text: string }
	| { type: "input_image"; image_url: string };

const buildSceneInputParts = (source: ManualSource): OpenAiInputPart[] => [
	...(source.frames ?? []).flatMap((frame): OpenAiInputPart[] => [
		{
			type: "input_text",
			text: `Frame: recordingId ${frame.recordingId}, offsetSeconds ${frame.offsetSeconds}`,
		},
		{ type: "input_image", image_url: frame.imageDataUrl },
	]),
	...(source.transcripts ?? []).map(
		(transcript): OpenAiInputPart => ({
			type: "input_text",
			text: `Transcript: recordingId ${transcript.recordingId}, startOffsetSeconds ${transcript.startOffsetSeconds}, endOffsetSeconds ${transcript.endOffsetSeconds}, text: ${transcript.text}`,
		}),
	),
];

export const buildOpenAiManualStepRequestBody = (
	source: ManualSource,
	model: string,
	stepScenesEnabled = false,
): string =>
	JSON.stringify({
		store: false,
		model,
		instructions: stepScenesEnabled ? instructions : originInstructions,
		input: stepScenesEnabled
			? [
					{
						role: "user",
						content: [
							...buildSceneInputParts(source),
							{
								type: "input_text",
								text: JSON.stringify({
									messages: source.messages,
									occurrences: source.occurrences,
									feedbackTexts: source.feedbackTexts ?? [],
									rejectedSteps: source.rejectedSteps ?? [],
								}),
							},
						],
					},
				]
			: JSON.stringify({
					messages: source.messages,
					occurrences: source.occurrences,
					feedbackTexts: source.feedbackTexts ?? [],
					rejectedSteps: source.rejectedSteps ?? [],
				}),
		text: {
			format: {
				type: "json_schema",
				name: "manual_step_draft",
				strict: true,
				schema: stepScenesEnabled
					? manualStepDraftSchema
					: originManualStepDraftSchema,
			},
		},
	});

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

export const extractOpenAiOutputText = (responseBody: unknown): string => {
	if (!isRecord(responseBody) || !Array.isArray(responseBody.output)) {
		throw new Error("OpenAI response has no output array");
	}
	for (const item of responseBody.output) {
		if (!isRecord(item) || !Array.isArray(item.content)) continue;
		for (const content of item.content) {
			if (
				isRecord(content) &&
				content.type === "output_text" &&
				typeof content.text === "string"
			) {
				return content.text;
			}
		}
	}
	throw new Error("OpenAI response has no output_text content");
};

export const parseManualStepDraft = (
	outputText: string,
	stepScenesEnabled = false,
): ManualStepDraft => {
	const parsed: unknown = JSON.parse(outputText);
	if (
		!isRecord(parsed) ||
		!Array.isArray(parsed.prerequisites) ||
		!parsed.prerequisites.every((item) => typeof item === "string") ||
		typeof parsed.completionCriteria !== "string" ||
		!Array.isArray(parsed.steps)
	) {
		throw new Error("OpenAI manual step draft has an invalid shape");
	}
	const steps = parsed.steps.map((step) => {
		if (
			!isRecord(step) ||
			(stepScenesEnabled && typeof step.heading !== "string") ||
			typeof step.instruction !== "string" ||
			(stepScenesEnabled
				? step.sceneRecordingId !== null &&
					typeof step.sceneRecordingId !== "string"
				: typeof step.sceneRecordingId !== "string") ||
			(stepScenesEnabled
				? step.sceneRecordingOffsetSeconds !== null &&
					typeof step.sceneRecordingOffsetSeconds !== "number"
				: typeof step.sceneRecordingOffsetSeconds !== "number")
		) {
			throw new Error("OpenAI manual step has an invalid shape");
		}
		return {
			...(stepScenesEnabled ? { heading: step.heading as string } : {}),
			instruction: step.instruction,
			sceneRecordingId:
				step.sceneRecordingId === null
					? null
					: (step.sceneRecordingId as RecordingId),
			sceneRecordingOffsetSeconds: step.sceneRecordingOffsetSeconds as
				| number
				| null,
		};
	});
	return {
		prerequisites: parsed.prerequisites,
		completionCriteria: parsed.completionCriteria,
		steps,
	};
};

export class OpenAiManualStepWriter implements ManualStepWriter {
	constructor(
		private readonly config: {
			apiKey: string;
			model: string;
			fetch: OpenAiFetch;
			stepScenesEnabled?: boolean;
		},
	) {}

	async writeManualStepDraft(source: ManualSource): Promise<ManualStepDraft> {
		const response = await this.config.fetch(
			"https://api.openai.com/v1/responses",
			{
				method: "POST",
				headers: {
					authorization: `Bearer ${this.config.apiKey}`,
					"content-type": "application/json",
				},
				body: buildOpenAiManualStepRequestBody(
					source,
					this.config.model,
					this.config.stepScenesEnabled ?? false,
				),
			},
		);
		if (!response.ok) {
			throw new OpenAiRequestError(response.status);
		}
		const responseBody: unknown = JSON.parse(await response.text());
		return parseManualStepDraft(
			extractOpenAiOutputText(responseBody),
			this.config.stepScenesEnabled ?? false,
		);
	}
}
