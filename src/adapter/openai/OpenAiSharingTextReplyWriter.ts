import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { SharingTextReplyWriter } from "../../usecase/sharing/sharingPorts";

const sharingTextReplyModel = "gpt-6.3-astra";

const sharingInstructions =
	"あなたは業務手順を共有してもらうAIです。担当者に、業務の手順を一つずつ短く尋ね、担当者の答えを踏まえて次の質問をしてください。";

const speakerLabel = (speaker: SharingMessage["speaker"]): string =>
	speaker === "ai" ? "AI" : "担当者";

const buildPrompt = (input: {
	workSharingRequest: WorkSharingRequest;
	conversation: SharingMessage[];
}): string =>
	[
		`業務ID: ${input.workSharingRequest.workId}`,
		`見込み時間: ${input.workSharingRequest.estimatedRequiredMinutes}分`,
		"これまでの会話:",
		...input.conversation.map(
			(message) => `${speakerLabel(message.speaker)}: ${message.messageText}`,
		),
	].join("\n");

const extractMessageText = (body: unknown): string | null => {
	if (typeof body !== "object" || body === null || !("output" in body))
		return null;
	if (!Array.isArray(body.output)) return null;
	const texts: string[] = [];
	for (const item of body.output) {
		if (
			typeof item !== "object" ||
			item === null ||
			!("type" in item) ||
			item.type !== "message" ||
			!("content" in item) ||
			!Array.isArray(item.content)
		)
			continue;
		for (const part of item.content) {
			if (
				typeof part === "object" &&
				part !== null &&
				"type" in part &&
				part.type === "output_text" &&
				"text" in part &&
				typeof part.text === "string"
			)
				texts.push(part.text);
		}
	}
	const joined = texts.join("");
	return joined === "" ? null : joined;
};

export class OpenAiSharingTextReplyWriter implements SharingTextReplyWriter {
	private readonly apiKey: string;
	private readonly fetchFunction: typeof fetch;
	private readonly baseUrl: string;

	constructor(input: {
		apiKey: string;
		fetch?: typeof fetch;
		baseUrl?: string;
	}) {
		this.apiKey = input.apiKey;
		this.fetchFunction = input.fetch ?? globalThis.fetch.bind(globalThis);
		this.baseUrl = input.baseUrl ?? "https://api.openai.com";
	}

	async writeReply(input: {
		workSharingRequest: WorkSharingRequest;
		conversation: SharingMessage[];
	}): Promise<string> {
		const response = await this.fetchFunction(`${this.baseUrl}/v1/responses`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${this.apiKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				store: false,
				model: sharingTextReplyModel,
				instructions: sharingInstructions,
				input: buildPrompt(input),
			}),
		});
		if (!response.ok)
			throw new Error(
				`OpenAI text reply request failed with status ${response.status}`,
			);
		const text = extractMessageText(await response.json());
		if (text === null)
			throw new Error("OpenAI text reply response did not contain text");
		return text;
	}
}
