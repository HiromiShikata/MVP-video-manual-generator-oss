import { readFileSync } from "node:fs";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";

type WranglerRateLimit = {
	name: string;
	namespace_id: string;
	simple: { limit: number; period: number };
};
const wranglerConfig = parse(
	readFileSync(new URL("../../wrangler.toml", import.meta.url), "utf8"),
) as unknown as {
	vars?: Record<string, string>;
	env: Record<
		string,
		{ ratelimits?: WranglerRateLimit[]; vars?: Record<string, string> }
	>;
};

describe("wrangler rate limit bindings", () => {
	it("does not opt out of the attempt limits in the Git-tracked top-level config", () => {
		expect(
			wranglerConfig.vars?.RATE_LIMITS_DISABLED_FOR_DEVELOPMENT,
		).toBeUndefined();
	});

	it.each(["staging", "production"])(
		"does not opt out of the attempt limits in the %s environment",
		(environment) => {
			expect(
				wranglerConfig.env[environment].vars
					?.RATE_LIMITS_DISABLED_FOR_DEVELOPMENT,
			).toBeUndefined();
		},
	);

	it.each(["staging", "production"])(
		"declares the attempt limits for the %s environment",
		(environment) => {
			const bindings = wranglerConfig.env[environment].ratelimits ?? [];
			expect(
				bindings.map((binding) => ({
					name: binding.name,
					limit: binding.simple.limit,
					period: binding.simple.period,
				})),
			).toEqual([
				{
					name: "LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT",
					limit: 10,
					period: 60,
				},
				{
					name: "LOGIN_ATTEMPT_BY_ADDRESS_RATE_LIMIT",
					limit: 60,
					period: 60,
				},
				{ name: "SHARING_MESSAGE_RATE_LIMIT", limit: 20, period: 60 },
			]);
			const namespaceIds = bindings.map((binding) => binding.namespace_id);
			expect(new Set(namespaceIds).size).toBe(namespaceIds.length);
		},
	);
});
