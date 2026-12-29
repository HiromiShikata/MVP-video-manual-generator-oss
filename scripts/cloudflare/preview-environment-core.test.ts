import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import {
	ACCOUNT_TABLES,
	buildAccountSeedSql,
	deletePreviewEnvironment,
	ensurePreviewDatabase,
	previewEnvironmentName,
	previewEnvironmentUrl,
	readAccountTables,
	renderPreviewConfig,
} from "./preview-environment-core";

const configText = `
name = "mvp-video-manual-generator-staging"
main = "src/worker/index.ts"
compatibility_date = "2025-02-01"

[env.staging.vars]
FEATURE_FLAGS = "manual,recording,work-list,work-sharing"

[env.staging.assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"

[env.staging.triggers]
crons = ["0 20 * * *"]

[[env.staging.d1_databases]]
binding = "DB"
database_name = "mvp-video-manual-generator-staging-v2"
database_id = "staging-id"
migrations_dir = "migrations"

[[env.staging.r2_buckets]]
binding = "RECORDINGS"
bucket_name = "mvp-vmg-v2-staging-recordings"
`;

function wranglerResult(stdout: string, status = 0, stderr = "") {
	return { status, stdout, stderr };
}

describe("previewEnvironmentName", () => {
	it.each([
		[1, "mvp-vmg-staging-pr1"],
		[38154, "mvp-vmg-staging-pr38154"],
	])("returns the PR worker name for %s", (prNumber, expected) => {
		expect(previewEnvironmentName(prNumber)).toBe(expected);
		expect(previewEnvironmentUrl(prNumber)).toBe(
			`https://${expected}.web-proxy-script.workers.dev`,
		);
	});

	it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
		"rejects %s",
		(prNumber) => {
			expect(() => previewEnvironmentName(prNumber)).toThrow();
			expect(() => previewEnvironmentUrl(prNumber)).toThrow();
		},
	);
});

describe("ensurePreviewDatabase", () => {
	it.each([
		{
			name: "returns an existing database uuid",
			outputs: [
				wranglerResult('[{"name":"mvp-vmg-staging-pr7","uuid":"existing"}]'),
			],
			calls: [["d1", "list", "--json"]],
			expected: "existing",
		},
		{
			name: "creates a missing database and reads its uuid from the second list",
			outputs: [
				wranglerResult("[]"),
				wranglerResult("created"),
				wranglerResult('[{"name":"mvp-vmg-staging-pr7","uuid":"created-id"}]'),
			],
			calls: [
				["d1", "list", "--json"],
				["d1", "create", "mvp-vmg-staging-pr7"],
				["d1", "list", "--json"],
			],
			expected: "created-id",
		},
	])("$name", ({ outputs, calls, expected }) => {
		const actualCalls: string[][] = [];
		const runWrangler = (argumentsList: string[]) => {
			actualCalls.push(argumentsList);
			return outputs[actualCalls.length - 1] ?? wranglerResult("");
		};
		expect(ensurePreviewDatabase(7, runWrangler)).toBe(expected);
		expect(actualCalls).toEqual(calls);
	});

	it("throws when wrangler fails", () => {
		expect(() =>
			ensurePreviewDatabase(7, () => wranglerResult("", 1, "failed")),
		).toThrow();
	});
});

describe("renderPreviewConfig", () => {
	it("renders a flat preview config from staging settings", () => {
		const rendered = renderPreviewConfig({
			prNumber: 7,
			configText,
			databaseId: "preview-id",
		});
		const parsed = parse(rendered) as Record<string, unknown> & {
			assets: Record<string, unknown>;
			vars: Record<string, unknown>;
			d1_databases: Array<Record<string, unknown>>;
			r2_buckets: Array<Record<string, unknown>>;
		};

		expect(parsed).toMatchObject({
			name: "mvp-vmg-staging-pr7",
			main: "../src/worker/index.ts",
			compatibility_date: "2025-02-01",
			vars: { FEATURE_FLAGS: "manual,recording,work-list,work-sharing" },
			assets: {
				directory: "../dist",
				binding: "ASSETS",
				not_found_handling: "single-page-application",
			},
			d1_databases: [
				{
					binding: "DB",
					database_name: "mvp-vmg-staging-pr7",
					database_id: "preview-id",
					migrations_dir: "../migrations",
				},
			],
			r2_buckets: [
				{
					binding: "RECORDINGS",
					bucket_name: "mvp-vmg-v2-staging-recordings",
				},
			],
		});
		expect(parsed).not.toHaveProperty("env");
		expect(parsed).not.toHaveProperty("triggers");
	});
});

