import type { TenantContractRepository } from "../../domain/tenantContract/TenantContractRepository";
import { isTenantDeletionDue } from "../../domain/tenantContract/tenantContractRules";
type TenantObjectIds = { recordingIds: string[]; manualIds: string[] };
type TenantDataDeleter = {
	listTenantObjectIds(tenantId: string): Promise<TenantObjectIds>;
	deleteTenantDataAndRecordDeletion(
		tenantId: string,
		deletedAt: string,
	): Promise<void>;
};
type TenantObjectDeleter = {
	deleteObjectsWithPrefixes(prefixes: string[]): Promise<void>;
};
export type DeleteDueTenantDataDependencies = {
	tenantContractRepository: TenantContractRepository;
	tenantDataStore: TenantDataDeleter;
	objectStore: TenantObjectDeleter;
};
export type DeleteDueTenantDataResult = {
	deletedTenantIds: string[];
	failures: { tenantId: string; message: string }[];
};
// Objects are removed first while their D1 rows still list them, so a failed run is resumed by the next run from the same contract.
// The D1 rows, the contract and the deletion record are removed in one atomic batch by the data store.
export const deleteDueTenantData = async (
	deps: DeleteDueTenantDataDependencies,
	nowIso: string,
): Promise<DeleteDueTenantDataResult> => {
	const result: DeleteDueTenantDataResult = {
		deletedTenantIds: [],
		failures: [],
	};
	for (const contract of await deps.tenantContractRepository.listEndedTenantContracts()) {
		if (!isTenantDeletionDue(contract, nowIso)) continue;
		try {
			const ids = await deps.tenantDataStore.listTenantObjectIds(
				contract.tenantId,
			);
			await deps.objectStore.deleteObjectsWithPrefixes([
				...ids.recordingIds.map((id) => `recordings/${id}/`),
				...ids.manualIds.map((id) => `manuals/${id}/`),
			]);
			await deps.tenantDataStore.deleteTenantDataAndRecordDeletion(
				contract.tenantId,
				nowIso,
			);
			result.deletedTenantIds.push(contract.tenantId);
		} catch (error) {
			result.failures.push({
				tenantId: contract.tenantId,
				message: error instanceof Error ? error.message : String(error),
			});
		}
	}
	return result;
};
