import { describe, expect, it } from "vitest";
import type { TenantContract } from "../../domain/tenantContract/TenantContract";
import { endTenantContractsAtPeriodEnd } from "./endTenantContractsAtPeriodEnd";

const cancellation = (
	tenantId: string,
	paidPeriodEnd: string | null,
): TenantContract => ({
	tenantId,
	status: "cancellationRequested",
	paidPeriodEnd,
	endedAt: null,
	updatedAt: "2026-12-01T00:00:00Z",
});
const setup = (contracts: TenantContract[], failingTenantId?: string) => {
	const saved: TenantContract[] = [];
	const repository = {
		listCancellationRequestedTenantContracts: async () => contracts,
		listEndedTenantContracts: async () => [],
		findTenantContractByTenantId: async () => null,
		saveTenantContract: async (contract: TenantContract) => {
			if (contract.tenantId === failingTenantId)
				throw new Error("save failure");
			saved.push(contract);
		},
	};
	return { dependencies: { tenantContractRepository: repository }, saved };
};

describe("endTenantContractsAtPeriodEnd", () => {
	it("ends a cancelled contract at its paid period end, not at the run time", async () => {
		const { dependencies, saved } = setup([
			cancellation("tenant-a", "2026-12-20T00:00:00.000Z"),
		]);
		expect(
			await endTenantContractsAtPeriodEnd(
				dependencies as never,
				"2026-12-22T00:00:00.000Z",
			),
		).toEqual({ endedTenantIds: ["tenant-a"], failures: [] });
		expect(saved).toEqual([
			{
				tenantId: "tenant-a",
				status: "ended",
				paidPeriodEnd: "2026-12-20T00:00:00.000Z",
				endedAt: "2026-12-20T00:00:00.000Z",
				updatedAt: "2026-12-22T00:00:00.000Z",
			},
		]);
	});

	it.each([
		[
			"period not yet over",
			cancellation("tenant-a", "2026-12-31T00:00:00.000Z"),
		],
		["no paid period end", cancellation("tenant-a", null)],
	])("does not end a contract whose %s", async (_, contract) => {
		const { dependencies, saved } = setup([contract]);
		expect(
			await endTenantContractsAtPeriodEnd(
				dependencies as never,
				"2026-12-22T00:00:00.000Z",
			),
		).toEqual({ endedTenantIds: [], failures: [] });
		expect(saved).toEqual([]);
	});

	it("collects a save failure and continues with the other contract", async () => {
		const { dependencies, saved } = setup(
			[
				cancellation("tenant-failing", "2026-12-01T00:00:00.000Z"),
				cancellation("tenant-ok", "2026-12-02T00:00:00.000Z"),
			],
			"tenant-failing",
		);
		expect(
			await endTenantContractsAtPeriodEnd(
				dependencies as never,
				"2026-12-22T00:00:00.000Z",
			),
		).toEqual({
			endedTenantIds: ["tenant-ok"],
			failures: [{ tenantId: "tenant-failing", message: "save failure" }],
		});
		expect(saved.map((contract) => contract.tenantId)).toEqual(["tenant-ok"]);
	});
});
