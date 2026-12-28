import { describe, expect, it } from "vitest";
import {
	OpenAiWorkExtractor,
	openAiWorkExtractionModel,
} from "./OpenAiWorkExtractor";

const apiKey = process.env.OPENAI_API_KEY;

describe.skipIf(
	process.env.RUN_OPENAI_INTEGRATION !== "1" ||
		apiKey === undefined ||
		apiKey === "",
)("OpenAiWorkExtractor against the OpenAI Responses API", () => {
	it("extracts a work from a synthetic recording analysis", async () => {
		const extractor = new OpenAiWorkExtractor({
			apiKey: apiKey ?? "",
			fetch: (url, init) => fetch(url, init),
		});

		const works = await extractor.extractWorks({
			recordings: [
				{
					recordingId: "recording-openai-work-integration",
					durationSeconds: 60,
					transcriptText: "経理担当者が合計金額を確認して保存する。",
					screenReadings: [
						{
							offsetSeconds: 10,
							screenDescription:
								"合計金額が表示された経費精算画面で保存を押す。",
						},
					],
				},
			],
		});

		expect(works.length).toBeGreaterThan(0);
		expect(works[0].workName.length).toBeGreaterThan(0);
		expect(works[0].occurrences.length).toBeGreaterThan(0);
		expect(works[0].occurrences[0].recordingId).toBe(
			"recording-openai-work-integration",
		);
		expect(openAiWorkExtractionModel).toBe("gpt-6.1-terra");
	}, 60000);
});
