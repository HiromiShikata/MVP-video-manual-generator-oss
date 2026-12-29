import type { TenantContractRepository } from "../../domain/tenantContract/TenantContractRepository";
import { isTenantContractPeriodEnded } from "../../domain/tenantContract/tenantContractRules";
export type EndTenantContractsAtPeriodEndDependencies = {
	tenantContractRepository: TenantContractRepository;
};
export type EndTenantContractsAtPeriodEndResult = {
	endedTenantIds: string[];
	failures: { tenantId: string; message: string }[];
};
// A cancellation request ends the contract at the end of the paid period; the 90-day retention counts from that end.
export const endTenantContractsAtPeriodEnd = async (
	deps: EndTenantContractsAtPeriodEndDependencies,
	nowIso: string,
): Promise<EndTenantContractsAtPeriodEndResult> => {
	const result: EndTenantContractsAtPeriodEndResult = {
		endedTenantIds: [],
		failures: [],
	};
	for (const contract of await deps.tenantContractRepository.listCancellationRequestedTenantContracts()) {
		if (!isTenantContractPeriodEnded(contract, nowIso)) continue;
		try {
			await deps.tenantContractRepository.saveTenantContract({
				...contract,
				status: "ended",
				endedAt: contract.paidPeriodEnd,
				updatedAt: nowIso,
			});
			result.endedTenantIds.push(contract.tenantId);
		} catch (error) {
			result.failures.push({
				tenantId: contract.tenantId,
				message: error instanceof Error ? error.message : String(error),
			});
		}
	}
	return result;
};
