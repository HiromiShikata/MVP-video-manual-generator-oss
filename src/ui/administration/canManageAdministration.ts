import type { CurrentUser } from "../currentUser";

// Owners, SuperAdmins, and anyone holding the user-registration permission may
// open the user, organization, position and role screens.
export const canManageAdministration = (
	currentUser: Pick<CurrentUser, "roleKind" | "permissionCodes">,
): boolean =>
	currentUser.roleKind === "superUser" ||
	currentUser.roleKind === "tenantAdministrator" ||
	currentUser.permissionCodes.includes("registerUser");
