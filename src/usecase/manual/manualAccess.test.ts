import { describe, expect, it, vi } from "vitest";
import type { ManualId, TenantId, UserId } from "../../domain/shared/ids";
import type { User } from "../../domain/user/User";
import { checkManualAccess } from "./manualAccess";
import type { ManualLookup } from "./manualPorts";

const manualId = "manual-1" as ManualId;
const tenantId = "tenant-1" as TenantId;
const otherTenantId = "tenant-2" as TenantId;

const viewer = (
	userTenantId: TenantId = tenantId,
	accountStatus: User["accountStatus"] = "active",
): User => ({
	userId: "user-1" as UserId,
	tenantId: userTenantId,
	displayName: "Viewer",
	loginEmail: "viewer@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus,
});

const lookupOf = ({
	manualExists,
	manualTenantId,
}: {
	manualExists: boolean;
	manualTenantId: TenantId | null;
}): ManualLookup => ({
	findManualById: vi.fn(async () =>
		manualExists
			? { manualId, workId: "work-1", voiceReuseAllowed: false }
			: null,
	),
	findManualTenantId: vi.fn(async () => manualTenantId),
});

describe("checkManualAccess", () => {
	it("returns ok for an active viewer of the manual's tenant", async () => {
		const lookup = lookupOf({ manualExists: true, manualTenantId: tenantId });
		await expect(checkManualAccess(lookup, viewer(), manualId)).resolves.toBe(
			"ok",
		);
	});

	it("returns notAllowed for a viewer of another tenant", async () => {
		const lookup = lookupOf({ manualExists: true, manualTenantId: tenantId });
		await expect(
			checkManualAccess(lookup, viewer(otherTenantId), manualId),
		).resolves.toBe("notAllowed");
	});

	it("returns notAllowed for a stopped viewer of the manual's tenant", async () => {
		const lookup = lookupOf({ manualExists: true, manualTenantId: tenantId });
		await expect(
			checkManualAccess(lookup, viewer(tenantId, "stopped"), manualId),
		).resolves.toBe("notAllowed");
	});

	it("returns notFound when the manual does not exist", async () => {
		const lookup = lookupOf({ manualExists: false, manualTenantId: tenantId });
		await expect(checkManualAccess(lookup, viewer(), manualId)).resolves.toBe(
			"notFound",
		);
	});

	it("returns notFound when the tenant lookup finds no manual", async () => {
		const lookup = lookupOf({ manualExists: true, manualTenantId: null });
		await expect(checkManualAccess(lookup, viewer(), manualId)).resolves.toBe(
			"notFound",
		);
	});

	it("starts both lookups before either one resolves", async () => {
		const lookup = lookupOf({ manualExists: true, manualTenantId: tenantId });
		const pending = checkManualAccess(lookup, viewer(), manualId);
		expect(lookup.findManualById).toHaveBeenCalledTimes(1);
		expect(lookup.findManualTenantId).toHaveBeenCalledTimes(1);
		await pending;
	});
});
