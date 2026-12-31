import { readFileSync } from "node:fs";
import { join } from "node:path/posix";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import {
	parseEnvironmentName,
	parseWranglerConfig,
	resourceNamesFor,
	type WranglerConfig,
	withAssetsDirectoryRelativeTo,
	withD1DatabaseId,
	withEntryRelativeTo,
	withMigrationsDirectoryRelativeTo,
} from "./deploy-config";

const config = parse(`
name = "root-worker"
main = "src/worker/index.ts"
compatibility_date = "2025-02-01"

[assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"

[env.staging]
name = "staging-worker"

[env.staging.assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"

[[env.staging.d1_databases]]
binding = "DB"
database_name = "staging-database"
database_id = "old-staging-id"

[[env.staging.r2_buckets]]
binding = "RECORDINGS"
bucket_name = "staging-bucket"

[env.production]
name = "production-worker"

[env.production.assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"

[[env.production.d1_databases]]
binding = "DB"
database_name = "production-database"
database_id = "old-production-id"

[[env.production.r2_buckets]]
binding = "RECORDINGS"
bucket_name = "production-bucket"
`) as unknown as WranglerConfig;

const declaredWranglerConfig = parseWranglerConfig(
	readFileSync("wrangler.toml", "utf8"),
) as unknown as {
	vars?: { FEATURE_FLAGS?: string };
	env: Record<string, { vars?: { FEATURE_FLAGS?: string } }>;
};

describe("parseEnvironmentName", () => {
	it.each([
		{ value: "staging", expected: "staging" },
		{ value: "production", expected: "production" },
	])("returns $expected for $value", ({ value, expected }) => {
		expect(parseEnvironmentName(value)).toBe(expected);
	});

	it("throws for an unsupported environment", () => {
		expect(() => parseEnvironmentName("preview")).toThrow(
			"Invalid environment name: preview",
		);
	});
});

describe("FEATURE_FLAGS deployment declarations", () => {
	it("enables the released flags at top level, manual-step-scenes and recording-player in staging and production, and brand, user-edit, skill-map, settings, bulk-upload and empty-state in staging only", () => {
		const expectedFeatureFlags = "manual,recording,work-list,work-sharing";
		const expectedStagingFeatureFlags = `${expectedFeatureFlags},manual-step-scenes,brand,user-edit,skill-map,settings,bulk-upload,empty-state,manual-regeneration-failure,recording-player`;
		const expectedProductionFeatureFlags = `${expectedFeatureFlags},manual-step-scenes,recording-player`;

		expect(declaredWranglerConfig.vars?.FEATURE_FLAGS).toBe(
			expectedFeatureFlags,
		);
		expect(declaredWranglerConfig.env.staging.vars?.FEATURE_FLAGS).toBe(
			expectedStagingFeatureFlags,
		);
		expect(declaredWranglerConfig.env.production.vars?.FEATURE_FLAGS).toBe(
			expectedProductionFeatureFlags,
		);
		expect(declaredWranglerConfig.vars?.FEATURE_FLAGS).not.toContain(
			"manual-regeneration-failure",
		);
		expect(
			declaredWranglerConfig.env.production.vars?.FEATURE_FLAGS,
		).not.toContain("manual-regeneration-failure");
	});

	it("enables the brand and user-edit flags in staging only", () => {
		expect(
			declaredWranglerConfig.env.staging.vars?.FEATURE_FLAGS?.split(","),
		).toEqual(expect.arrayContaining(["brand", "user-edit"]));
		expect(
			declaredWranglerConfig.env.production.vars?.FEATURE_FLAGS,
		).not.toContain("brand");
		expect(
			declaredWranglerConfig.env.production.vars?.FEATURE_FLAGS,
		).not.toContain("user-edit");
		expect(
			declaredWranglerConfig.env.production.vars?.FEATURE_FLAGS,
		).not.toContain("empty-state");
		expect(
			declaredWranglerConfig.env.production.vars?.FEATURE_FLAGS,
		).not.toContain("settings");
	});

	it("enables bulk-upload only in staging", () => {
		expect(
			declaredWranglerConfig.env.staging.vars?.FEATURE_FLAGS?.split(","),
		).toContain("bulk-upload");
		expect(
			declaredWranglerConfig.env.production.vars?.FEATURE_FLAGS?.split(","),
		).not.toContain("bulk-upload");
	});
});

