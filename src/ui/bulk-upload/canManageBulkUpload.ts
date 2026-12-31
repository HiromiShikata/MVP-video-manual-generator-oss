import { canManageAdministration } from "../administration/canManageAdministration";
import type { CurrentUser } from "../currentUser";

export const canManageBulkUpload = (
	currentUser: Pick<CurrentUser, "roleKind" | "permissionCodes">,
): boolean => canManageAdministration(currentUser);
