import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type PlatformProxy, getPlatformProxy } from "wrangler";
import type { D1Like } from "./D1Like";
import { createD1TenantContractRepository } from "./D1TenantContractRepository";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-tenant-contract-"));
let proxy: PlatformProxy<{ DB: D1Like }>;
beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1Like }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	for (const fileName of ["0001_schema.sql", "0010_tenant_contract.sql"]) {
		const sql = readFileSync(
			join(process.cwd(), "migrations", fileName),
			"utf8",
		);
		for (const statement of sql
			.split(";")
			.map((value) => value.trim())
			.filter(Boolean))
			await proxy.env.DB.prepare(statement).bind().run();
	}
	await proxy.env.DB.prepare(
		"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?), (?, ?)",
	)
		.bind("tenant-a", "A", "tenant-b", "B")
		.run();
});
afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("D1 tenant contract repository", () => {
	it("saves, finds and lists ended contracts", async () => {
		const repository = createD1TenantContractRepository(proxy.env.DB);
		await repository.saveTenantContract({
			tenantId: "tenant-a",
			status: "ended",
			paidPeriodEnd: null,
			endedAt: "2026-12-01T00:00:00Z",
			updatedAt: "2026-12-01T00:00:00Z",
		});
		await repository.saveTenantContract({
			tenantId: "tenant-b",
			status: "active",
			paidPeriodEnd: "2027-01-01T00:00:00Z",
			endedAt: null,
			updatedAt: "2026-12-01T00:00:00Z",
		});
		expect(
			await repository.findTenantContractByTenantId("tenant-a"),
		).toMatchObject({ tenantId: "tenant-a", status: "ended" });
		expect(
			(await repository.listEndedTenantContracts()).map(
				(contract) => contract.tenantId,
			),
		).toEqual(["tenant-a"]);
	});
});
