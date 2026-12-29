import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type PlatformProxy, getPlatformProxy } from "wrangler";
import type { D1Database } from "./D1Database";
import type { D1Like } from "./D1Like";
import {
	type D1BatchDatabase,
	createD1TenantDataDeleter,
} from "./D1TenantDataDeleter";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-tenant-delete-"));
let proxy: PlatformProxy<{ DB: D1Database & D1BatchDatabase }>;
const tenantTables = [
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
];
beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1Database & D1BatchDatabase }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	for (const fileName of [
		"0001_schema.sql",
		"0002_work_sharing.sql",
		"0003_manual.sql",
		"0003_recordings.sql",
		"0004_work_analysis.sql",
		"0007_manual_generation_failures.sql",
		"0008_recording_analysis_failures.sql",
		"0010_tenant_contract.sql",
	]) {
		const statements = readFileSync(
			join(process.cwd(), "migrations", fileName),
			"utf8",
		)
			.split(";")
			.map((value) => value.trim())
			.filter(Boolean);
		await proxy.env.DB.batch(
			statements.map((statement) => proxy.env.DB.prepare(statement)),
		);
	}
});
afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("D1TenantDataDeleter against local D1", () => {
	it("deletes A rows from every tenant-owned table while preserving B and global roles", async () => {
		await proxy.env.DB.prepare("INSERT INTO tenants VALUES (?, ?), (?, ?)")
			.bind("A", "A", "B", "B")
			.run();
		await proxy.env.DB.prepare(
			"INSERT INTO roles VALUES (?, ?, ?, ?, ?), (?, NULL, ?, ?, ?)",
		)
			.bind(
				"role-a",
				"A",
				"tenantDefined",
				"A",
				"[]",
				"global",
				"tenantAdministrator",
				"Global",
				"[]",
			)
			.run();
		await proxy.env.DB.prepare(
			"INSERT INTO users VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)",
		)
			.bind(
				"user-a",
				"A",
				"A",
				"a@example.com",
				"hash",
				"active",
				"user-b",
				"B",
				"B",
				"b@example.com",
				"hash",
				"active",
			)
			.run();
		const deleter = createD1TenantDataDeleter(proxy.env.DB);
		const snapshots = Object.fromEntries(
			await Promise.all(
				tenantTables.map(
					async (table) =>
						[
							table,
							await proxy.env.DB.prepare(
								`SELECT * FROM ${table} ORDER BY 1`,
							).all(),
						] as const,
				),
			),
		);
		await deleter.deleteTenantDataAndRecordDeletion(
			"A",
			"2026-12-22T00:00:00.000Z",
		);
		expect(
			(
				await proxy.env.DB.prepare("SELECT * FROM tenants WHERE tenant_id = ?")
					.bind("A")
					.all()
			).results,
		).toEqual([]);
		expect(
			(
				await proxy.env.DB.prepare(
					"SELECT * FROM roles WHERE tenant_id IS NULL",
				).all()
			).results,
		).toEqual([expect.objectContaining({ role_id: "global" })]);
		for (const table of tenantTables) {
			const rows = await proxy.env.DB.prepare(
				`SELECT * FROM ${table} ORDER BY 1`,
			).all();
			expect(rows.results, table).toEqual(
				(snapshots[table] as { results: unknown[] }).results.filter(
					(row: unknown) => !JSON.stringify(row).includes('"A"'),
				),
			);
		}
	});

	it("removes the tenant contract and records the deletion in the same batch", async () => {
		await proxy.env.DB.prepare("INSERT INTO tenants VALUES (?, ?), (?, ?)")
			.bind("C", "C", "D", "D")
			.run();
		await proxy.env.DB.prepare(
			"INSERT INTO tenant_contracts (tenant_id, status, paid_period_end, ended_at, updated_at) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)",
		)
			.bind(
				"C",
				"ended",
				null,
				"2026-09-01T00:00:00.000Z",
				"2026-12-01T00:00:00.000Z",
				"D",
				"active",
				null,
				null,
				"2026-12-01T00:00:00.000Z",
			)
			.run();
		await createD1TenantDataDeleter(
			proxy.env.DB,
		).deleteTenantDataAndRecordDeletion("C", "2026-12-22T00:00:00.000Z");
		expect(
			(
				await proxy.env.DB.prepare(
					"SELECT tenant_id FROM tenant_contracts ORDER BY tenant_id",
				).all()
			).results,
		).toEqual([{ tenant_id: "D" }]);
		expect(
			(
				await proxy.env.DB.prepare(
					"SELECT tenant_id FROM tenants WHERE tenant_id = ?",
				)
					.bind("C")
					.all()
			).results,
		).toEqual([]);
		expect(
			(
				await proxy.env.DB.prepare(
					"SELECT tenant_id, deleted_at FROM tenant_deletions WHERE tenant_id = ?",
				)
					.bind("C")
					.all()
			).results,
		).toEqual([{ tenant_id: "C", deleted_at: "2026-12-22T00:00:00.000Z" }]);
	});
});
