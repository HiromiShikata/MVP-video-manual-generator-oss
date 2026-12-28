import { describe, expect, it } from "vitest";
import { createManualFeedback } from "./ManualFeedback";

const input = {
	manualId: "manual-1",
	manualVersionNumber: 1,
	authorUserId: "user-1",
	submittedAt: "2026-12-23T00:00:00Z",
};

describe("manual feedback creation", () => {
	it.each([
		{ feedbackText: "Useful steps", expected: "ok" },
		{ feedbackText: "  Useful steps  ", expected: "ok" },
		{ feedbackText: "", expected: "error" },
		{ feedbackText: "   ", expected: "error" },
	])("returns $expected for feedback text", ({ feedbackText, expected }) => {
		const result = createManualFeedback({ ...input, feedbackText });
		if (expected === "ok") {
			expect(result).toEqual({
				status: "ok",
				feedback: { ...input, feedbackText },
			});
			return;
		}
		expect(result).toEqual({ status: "error", reason: "emptyFeedbackText" });
	});
});
