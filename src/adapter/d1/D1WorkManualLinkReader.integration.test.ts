import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { TenantId } from "../../domain/shared/ids";
import type { D1Database } from "./D1Database";
import { D1WorkManualLinkReader } from "./D1WorkManualLinkReader";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-work-manual-link-"));
const migrationsDirectory = join(process.cwd(), "migrations");
const migrationFiles = readdirSync(migrationsDirectory)
	.filter((fileName) => fileName.endsWith(".sql"))
	.sort();

type Proxy = PlatformProxy<{ DB: D1Database }>;
let proxy: Proxy;
const tenantId = "tenant-link-1" as TenantId;

const runSql = async (sql: string) => {
	const database = proxy.env.DB;
	if (database.batch === undefined)
		throw new Error("D1 batch is not available in the test database");
	await database.batch(
		sql
			.split(";")
			.map((part) => part.trim())
			.filter((part) => part.length > 0)
			.map((statement) => database.prepare(statement)),
	);
};

const applyMigrations = async (database: D1Database, fileNames: string[]) => {
	const statements = fileNames.flatMap((fileName) =>
		readFileSync(join(migrationsDirectory, fileName), "utf8")
			.split(";")
			.map((part) => part.trim())
			.filter((part) => part.length > 0),
	);
	const isPragma = (statement: string) => /^PRAGMA\b/i.test(statement);
	for (const statement of statements.filter(isPragma))
		await database.prepare(statement).run();
	if (database.batch === undefined)
		throw new Error("D1 batch is not available in the test database");
	await database.batch(
		statements
			.filter((statement) => !isPragma(statement))
			.map((statement) => database.prepare(statement)),
	);
};

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1Database }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	await applyMigrations(proxy.env.DB, migrationFiles);
	await runSql(`
		INSERT INTO tenants (tenant_id, tenant_name) VALUES ('${tenantId}', 'Tenant');
		INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES
			('user-link-1', '${tenantId}', 'User', 'link-user-1@example.test', 'hash', 'active');
		INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES ('manual-link-1', 'work-link-1', 0);
		INSERT INTO manual_drafts (manual_draft_id, tenant_id, work_id, created_by_user_id, created_at, published_at, published_manual_id, published_manual_version_number, prerequisites, completion_criteria) VALUES
			('draft-link-old', '${tenantId}', 'work-link-2', 'user-link-1', '2026-12-01T00:00:00.000Z', NULL, NULL, NULL, '[]', '["done"]'),
			('draft-link-new', '${tenantId}', 'work-link-2', 'user-link-1', '2026-12-02T00:00:00.000Z', NULL, NULL, NULL, '[]', '["done"]');
	`);
}, 60_000);

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("D1WorkManualLinkReader", () => {
	it("returns the manual of a work and the latest draft of a work, and null where none exists", async () => {
		const reader = new D1WorkManualLinkReader(proxy.env.DB);
		expect(
			await reader.listWorkManualLinks({
				tenantId,
				workIds: ["work-link-1", "work-link-2", "work-link-3"],
			}),
		).toEqual([
			{ workId: "work-link-1", manualId: "manual-link-1", manualDraftId: null },
			{
				workId: "work-link-2",
				manualId: null,
				manualDraftId: "draft-link-new",
			},
			{ workId: "work-link-3", manualId: null, manualDraftId: null },
		]);
	});

	it("returns no link without querying when no work is given", async () => {
		const reader = new D1WorkManualLinkReader(proxy.env.DB);
		expect(await reader.listWorkManualLinks({ tenantId, workIds: [] })).toEqual(
			[],
		);
	});
});
