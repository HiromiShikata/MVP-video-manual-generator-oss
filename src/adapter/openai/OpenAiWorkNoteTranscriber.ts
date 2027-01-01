import type { WorkNoteTranscriber } from "../../usecase/workNote/workNotePorts";
import {
	type FetchFunction,
	OpenAiTranscriptionRequestError,
} from "./OpenAiRecordingSegmentTranscriber";

export const workNoteTranscriptionModel = "gpt-transcribe";

const fileExtensionByMimeType: Record<string, string> = {
	"audio/webm": "webm",
	"audio/mp4": "mp4",
	"audio/x-m4a": "m4a",
	"audio/mpeg": "mp3",
	"audio/wav": "wav",
	"audio/x-wav": "wav",
	"audio/ogg": "ogg",
};

export const supportedWorkNoteAudioMimeTypes: ReadonlySet<string> = new Set(
	Object.keys(fileExtensionByMimeType),
);

export interface OpenAiWorkNoteTranscriberOptions {
	apiKey: string;
	fetchFunction: FetchFunction;
	apiBaseUrl?: string;
	model?: string;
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

export class OpenAiWorkNoteTranscriber implements WorkNoteTranscriber {
	constructor(private readonly options: OpenAiWorkNoteTranscriberOptions) {}

	async transcribeWorkNoteAudio(input: {
		audioBytes: Uint8Array;
		audioMimeType: string;
	}): Promise<string> {
		const mimeType = input.audioMimeType.split(";")[0]?.trim() ?? "";
		const extension = fileExtensionByMimeType[mimeType];
		if (extension === undefined)
			throw new Error(`unsupported work note audio type: ${mimeType}`);
		const form = new FormData();
		form.append(
			"file",
			new Blob([input.audioBytes.slice()], { type: mimeType }),
			`work-note.${extension}`,
		);
		form.append("model", this.options.model ?? workNoteTranscriptionModel);
		form.append("response_format", "json");
		const baseUrl = this.options.apiBaseUrl ?? "https://api.openai.com";
		const response = await this.options.fetchFunction(
			`${baseUrl}/v1/audio/transcriptions`,
			{
				method: "POST",
				headers: { Authorization: `Bearer ${this.options.apiKey}` },
				body: form,
			},
		);
		if (!response.ok)
			throw new OpenAiTranscriptionRequestError(
				response.status,
				await response.text(),
			);
		return extractTranscriptText(await response.json());
	}
}
