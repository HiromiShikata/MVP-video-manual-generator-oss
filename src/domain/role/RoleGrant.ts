import type { PermissionCode, Role } from "./Role";

export type RoleGrantCaller = {
	isSuperUser: boolean;
	isTenantAdministrator: boolean;
	permissionCodes: readonly PermissionCode[];
};

export const roleGrantCallerFrom = (
	callerRoles: readonly Role[],
): RoleGrantCaller => ({
	isSuperUser: callerRoles.some((role) => role.roleKind === "superUser"),
	isTenantAdministrator: callerRoles.some(
		(role) => role.roleKind === "tenantAdministrator",
	),
	permissionCodes: [
		...new Set(callerRoles.flatMap((role) => role.permissionCodes)),
	],
});

const holdsEveryPermission = (
	caller: RoleGrantCaller,
	permissionCodes: readonly PermissionCode[],
): boolean =>
	permissionCodes.every((code) => caller.permissionCodes.includes(code));

// Owner and SuperAdmin may grant any role; the Owner role itself is granted by
// them only. Anyone else may grant only a role whose permissions they all hold.
export const canGrantRole = (caller: RoleGrantCaller, role: Role): boolean => {
	if (caller.isSuperUser) return true;
	if (role.roleKind === "superUser") return false;
	if (caller.isTenantAdministrator) return true;
	if (role.roleKind === "tenantAdministrator") return false;
	return holdsEveryPermission(caller, role.permissionCodes);
};

// Owner and SuperAdmin may create a role with any permission. Anyone else may
// create a role only with permissions they all hold.
export const canCreateRoleWithPermissions = (
	caller: RoleGrantCaller,
	permissionCodes: readonly PermissionCode[],
): boolean =>
	caller.isSuperUser ||
	caller.isTenantAdministrator ||
	holdsEveryPermission(caller, permissionCodes);
