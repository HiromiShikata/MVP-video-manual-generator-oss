import { describe, expect, it } from "vitest";
import type { TenantId } from "../shared/ids";
import {
	createSuperUserRole,
	createTenantAdministratorRole,
	createTenantDefinedRole,
} from "./Role";

describe("role creation", () => {
	const tenantId = "tenant-1" as TenantId;
	const permissionCodes = ["registerUser", "shareKnowledge"] as const;

	it("creates the super user role with the global permissions", () => {
		expect(createSuperUserRole()).toEqual({
			roleId: "super-user-role",
			roleKind: "superUser",
			tenantId: null,
			roleName: "SuperAdmin",
			permissionCodes: [
				"shareKnowledge",
				"registerUser",
				"viewAcrossOrganizations",
				"viewAuditLog",
			],
		});
	});

	it("creates the tenant administrator role for the given tenant", () => {
		expect(createTenantAdministratorRole(tenantId)).toEqual({
			roleKind: "tenantAdministrator",
			tenantId,
			roleName: "Owner",
			permissionCodes: ["shareKnowledge", "registerUser", "viewAuditLog"],
		});
	});

	it.each([
		{ roleName: "", status: "error", reason: "emptyRoleName" },
		{ roleName: "   ", status: "error", reason: "emptyRoleName" },
	])(
		"rejects a role name that is empty or only spaces: $roleName",
		({ roleName, status, reason }) => {
			expect(
				createTenantDefinedRole({
					tenantId,
					roleName,
					permissionCodes: [...permissionCodes],
				}),
			).toEqual({ status, reason });
		},
	);

	it("creates a tenant-defined role without changing a valid role name", () => {
		expect(
			createTenantDefinedRole({
				tenantId,
				roleName: " Shift Lead ",
				permissionCodes: [...permissionCodes],
			}),
		).toEqual({
			status: "ok",
			role: {
				roleKind: "tenantDefined",
				tenantId,
				roleName: " Shift Lead ",
				permissionCodes: [...permissionCodes],
			},
		});
	});
});

describe("audit log permission", () => {
	const tenantId = "tenant-1" as TenantId;
	const permissionCodes = ["registerUser", "shareKnowledge"] as const;

	it("gives the super user and tenant administrator viewAuditLog", () => {
		expect(createSuperUserRole().permissionCodes).toContain("viewAuditLog");
		expect(createTenantAdministratorRole(tenantId).permissionCodes).toContain(
			"viewAuditLog",
		);
	});

	it("does not add viewAuditLog to a tenant-defined role unless selected", () => {
		const result = createTenantDefinedRole({
			tenantId,
			roleName: "Reader",
			permissionCodes: [...permissionCodes],
		});
		expect(result).toEqual({
			status: "ok",
			role: expect.objectContaining({ permissionCodes }),
		});
	});
});