describe("withD1DatabaseId", () => {
	it.each([
		{ environmentName: "staging" as const, databaseId: "new-staging-id" },
		{ environmentName: "production" as const, databaseId: "new-production-id" },
	])(
		"copies and replaces the first D1 id for $environmentName",
		({ environmentName, databaseId }) => {
			const updated = withD1DatabaseId(config, environmentName, databaseId);
			expect(updated.env[environmentName].d1_databases[0].database_id).toBe(
				databaseId,
			);
			expect(config.env[environmentName].d1_databases[0].database_id).toContain(
				"old-",
			);
			expect(updated).not.toBe(config);
			expect(updated.env[environmentName]).not.toBe(
				config.env[environmentName],
			);
		},
	);
});

describe("resourceNamesFor", () => {
	it.each([
		{
			environmentName: "staging" as const,
			expected: {
				d1DatabaseName: "staging-database",
				r2BucketName: "staging-bucket",
				workerName: "staging-worker",
			},
		},
		{
			environmentName: "production" as const,
			expected: {
				d1DatabaseName: "production-database",
				r2BucketName: "production-bucket",
				workerName: "production-worker",
			},
		},
	])(
		"reads resource names for $environmentName from parsed TOML",
		({ environmentName, expected }) => {
			expect(resourceNamesFor(environmentName, config)).toEqual(expected);
		},
	);
});

describe("withEntryRelativeTo", () => {
	it("sets the worker entry relative to the generated directory", () => {
		const generatedDirectory = ".wrangler-generated";
		const updated = withEntryRelativeTo(config, generatedDirectory);

		expect(updated.main).toBe("../src/worker/index.ts");
		expect(join(generatedDirectory, updated.main)).toBe("src/worker/index.ts");
	});
});

describe("withMigrationsDirectoryRelativeTo", () => {
	it("sets the repository migrations directory for every environment", () => {
		const generatedDirectory = ".wrangler-generated";
		const updated = withMigrationsDirectoryRelativeTo(
			config,
			generatedDirectory,
		);

		expect(
			(
				updated.env.staging.d1_databases[0] as unknown as {
					migrations_dir: string;
				}
			).migrations_dir,
		).toBe("../migrations");
		expect(
			(
				updated.env.production.d1_databases[0] as unknown as {
					migrations_dir: string;
				}
			).migrations_dir,
		).toBe("../migrations");
		expect(config.env.staging.d1_databases[0]).not.toHaveProperty(
			"migrations_dir",
		);
		expect(updated).not.toBe(config);
	});
});

describe("withAssetsDirectoryRelativeTo", () => {
	it.each([
		{ environmentName: "top-level" as const },
		{ environmentName: "staging" as const },
		{ environmentName: "production" as const },
	])(
		"sets the $environmentName assets directory relative to the generated directory",
		({ environmentName }) => {
			const generatedDirectory = ".wrangler-generated";
			const updated = withAssetsDirectoryRelativeTo(
				config,
				generatedDirectory,
			) as unknown as {
				assets: { directory: string };
				env: Record<string, { assets: { directory: string } }>;
			};

			expect(
				environmentName === "top-level"
					? updated.assets.directory
					: updated.env[environmentName].assets.directory,
			).toBe("../dist");
		},
	);

	it("keeps the other asset fields and does not mutate the input", () => {
		const updated = withAssetsDirectoryRelativeTo(
			config,
			".wrangler-generated",
		) as unknown as {
			assets: {
				directory: string;
				binding: string;
				not_found_handling: string;
			};
			env: Record<
				string,
				{
					assets: {
						directory: string;
						binding: string;
						not_found_handling: string;
					};
				}
			>;
		};

		expect(updated).not.toBe(config);
		expect(updated.assets).toEqual({
			directory: "../dist",
			binding: "ASSETS",
			not_found_handling: "single-page-application",
		});
		expect(updated.env.staging.assets).toEqual({
			directory: "../dist",
			binding: "ASSETS",
			not_found_handling: "single-page-application",
		});
		expect(updated.env.production.assets).toEqual({
			directory: "../dist",
			binding: "ASSETS",
			not_found_handling: "single-page-application",
		});
		expect(
			(config as unknown as { assets: { directory: string } }).assets,
		).toEqual({
			directory: "./dist",
			binding: "ASSETS",
			not_found_handling: "single-page-application",
		});
		expect(
			(config.env.staging as unknown as { assets: { directory: string } })
				.assets,
		).toEqual({
			directory: "./dist",
			binding: "ASSETS",
			not_found_handling: "single-page-application",
		});
	});
});
