import { describe, expect, it, vi } from "vitest";

type HealthCheckModule = typeof import("./post-deploy-check.mjs");
const healthCheckModule = (await import(
	"./post-deploy-check.mjs"
)) as HealthCheckModule;

type Route = {
	status: number;
	body: string | Uint8Array;
	contentType: string;
	headers?: Record<string, string>;
};

function response(route: Route) {
	return new Response(route.body, {
		status: route.status,
		headers: { "content-type": route.contentType, ...route.headers },
	});
}

function fakeFetch(routes: Record<string, Route | Route[]>) {
	const calls: Array<[string, RequestInit | undefined]> = [];
	return {
		calls,
		fetch: async (url: string, init?: RequestInit) => {
			calls.push([url, init]);
			const route = routes[url];
			if (!route) return new Response(null, { status: 404 });
			if (Array.isArray(route)) {
				const next = route.shift() ?? route.at(-1);
				return next ? response(next) : new Response(null, { status: 404 });
			}
			return response(route);
		},
	};
}

const json = (body: string, status = 200): Route => ({
	status,
	body,
	contentType: "application/json",
});
const healthy = json('{"status":"ok"}');
const noWait = async () => {};
const credentials = { loginEmail: "check@example.test", password: "secret" };
const session: Route = {
	...json(
		'{"user":{"userId":"u1","displayName":"Check","tenantId":"t1"}}',
		201,
	),
	headers: { "set-cookie": "session=token; HttpOnly" },
};

describe("checkHealthResponse", () => {
	it.each([
		[200, "application/json", '{"status":"ok"}', { ok: true }],
		[
			201,
			"application/json",
			'{"status":"ok"}',
			{ ok: false, reason: "status" },
		],
		[
			200,
			"text/plain",
			'{"status":"ok"}',
			{ ok: false, reason: "content-type" },
		],
		[
			200,
			"application/json",
			'{"status":"not-ok"}',
			{ ok: false, reason: "body" },
		],
	])(
		"returns the expected result for %s",
		(status, contentType, body, expected) => {
			expect(
				healthCheckModule.checkHealthResponse(status, contentType, body),
			).toEqual(expected);
		},
	);
});

describe("checkMediaResponse", () => {
	it.each([
		[200, "video/webm", 1, { ok: true }],
		[404, "application/json", 0, { ok: false, reason: "status" }],
		[200, "text/html", 1, { ok: false, reason: "content-type" }],
		[200, "video/webm", 0, { ok: false, reason: "empty" }],
	])(
		"returns the expected result for %s",
		(status, contentType, byteLength, expected) => {
			expect(
				healthCheckModule.checkMediaResponse(status, contentType, byteLength),
			).toEqual(expected);
		},
	);
});

describe("checkBaselineRetained", () => {
	it.each([
		[null, ["r1"], { ok: true }],
		[null, [], { ok: true }],
		[["r1"], ["r2", "r1"], { ok: true }],
		[
			["r1", "r2"],
			["r1"],
			{ ok: false, reason: "dropped", missingIds: ["r2"] },
		],
		[[], [], { ok: true }],
	])("returns the retention result", (baselineIds, currentIds, expected) => {
		expect(
			healthCheckModule.checkBaselineRetained(baselineIds, currentIds),
		).toEqual(expected);
	});
});

describe("recordRecordingBaseline", () => {
	it("records null when the recordings API is absent", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/api/recordings": json("", 404),
		});
		expect(
			await healthCheckModule.recordRecordingBaseline("https://example.test", {
				fetch,
				wait: noWait,
			}),
		).toEqual({ ok: true, recordingIds: null });
	});

	it("requires credentials for an unauthenticated recordings API", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/api/recordings": json(
				'{"error":"unauthenticated"}',
				401,
			),
		});
		expect(
			await healthCheckModule.recordRecordingBaseline("https://example.test", {
				credentials: null,
				fetch,
				wait: noWait,
			}),
		).toEqual({ ok: false, reason: "missing-credentials" });
	});

	it("logs in and records recording ids", async () => {
		const { fetch, calls } = fakeFetch({
			"https://example.test/api/recordings": json(
				'{"error":"unauthenticated"}',
				401,
			),
			"https://example.test/api/sessions": session,
			"https://example.test/api/recordings?authenticated": json(
				'{"recordings":[{"recordingId":"r1","recordingStatus":"saved"}]}',
			),
		});
		const result = await healthCheckModule.recordRecordingBaseline(
			"https://example.test",
			{
				credentials,
				fetch: async (url, init) =>
					fetch(
						url === "https://example.test/api/recordings" && init?.headers
							? `${url}?authenticated`
							: url,
						init,
					),
				wait: noWait,
			},
		);
		expect(result).toEqual({ ok: true, recordingIds: ["r1"] });
		expect(calls[1]?.[1]).toMatchObject({
			method: "POST",
			body: JSON.stringify(credentials),
		});
	});

	it.each([
		[
			"session",
			{
				"https://example.test/api/recordings": json(
					'{"error":"unauthenticated"}',
					401,
				),
				"https://example.test/api/sessions": json("", 500),
			},
			"status",
		],
		[
			"recordings",
			{ "https://example.test/api/recordings": json('{"recordings":', 200) },
			"body",
		],
	])(
		"returns an error when the baseline %s request fails",
		async (_name, routes, reason) => {
			const { fetch } = fakeFetch(routes);
			expect(
				await healthCheckModule.recordRecordingBaseline(
					"https://example.test",
					{ credentials, fetch, wait: noWait },
				),
			).toEqual({ ok: false, reason });
		},
	);
});

