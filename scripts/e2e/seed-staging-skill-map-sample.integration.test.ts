import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { D1SkillDatabase } from "../../src/adapter/d1/D1SkillDatabase";
import { hashPassword } from "../../src/domain/account/hashPassword";
import { buildStagingSeedSqlChunks } from "./seed-staging-skill-map-sample";
import {
	buildSkillMapSampleStatements,
	sampleTenantId,
} from "./skill-map-sample/sampleCompany";

type Proxy = PlatformProxy<{ DB: D1SkillDatabase }>;

let proxy: Proxy;
let persistDirectory: string;
const migrationDirectory = join(process.cwd(), "migrations");
const password = "integration-test-password-value-4c9d";
const otherTenantId = "tenant-other-integration";

const toStatements = (sql: string) =>
	sql
		.split(";")
		.map((part) => part.trim())
		.filter((part) => part.length > 0)
		.map((statement) => proxy.env.DB.prepare(statement));

const sampleTables = (): string[] => {
	const names = new Set<string>();
	for (const statement of buildSkillMapSampleStatements("hash")) {
		const match = /^INSERT INTO (\w+)/.exec(statement.query);
		if (match !== null) names.add(match[1]);
	}
	return [...names];
};

const snapshotRows = async (table: string): Promise<string[]> => {
	const result = await proxy.env.DB.prepare(`SELECT * FROM ${table}`).all();
	return result.results.map((row) => JSON.stringify(row)).sort();
};

const snapshotSample = async (): Promise<Record<string, string[]>> => {
	const snapshot: Record<string, string[]> = {};
	for (const table of sampleTables())
		snapshot[table] = await snapshotRows(table);
	return snapshot;
};

const snapshotOtherTenant = async (): Promise<string> => {
	const tenant = await proxy.env.DB.prepare(
		"SELECT * FROM tenants WHERE tenant_id = ?",
	)
		.bind(otherTenantId)
		.all();
	const organization = await proxy.env.DB.prepare(
		"SELECT * FROM organizations WHERE tenant_id = ?",
	)
		.bind(otherTenantId)
		.all();
	const user = await proxy.env.DB.prepare(
		"SELECT * FROM users WHERE tenant_id = ?",
	)
		.bind(otherTenantId)
		.all();
	return JSON.stringify([tenant.results, organization.results, user.results]);
};

const runSeedChunks = async (passwordHash: string) => {
	for (const chunk of buildStagingSeedSqlChunks(passwordHash))
		await proxy.env.DB.batch(toStatements(chunk));
};

beforeAll(async () => {
	persistDirectory = mkdtempSync(join(tmpdir(), "staging-seed-integration-"));
	proxy = await getPlatformProxy<{ DB: D1SkillDatabase }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	const migrationStatements = readdirSync(migrationDirectory)
		.filter((fileName) => fileName.endsWith(".sql"))
		.sort()
		.flatMap((migrationFile) =>
			toStatements(
				readFileSync(join(migrationDirectory, migrationFile), "utf8"),
			),
		);
	await proxy.env.DB.batch(migrationStatements);
	await proxy.env.DB.batch([
		proxy.env.DB.prepare(
			"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
		).bind(otherTenantId, "other tenant"),
		proxy.env.DB.prepare(
			"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
		).bind("org-other-integration", otherTenantId, "other organization"),
		proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"user-other-integration",
			otherTenantId,
			"other user",
			"other@example.invalid",
			"not-a-sample-hash",
			"active",
		),
	]);
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("staging sample seed against a local D1", () => {
	it("gives the same sample rows on a second run and leaves another tenant unchanged", async () => {
		const passwordHash = await hashPassword(password);
		const otherBefore = await snapshotOtherTenant();

		await runSeedChunks(passwordHash);
		const sampleAfterFirstRun = await snapshotSample();
		const otherAfterFirstRun = await snapshotOtherTenant();

		await runSeedChunks(passwordHash);
		const sampleAfterSecondRun = await snapshotSample();
		const otherAfterSecondRun = await snapshotOtherTenant();

		expect(sampleAfterSecondRun).toEqual(sampleAfterFirstRun);
		expect(otherAfterFirstRun).toBe(otherBefore);
		expect(otherAfterSecondRun).toBe(otherBefore);
		const tenantRows = await snapshotRows("tenants");
		expect(
			tenantRows.filter((row) => row.includes(`"${sampleTenantId}"`)),
		).toHaveLength(1);
		expect(sampleAfterSecondRun.users.length).toBeGreaterThan(0);
	});

	it("stores the hash of the given password and never the password itself", async () => {
		const passwordHash = await hashPassword(password);
		await runSeedChunks(passwordHash);
		const users = await snapshotRows("users");
		const sampleUsers = users.filter((row) =>
			row.includes(`"${sampleTenantId}"`),
		);
		expect(sampleUsers.length).toBeGreaterThan(0);
		for (const row of sampleUsers) {
			expect(row).toContain(passwordHash);
			expect(row).not.toContain(password);
		}
	});
});
