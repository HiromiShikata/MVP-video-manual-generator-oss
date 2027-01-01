import type { ManualId } from "../../domain/shared/ids";
import type {
	InquiryCandidateManualStep,
	InquiryReplyDraftWriter,
	InquiryReplyDraftWriterOutput,
} from "../../usecase/inquiry/inquiryPorts";

const inquiryReplyDraftModel = "gpt-6.3-astra";

const inquiryReplyDraftInstructions = [
	"あなたは問い合わせへの回答案を作るAIです。",
	"渡された手順の一覧だけを根拠にしてください。一覧にない数字、道具、判断を足してはいけません。",
	"根拠になる手順がなければ hasEvidence を false にし、replyText と citedManualSteps は空にしてください。",
	"根拠があるときは hasEvidence を true にし、回答の文を replyText に、根拠にした手順の manualId、manualVersionNumber、stepNumber を citedManualSteps に入れてください。",
	'出力は次の形の JSON だけにしてください: {"hasEvidence": boolean, "replyText": string, "citedManualSteps": [{"manualId": string, "manualVersionNumber": number, "stepNumber": number}]}',
].join("\n");

const buildPrompt = (input: {
	inquiryText: string;
	candidateManualSteps: InquiryCandidateManualStep[];
}): string =>
	[
		"問い合わせ:",
		input.inquiryText,
		"",
		"手順の一覧:",
		...input.candidateManualSteps.map(
			(step) =>
				`- manualId: ${step.manualId}, manualVersionNumber: ${step.manualVersionNumber}, stepNumber: ${step.stepNumber}: ${step.instruction}`,
		),
	].join("\n");

const extractOutputText = (body: unknown): string | null => {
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

export const parseInquiryReplyDraftOutput = (
	text: string,
): InquiryReplyDraftWriterOutput => {
	const parsed: unknown = JSON.parse(text);
	if (!isRecord(parsed) || typeof parsed.hasEvidence !== "boolean")
		throw new Error("OpenAI inquiry reply output has an invalid shape");
	if (!parsed.hasEvidence) return { hasEvidence: false };
	if (typeof parsed.replyText !== "string")
		throw new Error("OpenAI inquiry reply output has no replyText");
	if (!Array.isArray(parsed.citedManualSteps))
		throw new Error("OpenAI inquiry reply output has no citedManualSteps");
	const citedManualSteps = parsed.citedManualSteps.map((citation: unknown) => {
		if (
			!isRecord(citation) ||
			typeof citation.manualId !== "string" ||
			typeof citation.manualVersionNumber !== "number" ||
			typeof citation.stepNumber !== "number"
		)
			throw new Error("OpenAI inquiry reply citation has an invalid shape");
		return {
			manualId: citation.manualId as ManualId,
			manualVersionNumber: citation.manualVersionNumber,
			stepNumber: citation.stepNumber,
		};
	});
	return {
		hasEvidence: true,
		replyText: parsed.replyText,
		citedManualSteps,
	};
};

export class OpenAiInquiryReplyDraftWriter implements InquiryReplyDraftWriter {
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

	async writeInquiryReplyDraft(input: {
		inquiryText: string;
		candidateManualSteps: InquiryCandidateManualStep[];
	}): Promise<InquiryReplyDraftWriterOutput> {
		const response = await this.fetchFunction(`${this.baseUrl}/v1/responses`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${this.apiKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				model: inquiryReplyDraftModel,
				instructions: inquiryReplyDraftInstructions,
				input: buildPrompt(input),
				store: false,
			}),
		});
		if (!response.ok)
			throw new Error(
				`OpenAI inquiry reply draft request failed with status ${response.status}`,
			);
		const text = extractOutputText(await response.json());
		if (text === null)
			throw new Error(
				"OpenAI inquiry reply draft response did not contain text",
			);
		return parseInquiryReplyDraftOutput(text);
	}
}