describe("runPostDeployChecks", () => {
	it("checks health, login, absent recordings, and returns the absent result", async () => {
		const { fetch, calls } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": json(
				'{"error":"invalidCredentials"}',
				401,
			),
			"https://example.test/api/recordings": json("", 404),
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: null,
				fetch,
				wait: noWait,
			}),
		).toEqual({ ok: true, recordingsApi: "absent", listedRecordingCount: 0 });
		expect(calls[1]?.[1]).toMatchObject({
			method: "POST",
			body: JSON.stringify({
				loginEmail: "invalid@example.test",
				password: "invalid",
			}),
		});
	});

	it("fails health before later checks", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/api/health": json("", 500),
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: null,
				fetch,
				wait: noWait,
			}),
		).toMatchObject({ ok: false, failedCheck: "/api/health" });
	});

	it.each([
		["missing", json("", 404)],
		["status", json("", 500)],
		["body", json('{"error":"wrong"}', 401)],
	])("fails the login probe on %s", async (_reason, route) => {
		const { fetch } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": route,
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: null,
				fetch,
				wait: noWait,
			}),
		).toMatchObject({ ok: false, failedCheck: "/api/sessions" });
	});

	it("fails when recordings disappeared after a baseline existed", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": json(
				'{"error":"invalidCredentials"}',
				401,
			),
			"https://example.test/api/recordings": json("", 404),
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: ["r1"],
				fetch,
				wait: noWait,
			}),
		).toEqual({ ok: false, failedCheck: "/api/recordings", reason: "status" });
	});

	it("requires credentials for an unauthenticated recordings API", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": json(
				'{"error":"invalidCredentials"}',
				401,
			),
			"https://example.test/api/recordings": json(
				'{"error":"unauthenticated"}',
				401,
			),
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: null,
				credentials: null,
				fetch,
				wait: noWait,
			}),
		).toEqual({
			ok: false,
			failedCheck: "/api/recordings",
			reason: "missing-credentials",
		});
	});

	it("fails when recordings succeeds without a cookie", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": json(
				'{"error":"invalidCredentials"}',
				401,
			),
			"https://example.test/api/recordings": json('{"recordings":[]}'),
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: null,
				fetch,
				wait: noWait,
			}),
		).toEqual({
			ok: false,
			failedCheck: "/api/recordings",
			reason: "unauthenticated",
		});
	});

	it("logs in, retains the baseline, and checks saved recording video bytes", async () => {
		const { fetch, calls } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": [
				json('{"error":"invalidCredentials"}', 401),
				session,
			],
			"https://example.test/api/recordings": [
				json('{"error":"unauthenticated"}', 401),
				json(
					'{"recordings":[{"recordingId":"r1","recordingStatus":"saved"},{"recordingId":"r2","recordingStatus":"recording"}]}',
				),
			],
			"https://example.test/api/recordings/r1/video": {
				status: 200,
				body: new Uint8Array([1]),
				contentType: "video/webm",
			},
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: ["r1"],
				credentials,
				fetch,
				wait: noWait,
			}),
		).toEqual({ ok: true, recordingsApi: "listed", listedRecordingCount: 2 });
		expect(calls.at(-1)?.[1]).toMatchObject({
			headers: { cookie: "session=token" },
		});
	});

	it("fails when the authenticated session cannot be created", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": [
				json('{"error":"invalidCredentials"}', 401),
				json("", 500),
			],
			"https://example.test/api/recordings": json(
				'{"error":"unauthenticated"}',
				401,
			),
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: null,
				credentials,
				fetch,
				wait: noWait,
			}),
		).toMatchObject({ ok: false, failedCheck: "/api/sessions" });
	});

	it("accepts a saved recording with no segments", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": [
				json('{"error":"invalidCredentials"}', 401),
				session,
			],
			"https://example.test/api/recordings": [
				json('{"error":"unauthenticated"}', 401),
				json('{"recordings":[{"recordingId":"r1","recordingStatus":"saved"}]}'),
			],
			"https://example.test/api/recordings/r1/video": json(
				'{"error":"noSegments"}',
				404,
			),
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: [],
				credentials,
				fetch,
				wait: noWait,
			}),
		).toMatchObject({ ok: true, recordingsApi: "listed" });
	});

	it("fails when a saved recording video is not valid media", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": [
				json('{"error":"invalidCredentials"}', 401),
				session,
			],
			"https://example.test/api/recordings": [
				json('{"error":"unauthenticated"}', 401),
				json('{"recordings":[{"recordingId":"r1","recordingStatus":"saved"}]}'),
			],
			"https://example.test/api/recordings/r1/video": {
				status: 200,
				body: "<html>",
				contentType: "text/html",
			},
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: [],
				credentials,
				fetch,
				wait: noWait,
			}),
		).toMatchObject({ ok: false, failedCheck: "/api/recordings/r1/video" });
	});

	it.each([
		[
			"baseline",
			json('{"recordings":[{"recordingId":"r2","recordingStatus":"saved"}]}'),
			"recording baseline",
		],
		["recordings", json("", 500), "/api/recordings"],
	])("returns the %s error", async (_name, recordingsRoute, failedCheck) => {
		const { fetch } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": [
				json('{"error":"invalidCredentials"}', 401),
				session,
			],
			"https://example.test/api/recordings": [
				json('{"error":"unauthenticated"}', 401),
				recordingsRoute,
			],
		});
		const result = await healthCheckModule.runPostDeployChecks(
			"https://example.test",
			{ baselineRecordingIds: ["r1"], credentials, fetch, wait: noWait },
		);
		expect(result).toMatchObject({ ok: false, failedCheck });
	});

	it("retries a request and waits between attempts", async () => {
		const wait = vi.fn(noWait);
		const { fetch } = fakeFetch({
			"https://example.test/api/health": [json("", 500), healthy],
			"https://example.test/api/sessions": json(
				'{"error":"invalidCredentials"}',
				401,
			),
			"https://example.test/api/recordings": json("", 404),
		});
		expect(
			await healthCheckModule.runPostDeployChecks("https://example.test", {
				baselineRecordingIds: null,
				fetch,
				wait,
			}),
		).toMatchObject({ ok: true });
		expect(wait).toHaveBeenCalledWith(
			healthCheckModule.RETRY_INTERVAL_MILLISECONDS,
		);
	});
});

