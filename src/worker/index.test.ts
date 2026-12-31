import { beforeEach, describe, expect, it, vi } from "vitest";
import worker from "./index";

const workListRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const recordingRequest = vi.hoisted(() => vi.fn());
const manualRequest = vi.hoisted(() => vi.fn());
const captureStorageFactory = vi.hoisted(() => vi.fn());
const sharingRoute = vi.hoisted(() => vi.fn());
vi.mock("../adapter/endpoint/workList/workListEndpoint", () => ({
	handleWorkListRequest: workListRequest,
}));
vi.mock("../adapter/endpoint/recording/recordingEndpoint", () => ({
	handleRecordingRequest: recordingRequest,
}));
vi.mock("../adapter/endpoint/manual/manualEndpoint", () => ({
	handleManualRequest: manualRequest,
}));
vi.mock("./manualEndpointDependencies", () => ({
	createManualEndpointDependencies: vi.fn(() => ({})),
}));
vi.mock("../adapter/storage/R2RecordingCaptureStorage", () => ({
	createR2RecordingCaptureStorage: captureStorageFactory,
}));
vi.mock("./sharingRoutes", () => ({
	handleSharingRoute: sharingRoute,
}));

type AssetsBinding = {
	fetch(request: Request): Promise<Response>;
};

const createAssetsEnvironment = (assets: AssetsBinding) =>
	({ ASSETS: assets }) as Parameters<typeof worker.fetch>[1];

