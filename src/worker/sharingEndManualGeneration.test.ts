import { describe, expect, it, vi } from "vitest";
import type { WorkerEnvironment } from "./environment";
import { createSharingEndManualGeneration } from "./sharingEndManualGeneration";

const { createRunner, runner } = vi.hoisted(() => ({
	createRunner: vi.fn(),
	runner: vi.fn(async () => ({ status: "skipped" })),
}));

vi.mock("./manualEndpointDependencies", () => ({
	createManualGenerationRunner: createRunner.mockReturnValue(runner),
}));

describe("createSharingEndManualGeneration", () => {
	it.each([
		{
			name: "is not wired when the database binding is missing",
			environment: { RECORDINGS: {} } as unknown as WorkerEnvironment,
			wired: false,
		},
		{
			name: "is not wired when the recordings binding is missing",
			environment: { DB: {} } as unknown as WorkerEnvironment,
			wired: false,
		},
		{
			name: "runs a sharing-end generation that creates only and never counts",
			environment: {
				DB: {},
				RECORDINGS: {},
				OPENAI_API_KEY: "key-for-test",
			} as unknown as WorkerEnvironment,
			wired: true,
		},
	])("$name", async ({ environment, wired }) => {
		createRunner.mockClear();
		runner.mockClear();
		const start = createSharingEndManualGeneration(environment);
		expect(start !== undefined).toBe(wired);
		if (start === undefined) return;
		await start({ workId: "work-1", requestedByUserId: "user-1" as never });
		expect(runner).toHaveBeenCalledWith({
			workId: "work-1",
			requestedByUserId: "user-1",
			trigger: "sharingEnd",
			countRegeneration: false,
			createOnly: true,
		});
	});

	it.each([
		{ name: "enabled", stepScenesEnabled: true },
		{ name: "disabled", stepScenesEnabled: false },
	])(
		"passes the $name step-scenes setting to the sharing-end generation runner",
		async ({ stepScenesEnabled }) => {
			createRunner.mockClear();
			runner.mockClear();
			const environment = {
				DB: {},
				RECORDINGS: {},
				OPENAI_API_KEY: "key-for-test",
			} as unknown as WorkerEnvironment;

			const start = createSharingEndManualGeneration(
				environment,
				stepScenesEnabled,
			);
			expect(start).toBeDefined();
			const result = await start?.({
				workId: "work-1",
				requestedByUserId: "user-1" as never,
			});

			if (stepScenesEnabled) {
				expect(createRunner).toHaveBeenCalledWith(
					expect.objectContaining({ stepScenesEnabled }),
				);
			}
			expect(result).not.toHaveProperty("status", "noRecordingFrames");
			expect(runner).toHaveBeenCalledWith({
				workId: "work-1",
				requestedByUserId: "user-1",
				trigger: "sharingEnd",
				countRegeneration: false,
				createOnly: true,
			});
		},
	);
});
