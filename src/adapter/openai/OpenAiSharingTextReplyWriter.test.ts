import { afterEach, describe, expect, it, vi } from "vitest";
import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import { OpenAiSharingTextReplyWriter } from "./OpenAiSharingTextReplyWriter";

const request: WorkSharingRequest = {
	workSharingRequestId: "request-1",
	recipientUserId: "recipient",
	workId: "work-monthly-profit",
	deliveredAt: "2026-12-21T06:00:00Z",
	estimatedRequiredMinutes: 25,
	requestStatus: "unanswered",
};

const conversation: SharingMessage[] = [
	{
		workSharingSessionId: "session-1",
		speaker: "ai",
		messageText: "最初にどのファイルを開きますか？",
		spokenAt: "2026-12-23T10:00:00Z",
	},
	{
		workSharingSessionId: "session-1",
		speaker: "user",
		messageText: "サンプルの発言 A です。",
		spokenAt: "2026-12-23T10:01:00Z",
	},
];

const recordingFetch = (responseBody: unknown, status = 200) => {
	const calls: { url: string; init: RequestInit }[] = [];
	const fakeFetch = (async (url: string, init: RequestInit) => {
		calls.push({ url, init });
		return new Response(JSON.stringify(responseBody), {
			status,
			headers: { "Content-Type": "application/json" },
		});
	}) as typeof fetch;
	return { calls, fakeFetch };
};

const messageResponse = (texts: string[]) => ({
	output: [
		{ type: "reasoning", summary: [] },
		{
			type: "message",
			content: texts.map((text) => ({ type: "output_text", text })),
		},
	],
});

describe("OpenAiSharingTextReplyWriter", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("uses the global fetch without an Illegal invocation", async () => {
		const { calls, fakeFetch } = recordingFetch(
			messageResponse(["グローバル fetch の返信"]),
		);
		const workersLikeFetch = function (
			this: unknown,
			url: string,
			init: RequestInit,
		) {
			if (this !== undefined && this !== globalThis)
				throw new TypeError("Illegal invocation: incorrect this reference");
			return fakeFetch(url, init);
		} as typeof fetch;
		vi.stubGlobal("fetch", workersLikeFetch);

		const writer = new OpenAiSharingTextReplyWriter({ apiKey: "server-key" });

		await expect(
			writer.writeReply({ workSharingRequest: request, conversation }),
		).resolves.toBe("グローバル fetch の返信");
		expect(calls).toHaveLength(1);
	});

	it("posts the request and conversation to the Responses API with the server key", async () => {
		const { calls, fakeFetch } = recordingFetch(
			messageResponse(["次に何を開きますか？"]),
		);
		const writer = new OpenAiSharingTextReplyWriter({
			apiKey: "server-key",
			fetch: fakeFetch,
		});
		await writer.writeReply({ workSharingRequest: request, conversation });
		expect(calls).toHaveLength(1);
		expect(calls[0]?.url).toBe("https://api.openai.com/v1/responses");
		expect(calls[0]?.init.method).toBe("POST");
		const headers = calls[0]?.init.headers as Record<string, string>;
		expect(headers.Authorization).toBe("Bearer server-key");
		const body = JSON.parse(String(calls[0]?.init.body)) as {
			model: string;
			store: boolean;
			instructions: string;
			input: string;
		};
		expect(body.model).toBe("gpt-6.3-astra");
		expect(body.store).toBe(false);
		expect(body.input).toContain("業務ID: work-monthly-profit");
		expect(body.input).toContain("AI: 最初にどのファイルを開きますか？");
		expect(body.input).toContain("担当者: サンプルの発言 A です。");
	});

	it("posts to the configured base URL when one is given", async () => {
		const { calls, fakeFetch } = recordingFetch(
			messageResponse(["設定した URL の返信"]),
		);
		const writer = new OpenAiSharingTextReplyWriter({
			apiKey: "server-key",
			baseUrl: "http://127.0.0.1:8797",
			fetch: fakeFetch,
		});

		await expect(
			writer.writeReply({ workSharingRequest: request, conversation }),
		).resolves.toBe("設定した URL の返信");
		expect(calls[0]?.url).toBe("http://127.0.0.1:8797/v1/responses");
	});

	it("returns the text of the message output", async () => {
		const { fakeFetch } = recordingFetch(
			messageResponse(["次に、", "サンプルの質問 B はどこで確認しますか？"]),
		);
		const writer = new OpenAiSharingTextReplyWriter({
			apiKey: "server-key",
			fetch: fakeFetch,
		});
		await expect(
			writer.writeReply({ workSharingRequest: request, conversation }),
		).resolves.toBe("次に、サンプルの質問 B はどこで確認しますか？");
	});

	it("throws the status when OpenAI rejects the request", async () => {
		const { fakeFetch } = recordingFetch({ error: "rate" }, 429);
		const writer = new OpenAiSharingTextReplyWriter({
			apiKey: "server-key",
			fetch: fakeFetch,
		});
		await expect(
			writer.writeReply({ workSharingRequest: request, conversation }),
		).rejects.toThrow("OpenAI text reply request failed with status 429");
	});

	it.each([
		{ name: "no message item", body: { output: [{ type: "reasoning" }] } },
		{
			name: "an empty text",
			body: messageResponse([""]),
		},
		{ name: "no output array", body: {} },
	])("throws when the response has $name", async ({ body }) => {
		const { fakeFetch } = recordingFetch(body);
		const writer = new OpenAiSharingTextReplyWriter({
			apiKey: "server-key",
			fetch: fakeFetch,
		});
		await expect(
			writer.writeReply({ workSharingRequest: request, conversation }),
		).rejects.toThrow("OpenAI text reply response did not contain text");
	});
});
