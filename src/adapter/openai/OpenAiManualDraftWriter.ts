import type { WorkNoteId } from "../../domain/shared/ids";
import type {
	ManualDraftWriter,
	ManualDraftWriterInput,
	ManualDraftWriterOutput,
} from "../../usecase/manual/manualDraftPorts";
import {
	type OpenAiFetch,
	OpenAiRequestError,
	openAiManualStepModel,
} from "./OpenAiManualStepWriter";

const manualDraftSchema = {
	type: "object",
	additionalProperties: false,
	required: ["prerequisites", "completionCriteria", "steps"],
	properties: {
		prerequisites: { type: "array", items: { type: "string" } },
		completionCriteria: { type: "array", items: { type: "string" } },
		steps: {
			type: "array",
			items: {
				type: "object",
				additionalProperties: false,
				required: ["stepTitle", "stepBody", "citedWorkNoteIds"],
				properties: {
					stepTitle: { type: "string" },
					stepBody: { type: "string" },
					citedWorkNoteIds: { type: "array", items: { type: "string" } },
				},
			},
		},
	},
} as const;

const instructions = [
	"You write an operation manual draft from work notes written by people who did the work.",
	"Write one step per single operation, in the order the notes describe.",
	"stepTitle MUST NOT contain a step number, because the screen numbers the steps.",
	"Every step MUST cite at least one work note by its workNoteId, and cite only workNoteIds given in the input.",
	"Use only the facts the notes state. Do not add numbers, tools, or judgments that the notes do not state.",
	"prerequisites MUST be an empty array when the notes state no prerequisite.",
	"completionCriteria MUST describe how the reader confirms the work is done, using only what the notes state.",
].join("\n");

export const buildOpenAiManualDraftRequestBody = (
	input: ManualDraftWriterInput,
	model: string,
): string =>
	JSON.stringify({
		store: false,
		model,
		instructions,
		input: JSON.stringify({
			workName: input.workName,
			workNotes: input.workNotes,
		}),
		text: {
			format: {
				type: "json_schema",
				name: "manual_draft",
				strict: true,
				schema: manualDraftSchema,
			},
		},
	});

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const isStringArray = (value: unknown): value is string[] =>
	Array.isArray(value) && value.every((item) => typeof item === "string");

export const parseManualDraftOutput = (
	outputText: string,
): ManualDraftWriterOutput => {
	const parsed: unknown = JSON.parse(outputText);
	if (
		!isRecord(parsed) ||
		!isStringArray(parsed.prerequisites) ||
		!isStringArray(parsed.completionCriteria) ||
		!Array.isArray(parsed.steps)
	)
		throw new Error("OpenAI manual draft has an invalid shape");
	const steps = parsed.steps.map((step) => {
		if (
			!isRecord(step) ||
			typeof step.stepTitle !== "string" ||
			typeof step.stepBody !== "string" ||
			!isStringArray(step.citedWorkNoteIds)
		)
			throw new Error("OpenAI manual draft step has an invalid shape");
		return {
			stepTitle: step.stepTitle,
			stepBody: step.stepBody,
			citedWorkNoteIds: step.citedWorkNoteIds as WorkNoteId[],
		};
	});
	return {
		prerequisites: parsed.prerequisites,
		steps,
		completionCriteria: parsed.completionCriteria,
	};
};

const extractOutputText = (responseBody: unknown): string => {
	if (!isRecord(responseBody) || !Array.isArray(responseBody.output))
		throw new Error("OpenAI response has no output array");
	for (const item of responseBody.output) {
		if (!isRecord(item) || !Array.isArray(item.content)) continue;
		for (const content of item.content)
			if (
				isRecord(content) &&
				content.type === "output_text" &&
				typeof content.text === "string"
			)
				return content.text;
	}
	throw new Error("OpenAI response has no output_text content");
};

export class OpenAiManualDraftWriter implements ManualDraftWriter {
	constructor(
		private readonly config: {
			apiKey: string;
			model?: string;
			fetch: OpenAiFetch;
			baseUrl?: string;
		},
	) {}

	async writeManualDraft(
		input: ManualDraftWriterInput,
	): Promise<ManualDraftWriterOutput> {
		const response = await this.config.fetch(
			`${this.config.baseUrl ?? "https://api.openai.com"}/v1/responses`,
			{
				method: "POST",
				headers: {
					authorization: `Bearer ${this.config.apiKey}`,
					"content-type": "application/json",
				},
				body: buildOpenAiManualDraftRequestBody(
					input,
					this.config.model ?? openAiManualStepModel,
				),
			},
		);
		if (!response.ok) throw new OpenAiRequestError(response.status);
		const responseBody: unknown = JSON.parse(await response.text());
		return parseManualDraftOutput(extractOutputText(responseBody));
	}
}
