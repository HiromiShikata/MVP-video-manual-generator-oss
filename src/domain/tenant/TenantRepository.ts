import type { TenantId } from "../shared/ids";
import type { Tenant } from "./Tenant";

export interface TenantRepository {
	findTenantById(tenantId: TenantId): Promise<Tenant | null>;
	listTenants(): Promise<Tenant[]>;
	updateTenantName?(input: {
		tenantId: TenantId;
		tenantName: string;
	}): Promise<void>;
}
