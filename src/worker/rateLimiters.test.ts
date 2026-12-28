import { describe, expect, it, vi } from "vitest";
import type { WorkerEnvironment } from "./environment";
import {
	loginAttemptRateLimitersFrom,
	sharingMessageRateLimiterFrom,
} from "./rateLimiters";

const allowingBinding = () => ({
	limit: vi.fn(async () => ({ success: true })),
});
const rejectingBinding = () => ({
	limit: vi.fn(async () => ({ success: false })),
});

describe("loginAttemptRateLimitersFrom", () => {
	it.each([
		{
			name: "returns no limiters outside required mode when no binding is declared",
			environment: {} as WorkerEnvironment,
			configured: false,
		},
		{
			name: "returns limiters forwarding to both bindings when both are declared",
			environment: {
				LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT: allowingBinding(),
				LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT: rejectingBinding(),
			} as WorkerEnvironment,
			configured: true,
		},
		{
			name: "returns limiters that fail closed when only one binding is declared",
			environment: {
				LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT: allowingBinding(),
			} as WorkerEnvironment,
			configured: true,
		},
	])("$name", async ({ environment, configured }) => {
		const limiters = loginAttemptRateLimitersFrom(environment);
		expect(limiters !== undefined).toBe(configured);
		if (limiters === undefined) return;
		const pairBinding =
			environment.LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT;
		if (pairBinding === undefined)
			await expect(
				limiters.byAddressAndEmail.isWithinLimit("203.0.113.7|a@example.com"),
			).rejects.toThrow("LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT");
		else
			expect(
				await limiters.byAddressAndEmail.isWithinLimit(
					"203.0.113.7|a@example.com",
				),
			).toBe(true);
	});

	it("fails closed in required mode when no binding is declared", async () => {
		const limiters = loginAttemptRateLimitersFrom({
			RATE_LIMIT_REQUIRED: "true",
		} as WorkerEnvironment);
		await expect(
			limiters?.byAddress.isWithinLimit("203.0.113.7"),
		).rejects.toThrow("LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT is not configured");
	});
});

describe("sharingMessageRateLimiterFrom", () => {
	it("returns no limiter outside required mode when no binding is declared", () => {
		expect(
			sharingMessageRateLimiterFrom({} as WorkerEnvironment),
		).toBeUndefined();
	});

	it("forwards the user key to the declared binding", async () => {
		const binding = rejectingBinding();
		const limiter = sharingMessageRateLimiterFrom({
			SHARING_MESSAGE_RATE_LIMIT: binding,
		} as WorkerEnvironment);
		expect(await limiter?.isWithinLimit("user:1")).toBe(false);
		expect(binding.limit).toHaveBeenCalledWith({ key: "user:1" });
	});

	it("fails closed in required mode when no binding is declared", async () => {
		const limiter = sharingMessageRateLimiterFrom({
			RATE_LIMIT_REQUIRED: "true",
		} as WorkerEnvironment);
		await expect(limiter?.isWithinLimit("user:1")).rejects.toThrow(
			"SHARING_MESSAGE_RATE_LIMIT is not configured",
		);
	});
});
