import { describe, expect, it } from "vitest";
import type { User } from "../user/User";
import { canViewManual } from "./canViewManual";

const user = (
	tenantId: string,
	accountStatus: User["accountStatus"],
): User => ({
	userId: "user-1" as User["userId"],
	tenantId: tenantId as User["tenantId"],
	displayName: "User",
	loginEmail: "user@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus,
});

describe("manual visibility", () => {
	it.each([
		{
			viewer: user("tenant-1", "active"),
			manualTenantId: "tenant-1",
			expected: true,
		},
		{
			viewer: user("tenant-1", "stopped"),
			manualTenantId: "tenant-1",
			expected: false,
		},
		{
			viewer: user("tenant-2", "active"),
			manualTenantId: "tenant-1",
			expected: false,
		},
	])(
		"returns $expected for tenant and account status",
		({ viewer, manualTenantId, expected }) => {
			expect(
				canViewManual({
					viewer,
					manualTenantId: manualTenantId as User["tenantId"],
				}),
			).toBe(expected);
		},
	);
});
