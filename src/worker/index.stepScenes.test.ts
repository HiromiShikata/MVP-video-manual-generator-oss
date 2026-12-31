import { beforeEach, describe, expect, it, vi } from "vitest";
import worker from "./index";

const createSharingEndManualGeneration = vi.hoisted(() =>
	vi.fn(() => undefined),
);
const createManualEndpointDependencies = vi.hoisted(() => vi.fn(() => ({})));
const handleManualRequest = vi.hoisted(() =>
	vi.fn(() => Promise.resolve(Response.json([]))),
);
const handleSharingRoute = vi.hoisted(() =>
	vi.fn(() => Promise.resolve(Response.json({ ok: true }))),
);
vi.mock("./sharingEndManualGeneration", () => ({
	createSharingEndManualGeneration,
}));
vi.mock("./manualEndpointDependencies", () => ({
	createManualEndpointDependencies,
}));
vi.mock("../adapter/endpoint/manual/manualEndpoint", () => ({
	handleManualRequest,
}));
vi.mock("./sharingRoutes", () => ({ handleSharingRoute }));

describe("worker passes the manual-step-scenes flag to manual generation", () => {
	beforeEach(() => {
		createSharingEndManualGeneration.mockClear();
		createManualEndpointDependencies.mockClear();
		handleManualRequest.mockClear();
		handleSharingRoute.mockClear();
	});

	it.each([
		{ FEATURE_FLAGS: "manual,manual-step-scenes", expected: true },
		{ FEATURE_FLAGS: "manual", expected: false },
	])(
		"gives the sharing-end generation stepScenesEnabled=$expected for FEATURE_FLAGS $FEATURE_FLAGS",
		async ({ FEATURE_FLAGS, expected }) => {
			await worker.fetch(
				new Request("https://example.test/api/work-sharing-requests"),
				{
					DB: {} as never,
					RECORDINGS: {} as never,
					viewerResolver: async () => null,
					FEATURE_FLAGS: `work-sharing,${FEATURE_FLAGS}`,
				},
			);
			expect(createSharingEndManualGeneration).toHaveBeenCalledWith(
				expect.any(Object),
				expected,
			);
		},
	);

	it.each([
		{ FEATURE_FLAGS: "manual,manual-step-scenes", expected: true },
		{ FEATURE_FLAGS: "manual", expected: false },
	])(
		"gives the manual dependencies stepScenesEnabled=$expected for FEATURE_FLAGS $FEATURE_FLAGS",
		async ({ FEATURE_FLAGS, expected }) => {
			await worker.fetch(new Request("https://example.test/api/manuals"), {
				DB: {} as never,
				RECORDINGS: {} as never,
				viewerResolver: async () => null,
				FEATURE_FLAGS,
				OPENAI_API_KEY: "test-key",
			});
			expect(createManualEndpointDependencies).toHaveBeenCalledWith(
				expect.objectContaining({ stepScenesEnabled: expected }),
			);
		},
	);
});
