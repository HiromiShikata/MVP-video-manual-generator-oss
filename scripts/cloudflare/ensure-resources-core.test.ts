import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { renderEnsuredConfig } from "./ensure-resources-core";

const configText = `
name = "root-worker"
main = "src/worker/index.ts"
compatibility_date = "2025-02-01"

[assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"

[env.staging]
name = "mvp-video-manual-generator-staging"

[env.staging.vars]
FEATURE_FLAGS = "work-sharing,recording,manual"

[env.staging.assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"

[[env.staging.d1_databases]]
binding = "DB"
database_name = "mvp-video-manual-generator-staging-v2"
database_id = "staging-uuid"

[[env.staging.r2_buckets]]
binding = "RECORDINGS"
bucket_name = "mvp-vmg-v2-staging-recordings"

[env.production]
name = "mvp-video-manual-generator"

[env.production.assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"

[[env.production.d1_databases]]
binding = "DB"
database_name = "mvp-video-manual-generator-production-v2"
database_id = "PENDING-CREATION"

[[env.production.r2_buckets]]
binding = "RECORDINGS"
bucket_name = "mvp-vmg-v2-production-recordings"
`;

const d1Name = "mvp-video-manual-generator-production-v2";
const r2Name = "mvp-vmg-v2-production-recordings";
const stagingD1Name = "mvp-video-manual-generator-staging-v2";
const stagingR2Name = "mvp-vmg-v2-staging-recordings";

function fakeWrangler(outputs: Record<string, string | string[]>) {
	const calls: string[][] = [];
	const runWrangler = (argumentsList: string[]) => {
		calls.push(argumentsList);
		const key = argumentsList.join(" ");
		if (!(key in outputs)) throw new Error(`unexpected wrangler call: ${key}`);
		const output = outputs[key];
		if (Array.isArray(output)) return { stdout: output.shift() ?? "" };
		return { stdout: output ?? "" };
	};
	return { calls, runWrangler };
}

const d1ListWith = (uuid: string) => JSON.stringify([{ name: d1Name, uuid }]);