describe("runPreDeployChecks", () => {
	it("checks health, invalid login, and the HTML screen", async () => {
		const { fetch, calls } = fakeFetch({
			"https://example.test/api/health": healthy,
			"https://example.test/api/sessions": json(
				'{"error":"invalidCredentials"}',
				401,
			),
			"https://example.test/": {
				status: 200,
				body: "<main>ready</main>",
				contentType: "text/html",
			},
		});

		expect(
			await healthCheckModule.runPreDeployChecks("https://example.test", {
				fetch,
				wait: noWait,
			}),
		).toEqual({ ok: true });
		expect(calls).toEqual([
			["https://example.test/api/health", undefined],
			[
				"https://example.test/api/sessions",
				{
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						loginEmail: "invalid@example.test",
						password: "invalid",
					}),
				},
			],
			["https://example.test/", undefined],
		]);
	});

	it("retries a failed pre-deploy request and waits between attempts", async () => {
		const wait = vi.fn(noWait);
		const { fetch } = fakeFetch({
			"https://example.test/api/health": [json("", 500), healthy],
			"https://example.test/api/sessions": json(
				'{"error":"invalidCredentials"}',
				401,
			),
			"https://example.test/": {
				status: 200,
				body: "<main>ready</main>",
				contentType: "text/html",
			},
		});

		expect(
			await healthCheckModule.runPreDeployChecks("https://example.test", {
				fetch,
				wait,
			}),
		).toEqual({ ok: true });
		expect(wait).toHaveBeenCalledWith(
			healthCheckModule.RETRY_INTERVAL_MILLISECONDS,
		);
	});

	it.each([
		[
			"health status",
			{ "https://example.test/api/health": json("", 500) },
			"/api/health",
			"status",
		],
		[
			"health content type",
			{
				"https://example.test/api/health": {
					status: 200,
					body: '{"status":"ok"}',
					contentType: "text/plain",
				},
			},
			"/api/health",
			"content-type",
		],
		[
			"health body",
			{ "https://example.test/api/health": json('{"status":"not-ok"}') },
			"/api/health",
			"body",
		],
		[
			"session status",
			{
				"https://example.test/api/health": healthy,
				"https://example.test/api/sessions": json("", 500),
			},
			"/api/sessions",
			"status",
		],
		[
			"session content type",
			{
				"https://example.test/api/health": healthy,
				"https://example.test/api/sessions": {
					status: 401,
					body: '{"error":"invalidCredentials"}',
					contentType: "text/plain",
				},
			},
			"/api/sessions",
			"content-type",
		],
		[
			"session body",
			{
				"https://example.test/api/health": healthy,
				"https://example.test/api/sessions": json('{"error":"wrong"}', 401),
			},
			"/api/sessions",
			"body",
		],
		[
			"screen status",
			{
				"https://example.test/api/health": healthy,
				"https://example.test/api/sessions": json(
					'{"error":"invalidCredentials"}',
					401,
				),
				"https://example.test/": json("", 500),
			},
			"/",
			"status",
		],
		[
			"screen content type",
			{
				"https://example.test/api/health": healthy,
				"https://example.test/api/sessions": json(
					'{"error":"invalidCredentials"}',
					401,
				),
				"https://example.test/": json("<main>ready</main>"),
			},
			"/",
			"content-type",
		],
		[
			"screen body",
			{
				"https://example.test/api/health": healthy,
				"https://example.test/api/sessions": json(
					'{"error":"invalidCredentials"}',
					401,
				),
				"https://example.test/": {
					status: 200,
					body: "",
					contentType: "text/html",
				},
			},
			"/",
			"empty",
		],
	])(
		"returns the failure for %s",
		async (_name, routes, failedCheck, reason) => {
			const { fetch } = fakeFetch(routes);

			expect(
				await healthCheckModule.runPreDeployChecks("https://example.test", {
					fetch,
					wait: noWait,
				}),
			).toEqual({ ok: false, failedCheck, reason });
		},
	);
});

