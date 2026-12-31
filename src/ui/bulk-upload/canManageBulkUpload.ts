import type { CurrentUser } from "../currentUser";

export const canManageBulkUpload = (
	currentUser: Pick<CurrentUser, "roleKind" | "permissionCodes">,
): boolean =>
	currentUser.roleKind === "superUser" ||
	currentUser.roleKind === "tenantAdministrator" ||
	currentUser.permissionCodes.includes("registerUser");
