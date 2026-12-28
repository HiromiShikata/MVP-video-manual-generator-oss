import type {
	RecordingSegmentAudio,
	RecordingSegmentTranscriber,
} from "../../usecase/workAnalysis/workAnalysisPorts";

export type FetchFunction = (
	url: string,
	init: { method: string; headers: Record<string, string>; body: FormData },
) => Promise<{
	ok: boolean;
	status: number;
	json: () => Promise<unknown>;
	text: () => Promise<string>;
}>;

export interface OpenAiRecordingSegmentTranscriberOptions {
	apiKey: string;
	model: string;
	fetchFunction: FetchFunction;
	apiBaseUrl?: string;
}

export class OpenAiTranscriptionRequestError extends Error {
	constructor(
		readonly httpStatus: number,
		readonly responseBody: string,
	) {
		super(`OpenAI transcription request failed with HTTP ${httpStatus}`);
		this.name = "OpenAiTranscriptionRequestError";
	}
}

const extractTranscriptText = (body: unknown): string => {
	if (
		typeof body !== "object" ||
		body === null ||
		!("text" in body) ||
		typeof body.text !== "string"
	)
		throw new Error("OpenAI transcription response has no text field");
	return body.text;
};

export const buildTranscriptionForm = (
	segment: RecordingSegmentAudio,
	model: string,
): FormData => {
	const form = new FormData();
	const fileName = `recording-${segment.recordingId}-${segment.segmentSequenceNumber}.webm`;
	form.append(
		"file",
		new Blob([segment.audioBytes.slice()], { type: segment.audioMimeType }),
		fileName,
	);
	form.append("model", model);
	form.append("response_format", "json");
	return form;
};

export class OpenAiRecordingSegmentTranscriber
	implements RecordingSegmentTranscriber
{
	constructor(
		private readonly options: OpenAiRecordingSegmentTranscriberOptions,
	) {}

	async transcribeRecordingSegment(
		segment: RecordingSegmentAudio,
	): Promise<string> {
		const baseUrl = this.options.apiBaseUrl ?? "https://api.openai.com/v1";
		const response = await this.options.fetchFunction(
			`${baseUrl}/audio/transcriptions`,
			{
				method: "POST",
				headers: { Authorization: `Bearer ${this.options.apiKey}` },
				body: buildTranscriptionForm(segment, this.options.model),
			},
		);
		if (!response.ok) {
			throw new OpenAiTranscriptionRequestError(
				response.status,
				await response.text(),
			);
		}
		return extractTranscriptText(await response.json());
	}
}