describe("checkServedBundle", () => {
	it("accepts the served asset set when it matches the built HTML", async () => {
		const { fetch, calls } = fakeFetch({
			"https://example.test/": {
				status: 200,
				body: '<script type="module" src="/assets/app.js"></script><link href="/assets/app.css" rel="stylesheet">',
				contentType: "text/html",
			},
		});

		expect(
			await healthCheckModule.checkServedBundle(
				"https://example.test",
				'<script src="/assets/app.js"></script><link rel="stylesheet" href="/assets/app.css">',
				{ fetch, wait: noWait },
			),
		).toEqual({ ok: true });
		expect(calls).toEqual([["https://example.test/", undefined]]);
	});

	it("returns stale-bundle with sorted expected and served assets after retries", async () => {
		const wait = vi.fn(noWait);
		const { fetch, calls } = fakeFetch({
			"https://example.test/": [
				{
					status: 200,
					body: '<script src="/assets/old.js"></script>',
					contentType: "text/html",
				},
			],
		});

		expect(
			await healthCheckModule.checkServedBundle(
				"https://example.test",
				'<link href="/assets/z.css" rel="stylesheet"><script src="/assets/a.js"></script>',
				{ fetch, wait },
			),
		).toEqual({
			ok: false,
			reason: "stale-bundle",
			expected: ["/assets/a.js", "/assets/z.css"],
			served: ["/assets/old.js"],
		});
		expect(calls).toHaveLength(healthCheckModule.MAX_ATTEMPTS);
		expect(wait).toHaveBeenCalledTimes(healthCheckModule.MAX_ATTEMPTS - 1);
	});

	it("returns no-built-assets without fetching", async () => {
		const fetch = vi.fn();

		expect(
			await healthCheckModule.checkServedBundle(
				"https://example.test",
				"<main>ready</main>",
				{ fetch, wait: noWait },
			),
		).toEqual({ ok: false, reason: "no-built-assets" });
		expect(fetch).not.toHaveBeenCalled();
	});

	it("treats a non-200 response as an empty served asset set", async () => {
		const { fetch } = fakeFetch({
			"https://example.test/": json("", 503),
		});

		expect(
			await healthCheckModule.checkServedBundle(
				"https://example.test",
				'<script src="/assets/app.js"></script>',
				{ fetch, wait: noWait },
			),
		).toMatchObject({
			ok: false,
			reason: "stale-bundle",
			expected: ["/assets/app.js"],
			served: [],
		});
	});
});
