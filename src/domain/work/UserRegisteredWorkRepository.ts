import type { TenantId } from "../shared/ids";
import type { UserRegisteredWork } from "./UserRegisteredWork";

export interface UserRegisteredWorkRepository {
	listUserRegisteredWorksByTenant(input: {
		tenantId: TenantId;
	}): Promise<UserRegisteredWork[]>;
	findUserRegisteredWorkById(input: {
		tenantId: TenantId;
		workId: string;
	}): Promise<UserRegisteredWork | null>;
}
