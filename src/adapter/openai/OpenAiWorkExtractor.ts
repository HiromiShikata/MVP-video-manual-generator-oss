import type {
	ExtractedWork,
	WorkExtractor,
} from "../../usecase/workAnalysis/workAnalysisPorts";
import {
	type OpenAiFetch,
	OpenAiRequestError,
	extractOpenAiOutputText,
} from "./OpenAiManualStepWriter";

export const openAiWorkExtractionModel = "gpt-6.1-terra";

const extractedWorksSchema = {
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
} as const;

const instructions = [
	"Extract recurring business tasks from the supplied screen-sharing recordings.",
	"Use Japanese work names suitable for accounting staff.",
	"For every occurrence, return the recording id and start and end offsets in seconds.",
	"Use only the supplied recording ids and omit works with no occurrences.",
].join("\n");

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const parseExtractedWorks = (
	outputText: string,
	recordingIds: Set<string>,
): ExtractedWork[] => {
	const parsed: unknown = JSON.parse(outputText);
	if (!isRecord(parsed) || !Array.isArray(parsed.works))
		throw new Error("OpenAI extracted works have an invalid shape");
	const works = parsed.works.map((work) => {
		if (
			!isRecord(work) ||
			typeof work.workName !== "string" ||
			!Array.isArray(work.occurrences)
		)
			throw new Error("OpenAI extracted work has an invalid shape");
		const occurrences = work.occurrences.map((occurrence) => {
			if (
				!isRecord(occurrence) ||
				typeof occurrence.recordingId !== "string" ||
				typeof occurrence.startOffsetSeconds !== "number" ||
				typeof occurrence.endOffsetSeconds !== "number"
			)
				throw new Error(
					"OpenAI extracted work occurrence has an invalid shape",
				);
			if (!recordingIds.has(occurrence.recordingId))
				throw new Error(
					"OpenAI extracted work occurrence has an unknown recordingId",
				);
			return {
				recordingId: occurrence.recordingId,
				startOffsetSeconds: occurrence.startOffsetSeconds,
				endOffsetSeconds: occurrence.endOffsetSeconds,
			};
		});
		return { workName: work.workName, occurrences };
	});
	return works.filter((work) => work.occurrences.length > 0);
};

export class OpenAiWorkExtractor implements WorkExtractor {
	constructor(
		private readonly config: { apiKey: string; fetch: OpenAiFetch },
	) {}

	async extractWorks(input: {
		recordings: Parameters<WorkExtractor["extractWorks"]>[0]["recordings"];
	}): Promise<ExtractedWork[]> {
		if (input.recordings.length === 0) return [];
		const response = await this.config.fetch(
			"https://api.openai.com/v1/responses",
			{
				method: "POST",
				headers: {
					authorization: `Bearer ${this.config.apiKey}`,
					"content-type": "application/json",
				},
				body: JSON.stringify({
					store: false,
					model: openAiWorkExtractionModel,
					instructions,
					input: JSON.stringify({ recordings: input.recordings }),
					text: {
						format: {
							type: "json_schema",
							name: "extracted_works",
							strict: true,
							schema: extractedWorksSchema,
						},
					},
				}),
			},
		);
		if (!response.ok) throw new OpenAiRequestError(response.status);
		const responseBody: unknown = JSON.parse(await response.text());
		return parseExtractedWorks(
			extractOpenAiOutputText(responseBody),
			new Set(input.recordings.map((recording) => recording.recordingId)),
		);
	}
}