describe("worker health and not-found routes", () => {
	it("returns the same disabled settings response as an unknown API route", async () => {
		const environment = {
			FEATURE_FLAGS: "e2e-base",
		};
		const settingsResponse = await worker.fetch(
			new Request("https://example.test/api/settings"),
			environment,
		);
		const unknownResponse = await worker.fetch(
			new Request("https://example.test/api/unknown"),
			environment,
		);

		expect({
			status: settingsResponse.status,
			contentType: settingsResponse.headers.get("content-type"),
			body: await settingsResponse.text(),
		}).toEqual({
			status: unknownResponse.status,
			contentType: unknownResponse.headers.get("content-type"),
			body: await unknownResponse.text(),
		});
	});

	it("rejects a scheduled invocation when required bindings are missing", async () => {
		const scheduled = (
			worker as typeof worker & {
				scheduled(
					controller: { scheduledTime: number },
					environment: unknown,
				): Promise<void>;
			}
		).scheduled;

		await expect(
			scheduled({ scheduledTime: Date.parse("2026-12-23T20:00:00Z") }, {}),
		).rejects.toThrow();
	});

	it("dispatches work-sharing requests to the sharing handler", async () => {
		sharingRoute.mockResolvedValue(
			Response.json({ error: "unauthorized" }, { status: 401 }),
		);

		const response = await worker.fetch(
			new Request("https://example.test/api/work-sharing-requests", {
				method: "GET",
			}),
			{
				DB: {} as never,
				viewerResolver: async () => null,
				FEATURE_FLAGS: "work-sharing",
			},
		);

		expect(response.status).toBe(401);
		await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
		expect(sharingRoute).toHaveBeenCalled();
	});

	it.each([
		{
			label: "request route, feature flags undefined",
			path: "/api/work-sharing-requests",
			FEATURE_FLAGS: undefined,
			expectedStatus: 404,
			expectedSharingCalled: false,
		},
		{
			label: "request route, feature flag absent",
			path: "/api/work-sharing-requests",
			FEATURE_FLAGS: "e2e-base",
			expectedStatus: 404,
			expectedSharingCalled: false,
		},
		{
			label: "request route, feature flag enabled",
			path: "/api/work-sharing-requests",
			FEATURE_FLAGS: "e2e-base,work-sharing",
			expectedStatus: 401,
			expectedSharingCalled: true,
		},
		{
			label: "session route, feature flag absent",
			path: "/api/work-sharing-sessions/session-1/messages",
			FEATURE_FLAGS: "e2e-base",
			expectedStatus: 404,
			expectedSharingCalled: false,
		},
		{
			label: "session route, feature flag enabled",
			path: "/api/work-sharing-sessions/session-1/messages",
			FEATURE_FLAGS: "work-sharing",
			expectedStatus: 401,
			expectedSharingCalled: true,
		},
	])(
		"gates the sharing routes by FEATURE_FLAGS ($label)",
		async ({ path, FEATURE_FLAGS, expectedStatus, expectedSharingCalled }) => {
			sharingRoute.mockClear();
			sharingRoute.mockResolvedValue(
				Response.json({ error: "unauthorized" }, { status: 401 }),
			);

			const response = await worker.fetch(
				new Request(`https://example.test${path}`, { method: "POST" }),
				{
					DB: {} as never,
					viewerResolver: async () => null,
					FEATURE_FLAGS,
				},
			);

			expect(response.status).toBe(expectedStatus);
			expect(sharingRoute).toHaveBeenCalledTimes(expectedSharingCalled ? 1 : 0);
		},
	);

	it.each([
		{ FEATURE_FLAGS: undefined, expected: [] },
		{
			FEATURE_FLAGS: "e2e-base, work-sharing",
			expected: ["e2e-base", "work-sharing"],
		},
	])(
		"returns enabled feature flags without authentication",
		async ({ FEATURE_FLAGS, expected }) => {
			const response = await worker.fetch(
				new Request("https://example.test/api/feature-flags"),
				{ FEATURE_FLAGS },
			);
			expect(response.status).toBe(200);
			await expect(response.json()).resolves.toEqual({
				enabledFeatureFlags: expected,
			});
		},
	);

	it("dispatches manual API requests with the R2-backed dependencies", async () => {
		const manualResponse = Response.json([{ manualId: "manual-1" }]);
		manualRequest.mockResolvedValue(manualResponse);
		workListRequest.mockReset().mockResolvedValue(null);
		recordingRequest.mockReset().mockResolvedValue(null);
		const database = {};
		const recordings = {};
		const viewerResolver = vi.fn();
		const response = await worker.fetch(
			new Request("https://example.test/api/manuals"),
			{
				DB: database as never,
				RECORDINGS: recordings,
				FEATURE_FLAGS: "manual",
				viewerResolver,
				userDirectory: {} as never,
				OPENAI_API_KEY: "test-key",
			},
		);
		expect(response).toBe(manualResponse);
		expect(manualRequest).toHaveBeenCalledWith(
			expect.any(Request),
			expect.any(Object),
		);
	});

	it("does not dispatch manual routes when the manual flag is disabled", async () => {
		workListRequest.mockReset().mockResolvedValue(null);
		recordingRequest.mockReset().mockResolvedValue(null);
		manualRequest.mockReset();
		const response = await worker.fetch(
			new Request("https://example.test/api/manuals"),
			{ DB: {} as never, RECORDINGS: {}, FEATURE_FLAGS: "e2e-base" },
		);
		expect(response.status).toBe(404);
		expect(manualRequest).not.toHaveBeenCalled();
	});

	it.each([
		{ featureFlags: undefined, expectedStatus: 404 },
		{ featureFlags: "e2e-base", expectedStatus: 404 },
		{ featureFlags: "work-sharing", expectedStatus: 404 },
		{ featureFlags: "work-list", expectedStatus: 200 },
	])(
		"gates the work list route by FEATURE_FLAGS ($featureFlags)",
		async ({ featureFlags, expectedStatus }) => {
			workListRequest
				.mockReset()
				.mockResolvedValue(Response.json({ status: "pending" }));
			const response = await worker.fetch(
				new Request("https://example.test/api/works", { method: "GET" }),
				{
					DB: {} as never,
					FEATURE_FLAGS: featureFlags,
					viewerResolver: vi.fn().mockResolvedValue(null),
					userDirectory: {} as never,
				},
			);

			expect(response.status).toBe(expectedStatus);
			if (expectedStatus === 404) {
				await expect(response.json()).resolves.toEqual({ error: "notFound" });
			}
			expect(workListRequest).toHaveBeenCalledTimes(
				expectedStatus === 200 ? 1 : 0,
			);
		},
	);

	it.each([
		{
			path: "/api/health",
			expectedStatus: 200,
			expectedBody: { status: "ok" },
		},
		{
			path: "/no-such-path",
			expectedStatus: 404,
			expectedBody: undefined,
		},
	])(
		"returns the expected result for $path",
		async ({ path, expectedStatus, expectedBody }) => {
			const response = await worker.fetch(
				new Request(`https://example.test${path}`, { method: "GET" }),
				{},
			);

			expect(response.status).toBe(expectedStatus);
			if (expectedBody) {
				await expect(response.json()).resolves.toEqual(expectedBody);
			}
		},
	);

	it("returns a JSON content type for the health route", async () => {
		const response = await worker.fetch(
			new Request("https://example.test/api/health", { method: "GET" }),
			{},
		);

		expect(response.headers.get("content-type")).toMatch(/^application\/json/);
	});

	it("routes the work list with DB without requiring the recordings bucket", async () => {
		workListRequest.mockResolvedValue(
			Response.json({
				status: "pending",
				recordedDayCount: 1,
				requiredDayCount: 3,
			}),
		);
		const viewerResolver = vi.fn().mockResolvedValue(null);
		const userDirectory = {};
		const database = {};

		const response = await worker.fetch(
			new Request("https://example.test/api/works"),
			{
				DB: database as never,
				FEATURE_FLAGS: "work-list",
				viewerResolver,
				userDirectory: userDirectory as never,
			},
		);

		expect(response.status).toBe(200);
		expect(workListRequest).toHaveBeenCalledWith(
			expect.any(Request),
			expect.objectContaining({ viewerResolver, userDirectory }),
		);
	});

	it("passes the recordings bucket to the capture storage and recording endpoint", async () => {
		const recordings = {};
		const captureStorage = {};
		const responseFromRecording = Response.json({ status: "ok" });
		workListRequest.mockReset().mockResolvedValue(null);
		captureStorageFactory.mockReturnValue(captureStorage);
		recordingRequest.mockResolvedValue(responseFromRecording);
		const viewerResolver = vi.fn().mockResolvedValue(null);
		const userDirectory = {};
		const database = {};

		const response = await worker.fetch(
			new Request("https://example.test/api/recordings"),
			{
				DB: database as never,
				RECORDINGS: recordings,
				FEATURE_FLAGS: "recording",
				viewerResolver,
				userDirectory: userDirectory as never,
			},
		);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
		expect(captureStorageFactory).toHaveBeenCalledWith(recordings);
		expect(recordingRequest).toHaveBeenCalledWith(
			expect.any(Request),
			expect.objectContaining({ recordingCaptureStorage: captureStorage }),
		);
	});

	it("does not route recording requests while the recording feature flag is off", async () => {
		workListRequest.mockReset().mockResolvedValue(null);
		recordingRequest.mockReset();
		const response = await worker.fetch(
			new Request("https://example.test/api/recordings"),
			{
				DB: {} as never,
				RECORDINGS: {},
				FEATURE_FLAGS: "e2e-base",
				viewerResolver: vi.fn().mockResolvedValue(null),
				userDirectory: {} as never,
			},
		);

		expect(response.status).toBe(404);
		expect(recordingRequest).not.toHaveBeenCalled();
	});

	it.each([
		{ featureFlags: "recording", expectedStatus: 200, called: true },
		{ featureFlags: "e2e-base", expectedStatus: 404, called: false },
	])(
		"gates recording work occurrence routes by the recording feature flag",
		async ({ featureFlags, expectedStatus, called }) => {
			recordingRequest
				.mockReset()
				.mockResolvedValue(Response.json({ status: "ok" }));
			const response = await worker.fetch(
				new Request(
					"https://example.test/api/recordings/recording/work-occurrences",
				),
				{
					DB: {} as never,
					RECORDINGS: {},
					FEATURE_FLAGS: featureFlags,
					viewerResolver: vi.fn().mockResolvedValue(null),
					userDirectory: {} as never,
				},
			);

			expect(response.status).toBe(expectedStatus);
			expect(recordingRequest).toHaveBeenCalledTimes(called ? 1 : 0);
		},
	);

	it("keeps recording requests not configured without a recordings bucket as not found", async () => {
		workListRequest.mockReset().mockResolvedValue(null);
		const response = await worker.fetch(
			new Request("https://example.test/api/recordings", { method: "GET" }),
			{ DB: {} as never, viewerResolver: vi.fn(), userDirectory: {} as never },
		);

		expect(response.status).toBe(404);
	});
});

