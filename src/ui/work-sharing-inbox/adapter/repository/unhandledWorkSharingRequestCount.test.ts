import { afterEach, describe, expect, it, vi } from "vitest";
import {
	countUnhandledWorkSharingRequests,
	loadUnhandledWorkSharingRequestCount,
} from "./unhandledWorkSharingRequestCount";

const jsonResponse = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});

describe("countUnhandledWorkSharingRequests", () => {
	it("counts only the requests whose status is unanswered", () => {
		expect(
			countUnhandledWorkSharingRequests([
				{ requestStatus: "unanswered" },
				{ requestStatus: "shared" },
				{ requestStatus: "unanswered" },
				{ requestStatus: "manualReviewRequested" },
			]),
		).toBe(2);
		expect(countUnhandledWorkSharingRequests([])).toBe(0);
	});
});

describe("loadUnhandledWorkSharingRequestCount", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("loads the inbox requests and returns the unanswered count", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			jsonResponse([
				{ requestStatus: "unanswered" },
				{ requestStatus: "shared" },
			]),
		);
		await expect(loadUnhandledWorkSharingRequestCount()).resolves.toBe(1);
	});

	it("returns null and logs the error when the request fails", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			jsonResponse({ error: "failed" }, 500),
		);
		const logged = vi.spyOn(console, "error").mockImplementation(() => {});
		await expect(loadUnhandledWorkSharingRequestCount()).resolves.toBeNull();
		expect(logged).toHaveBeenCalledTimes(1);
	});
});
