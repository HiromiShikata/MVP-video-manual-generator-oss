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
	it("returns no limiters when the development opt-out is set", () => {
		expect(
			loginAttemptRateLimitersFrom({
				RATE_LIMITS_DISABLED_FOR_DEVELOPMENT: "true",
			} as WorkerEnvironment),
		).toBeUndefined();
	});

	it.each([
		{
			name: "forwards each attempt key to its own binding when both are declared",
			environment: {
				LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT: allowingBinding(),
				LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT: rejectingBinding(),
			},
			pairKey: "203.0.113.7|a@example.com",
			pairAllowed: true,
			addressAllowed: false,
		},
	])("$name", async ({ environment, pairKey, pairAllowed, addressAllowed }) => {
		const limiters = loginAttemptRateLimitersFrom(
			environment as WorkerEnvironment,
		);
		expect(await limiters?.byAddressAndEmail.isWithinLimit(pairKey)).toBe(
			pairAllowed,
		);
		expect(await limiters?.byAddress.isWithinLimit("203.0.113.7")).toBe(
			addressAllowed,
		);
		expect(
			environment.LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT.limit,
		).toHaveBeenCalledWith({ key: pairKey });
	});

	it.each([
		{
			name: "fails closed when no binding is declared",
			environment: {} as WorkerEnvironment,
			failing: [
				"LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT",
				"LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT",
			],
		},
		{
			name: "fails closed for the pair limit when only the address binding is declared",
			environment: {
				LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT: allowingBinding(),
			} as WorkerEnvironment,
			failing: ["LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT"],
		},
	])("$name", async ({ environment, failing }) => {
		const limiters = loginAttemptRateLimitersFrom(environment);
		if (failing.includes("LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT"))
			await expect(
				limiters?.byAddressAndEmail.isWithinLimit("203.0.113.7|a@example.com"),
			).rejects.toThrow(
				"LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT is not configured",
			);
		if (failing.includes("LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT"))
			await expect(
				limiters?.byAddress.isWithinLimit("203.0.113.7"),
			).rejects.toThrow(
				"LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT is not configured",
			);
	});
});

describe("sharingMessageRateLimiterFrom", () => {
	it("returns no limiter when the development opt-out is set", () => {
		expect(
			sharingMessageRateLimiterFrom({
				RATE_LIMITS_DISABLED_FOR_DEVELOPMENT: "true",
			} as WorkerEnvironment),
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

	it("fails closed when no binding is declared and the opt-out is absent", async () => {
		const limiter = sharingMessageRateLimiterFrom({} as WorkerEnvironment);
		await expect(limiter?.isWithinLimit("user:1")).rejects.toThrow(
			"SHARING_MESSAGE_RATE_LIMIT is not configured",
		);
	});
});
