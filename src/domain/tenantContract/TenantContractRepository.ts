import type { TenantContract } from "./TenantContract";
export interface TenantContractRepository {
	findTenantContractByTenantId(
		tenantId: string,
	): Promise<TenantContract | null>;
	listCancellationRequestedTenantContracts(): Promise<TenantContract[]>;
	listEndedTenantContracts(): Promise<TenantContract[]>;
	saveTenantContract(contract: TenantContract): Promise<void>;
}
