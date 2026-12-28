import { describe, expect, it, vi } from "vitest";
import type { WorkerEnvironment } from "./environment";
import { createSharingEndManualGeneration } from "./sharingEndManualGeneration";

const runner = vi.hoisted(() => vi.fn(async () => ({ status: "skipped" })));

vi.mock("./manualEndpointDependencies", () => ({
	createManualGenerationRunner: vi.fn(() => runner),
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
});
