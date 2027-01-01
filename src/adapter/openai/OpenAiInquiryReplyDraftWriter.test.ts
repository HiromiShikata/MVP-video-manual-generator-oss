import { describe, expect, it } from "vitest";
import type { ManualId } from "../../domain/shared/ids";
import {
	OpenAiInquiryReplyDraftWriter,
	parseInquiryReplyDraftOutput,
} from "./OpenAiInquiryReplyDraftWriter";

const responseWithText = (text: string) =>
	Response.json({
		output: [{ type: "message", content: [{ type: "output_text", text }] }],
	});

const candidateSteps = [
	{
		tenantId: "tenant-a" as never,
		manualId: "m1" as ManualId,
		manualName: "Register closing",
		manualVersionNumber: 1,
		stepNumber: 1,
		instruction: "Open the menu.",
	},
];

describe("OpenAiInquiryReplyDraftWriter", () => {
	it("sends only the candidate steps in the prompt and parses the cited steps", async () => {
		let sentBody: unknown;
		const writer = new OpenAiInquiryReplyDraftWriter({
			apiKey: "test-key",
			baseUrl: "https://example.test",
			fetch: async (_url, init) => {
				sentBody = JSON.parse(String(init?.body));
				return responseWithText(
					JSON.stringify({
						hasEvidence: true,
						replyText: "Open the menu first.",
						citedManualSteps: [
							{ manualId: "m1", manualVersionNumber: 1, stepNumber: 1 },
						],
					}),
				);
			},
		});
		const result = await writer.writeInquiryReplyDraft({
			inquiryText: "How do I start?",
			candidateManualSteps: candidateSteps,
		});
		expect(result).toEqual({
			hasEvidence: true,
			replyText: "Open the menu first.",
			citedManualSteps: [
				{ manualId: "m1", manualVersionNumber: 1, stepNumber: 1 },
			],
		});
		expect((sentBody as { store: boolean }).store).toBe(false);
		const prompt = (sentBody as { input: string }).input;
		expect(prompt).toContain(
			"manualId: m1, manualVersionNumber: 1, stepNumber: 1: Open the menu.",
		);
		expect(prompt).toContain("How do I start?");
	});

	it("throws when OpenAI responds with a failure status", async () => {
		const writer = new OpenAiInquiryReplyDraftWriter({
			apiKey: "test-key",
			fetch: async () => new Response("error", { status: 500 }),
		});
		await expect(
			writer.writeInquiryReplyDraft({
				inquiryText: "Q",
				candidateManualSteps: candidateSteps,
			}),
		).rejects.toThrow("status 500");
	});

	it("throws when the response has no output text", async () => {
		const writer = new OpenAiInquiryReplyDraftWriter({
			apiKey: "test-key",
			fetch: async () => Response.json({ output: [] }),
		});
		await expect(
			writer.writeInquiryReplyDraft({
				inquiryText: "Q",
				candidateManualSteps: candidateSteps,
			}),
		).rejects.toThrow("did not contain text");
	});
});

describe("parseInquiryReplyDraftOutput", () => {
	it.each([
		{ label: "non-JSON text", text: "not json" },
		{
			label: "a missing hasEvidence",
			text: JSON.stringify({ replyText: "x" }),
		},
		{
			label: "an evidence result without replyText",
			text: JSON.stringify({ hasEvidence: true, citedManualSteps: [] }),
		},
		{
			label: "a citation with a non-numeric step",
			text: JSON.stringify({
				hasEvidence: true,
				replyText: "x",
				citedManualSteps: [
					{ manualId: "m1", manualVersionNumber: 1, stepNumber: "1" },
				],
			}),
		},
	])("rejects $label", ({ text }) => {
		expect(() => parseInquiryReplyDraftOutput(text)).toThrow();
	});

	it("returns no evidence for hasEvidence false", () => {
		expect(
			parseInquiryReplyDraftOutput(JSON.stringify({ hasEvidence: false })),
		).toEqual({
			hasEvidence: false,
		});
	});
});