describe("renderEnsuredConfig", () => {
	it.each([
		{
			name: "uses the existing D1 and R2 without creating anything",
			outputs: {
				"d1 list --json": d1ListWith("existing-uuid"),
				"r2 bucket list": `name: ${r2Name}`,
			},
			expectedDatabaseId: "existing-uuid",
			expectedCreated: [] as string[][],
		},
		{
			name: "creates a missing D1 and reads the uuid from the wrapped output",
			outputs: {
				"d1 list --json": ["[]", d1ListWith("new-uuid")],
				[`d1 create ${d1Name}`]: "✅ Successfully created DB",
				"r2 bucket list": `name: ${r2Name}`,
			},
			expectedDatabaseId: "new-uuid",
			expectedCreated: [
				["d1", "create", d1Name],
				["d1", "list", "--json"],
			],
		},
		{
			name: "does not use the uuid from the create output, only from the list",
			outputs: {
				"d1 list --json": ["[]", d1ListWith("listed-uuid")],
				[`d1 create ${d1Name}`]: '{"uuid":"create-output-uuid"}',
				"r2 bucket list": `name: ${r2Name}`,
			},
			expectedDatabaseId: "listed-uuid",
			expectedCreated: [
				["d1", "create", d1Name],
				["d1", "list", "--json"],
			],
		},
		{
			name: "creates a missing R2 bucket and keeps the existing D1",
			outputs: {
				"d1 list --json": d1ListWith("existing-uuid"),
				"r2 bucket list": "name: other-bucket",
				[`r2 bucket create ${r2Name}`]: "",
			},
			expectedDatabaseId: "existing-uuid",
			expectedCreated: [["r2", "bucket", "create", r2Name]],
		},
		{
			name: "creates the R2 bucket when only a longer bucket name exists",
			outputs: {
				"d1 list --json": d1ListWith("existing-uuid"),
				"r2 bucket list": `name: ${r2Name}-old`,
				[`r2 bucket create ${r2Name}`]: "",
			},
			expectedDatabaseId: "existing-uuid",
			expectedCreated: [["r2", "bucket", "create", r2Name]],
		},
	])("$name", ({ outputs, expectedDatabaseId, expectedCreated }) => {
		const { calls, runWrangler } = fakeWrangler(outputs);
		const rendered = renderEnsuredConfig("production", configText, runWrangler);
		const parsed = parse(rendered) as {
			main: string;
			env: {
				production: {
					d1_databases: { database_id: string; migrations_dir: string }[];
				};
			};
		};
		expect(parsed.env.production.d1_databases[0]?.database_id).toBe(
			expectedDatabaseId,
		);
		expect(parsed.main).toBe("../src/worker/index.ts");
		expect(calls.slice(0, 2)).toEqual([
			["d1", "list", "--json"],
			["r2", "bucket", "list"],
		]);
		expect(calls.slice(2)).toEqual(expectedCreated);
	});

	it("keeps the staging feature flags in the rendered staging config and sets none for production", () => {
		const { runWrangler } = fakeWrangler({
			"d1 list --json": JSON.stringify([
				{ name: d1Name, uuid: "existing-uuid" },
				{
					name: "mvp-video-manual-generator-staging-v2",
					uuid: "staging-uuid",
				},
			]),
			"r2 bucket list": `name: ${r2Name}\nname: mvp-vmg-v2-staging-recordings`,
		});
		const stagingFeatureFlags =
			'FEATURE_FLAGS = "work-sharing,recording,manual"';
		expect(configText).toContain(stagingFeatureFlags);
		const configWithStagingVars = configText.replace(
			stagingFeatureFlags,
			'FEATURE_FLAGS = "work-sharing,recording"',
		);
		const staging = parse(
			renderEnsuredConfig("staging", configWithStagingVars, runWrangler),
		) as { env: { staging: { vars?: { FEATURE_FLAGS: string } } } };
		const production = parse(
			renderEnsuredConfig("production", configWithStagingVars, runWrangler),
		) as { env: { production: { vars?: { FEATURE_FLAGS: string } } } };
		expect(staging.env.staging.vars?.FEATURE_FLAGS).toBe(
			"work-sharing,recording",
		);
		expect(production.env.production.vars).toBeUndefined();
	});

	it("sets migrations relative to the generated config directory", () => {
		const { runWrangler } = fakeWrangler({
			"d1 list --json": d1ListWith("existing-uuid"),
			"r2 bucket list": `name: ${r2Name}`,
		});
		const parsed = parse(
			renderEnsuredConfig("production", configText, runWrangler),
		) as {
			env: { production: { d1_databases: { migrations_dir: string }[] } };
		};
		expect(parsed.env.production.d1_databases[0]?.migrations_dir).toBe(
			"../migrations",
		);
	});

	it("sets every assets directory relative to the generated config directory", () => {
		const { runWrangler } = fakeWrangler({
			"d1 list --json": d1ListWith("existing-uuid"),
			"r2 bucket list": `name: ${r2Name}`,
		});
		const parsed = parse(
			renderEnsuredConfig("production", configText, runWrangler),
		) as {
			assets: { directory: string };
			env: {
				staging: { assets: { directory: string } };
				production: { assets: { directory: string } };
			};
		};

		expect(parsed.assets.directory).toBe("../dist");
		expect(parsed.env.staging.assets.directory).toBe("../dist");
		expect(parsed.env.production.assets.directory).toBe("../dist");
	});

	it("preserves staging feature flags without adding them to production", () => {
		const { runWrangler } = fakeWrangler({
			"d1 list --json": JSON.stringify([
				{ name: stagingD1Name, uuid: "existing-uuid" },
			]),
			"r2 bucket list": `name: ${stagingR2Name}`,
		});
		const parsed = parse(
			renderEnsuredConfig("staging", configText, runWrangler),
		) as {
			env: {
				staging: { vars: { FEATURE_FLAGS: string } };
				production: { vars?: { FEATURE_FLAGS?: string } };
			};
		};

		expect(parsed.env.staging.vars.FEATURE_FLAGS).toBe(
			"work-sharing,recording,manual",
		);
		expect(parsed.env.production.vars?.FEATURE_FLAGS).toBeUndefined();
	});

	it("fails when the created database is not listed afterwards", () => {
		const { runWrangler } = fakeWrangler({
			"d1 list --json": ["[]", "[]"],
			[`d1 create ${d1Name}`]: "✅ Successfully created DB",
			"r2 bucket list": `name: ${r2Name}`,
		});
		expect(() =>
			renderEnsuredConfig("production", configText, runWrangler),
		).toThrow(`D1 database lookup did not return a uuid for ${d1Name}`);
	});
});
