import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PlatformProxy } from "wrangler";
import type { D1SkillDatabase } from "../../src/adapter/d1/D1SkillDatabase";
import { createD1TestProxy } from "../../src/adapter/d1/testing/D1TestDatabase";
import { hashPassword } from "../../src/domain/account/hashPassword";
import { buildStagingSeedSqlChunks } from "./seed-staging-skill-map-sample";
import {
	buildSkillMapSampleStatements,
	sampleTenantId,
} from "./skill-map-sample/sampleCompany";

type Proxy = PlatformProxy<{ DB: D1SkillDatabase }>;

let proxy: Proxy;
const password = "integration-test-password-value-4c9d";
const otherTenantId = "tenant-other-integration";
let passwordHash = "";
let otherBefore = "";
let otherAfterFirstRun = "";
let sampleAfterFirstRun: Record<string, string[]> = {};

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

const queryBatch = async (
	statements: ReturnType<D1SkillDatabase["prepare"]>[],
) => (await proxy.env.DB.batch(statements)) as { results: unknown[] }[];

const snapshotSample = async (): Promise<Record<string, string[]>> => {
	const tables = sampleTables();
	const results = await queryBatch(
		tables.map((table) => proxy.env.DB.prepare(`SELECT * FROM ${table}`)),
	);
	return Object.fromEntries(
		tables.map((table, index) => [
			table,
			results[index].results.map((row) => JSON.stringify(row)).sort(),
		]),
	);
};

const snapshotOtherTenant = async (): Promise<string> => {
	const results = await queryBatch(
		["tenants", "organizations", "users"].map((table) =>
			proxy.env.DB.prepare(`SELECT * FROM ${table} WHERE tenant_id = ?`).bind(
				otherTenantId,
			),
		),
	);
	return JSON.stringify(results.map((result) => result.results));
};

const runSeedChunks = async (passwordHash: string) => {
	for (const chunk of buildStagingSeedSqlChunks(passwordHash))
		await proxy.env.DB.batch(toStatements(chunk));
};

beforeAll(async () => {
	proxy = await createD1TestProxy<{ DB: D1SkillDatabase }>();
});

beforeAll(async () => {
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
	passwordHash = await hashPassword(password);
	otherBefore = await snapshotOtherTenant();
});

beforeAll(async () => {
	await runSeedChunks(passwordHash);
	sampleAfterFirstRun = await snapshotSample();
	otherAfterFirstRun = await snapshotOtherTenant();
});

afterAll(async () => {
	await proxy.dispose();
});

describe("staging sample seed against a local D1", () => {
	it("gives the same sample rows on a second run and leaves another tenant unchanged", async () => {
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
