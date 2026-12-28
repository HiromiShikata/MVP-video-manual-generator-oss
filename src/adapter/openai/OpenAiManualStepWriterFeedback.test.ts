import { describe, expect, it } from "vitest";
import { buildOpenAiManualStepRequestBody } from "./OpenAiManualStepWriter";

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
		) as { input: string };
		expect(JSON.parse(body.input).feedbackTexts).toEqual(feedbackTexts);
	});
});
