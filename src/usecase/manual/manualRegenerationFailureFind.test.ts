import { describe, expect, it, vi } from "vitest";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualGenerationFailureRepository } from "./manualPorts";
import { manualRegenerationFailureFind } from "./manualRegenerationFailureFind";

const versionCreatedAts = [
	"2026-12-24T00:00:01.000Z",
	"2026-12-24T00:00:02.000Z",
] as UtcIso8601[];
const feedbackSubmittedAts = ["2026-12-24T00:00:03.000Z"] as UtcIso8601[];

describe("manualRegenerationFailureFind", () => {
	it.each([
		{
			name: "returns the latest failure after every version and feedback",
			failureAt: "2026-12-24T00:00:04.000Z" as UtcIso8601,
			feedbackAts: feedbackSubmittedAts,
			expected: "2026-12-24T00:00:04.000Z" as UtcIso8601,
		},
		{
			name: "returns no failure when it is not later than the latest version",
			failureAt: "2026-12-24T00:00:02.000Z" as UtcIso8601,
			feedbackAts: feedbackSubmittedAts,
			expected: null,
		},
		{
			name: "returns no failure when a newer feedback was submitted",
			failureAt: "2026-12-24T00:00:04.000Z" as UtcIso8601,
			feedbackAts: ["2026-12-24T00:00:05.000Z"] as UtcIso8601[],
			expected: null,
		},
	] as const)("$name", async ({ failureAt, feedbackAts, expected }) => {
		const findLatestManualGenerationFailureOccurredAt = vi
			.fn()
			.mockResolvedValue(failureAt);
		const failureRepository: ManualGenerationFailureRepository = {
			saveManualGenerationFailure: vi.fn(),
			findLatestManualGenerationFailureOccurredAt,
		};

		await expect(
			manualRegenerationFailureFind({ failureRepository })({
				workId: "work-1",
				versionCreatedAts,
				feedbackSubmittedAts: feedbackAts,
			}),
		).resolves.toBe(expected);
		expect(findLatestManualGenerationFailureOccurredAt).toHaveBeenCalledWith({
			workId: "work-1",
			trigger: "feedback",
		});
	});

	it("returns no failure when the repository has no saved failure", async () => {
		const failureRepository: ManualGenerationFailureRepository = {
			saveManualGenerationFailure: vi.fn(),
			findLatestManualGenerationFailureOccurredAt: vi.fn().mockResolvedValue(null),
		};

		await expect(
			manualRegenerationFailureFind({ failureRepository })({
				workId: "work-1",
				versionCreatedAts,
				feedbackSubmittedAts,
			}),
		).resolves.toBeNull();
	});
});
