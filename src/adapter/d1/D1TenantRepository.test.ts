import { describe, expect, it } from "vitest";
import type { TenantId } from "../../domain/shared/ids";
import type { D1Database, D1Statement } from "./D1Database";
import { D1TenantRepository } from "./D1TenantRepository";

describe("D1TenantRepository", () => {
	it("updates a tenant name", async () => {
		const statements: { query: string; values: unknown[] }[] = [];
		const database: D1Database = {
			prepare(query: string): D1Statement {
				const statement = {
					bind(...values: unknown[]) {
						statements.push({ query, values });
						return statement;
					},
					first: async <T>() => null as T | null,
					all: async <T>() => ({ results: [] as T[] }),
					run: async () => undefined,
				};
				return statement;
			},
		};

		await new D1TenantRepository(database).updateTenantName({
			tenantId: "tenant-1" as TenantId,
			tenantName: "Updated tenant",
		});

		expect(statements).toEqual([
			{
				query: "UPDATE tenants SET tenant_name = ? WHERE tenant_id = ?",
				values: ["Updated tenant", "tenant-1"],
			},
		]);
	});
});
