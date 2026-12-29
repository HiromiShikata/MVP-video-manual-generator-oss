import { readFileSync } from "node:fs";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";

const wranglerConfiguration = parse(readFileSync("wrangler.toml", "utf8")) as {
	vars?: Record<string, string>;
	env: Record<
		string,
		{
			vars?: Record<string, string>;
			d1_databases: Array<{ binding: string; database_name: string }>;
			r2_buckets: Array<{ binding: string; bucket_name: string }>;
		}
	>;
};

describe("Wrangler deployment environments", () => {
	it.each([
		{
			environmentName: "staging",
		},
		{
			environmentName: "production",
		},
	])(
		"declares the $environmentName D1 and R2 bindings",
		({ environmentName }) => {
			const environment = wranglerConfiguration.env[environmentName];

			expect(environment.d1_databases).toContainEqual(
				expect.objectContaining({
					binding: "DB",
					database_name: expect.any(String),
				}),
			);
			expect(environment.r2_buckets).toContainEqual(
				expect.objectContaining({
					binding: "RECORDINGS",
					bucket_name: expect.any(String),
				}),
			);
		},
	);

	it("uses different binding resource names for staging and production", () => {
		const staging = wranglerConfiguration.env.staging;
		const production = wranglerConfiguration.env.production;

		expect(staging.d1_databases[0].database_name).not.toBe(
			production.d1_databases[0].database_name,
		);
		expect(staging.r2_buckets[0].bucket_name).not.toBe(
			production.r2_buckets[0].bucket_name,
		);
	});
});

describe("Wrangler development rate-limit switch", () => {
	it.each([
		{
			configurationName: "top-level",
			vars: wranglerConfiguration.vars,
		},
		{
			configurationName: "staging",
			vars: wranglerConfiguration.env.staging.vars,
		},
		{
			configurationName: "production",
			vars: wranglerConfiguration.env.production.vars,
		},
	])(
		"does not set RATE_LIMITS_DISABLED_FOR_DEVELOPMENT to true in the $configurationName configuration of the Git-tracked wrangler.toml",
		({ vars }) => {
			expect(vars?.RATE_LIMITS_DISABLED_FOR_DEVELOPMENT).not.toBe("true");
		},
	);
});
