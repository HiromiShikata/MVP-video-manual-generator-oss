import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PlatformProxy } from "wrangler";
import type { D1Database } from "../D1Database";
import { createD1TestProxy } from "./D1TestDatabase";
import {
	applyMigrations,
	readMigrationStatements,
} from "./D1TestDatabaseTemplate";

type Proxy = PlatformProxy<{ DB: D1Database }>;

const readSchema = async (proxy: Proxy): Promise<string[]> => {
	const { results } = await proxy.env.DB.prepare(
		"SELECT type || ' ' || name || ' ' || coalesce(sql, '') AS entry FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name",
	).all<{ entry: string }>();
	return results.map((row) => row.entry);
};

const insertTenant = (proxy: Proxy, tenantId: string) =>
	proxy.env.DB.prepare(
		"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
	)
		.bind(tenantId, tenantId)
		.run();

const readTenantIds = async (proxy: Proxy): Promise<string[]> => {
	const { results } = await proxy.env.DB.prepare(
		"SELECT tenant_id FROM tenants ORDER BY tenant_id",
	).all<{ tenant_id: string }>();
	return results.map((row) => row.tenant_id);
};

describe("createD1TestProxy", () => {
	let first: Proxy;

	beforeAll(async () => {
		first = await createD1TestProxy();
	});

	afterAll(async () => {
		await first.dispose();
	});

	it("reads every migration file of the worktree", () => {
		const migrationDirectory = join(process.cwd(), "migrations");
		const statements = readMigrationStatements();
		for (const fileName of readdirSync(migrationDirectory)) {
			const lastStatement = readFileSync(
				join(migrationDirectory, fileName),
				"utf8",
			)
				.split(";")
				.map((statement) => statement.trim())
				.filter(Boolean)
				.at(-1);
			expect(statements).toContain(lastStatement);
		}
	});

	describe("compared with an empty database that is then migrated", () => {
		let migratedFromEmpty: Proxy;

		beforeAll(async () => {
			migratedFromEmpty = await createD1TestProxy({ migrated: false });
		});

		afterAll(async () => {
			await migratedFromEmpty.dispose();
		});

		describe("after applying the migrations", () => {
			beforeAll(async () => {
				await applyMigrations(migratedFromEmpty.env.DB);
			});

			it("gives a copy with every migration applied", async () => {
				expect(await readSchema(first)).toEqual(
					await readSchema(migratedFromEmpty),
				);
			});
		});
	});

	describe("with a second copy", () => {
		let second: Proxy;

		beforeAll(async () => {
			second = await createD1TestProxy();
		});

		afterAll(async () => {
			await second.dispose();
		});

		it("does not share rows between two copies", async () => {
			await insertTenant(first, "tenant-only-in-first");

			expect(await readTenantIds(first)).toContain("tenant-only-in-first");
			expect(await readTenantIds(second)).not.toContain("tenant-only-in-first");
		});
	});
});