describe("worker asset routes", () => {
	it.each(["/", "/some/page"])(
		"serves the web app for %s through the assets binding",
		async (path) => {
			const requestUrl = `https://example.test${path}`;
			const fetch = vi.fn<AssetsBinding["fetch"]>(
				async () => new Response("<html>app</html>", { status: 200 }),
			);
			const response = await worker.fetch(
				new Request(requestUrl, { method: "GET" }),
				createAssetsEnvironment({ fetch }),
			);

			expect(response.status).toBe(200);
			await expect(response.text()).resolves.toBe("<html>app</html>");
			expect(fetch).toHaveBeenCalledTimes(1);
			expect(fetch.mock.calls[0]?.[0].url).toBe(requestUrl);
		},
	);

	it("does not serve an unknown API path through the assets binding", async () => {
		const fetch = vi.fn<AssetsBinding["fetch"]>(
			async () => new Response("<html>app</html>", { status: 200 }),
		);
		const response = await worker.fetch(
			new Request("https://example.test/api/unknown", { method: "GET" }),
			createAssetsEnvironment({ fetch }),
		);

		expect(response.status).toBe(404);
		expect(fetch).not.toHaveBeenCalled();
	});

	it("does not serve the health API through the assets binding", async () => {
		const fetch = vi.fn<AssetsBinding["fetch"]>(
			async () => new Response("<html>app</html>", { status: 200 }),
		);
		const response = await worker.fetch(
			new Request("https://example.test/api/health", { method: "GET" }),
			createAssetsEnvironment({ fetch }),
		);

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toEqual({ status: "ok" });
		expect(fetch).not.toHaveBeenCalled();
	});

	it.each([{ path: "/", expectedStatus: 404 }])(
		"keeps returning $expectedStatus for $path without an assets binding",
		async ({ path, expectedStatus }) => {
			const response = await worker.fetch(
				new Request(`https://example.test${path}`, { method: "GET" }),
				{},
			);

			expect(response.status).toBe(expectedStatus);
		},
	);
});

