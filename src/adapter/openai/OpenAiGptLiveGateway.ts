import type { GptLiveGateway } from "../../usecase/sharing/sharingPorts";
export class OpenAiGptLiveGateway implements GptLiveGateway {
	private readonly apiKey: string;
	private readonly fetchFunction: typeof fetch;
	constructor(input: { apiKey: string; fetch?: typeof fetch }) {
		this.apiKey = input.apiKey;
		this.fetchFunction = input.fetch ?? globalThis.fetch.bind(globalThis);
	}
	async createConnection(input: { offerSdp: string }): Promise<{
		answerSdp: string;
	}> {
		const response = await this.fetchFunction(
			"https://api.openai.com/v1/live/sessions",
			{
				method: "POST",
				headers: {
					Authorization: `Bearer ${this.apiKey}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					session: { model: "gpt-live-1.2" },
					transport: { type: "webrtc", sdp: input.offerSdp },
				}),
			},
		);
		if (!response.ok)
			throw new Error(
				`OpenAI GPT-Live request failed with status ${response.status}`,
			);
		const body: unknown = await response.json();
		if (
			typeof body !== "object" ||
			body === null ||
			!("transport" in body) ||
			typeof body.transport !== "object" ||
			body.transport === null ||
			!("sdp" in body.transport) ||
			typeof body.transport.sdp !== "string"
		)
			throw new Error("OpenAI GPT-Live response did not contain an answer SDP");
		return { answerSdp: body.transport.sdp };
	}
}
