import { describe, expect, it } from "vitest";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualGenerateResult } from "./manualGenerate";
import {
	type ManualGenerationRunDependencies,
	manualGenerationRun,
} from "./manualGenerationRun";
import type {
	ManualGenerationFailure,
	ManualGenerationFailureRepository,
} from "./manualPorts";

const createFakes = (generate: ManualGenerationRunDependencies["generate"]) => {
	const savedFailures: ManualGenerationFailure[] = [];
	const loggedErrors: string[] = [];
	const failureRepository: ManualGenerationFailureRepository = {
		saveManualGenerationFailure: async (failure) => {
			savedFailures.push(failure);
		},
	};
	const deps: ManualGenerationRunDependencies = {
		generate,
		failureRepository,
		failureIdGenerator: () => "failure-1",
		clock: { now: () => "2026-12-26T03:00:00Z" as UtcIso8601 },
		logError: (message) => {
			loggedErrors.push(message);
		},
	};
	return { deps, savedFailures, loggedErrors };
};

const input = {
	workId: "work-1",
	requestedByUserId: "user-1" as never,
	trigger: "feedback" as const,
};

describe("manualGenerationRun", () => {
	it.each<{
		name: string;
		generate: () => Promise<ManualGenerateResult>;
		expectedResult: ManualGenerateResult;
		expectedSavedReason: string | null;
		expectedLoggedError: boolean;
	}>([
		{
			name: "a successful generation records no failure",
			generate: async () => ({
				status: "ok",
				manualId: "manual-1" as never,
				manualVersionNumber: 2,
			}),
			expectedResult: {
				status: "ok",
				manualId: "manual-1" as never,
				manualVersionNumber: 2,
			},
			expectedSavedReason: null,
			expectedLoggedError: false,
		},
		{
			name: "a generation error result is recorded with its reason",
			generate: async () => ({ status: "error", reason: "noOccurrences" }),
			expectedResult: { status: "error", reason: "noOccurrences" },
			expectedSavedReason: "noOccurrences",
			expectedLoggedError: true,
		},
		{
			name: "a thrown error is recorded as unexpectedError and logged",
			generate: async () => {
				throw new Error("OpenAI responses request failed with status 500");
			},
			expectedResult: { status: "error", reason: "unexpectedError" },
			expectedSavedReason: "unexpectedError",
			expectedLoggedError: true,
		},
	])(
		"$name",
		async ({
			generate,
			expectedResult,
			expectedSavedReason,
			expectedLoggedError,
		}) => {
			const { deps, savedFailures, loggedErrors } = createFakes(generate);
			const result = await manualGenerationRun(deps)(input);
			expect(result).toEqual(expectedResult);
			expect(savedFailures.map((failure) => failure.reason)).toEqual(
				expectedSavedReason === null ? [] : [expectedSavedReason],
			);
			expect(loggedErrors.length > 0).toBe(expectedLoggedError);
			if (expectedLoggedError) {
				expect(loggedErrors[0]).toContain(
					"Manual generation failed for work work-1 (feedback):",
				);
				expect(loggedErrors[0]).toContain(
					expectedResult.status === "error" ? expectedResult.reason : "",
				);
			}
		},
	);

	it("records the trigger and the work of a failure", async () => {
		const { deps, savedFailures } = createFakes(async () => ({
			status: "error",
			reason: "dailyLimitReached",
		}));
		await manualGenerationRun(deps)(input);
		expect(savedFailures).toEqual([
			{
				failureId: "failure-1",
				workId: "work-1",
				trigger: "feedback",
				reason: "dailyLimitReached",
				occurredAt: "2026-12-26T03:00:00Z",
			},
		]);
	});

	it("does not save or log a skipped generation", async () => {
		const { deps, savedFailures, loggedErrors } = createFakes(async () => ({
			status: "skipped",
			reason: "manualExists",
		}));

		await expect(manualGenerationRun(deps)(input)).resolves.toEqual({
			status: "skipped",
			reason: "manualExists",
		});
		expect(savedFailures).toEqual([]);
		expect(loggedErrors).toEqual([]);
	});
});
