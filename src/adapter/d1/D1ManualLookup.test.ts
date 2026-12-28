import { describe, expect, it } from "vitest";
import type { ManualId, TenantId } from "../../domain/shared/ids";
import type { D1Like } from "./D1Like";
import { D1ManualLookup } from "./D1ManualLookup";

const database = (firstRows: unknown[]): D1Like => ({
	prepare: () => ({
		bind: () => ({
			first: async <T>() => (firstRows.shift() ?? null) as T | null,
			all: async <T>() => ({ results: [] as T[] }),
			run: async () => ({}),
		}),
	}),
});

describe("D1ManualLookup", () => {
	const findWorkTenantId = (lookup: D1ManualLookup, workId: string) =>
		(
			lookup as D1ManualLookup & {
				findWorkTenantId(input: { workId: string }): Promise<TenantId | null>;
			}
		).findWorkTenantId({ workId });

	it("returns a stored manual and its tenant", async () => {
		const lookup = new D1ManualLookup(
			database([
				{ manual_id: "manual-1", work_id: "work-1", voice_reuse_allowed: 1 },
				{ tenant_id: "tenant-1" },
			]),
		);

		await expect(
			lookup.findManualById({ manualId: "manual-1" as ManualId }),
		).resolves.toEqual({
			manualId: "manual-1",
			workId: "work-1",
			voiceReuseAllowed: true,
		});
		await expect(
			lookup.findManualTenantId({ manualId: "manual-1" as ManualId }),
		).resolves.toBe("tenant-1");
	});

	it("reports missing manuals and tenant relationships as null", async () => {
		const lookup = new D1ManualLookup(database([]));
		await expect(
			lookup.findManualById({ manualId: "missing" as ManualId }),
		).resolves.toBeNull();
		await expect(
			lookup.findManualTenantId({ manualId: "missing" as ManualId }),
		).resolves.toBeNull();
		await expect(findWorkTenantId(lookup, "missing")).resolves.toBeNull();
	});

	it("finds the tenant of a work through its work analysis", async () => {
		const lookup = new D1ManualLookup(database([{ tenant_id: "tenant-1" }]));
		await expect(findWorkTenantId(lookup, "work-1")).resolves.toBe("tenant-1");
	});
});
