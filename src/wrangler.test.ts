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

	it.each([
		{ environmentName: "staging", expected: true },
		{ environmentName: "production", expected: false },
	])(
		"configures user-edit only for $environmentName",
		({ environmentName, expected }) => {
			const environment = wranglerConfiguration.env[
				environmentName
			] as (typeof wranglerConfiguration.env)[string] & {
				vars?: { FEATURE_FLAGS?: string };
			};
			const flags = environment.vars?.FEATURE_FLAGS?.split(",") ?? [];
			expect(flags.includes("user-edit")).toBe(expected);
		},
	);

	it("does not enable user-edit in the top-level default", () => {
		const configuration = parse(readFileSync("wrangler.toml", "utf8")) as {
			vars?: { FEATURE_FLAGS?: string };
		};
		expect(configuration.vars?.FEATURE_FLAGS?.split(",") ?? []).not.toContain(
			"user-edit",
		);
	});

	it("keeps top-level flags unchanged", () => {
		expect(wranglerConfiguration.vars?.FEATURE_FLAGS).toBe(
			"manual,recording,work-list,work-sharing",
		);
	});

	it("enables recording-player in staging only", () => {
		const stagingFlags =
			wranglerConfiguration.env.staging.vars?.FEATURE_FLAGS?.split(",") ?? [];
		const productionFlags =
			wranglerConfiguration.env.production.vars?.FEATURE_FLAGS?.split(",") ??
			[];
		expect(stagingFlags).toContain("recording-player");
		expect(productionFlags).not.toContain("recording-player");
	});

	it("does not enable recording-player in the top-level default", () => {
		expect(
			wranglerConfiguration.vars?.FEATURE_FLAGS?.split(",") ?? [],
		).not.toContain("recording-player");
	});

	it("enables bulk upload only in staging", () => {
		expect(
			wranglerConfiguration.env.staging.vars?.FEATURE_FLAGS?.split(","),
		).toContain("bulk-upload");
		expect(
			wranglerConfiguration.env.production.vars?.FEATURE_FLAGS?.split(","),
		).not.toContain("bulk-upload");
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

describe("Wrangler skill-map feature flag", () => {
	it.each([
		{ environmentName: "staging", expected: true },
		{ environmentName: "production", expected: false },
	])(
		"is on=$expected in the $environmentName configuration",
		({ environmentName, expected }) => {
			const flags = (
				wranglerConfiguration.env[environmentName].vars?.FEATURE_FLAGS ?? ""
			)
				.split(",")
				.map((flag) => flag.trim());

			expect(flags.includes("skill-map")).toBe(expected);
		},
	);
});
