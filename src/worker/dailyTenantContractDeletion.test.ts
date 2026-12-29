import { describe, expect, it, vi } from "vitest";
const { deleteDueTenantData, endTenantContractsAtPeriodEnd } = vi.hoisted(
	() => ({
		deleteDueTenantData: vi.fn(),
		endTenantContractsAtPeriodEnd: vi.fn(),
	}),
);
vi.mock("../usecase/tenantContract/deleteDueTenantData", () => ({
	deleteDueTenantData,
}));
vi.mock("../usecase/tenantContract/endTenantContractsAtPeriodEnd", () => ({
	endTenantContractsAtPeriodEnd,
}));
import { runDailyTenantContractDeletion } from "./dailyTenantContractDeletion";

const environment = (flags: string) => ({
	FEATURE_FLAGS: flags,
	tenantContractDeletionDependencies: { tenantContractRepository: {} },
});

describe("runDailyTenantContractDeletion", () => {
	it("does not call ending or deletion when the flag is off", async () => {
		deleteDueTenantData.mockReset();
		endTenantContractsAtPeriodEnd.mockReset();
		await expect(
			runDailyTenantContractDeletion(
				environment("") as never,
				Date.parse("2026-12-22T00:00:00Z"),
			),
		).resolves.toBeUndefined();
		expect(deleteDueTenantData).not.toHaveBeenCalled();
		expect(endTenantContractsAtPeriodEnd).not.toHaveBeenCalled();
	});

	it("ends cancelled contracts at the run time before deleting", async () => {
		const calls: string[] = [];
		endTenantContractsAtPeriodEnd
			.mockReset()
			.mockImplementation(async (_deps: unknown, nowIso: string) => {
				calls.push(`end:${nowIso}`);
				return { endedTenantIds: [], failures: [] };
			});
		deleteDueTenantData.mockReset().mockImplementation(async () => {
			calls.push("delete");
			return { deletedTenantIds: [], failures: [] };
		});
		await runDailyTenantContractDeletion(
			environment("tenant-contract") as never,
			Date.parse("2026-12-22T00:00:00Z"),
		);
		expect(calls).toEqual(["end:2026-12-22T00:00:00.000Z", "delete"]);
	});

	it("still deletes when ending fails, then rejects naming the failed tenant", async () => {
		endTenantContractsAtPeriodEnd.mockReset().mockResolvedValue({
			endedTenantIds: [],
			failures: [{ tenantId: "tenant-ending", message: "failure" }],
		});
		deleteDueTenantData
			.mockReset()
			.mockResolvedValue({ deletedTenantIds: ["tenant-ok"], failures: [] });
		await expect(
			runDailyTenantContractDeletion(
				environment("tenant-contract") as never,
				0,
			),
		).rejects.toThrow("tenant-ending");
		expect(deleteDueTenantData).toHaveBeenCalledTimes(1);
	});

	it("rejects with every failed tenant while retaining successful deletion", async () => {
		endTenantContractsAtPeriodEnd
			.mockReset()
			.mockResolvedValue({ endedTenantIds: [], failures: [] });
		deleteDueTenantData.mockReset().mockResolvedValue({
			deletedTenantIds: ["tenant-ok"],
			failures: [{ tenantId: "tenant-failing", message: "failure" }],
		});
		await expect(
			runDailyTenantContractDeletion(
				environment("tenant-contract") as never,
				0,
			),
		).rejects.toThrow("tenant-failing");
	});

	it("resolves when there are no failures", async () => {
		endTenantContractsAtPeriodEnd
			.mockReset()
			.mockResolvedValue({ endedTenantIds: [], failures: [] });
		deleteDueTenantData
			.mockReset()
			.mockResolvedValue({ deletedTenantIds: ["tenant-ok"], failures: [] });
		await expect(
			runDailyTenantContractDeletion(
				environment("tenant-contract") as never,
				0,
			),
		).resolves.toBeUndefined();
	});
});
