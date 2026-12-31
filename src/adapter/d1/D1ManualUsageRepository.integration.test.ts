import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { ManualUsage } from "../../domain/manual/ManualUsage";
import type {
	ManualId,
	ManualUsageId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { D1Database } from "./D1Database";
import { D1ManualUsageRepository } from "./D1ManualUsageRepository";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-manual-usage-"));
const migrationsDirectory = join(process.cwd(), "migrations");
const migrationFiles = readdirSync(migrationsDirectory)
	.filter((fileName) => fileName.endsWith(".sql"))
	.sort();

type Proxy = PlatformProxy<{ DB: D1Database }>;
let proxy: Proxy;
const tenantId = "tenant-usage-1" as TenantId;
const otherTenantId = "tenant-usage-2" as TenantId;
const userId = "user-usage-1" as UserId;
const otherUserId = "user-usage-2" as UserId;
const manualId = "manual-usage-1" as ManualId;
const at = (value: string) => value as UtcIso8601;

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
		INSERT INTO tenants (tenant_id, tenant_name) VALUES ('${tenantId}', 'Tenant'), ('${otherTenantId}', 'Other');
		INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES
			('${userId}', '${tenantId}', 'User', 'usage-user-1@example.test', 'hash', 'active'),
			('${otherUserId}', '${tenantId}', 'Other user', 'usage-user-2@example.test', 'hash', 'active');
		INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES ('${manualId}', 'work-usage-1', 0);
		INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES
			('${manualId}', 1, '2026-12-01T00:00:00Z', '["document"]'),
			('${manualId}', 2, '2026-12-10T00:00:00Z', '["document"]');
	`);
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

const usage = (
	manualUsageId: string,
	overrides: Partial<ManualUsage> = {},
): ManualUsage => ({
	manualUsageId: manualUsageId as ManualUsageId,
	tenantId,
	manualId,
	manualVersionNumber: 1,
	userId,
	usedAt: at("2026-12-20T01:00:00.000Z"),
	usageResult: { result: "completed" },
	...overrides,
});

describe("D1ManualUsageRepository", () => {
	it("saves completed and stuck usages and lists them back with their results", async () => {
		const repository = new D1ManualUsageRepository(proxy.env.DB);
		await repository.saveManualUsage({
			manualUsage: usage("usage-completed"),
		});
		await repository.saveManualUsage({
			manualUsage: usage("usage-stuck", {
				manualVersionNumber: 2,
				userId: otherUserId,
				usedAt: at("2026-12-20T02:00:00.000Z"),
				usageResult: { result: "stuck", stepNumber: 3 },
			}),
		});
		const listed = await repository.listManualUsagesByManual({
			tenantId,
			manualId,
		});
		expect(listed).toEqual([
			usage("usage-completed"),
			usage("usage-stuck", {
				manualVersionNumber: 2,
				userId: otherUserId,
				usedAt: at("2026-12-20T02:00:00.000Z"),
				usageResult: { result: "stuck", stepNumber: 3 },
			}),
		]);
	});

	it("lists nothing for another tenant", async () => {
		const repository = new D1ManualUsageRepository(proxy.env.DB);
		const listed = await repository.listManualUsagesByManual({
			tenantId: otherTenantId,
			manualId,
		});
		expect(listed).toEqual([]);
	});

	it("rejects a completed usage that carries a step number", async () => {
		await expect(
			runSql(`
				INSERT INTO manual_usages (manual_usage_id, tenant_id, manual_id, manual_version_number, user_id, used_at, usage_result, stuck_step_number)
				VALUES ('usage-bad-completed', '${tenantId}', '${manualId}', 1, '${userId}', '2026-12-20T03:00:00.000Z', 'completed', 1)
			`),
		).rejects.toThrow();
	});

	it("rejects a stuck usage without a step number", async () => {
		await expect(
			runSql(`
				INSERT INTO manual_usages (manual_usage_id, tenant_id, manual_id, manual_version_number, user_id, used_at, usage_result, stuck_step_number)
				VALUES ('usage-bad-stuck', '${tenantId}', '${manualId}', 1, '${userId}', '2026-12-20T03:00:00.000Z', 'stuck', NULL)
			`),
		).rejects.toThrow();
	});

	it("rejects a usage of a version that does not exist", async () => {
		await expect(
			runSql(`
				INSERT INTO manual_usages (manual_usage_id, tenant_id, manual_id, manual_version_number, user_id, used_at, usage_result, stuck_step_number)
				VALUES ('usage-missing-version', '${tenantId}', '${manualId}', 9, '${userId}', '2026-12-20T03:00:00.000Z', 'completed', NULL)
			`),
		).rejects.toThrow();
	});
});
