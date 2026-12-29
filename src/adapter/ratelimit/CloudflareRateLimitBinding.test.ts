import { describe, expect, it, vi } from "vitest";
import { createCloudflareRequestRateLimiter } from "./CloudflareRateLimitBinding";

describe("createCloudflareRequestRateLimiter", () => {
	it.each([
		{
			name: "allows a request the binding allows",
			success: true,
			expected: true,
		},
		{
			name: "rejects a request the binding rejects",
			success: false,
			expected: false,
		},
	])("$name", async ({ success, expected }) => {
		const limit = vi.fn(async () => ({ success }));
		const limiter = createCloudflareRequestRateLimiter({ limit });
		expect(await limiter.isWithinLimit("203.0.113.7")).toBe(expected);
		expect(limit).toHaveBeenCalledWith({ key: "203.0.113.7" });
	});

	it("propagates a binding failure instead of allowing the request", async () => {
		const limiter = createCloudflareRequestRateLimiter({
			limit: async () => {
				throw new Error("binding unavailable");
			},
		});
		await expect(limiter.isWithinLimit("203.0.113.7")).rejects.toThrow(
			"binding unavailable",
		);
	});
});
