import { describe, expect, it } from "vitest";
import { buildOpenAiManualStepRequestBody } from "./OpenAiManualStepWriter";

type InputPart = { type: string; text?: string };
type InputItem = InputPart | { content: InputPart[] };

// The payload is the input_text part whose JSON carries messages.
const requestPayload = (input: InputItem[]): Record<string, unknown> => {
	const payloads = input
		.flatMap((item) => ("content" in item ? item.content : [item]))
		.filter(
			(part) => part.type === "input_text" && (part.text ?? "").startsWith("{"),
		)
		.map((part) => JSON.parse(part.text ?? "") as Record<string, unknown>)
		.filter((payload) => "messages" in payload);
	if (payloads.length !== 1) {
		throw new Error(`expected one payload part, found ${payloads.length}`);
	}
	return payloads[0] as Record<string, unknown>;
};

describe("buildOpenAiManualStepRequestBody feedback", () => {
	it.each([
		{
			name: "includes the feedback of the previous version in the request input",
			feedbackTexts: ["振込名義の列を黒塗りにしてください"],
		},
		{
			name: "includes an empty feedback list when there is no feedback",
			feedbackTexts: [] as string[],
		},
	])("$name", ({ feedbackTexts }) => {
		const body = JSON.parse(
			buildOpenAiManualStepRequestBody(
				{ messages: [], occurrences: [], feedbackTexts },
				"model-1",
			),
		) as { input: InputItem[] };
		expect(requestPayload(body.input).feedbackTexts).toEqual(feedbackTexts);
	});
});