describe("readAccountTables", () => {
	it("reads only available account tables in the contract order", () => {
		const calls: string[][] = [];
		const sourceTables = JSON.stringify([
			{ results: [{ name: "users" }, { name: "tenants" }, { name: "unused" }] },
		]);
		const rows = JSON.stringify([
			{ results: [{ id: "tenant-1", name: "Owner's tenant", extra: 4 }] },
		]);
		const columns = JSON.stringify([
			{ results: [{ name: "id" }, { name: "name" }] },
		]);
		const runWrangler = (argumentsList: string[]) => {
			calls.push(argumentsList);
			if (calls.length === 1) return wranglerResult(sourceTables);
			if (calls.length === 2) return wranglerResult(rows);
			if (calls.length === 3) return wranglerResult(columns);
			return wranglerResult('[{"results":[]}] ');
		};

		expect(
			readAccountTables(runWrangler, {
				sourceConfigPath: "source.toml",
				targetConfigPath: "target.toml",
			}),
		).toEqual([
			{
				table: "tenants",
				targetColumns: ["id", "name"],
				rows: [{ id: "tenant-1", name: "Owner's tenant", extra: 4 }],
			},
		]);
		expect(calls[0]).toEqual([
			"d1",
			"execute",
			"DB",
			"--remote",
			"--json",
			"--config",
			"source.toml",
			"--env",
			"staging",
			"--command",
			"SELECT name FROM sqlite_master WHERE type = 'table'",
		]);
		expect(calls).toHaveLength(4);
	});

	it("throws when a D1 query fails", () => {
		expect(() =>
			readAccountTables(() => wranglerResult("", 1, "failed"), {
				sourceConfigPath: "source.toml",
				targetConfigPath: "target.toml",
			}),
		).toThrow();
	});
});

describe("buildAccountSeedSql", () => {
	it("builds escaped inserts with columns shared by the target and row", () => {
		expect(
			buildAccountSeedSql([
				{
					table: "tenants",
					targetColumns: ["id", "name", "count"],
					rows: [
						{ id: "tenant-1", name: "Owner's tenant", count: 2, ignored: "x" },
					],
				},
			]),
		).toBe(
			"PRAGMA defer_foreign_keys = true;\n" +
				"INSERT INTO tenants (id, name, count) VALUES ('tenant-1', 'Owner''s tenant', 2) ON CONFLICT DO NOTHING;",
		);
	});
});

describe("deletePreviewEnvironment", () => {
	it.each([
		{
			name: "deletes the worker and exact database",
			outputs: [
				wranglerResult(""),
				wranglerResult('[{"name":"mvp-vmg-staging-pr7","uuid":"preview-id"}]'),
				wranglerResult(""),
			],
			calls: [
				["delete", "--name", "mvp-vmg-staging-pr7", "--force"],
				["d1", "list", "--json"],
				["d1", "delete", "mvp-vmg-staging-pr7", "-y"],
			],
		},
		{
			name: "tolerates a missing worker and does not delete another database",
			outputs: [
				wranglerResult("", 1, "[code: 10007]"),
				wranglerResult('[{"name":"another-database","uuid":"other-id"}]'),
			],
			calls: [
				["delete", "--name", "mvp-vmg-staging-pr7", "--force"],
				["d1", "list", "--json"],
			],
		},
	])("$name", ({ outputs, calls }) => {
		const actualCalls: string[][] = [];
		deletePreviewEnvironment(7, (argumentsList) => {
			actualCalls.push(argumentsList);
			return outputs[actualCalls.length - 1] ?? wranglerResult("");
		});
		expect(actualCalls).toEqual(calls);
	});

	it("throws for an unexpected worker deletion failure", () => {
		expect(() =>
			deletePreviewEnvironment(7, () => wranglerResult("", 1, "failed")),
		).toThrow();
	});
});

expect(ACCOUNT_TABLES).toEqual([
	"tenants",
	"organizations",
	"positions",
	"roles",
	"role_permissions",
	"users",
	"user_roles",
	"user_organization_positions",
	"user_organizations",
]);

describe("renderPreviewConfig attempt limits", () => {
	it("keeps the staging attempt limit bindings in the preview config", () => {
		const rendered = renderPreviewConfig({
			prNumber: 7,
			configText: `${configText}\n[[env.staging.ratelimits]]\nname = "SHARING_MESSAGE_RATE_LIMIT"\nnamespace_id = "9100103"\n[env.staging.ratelimits.simple]\nlimit = 20\nperiod = 60\n`,
			databaseId: "preview-id",
		});
		expect(parse(rendered)).toMatchObject({
			ratelimits: [
				{
					name: "SHARING_MESSAGE_RATE_LIMIT",
					namespace_id: "9100103",
					simple: { limit: 20, period: 60 },
				},
			],
		});
	});
});