describe("attempt limit bindings", () => {
	it("refuses a sign-in over the address limit before reaching the database", async () => {
		const database = {};
		const response = await worker.fetch(
			new Request("https://example.test/api/sessions", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"cf-connecting-ip": "203.0.113.7",
				},
				body: JSON.stringify({
					loginEmail: "alice@example.com",
					password: "password",
				}),
			}),
			{
				DB: database as never,
				LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT: {
					limit: vi.fn(async () => ({ success: true })),
				},
				LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT: {
					limit: vi.fn(async () => ({ success: false })),
				},
			} as never,
		);
		expect(response.status).toBe(429);
		expect(await response.json()).toEqual({ error: "rateLimited" });
	});

	it("passes a sharing message limiter to the sharing route when its binding is present", async () => {
		sharingRoute.mockResolvedValueOnce(Response.json({}));
		const limit = vi.fn(async () => ({ success: true }));
		await worker.fetch(
			new Request("https://example.test/api/work-sharing-requests"),
			{
				DB: {} as never,
				FEATURE_FLAGS: "work-sharing",
				SHARING_MESSAGE_RATE_LIMIT: { limit },
			} as never,
		);
		const deps = sharingRoute.mock.calls.at(-1)?.[1] as {
			sharingMessageRateLimiter?: {
				isWithinLimit(key: string): Promise<boolean>;
			};
		};
		expect(await deps.sharingMessageRateLimiter?.isWithinLimit("user:1")).toBe(
			true,
		);
		expect(limit).toHaveBeenCalledWith({ key: "user:1" });
	});
});

describe("worker inquiry routes gated by the work-note flag", () => {
	beforeEach(() => {
		workListRequest.mockResolvedValue(null);
	});
	const viewer = { userId: "user-1", tenantId: "tenant-1" } as never;
	const inquiryRequest = () =>
		new Request("https://example.test/api/inquiries?limit=1", {
			method: "GET",
		});

	it("returns 404 for inquiry paths while work-note is off", async () => {
		const response = await worker.fetch(inquiryRequest(), {
			FEATURE_FLAGS: "",
			DB: {} as never,
			RECORDINGS: {} as never,
			viewerResolver: async () => viewer,
		} as never);
		expect(response.status).toBe(404);
	});

	it("returns 404 for inquiry paths when no recordings bucket is bound", async () => {
		const response = await worker.fetch(inquiryRequest(), {
			FEATURE_FLAGS: "work-note",
			DB: {} as never,
			viewerResolver: async () => viewer,
		} as never);
		expect(response.status).toBe(404);
	});

	it("passes an inquiry path to the inquiry endpoint while work-note is on", async () => {
		const response = await worker.fetch(inquiryRequest(), {
			FEATURE_FLAGS: "work-note",
			DB: {} as never,
			RECORDINGS: {} as never,
			viewerResolver: async () => null,
		} as never);
		expect(response.status).toBe(401);
	});
});
