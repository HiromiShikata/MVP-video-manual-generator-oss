import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
	NOT_TENANT_OWNED_TABLES,
	TENANT_OWNED_TABLES,
} from "./tenantOwnedTables";

const migrationDirectory = join(
	dirname(fileURLToPath(import.meta.url)),
	"../../../migrations",
);
const migrationTableNames = readdirSync(migrationDirectory)
	.filter((fileName) => fileName.endsWith(".sql"))
	.flatMap((fileName) => [
		...readFileSync(join(migrationDirectory, fileName), "utf8").matchAll(
			/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?([\w]+)/gi,
		),
	])
	.map((match) => match[1]);
const expectedTenantTables = [
	"organizations",
	"positions",
	"roles",
	"users",
	"work_analyses",
	"works",
	"work_occurrences",
	"work_user_statistics",
	"recording_analysis_failures",
	"recordings",
	"recording_segments",
	"manuals",
	"manual_versions",
	"manual_feedbacks",
	"video_edit_instructions",
	"manual_generation_failures",
	"work_sharing_requests",
	"work_sharing_sessions",
	"sharing_messages",
	"role_permissions",
	"user_roles",
	"user_organization_positions",
	"sessions",
	"usage_counts",
	"tenants",
	"tenant_contracts",
];

describe("tenant owned table registry", () => {
	it("classifies every migrated table exactly once", () => {
		for (const tableName of migrationTableNames) {
			const owned = TENANT_OWNED_TABLES.filter(
				(entry) => entry.tableName === tableName,
			).length;
			const notOwned = NOT_TENANT_OWNED_TABLES.filter(
				(entry) => entry === tableName,
			).length;
			expect(owned + notOwned, tableName).toBe(1);
		}
	});

	it("contains the current tenant-owned table set", () => {
		expect(TENANT_OWNED_TABLES.map((entry) => entry.tableName).sort()).toEqual(
			[...expectedTenantTables].sort(),
		);
	});
});
