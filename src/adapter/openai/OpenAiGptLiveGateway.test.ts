import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenAiGptLiveGateway } from "./OpenAiGptLiveGateway";

type Call = { input: RequestInfo | URL; init?: RequestInit };
const makeFetch = (response: Response) => {
	const calls: Call[] = [];
	const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
		calls.push({ input, init });
		return response;
	};
	return { fetch, calls };
};
describe("OpenAiGptLiveGateway", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("uses the global fetch without an Illegal invocation", async () => {
		const { fetch, calls } = makeFetch(
			new Response(
				JSON.stringify({ transport: { sdp: "global-answer-sdp" } }),
				{
					status: 201,
				},
			),
		);
		const workersLikeFetch = function (
			this: unknown,
			input: RequestInfo | URL,
			init?: RequestInit,
		) {
			if (this !== undefined && this !== globalThis)
				throw new TypeError("Illegal invocation: incorrect this reference");
			return fetch(input, init);
		} as typeof globalThis.fetch;
		vi.stubGlobal("fetch", workersLikeFetch);

		const result = await new OpenAiGptLiveGateway({
			apiKey: "test-key",
		}).createConnection({
			offerSdp: "v=0",
		});

		expect(result).toEqual({ answerSdp: "global-answer-sdp" });
		expect(calls).toHaveLength(1);
	});

	it("returns answer SDP and records the documented request", async () => {
		const { fetch, calls } = makeFetch(
			new Response(JSON.stringify({ transport: { sdp: "answer-sdp" } }), {
				status: 201,
			}),
		);
		const result = await new OpenAiGptLiveGateway({
			apiKey: "test-key",
			fetch,
		}).createConnection({ offerSdp: "v=0" });
		expect(result).toEqual({ answerSdp: "answer-sdp" });
		expect(calls).toHaveLength(1);
		expect(calls[0].input).toBe("https://api.openai.com/v1/live/sessions");
		expect(calls[0].init?.method).toBe("POST");
		expect(calls[0].init?.headers).toEqual({
			Authorization: "Bearer test-key",
			"Content-Type": "application/json",
		});
		expect(JSON.parse(String(calls[0].init?.body))).toEqual({
			session: { model: "gpt-live-1.2" },
			transport: { type: "webrtc", sdp: "v=0" },
		});
	});
	it("throws status without API key on non-2xx", async () => {
		const { fetch, calls } = makeFetch(new Response("failed", { status: 401 }));
		const gateway = new OpenAiGptLiveGateway({ apiKey: "secret-key", fetch });
		let error: unknown;
		try {
			await gateway.createConnection({ offerSdp: "v=0" });
		} catch (e) {
			error = e;
		}
		expect(error).toBeInstanceOf(Error);
		expect(String(error)).toContain("401");
		expect(String(error)).not.toContain("secret-key");
		expect(calls).toHaveLength(1);
	});
	it("throws when a 2xx response has no answer SDP", async () => {
		const { fetch, calls } = makeFetch(
			new Response(JSON.stringify({ transport: {} }), { status: 200 }),
		);
		let error: unknown;
		try {
			await new OpenAiGptLiveGateway({ apiKey: "key", fetch }).createConnection(
				{ offerSdp: "v=0" },
			);
		} catch (e) {
			error = e;
		}
		expect(error).toBeInstanceOf(Error);
		expect(calls).toHaveLength(1);
	});
});
