import { describe, expect, it } from "vitest";
import type { TenantContract } from "../../domain/tenantContract/TenantContract";
import { deleteDueTenantData } from "./deleteDueTenantData";

type Contract = {
	tenantId: string;
	status: "ended" | "suspendedForPayment";
	endedAt: string | null;
	paidPeriodEnd: string | null;
	updatedAt: string;
};
const ended = (tenantId: string, endedAt: string): Contract => ({
	tenantId,
	status: "ended",
	endedAt,
	paidPeriodEnd: null,
	updatedAt: endedAt,
});
const setup = (
	contracts: Contract[],
	options: {
		failingObjectTenantId?: string;
		failingDataTenantId?: string;
	} = {},
) => {
	const events: string[] = [];
	const deletedTenantIds: string[] = [];
	const objectStore = {
		deleteObjectsWithPrefixes: async (prefixes: string[]) => {
			if (
				prefixes.some((prefix) =>
					prefix.includes(options.failingObjectTenantId ?? "never"),
				)
			)
				throw new Error("object failure");
			events.push(`objects:${prefixes.join(",")}`);
		},
	};
	const tenantDataStore = {
		listTenantObjectIds: async (tenantId: string) => ({
			recordingIds: [`${tenantId}-recording`],
			manualIds: [`${tenantId}-manual`],
		}),
		deleteTenantDataAndRecordDeletion: async (
			tenantId: string,
			deletedAt: string,
		) => {
			if (tenantId === options.failingDataTenantId)
				throw new Error("batch failure");
			deletedTenantIds.push(tenantId);
			events.push(`deleted:${tenantId}:${deletedAt}`);
		},
	};
	const dependencies = {
		tenantContractRepository: {
			listEndedTenantContracts: async () => contracts,
			findTenantContractByTenantId: async () => null,
			listCancellationRequestedTenantContracts: async () => [],
			saveTenantContract: async () => undefined,
		},
		tenantDataStore,
		objectStore,
	};
	return { dependencies, events, deletedTenantIds, objectStore };
};

describe("deleteDueTenantData", () => {
	it("does nothing when no contract is due", async () => {
		const { dependencies, events } = setup([
			ended("tenant-a", "2026-12-01T00:00:00Z"),
		]);
		expect(
			await deleteDueTenantData(dependencies as never, "2026-12-22T00:00:00Z"),
		).toEqual({ deletedTenantIds: [], failures: [] });
		expect(events).toEqual([]);
	});

	it("removes the objects listed by the tenant's rows before the atomic row deletion", async () => {
		const { dependencies, events, deletedTenantIds } = setup([
			ended("tenant-a", "2026-09-01T00:00:00Z"),
		]);
		const result = await deleteDueTenantData(
			dependencies as never,
			"2026-12-22T00:00:00Z",
		);
		expect(result).toEqual({ deletedTenantIds: ["tenant-a"], failures: [] });
		expect(deletedTenantIds).toEqual(["tenant-a"]);
		expect(events).toEqual([
			"objects:recordings/tenant-a-recording/,manuals/tenant-a-manual/",
			"deleted:tenant-a:2026-12-22T00:00:00Z",
		]);
	});

	it.each([
		["no contract record", []],
		[
			"suspended for payment",
			[
				{
					tenantId: "tenant-a",
					status: "suspendedForPayment",
					endedAt: "2026-01-01T00:00:00Z",
					paidPeriodEnd: null,
					updatedAt: "2026-01-01T00:00:00Z",
				} as Contract,
			],
		],
		["ended 89 days ago", [ended("tenant-a", "2026-09-24T00:00:00Z")]],
	])("does not touch a tenant with %s", async (_, contracts) => {
		const { dependencies, events } = setup(contracts);
		expect(
			await deleteDueTenantData(dependencies as never, "2026-12-22T00:00:00Z"),
		).toEqual({ deletedTenantIds: [], failures: [] });
		expect(events).toEqual([]);
	});

	it("collects an object failure, continues with the other tenant, and resumes the failed tenant on the next run", async () => {
		const { dependencies, objectStore, deletedTenantIds } = setup(
			[
				ended("tenant-failing", "2026-01-01T00:00:00Z"),
				ended("tenant-ok", "2026-01-01T00:00:00Z"),
			],
			{ failingObjectTenantId: "tenant-failing" },
		);
		const first = await deleteDueTenantData(
			dependencies as never,
			"2026-12-22T00:00:00Z",
		);
		expect(first.failures).toEqual([
			{ tenantId: "tenant-failing", message: "object failure" },
		]);
		expect(first.deletedTenantIds).toEqual(["tenant-ok"]);
		objectStore.deleteObjectsWithPrefixes = async () => undefined;
		const second = await deleteDueTenantData(
			dependencies as never,
			"2026-12-23T00:00:00Z",
		);
		expect(second).toEqual({
			deletedTenantIds: ["tenant-failing", "tenant-ok"],
			failures: [],
		});
		expect(deletedTenantIds).toEqual([
			"tenant-ok",
			"tenant-failing",
			"tenant-ok",
		]);
	});

	it("keeps a tenant due when the atomic row deletion fails, so the next run deletes it", async () => {
		const { dependencies, deletedTenantIds } = setup(
			[ended("tenant-a", "2026-01-01T00:00:00Z")],
			{ failingDataTenantId: "tenant-a" },
		);
		const first = await deleteDueTenantData(
			dependencies as never,
			"2026-12-22T00:00:00Z",
		);
		expect(first).toEqual({
			deletedTenantIds: [],
			failures: [{ tenantId: "tenant-a", message: "batch failure" }],
		});
		expect(deletedTenantIds).toEqual([]);
		const retry = setup([ended("tenant-a", "2026-01-01T00:00:00Z")]);
		expect(
			await deleteDueTenantData(
				retry.dependencies as never,
				"2026-12-23T00:00:00Z",
			),
		).toEqual({ deletedTenantIds: ["tenant-a"], failures: [] });
	});
});

