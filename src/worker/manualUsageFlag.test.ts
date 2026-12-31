import { describe, expect, it } from "vitest";
import { fakeD1Database } from "../adapter/d1/fakeD1Database";
import worker from "./index";

const environmentWith = (featureFlags: string) =>
	({
		FEATURE_FLAGS: featureFlags,
		DB: fakeD1Database(),
		RECORDINGS: {},
		viewerResolver: async () => null,
	}) as never;

const usageRoutes = [
	{
		method: "POST",
		path: "/api/manuals/manual-1/versions/1/usages",
		body: { usageResult: "completed", stuckStepNumber: null },
	},
	{ method: "GET", path: "/api/manuals/manual-1/usage-summary", body: null },
] as const;

const requestFor = (route: (typeof usageRoutes)[number]) =>
	new Request(`https://example.test${route.path}`, {
		method: route.method,
		headers: { "content-type": "application/json" },
		body: route.body === null ? undefined : JSON.stringify(route.body),
	});

describe("manual usage routes behind the work-note feature flag", () => {
	it.each(usageRoutes)(
		"returns 404 for $method $path when work-note is off",
		async (route) => {
			const response = await worker.fetch(
				requestFor(route),
				environmentWith("e2e-base"),
			);
			expect(response.status).toBe(404);
			expect(await response.json()).toEqual({ error: "notFound" });
		},
	);

	it.each(usageRoutes)(
		"routes $method $path to the usage handler when work-note is on",
		async (route) => {
			const response = await worker.fetch(
				requestFor(route),
				environmentWith("e2e-base,work-note"),
			);
			expect(response.status).toBe(401);
			expect(await response.json()).toEqual({ error: "unauthorized" });
		},
	);
});
