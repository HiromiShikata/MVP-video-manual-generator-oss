import { describe, expect, it } from "vitest";
import { createD1TenantContractRepository } from "./D1TenantContractRepository";
import { fakeD1Database } from "./fakeD1Database";

const row = (
	status: string,
	paid_period_end: string | null,
	ended_at: string | null,
) => ({
	tenant_id: "tenant-1",
	status,
	paid_period_end,
	ended_at,
	updated_at: "2026-12-01T00:00:00Z",
});

describe("D1TenantContractRepository", () => {
	it.each([
		"beforePayment",
		"active",
		"cancellationRequested",
		"suspendedForPayment",
		"ended",
	])("maps %s", async (status) => {
		const repository = createD1TenantContractRepository(
			fakeD1Database({
				"SELECT tenant_id, status, paid_period_end, ended_at, updated_at FROM tenant_contracts WHERE tenant_id = ?":
					[row(status, null, null)],
			}),
		);
		expect(await repository.findTenantContractByTenantId("tenant-1")).toEqual({
			tenantId: "tenant-1",
			status,
			paidPeriodEnd: null,
			endedAt: null,
			updatedAt: "2026-12-01T00:00:00Z",
		});
	});

	it("maps paid_period_end and ended_at", async () => {
		const repository = createD1TenantContractRepository(
			fakeD1Database({
				"SELECT tenant_id, status, paid_period_end, ended_at, updated_at FROM tenant_contracts WHERE tenant_id = ?":
					[row("ended", "2026-12-31T00:00:00Z", "2026-12-01T00:00:00Z")],
			}),
		);
		expect(
			await repository.findTenantContractByTenantId("tenant-1"),
		).toMatchObject({
			paidPeriodEnd: "2026-12-31T00:00:00Z",
			endedAt: "2026-12-01T00:00:00Z",
		});
	});

	it("rejects an unknown status", async () => {
		const repository = createD1TenantContractRepository(
			fakeD1Database({
				"SELECT tenant_id, status, paid_period_end, ended_at, updated_at FROM tenant_contracts WHERE tenant_id = ?":
					[row("unknown", null, null)],
			}),
		);
		await expect(
			repository.findTenantContractByTenantId("tenant-1"),
		).rejects.toThrow();
	});

	it("lists only cancellation-requested contracts for the period-end ending", async () => {
		const repository = createD1TenantContractRepository(
			fakeD1Database({
				"SELECT tenant_id, status, paid_period_end, ended_at, updated_at FROM tenant_contracts WHERE status = 'cancellationRequested' ORDER BY tenant_id":
					[row("cancellationRequested", "2026-12-31T00:00:00Z", null)],
			}),
		);
		expect(await repository.listCancellationRequestedTenantContracts()).toEqual(
			[
				{
					tenantId: "tenant-1",
					status: "cancellationRequested",
					paidPeriodEnd: "2026-12-31T00:00:00Z",
					endedAt: null,
					updatedAt: "2026-12-01T00:00:00Z",
				},
			],
		);
	});
});
