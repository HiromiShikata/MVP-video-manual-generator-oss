import { describe, expect, it, vi } from "vitest";
import { createManualEndpointDependencies } from "./manualEndpointDependencies";

const instances = vi.hoisted(() => ({
	lookup: {},
	recordingIndex: {},
	repository: {},
	sourceReader: {},
	summary: {},
	usage: {},
	documentStore: {},
	videoStore: {},
	generate: vi.fn(),
}));

vi.mock("../adapter/d1/D1ManualLookup", () => ({
	D1ManualLookup: function D1ManualLookup() {
		return instances.lookup;
	},
}));
vi.mock("../adapter/d1/D1ManualRecordingIndex", () => ({
	D1ManualRecordingIndex: function D1ManualRecordingIndex() {
		return instances.recordingIndex;
	},
}));
vi.mock("../adapter/d1/D1ManualRepository", () => ({
	D1ManualRepository: function D1ManualRepository() {
		return instances.repository;
	},
}));
vi.mock("../adapter/d1/D1ManualSourceReader", () => ({
	D1ManualSourceReader: function D1ManualSourceReader() {
		return instances.sourceReader;
	},
}));
vi.mock("../adapter/d1/D1ManualSummaryRepository", () => ({
	D1ManualSummaryRepository: function D1ManualSummaryRepository() {
		return instances.summary;
	},
}));
vi.mock("../adapter/d1/D1UsageCountRepository", () => ({
	D1UsageCountRepository: function D1UsageCountRepository() {
		return instances.usage;
	},
}));
vi.mock("../adapter/r2/R2ManualDocumentStore", () => ({
	createR2ManualDocumentStore: vi.fn(() => instances.documentStore),
}));
vi.mock("../adapter/storage/R2ManualVideoStorage", () => ({
	createR2ManualVideoStorage: vi.fn(() => instances.videoStore),
}));
vi.mock("../usecase/manual/manualGenerate", () => ({
	manualGenerate: vi.fn(() => instances.generate),
}));

describe("createManualEndpointDependencies", () => {
	it("connects D1, R2, viewer, clock, and generation dependencies", async () => {
		const viewerResolver = vi.fn();
		const userDirectory = {} as never;
		const featureFlags = new Set(["user-edit"]);
		const now = vi.fn(() => "2026-12-24T00:00:00Z" as never);
		const dependencies = createManualEndpointDependencies({
			database: {} as never,
			recordingsBucket: {},
			openAiApiKey: "key-for-test",
			viewerResolver,
			now,
			runInBackground: vi.fn(),
			userDirectory,
			featureFlags,
		});

		expect(dependencies.viewerResolver).toBe(viewerResolver);
		expect(dependencies.userDirectory).toBe(userDirectory);
		expect(dependencies.featureFlags).toBe(featureFlags);
		expect(dependencies.manualLookup).toBe(instances.lookup);
		expect(dependencies.manualRecordingIndex).toBe(instances.recordingIndex);
		expect(dependencies.manualDocumentStore).toBe(instances.documentStore);
		expect(dependencies.manualVideoStore).toBe(instances.videoStore);
		expect(dependencies.manualVideoReader).toBe(instances.videoStore);
		expect(dependencies.manualClock.now()).toBe("2026-12-24T00:00:00Z");
		instances.generate.mockResolvedValueOnce({
			status: "ok",
			manualId: "manual-1",
			manualVersionNumber: 1,
		});
		await expect(dependencies.manualGenerate({} as never)).resolves.toEqual({
			status: "ok",
			manualId: "manual-1",
			manualVersionNumber: 1,
		});
	});

	it("refuses generation when the OpenAI key is unavailable", async () => {
		const dependencies = createManualEndpointDependencies({
			database: {} as never,
			recordingsBucket: {},
			openAiApiKey: undefined,
			viewerResolver: vi.fn(),
			now: vi.fn(() => "2026-12-24T00:00:00Z" as never),
			userDirectory: {} as never,
			featureFlags: new Set<string>(),
			runInBackground: vi.fn(),
		});
		await expect(dependencies.manualGenerate({} as never)).rejects.toThrow(
			"OPENAI_API_KEY is not configured",
		);
	});
});
