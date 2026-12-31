import type { RecordingId } from "../../domain/shared/ids";
import type {
	ManualSource,
	ManualStepDraft,
	ManualStepWriter,
} from "../../usecase/manual/manualPorts";

export const openAiManualStepModel = "gpt-6.1-terra";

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

const instructions = [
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

export const buildOpenAiManualStepRequestBody = (
	source: ManualSource,
	model: string,
): string =>
	JSON.stringify({
		store: false,
		model,
		instructions,
		input: JSON.stringify({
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
				schema: manualStepDraftSchema,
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

export const parseManualStepDraft = (outputText: string): ManualStepDraft => {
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
			typeof step.instruction !== "string" ||
			typeof step.sceneRecordingId !== "string" ||
			typeof step.sceneRecordingOffsetSeconds !== "number"
		) {
			throw new Error("OpenAI manual step has an invalid shape");
		}
		return {
			instruction: step.instruction,
			sceneRecordingId: step.sceneRecordingId as RecordingId,
			sceneRecordingOffsetSeconds: step.sceneRecordingOffsetSeconds,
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
				body: buildOpenAiManualStepRequestBody(source, this.config.model),
			},
		);
		if (!response.ok) {
			throw new OpenAiRequestError(response.status);
		}
		const responseBody: unknown = JSON.parse(await response.text());
		return parseManualStepDraft(extractOpenAiOutputText(responseBody));
	}
}
