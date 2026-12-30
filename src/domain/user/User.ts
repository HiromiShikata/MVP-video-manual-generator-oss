import type { UserOrganization } from "../organization/UserOrganization";
import type { UserOrganizationPosition } from "../organization/UserOrganizationPosition";
import type { RoleId, TenantId, UserId } from "../shared/ids";

export type AccountStatus = "active" | "stopped";

export interface User {
	userId: UserId;
	tenantId: TenantId;
	displayName: string;
	loginEmail: string;
	roleIds: RoleId[];
	userOrganizationPositions: UserOrganizationPosition[];
	userOrganizations: UserOrganization[];
	accountStatus: AccountStatus;
}
