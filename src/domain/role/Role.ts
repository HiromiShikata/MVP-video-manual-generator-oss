import type { RoleId, TenantId } from "../shared/ids";

export type PermissionCode =
	| "shareKnowledge"
	| "registerUser"
	| "viewAcrossOrganizations"
	| "manageProficiency"
	| "exportProficiency";

export interface Role {
	roleId?: RoleId;
	roleKind: "superUser" | "tenantAdministrator" | "tenantDefined";
	tenantId: TenantId | null;
	roleName: string;
	permissionCodes: readonly PermissionCode[];
}

export type TenantDefinedRoleInput = {
	tenantId: TenantId;
	roleName: string;
	permissionCodes: PermissionCode[];
};

export type TenantDefinedRoleResult =
	{ status: "ok"; role: Role } | { status: "error"; reason: "emptyRoleName" };

const administratorPermissionCodes: PermissionCode[] = [
	"shareKnowledge",
	"registerUser",
	"viewAcrossOrganizations",
	"manageProficiency",
	"exportProficiency",
];

const tenantAdministratorPermissionCodes: PermissionCode[] = [
	"shareKnowledge",
	"registerUser",
	"manageProficiency",
	"exportProficiency",
];

export const createSuperUserRole = (): Role => ({
	roleId: "super-user-role" as RoleId,
	roleKind: "superUser",
	tenantId: null,
	roleName: "SuperAdmin",
	permissionCodes: [...administratorPermissionCodes],
});

export const createTenantAdministratorRole = (tenantId: TenantId): Role => ({
	roleKind: "tenantAdministrator",
	tenantId,
	roleName: "Owner",
	permissionCodes: [...tenantAdministratorPermissionCodes],
});

export const createTenantDefinedRole = (
	input: TenantDefinedRoleInput,
): TenantDefinedRoleResult => {
	if (input.roleName.trim() === "")
		return { status: "error", reason: "emptyRoleName" };
	return {
		status: "ok",
		role: { roleKind: "tenantDefined", ...input },
	};
};
