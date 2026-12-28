import type {
	RecordingFrame,
	RecordingScreenReader,
	RecordingScreenReading,
} from "../../usecase/workAnalysis/workAnalysisPorts";
import {
	type OpenAiFetch,
	OpenAiRequestError,
	extractOpenAiOutputText,
} from "./OpenAiManualStepWriter";

export const openAiRecordingScreenReadingModel = "gpt-6.1-terra";
export const openAiScreenReadingFramesPerRequest = 10;

const recordingScreenReadingsSchema = {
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
} as const;

const instructions = [
	"Read the visible screen in each supplied recording frame.",
	"Describe the accounting operation, screen state, and visible controls in Japanese.",
	"Return one reading for each frame offset supplied in the request.",
].join("\n");

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const encodeImageBytes = (imageBytes: Uint8Array): string => {
	let binary = "";
	for (const imageByte of imageBytes) binary += String.fromCharCode(imageByte);
	return btoa(binary);
};

const parseReadings = (
	outputText: string,
	sentOffsets: Set<number>,
): RecordingScreenReading[] => {
	const parsed: unknown = JSON.parse(outputText);
	if (!isRecord(parsed) || !Array.isArray(parsed.readings))
		throw new Error("OpenAI recording screen readings have an invalid shape");
	return parsed.readings.map((reading) => {
		if (
			!isRecord(reading) ||
			typeof reading.offsetSeconds !== "number" ||
			typeof reading.screenDescription !== "string"
		)
			throw new Error("OpenAI recording screen reading has an invalid shape");
		if (!sentOffsets.has(reading.offsetSeconds))
			throw new Error(
				"OpenAI recording screen reading has an unknown offsetSeconds",
			);
		return {
			offsetSeconds: reading.offsetSeconds,
			screenDescription: reading.screenDescription,
		};
	});
};

export class OpenAiRecordingScreenReader implements RecordingScreenReader {
	constructor(
		private readonly config: { apiKey: string; fetch: OpenAiFetch },
	) {}

	async readRecordingScreens(
		frames: RecordingFrame[],
	): Promise<RecordingScreenReading[]> {
		const orderedFrames = [...frames].sort(
			(firstFrame, secondFrame) =>
				firstFrame.offsetSeconds - secondFrame.offsetSeconds,
		);
		const readings: RecordingScreenReading[] = [];
		for (
			let frameIndex = 0;
			frameIndex < orderedFrames.length;
			frameIndex += openAiScreenReadingFramesPerRequest
		) {
			const requestFrames = orderedFrames.slice(
				frameIndex,
				frameIndex + openAiScreenReadingFramesPerRequest,
			);
			const sentOffsets = new Set(
				requestFrames.map((frame) => frame.offsetSeconds),
			);
			const content = requestFrames.flatMap((frame) => [
				{ type: "input_text", text: `offsetSeconds: ${frame.offsetSeconds}` },
				{
					type: "input_image",
					image_url: `data:${frame.imageMimeType};base64,${encodeImageBytes(frame.imageBytes)}`,
				},
			]);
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
						model: openAiRecordingScreenReadingModel,
						instructions,
						input: [{ role: "user", content }],
						text: {
							format: {
								type: "json_schema",
								name: "recording_screen_readings",
								strict: true,
								schema: recordingScreenReadingsSchema,
							},
						},
					}),
				},
			);
			if (!response.ok) throw new OpenAiRequestError(response.status);
			const responseBody: unknown = JSON.parse(await response.text());
			readings.push(
				...parseReadings(extractOpenAiOutputText(responseBody), sentOffsets),
			);
		}
		return readings.sort(
			(firstReading, secondReading) =>
				firstReading.offsetSeconds - secondReading.offsetSeconds,
		);
	}
}
