import type { TenantId } from "../shared/ids";
import type { Role } from "./Role";
export interface RoleRepository {
	listRoles(input: { tenantId: TenantId | null }): Promise<Role[]>;
	saveRole(role: Role): Promise<void>;
}