describe("deleteDueTenantData never deletes a tenant that is not 90 days past its contract end", () => {
	const nowIso = "2026-12-22T00:00:00.000Z";
	const daysBefore = (days: number) =>
		new Date(Date.parse(nowIso) - days * 24 * 60 * 60 * 1000).toISOString();
	const contractRow = (
		tenantId: string,
		fields: Pick<TenantContract, "status" | "endedAt" | "paidPeriodEnd">,
	): TenantContract => ({ tenantId, updatedAt: nowIso, ...fields });
	const cases: { name: string; row: TenantContract; deleted: boolean }[] = [
		{
			name: "active",
			row: contractRow("tenant-active", {
				status: "active",
				endedAt: null,
				paidPeriodEnd: daysBefore(200),
			}),
			deleted: false,
		},
		{
			name: "suspended for payment",
			row: contractRow("tenant-suspended", {
				status: "suspendedForPayment",
				endedAt: null,
				paidPeriodEnd: daysBefore(200),
			}),
			deleted: false,
		},
		{
			name: "before payment",
			row: contractRow("tenant-before-payment", {
				status: "beforePayment",
				endedAt: null,
				paidPeriodEnd: null,
			}),
			deleted: false,
		},
		{
			name: "cancellation requested, period not yet ended",
			row: contractRow("tenant-cancelling", {
				status: "cancellationRequested",
				endedAt: null,
				paidPeriodEnd: daysBefore(-10),
			}),
			deleted: false,
		},
		{
			name: "ended 89 days ago",
			row: contractRow("tenant-ended-89", {
				status: "ended",
				endedAt: daysBefore(89),
				paidPeriodEnd: daysBefore(89),
			}),
			deleted: false,
		},
		{
			name: "ended exactly 90 days ago",
			row: contractRow("tenant-ended-90", {
				status: "ended",
				endedAt: daysBefore(90),
				paidPeriodEnd: daysBefore(90),
			}),
			deleted: false,
		},
		{
			name: "ended 91 days ago",
			row: contractRow("tenant-ended-91", {
				status: "ended",
				endedAt: daysBefore(91),
				paidPeriodEnd: daysBefore(91),
			}),
			deleted: true,
		},
	];
	const setupAllRows = (rows: TenantContract[]) => {
		const touchedTenantIds: string[] = [];
		const deletedTenantIds: string[] = [];
		const dependencies = {
			tenantContractRepository: {
				findTenantContractByTenantId: async () => null,
				listCancellationRequestedTenantContracts: async () => [],
				listEndedTenantContracts: async () => rows,
				saveTenantContract: async () => undefined,
			},
			tenantDataStore: {
				listTenantObjectIds: async (tenantId: string) => {
					touchedTenantIds.push(tenantId);
					return { recordingIds: [], manualIds: [] };
				},
				deleteTenantDataAndRecordDeletion: async (tenantId: string) => {
					deletedTenantIds.push(tenantId);
				},
			},
			objectStore: {
				deleteObjectsWithPrefixes: async () => undefined,
			},
		};
		return { dependencies, touchedTenantIds, deletedTenantIds };
	};

	it("deletes only the tenant past 90 days, even when the repository returns every contract row", async () => {
		for (const testCase of cases) {
			const { dependencies, touchedTenantIds, deletedTenantIds } = setupAllRows(
				[testCase.row],
			);
			const result = await deleteDueTenantData(dependencies as never, nowIso);
			expect(
				{ case: testCase.name, deleted: result.deletedTenantIds },
				testCase.name,
			).toEqual({
				case: testCase.name,
				deleted: testCase.deleted ? [testCase.row.tenantId] : [],
			});
			expect(result.failures, testCase.name).toEqual([]);
			expect(touchedTenantIds, testCase.name).toEqual(
				testCase.deleted ? [testCase.row.tenantId] : [],
			);
			expect(deletedTenantIds, testCase.name).toEqual(
				testCase.deleted ? [testCase.row.tenantId] : [],
			);
		}
	});

	it("never touches a tenant without a contract record, nor any other non-due tenant in the same run", async () => {
		const { dependencies, touchedTenantIds, deletedTenantIds } = setupAllRows(
			cases.map((testCase) => testCase.row),
		);
		const result = await deleteDueTenantData(dependencies as never, nowIso);
		expect(result).toEqual({
			deletedTenantIds: ["tenant-ended-91"],
			failures: [],
		});
		expect(touchedTenantIds).toEqual(["tenant-ended-91"]);
		expect(deletedTenantIds).toEqual(["tenant-ended-91"]);
		expect(touchedTenantIds).not.toContain("tenant-no-contract");
		expect(deletedTenantIds).not.toContain("tenant-no-contract");
	});
});
