import { describe, expect, it, vi } from "vitest";
import worker from "./index";
const workListRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const recordingRequest = vi.hoisted(() => vi.fn());
const manualRequest = vi.hoisted(() => vi.fn());
const captureStorageFactory = vi.hoisted(() => vi.fn());
const sharingRoute = vi.hoisted(() => vi.fn());
const auditLogRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const applicationRequest = vi.hoisted(() =>
	vi.fn().mockResolvedValue(Response.json({ status: "ok" })),
);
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
vi.mock("../adapter/endpoint/auditLog/auditLogEndpoint", () => ({
	handleAuditLogRequest: auditLogRequest,
}));
vi.mock("../application/handleRequest", () => ({
	handleRequest: applicationRequest,
}));
vi.mock("../domain/account/hashPassword", () => ({
	verifyPassword: vi.fn().mockResolvedValue(true),
}));

type AssetsBinding = {
	fetch(request: Request): Promise<Response>;
};

const createAssetsEnvironment = (assets: AssetsBinding) =>
	({ ASSETS: assets }) as Parameters<typeof worker.fetch>[1];

describe("worker health and not-found routes", () => {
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

describe("audit-log feature flag integration", () => {
	it("returns 404 and does not save when audit-log is off", async () => {
		const queries: string[] = [];
		const database = {
			prepare(query: string) {
				queries.push(query);
				const statement = {
					bind: () => statement,
					all: async () => ({ results: [] }),
					first: async () => null,
					run: async () => undefined,
				};
				return statement;
			},
		};
		const response = await worker.fetch(
			new Request("https://example.test/api/audit-logs"),
			{
				DB: database as never,
				FEATURE_FLAGS: "",
				viewerResolver: async () => null,
			} as never,
		);
		expect(response.status).toBe(404);
		expect(queries.some((query) => query.includes("audit_log_entries"))).toBe(
			false,
		);
		expect(auditLogRequest).not.toHaveBeenCalled();
	});

	it("routes the audit-log endpoint only when the flag is on", async () => {
		auditLogRequest
			.mockReset()
			.mockResolvedValue(
				Response.json({ entries: [], operations: [], actors: [] }),
			);
		const response = await worker.fetch(
			new Request("https://example.test/api/audit-logs"),
			{
				DB: {} as never,
				FEATURE_FLAGS: "audit-log",
				viewerResolver: async () => null,
			} as never,
		);
		expect(response.status).toBe(200);
		expect(auditLogRequest).toHaveBeenCalledWith(
			expect.any(Request),
			expect.objectContaining({ auditLogEntryRepository: expect.any(Object) }),
		);
	});

	it("records an authenticated data-changing request when the flag is on", async () => {
		const statements: { query: string; values: unknown[] }[] = [];
		const database = {
			prepare(query: string) {
				const statement = {
					bind(...values: unknown[]) {
						statements.push({ query, values });
						return statement;
					},
					all: async () => ({ results: [] }),
					first: async () => null,
					run: async () => undefined,
				};
				return statement;
			},
		};
		auditLogRequest.mockReset().mockResolvedValue(null);
		applicationRequest
			.mockReset()
			.mockResolvedValue(new Response(null, { status: 201 }));
		const viewer = {
			userId: "user-1",
			tenantId: "tenant-1",
			roleIds: [],
			displayName: "Owner",
			loginEmail: "owner@example.com",
			userOrganizationPositions: [],
			accountStatus: "active",
		};
		const response = await worker.fetch(
			new Request("https://example.test/api/users", { method: "POST" }),
			{
				DB: database as never,
				FEATURE_FLAGS: "audit-log",
				viewerResolver: async () => viewer,
				userDirectory: {} as never,
			} as never,
		);
		expect(response.status).toBe(201);
		expect(
			statements.some(({ query }) =>
				query.includes("INSERT INTO audit_log_entries"),
			),
		).toBe(true);
	});

	it("does not persist login credentials or second-factor codes in an audit row", async () => {
		const statements: { query: string; values: unknown[] }[] = [];
		const database = {
			prepare(query: string) {
				const statement = {
					bind(...values: unknown[]) {
						statements.push({ query, values });
						return statement;
					},
					all: async () => ({ results: [] }),
					first: async () =>
						query.includes("SELECT * FROM users")
							? {
									user_id: "user-1",
									tenant_id: "tenant-1",
									display_name: "Owner",
									login_email: "owner@example.com",
									password_hash: "stored-hash",
									account_status: "active",
								}
							: null,
					run: async () => undefined,
				};
				return statement;
			},
		};
		auditLogRequest.mockReset().mockResolvedValue(null);
		workListRequest.mockReset().mockResolvedValue(null);
		recordingRequest.mockReset().mockResolvedValue(null);
		const { handleRequest } = await vi.importActual<
			typeof import("../application/handleRequest")
		>("../application/handleRequest");
		applicationRequest.mockReset().mockImplementation(handleRequest);
		const response = await worker.fetch(
			new Request("https://example.test/api/sessions", {
				method: "POST",
				body: JSON.stringify({
					loginEmail: "owner@example.com",
					password: "password-value",
					oneTimeCode: "one-time-code-value",
				}),
				headers: { "content-type": "application/json" },
			}),
			{
				DB: database as never,
				FEATURE_FLAGS: "audit-log",
				viewerResolver: async () => ({
					userId: "user-1",
					tenantId: "tenant-1",
					roleIds: [],
					displayName: "Owner",
					loginEmail: "owner@example.com",
					userOrganizationPositions: [],
					accountStatus: "active",
				}),
				userDirectory: {} as never,
			} as never,
		);
		expect(response.status).toBe(201);
		const auditStatement = statements.find(({ query }) =>
			query.includes("INSERT INTO audit_log_entries"),
		);
		expect(auditStatement).toBeDefined();
		expect(
			statements.filter(({ query }) =>
				query.includes("INSERT INTO audit_log_entries"),
			),
		).toHaveLength(1);
		expect(auditStatement?.values).not.toContain("password-value");
		expect(auditStatement?.values).not.toContain("one-time-code-value");
	});
});
