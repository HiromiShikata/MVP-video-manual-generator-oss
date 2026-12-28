import { describe, expect, it } from "vitest";
import type { TenantId } from "../../domain/shared/ids";
import type { D1Like } from "./D1Like";
import { D1ManualSummaryRepository } from "./D1ManualSummaryRepository";

describe("D1ManualSummaryRepository", () => {
	it("lists only the tenant's manuals with their work names", async () => {
		const database: D1Like = {
			prepare: () => ({
				bind: () => ({
					all: async <T>() => ({
						results: [
							{
								manual_id: "manual-1",
								work_id: "work-1",
								work_name: "Monthly report",
							},
						] as T[],
					}),
					run: async () => ({}),
					first: async <T>() => null as T | null,
				}),
			}),
		};
		await expect(
			new D1ManualSummaryRepository(database).listManualSummariesByTenantId({
				tenantId: "tenant-1" as TenantId,
			}),
		).resolves.toEqual([
			{ manualId: "manual-1", workId: "work-1", workName: "Monthly report" },
		]);
	});
});
