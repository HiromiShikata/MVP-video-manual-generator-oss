import { describe, expect, it } from "vitest";
import type { RecordingId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import {
	OpenAiManualStepWriter,
	openAiManualStepModel,
} from "./OpenAiManualStepWriter";

const apiKey = process.env.OPENAI_API_KEY;

describe.skipIf(
	process.env.RUN_OPENAI_INTEGRATION !== "1" ||
		apiKey === undefined ||
		apiKey === "",
)("OpenAiManualStepWriter against the OpenAI Responses API", () => {
	it("returns a step draft whose recording reference is one of the given occurrences", async () => {
		const recordingId = "recording-openai-integration" as RecordingId;
		const writer = new OpenAiManualStepWriter({
			apiKey: apiKey ?? "",
			model: openAiManualStepModel,
			fetch: (url, init) => fetch(url, init),
		});

		const draft = await writer.writeManualStepDraft({
			messages: [
				{
					speaker: "ai",
					messageText: "Open the settings page and click Save",
					spokenAt: "2026-12-23T09:00:00Z" as UtcIso8601,
				},
			],
			occurrences: [
				{ recordingId, startOffsetSeconds: 0, endOffsetSeconds: 60 },
			],
		});

		expect(draft.steps.length).toBeGreaterThan(0);
		for (const step of draft.steps) {
			expect(step.sceneRecordingId).toBe(recordingId);
		}
	}, 60000);
});
