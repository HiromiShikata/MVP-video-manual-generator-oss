import { describe, expect, it } from "vitest";
import type { WorkNoteId } from "../../domain/shared/ids";
import {
	buildOpenAiManualDraftRequestBody,
	OpenAiManualDraftWriter,
	parseManualDraftOutput,
} from "./OpenAiManualDraftWriter";
import { OpenAiRequestError } from "./OpenAiManualStepWriter";

const input = {
	workName: "Sample work",
	workNotes: [
		{ workNoteId: "note-1" as WorkNoteId, noteText: "Open the sheet." },
	],
};

const responseWith = (outputText: string) => ({
	output: [{ content: [{ type: "output_text", text: outputText }] }],
});

const validOutput = JSON.stringify({
	prerequisites: [],
	completionCriteria: ["The sheet is open."],
	steps: [
		{
			stepTitle: "Open",
			stepBody: "Open the sheet.",
			citedWorkNoteIds: ["note-1"],
		},
	],
});

describe("buildOpenAiManualDraftRequestBody", () => {
	it("never asks the service to store the request", () => {
		const body = JSON.parse(
			buildOpenAiManualDraftRequestBody(input, "model-x"),
		);
		expect(body.store).toBe(false);
		expect(body.model).toBe("model-x");
		expect(body.text.format.strict).toBe(true);
	});

	it("keeps step numbers out of step titles", () => {
		const body = JSON.parse(
			buildOpenAiManualDraftRequestBody(input, "model-x"),
		);
		expect(body.instructions).toContain(
			"stepTitle MUST NOT contain a step number, because the screen numbers the steps.",
		);
		expect(body.instructions).not.toContain("numbered step");
	});
});

describe("parseManualDraftOutput", () => {
	it.each([
		{ name: "a valid output", text: validOutput, ok: true },
		{
			name: "a missing steps field",
			text: JSON.stringify({ prerequisites: [], completionCriteria: [] }),
			ok: false,
		},
		{
			name: "a step without citedWorkNoteIds",
			text: JSON.stringify({
				prerequisites: [],
				completionCriteria: [],
				steps: [{ stepTitle: "Open", stepBody: "Open." }],
			}),
			ok: false,
		},
	])("handles $name", ({ text, ok }) => {
		if (ok) expect(parseManualDraftOutput(text).steps).toHaveLength(1);
		else expect(() => parseManualDraftOutput(text)).toThrow("invalid shape");
	});
});

describe("OpenAiManualDraftWriter", () => {
	it("returns the parsed draft and sends the request without storage", async () => {
		const sent: string[] = [];
		const writer = new OpenAiManualDraftWriter({
			apiKey: "test-key",
			model: "model-x",
			fetch: async (_url, init) => {
				sent.push(init.body);
				return {
					ok: true,
					status: 200,
					text: async () => JSON.stringify(responseWith(validOutput)),
				};
			},
		});
		const output = await writer.writeManualDraft(input);
		expect(output.steps[0]?.citedWorkNoteIds).toEqual(["note-1"]);
		expect(JSON.parse(sent[0] ?? "{}").store).toBe(false);
	});

	it("raises OpenAiRequestError with the status when the request fails", async () => {
		const writer = new OpenAiManualDraftWriter({
			apiKey: "test-key",
			fetch: async () => ({ ok: false, status: 429, text: async () => "" }),
		});
		await expect(writer.writeManualDraft(input)).rejects.toBeInstanceOf(
			OpenAiRequestError,
		);
	});

	it.each([
		{ baseUrl: undefined, expected: "https://api.openai.com/v1/responses" },
		{
			baseUrl: "http://127.0.0.1:8797",
			expected: "http://127.0.0.1:8797/v1/responses",
		},
	])("sends to $expected", async ({ baseUrl, expected }) => {
		const requestedUrls: string[] = [];
		const writer = new OpenAiManualDraftWriter({
			apiKey: "test-key",
			baseUrl,
			fetch: async (url) => {
				requestedUrls.push(url);
				return {
					ok: true,
					status: 200,
					text: async () => JSON.stringify(responseWith(validOutput)),
				};
			},
		});
		await writer.writeManualDraft(input);
		expect(requestedUrls).toEqual([expected]);
	});

	it("declares the JSON body to the API", async () => {
		const sentHeaders: Record<string, string>[] = [];
		const writer = new OpenAiManualDraftWriter({
			apiKey: "test-key",
			fetch: async (_url, init) => {
				sentHeaders.push(init.headers);
				return {
					ok: true,
					status: 200,
					text: async () => JSON.stringify(responseWith(validOutput)),
				};
			},
		});
		await writer.writeManualDraft(input);
		expect(sentHeaders[0]?.["content-type"]).toBe("application/json");
	});
});
