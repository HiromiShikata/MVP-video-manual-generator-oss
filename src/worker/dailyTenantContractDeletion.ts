import { createD1TenantContractRepository } from "../adapter/d1/D1TenantContractRepository";
import { createD1TenantDataDeleter } from "../adapter/d1/D1TenantDataDeleter";
import { createR2TenantObjectDeleter } from "../adapter/r2/R2TenantObjectDeleter";
import { TENANT_CONTRACT_FEATURE_FLAG } from "../featureFlags";
import {
	type DeleteDueTenantDataDependencies,
	deleteDueTenantData,
} from "../usecase/tenantContract/deleteDueTenantData";
import { endTenantContractsAtPeriodEnd } from "../usecase/tenantContract/endTenantContractsAtPeriodEnd";
import type { WorkerEnvironment } from "./environment";
import { isFeatureFlagEnabled, parseFeatureFlags } from "./featureFlags";
export const runDailyTenantContractDeletion = async (
	environment: WorkerEnvironment,
	scheduledTime: number,
): Promise<void> => {
	if (
		!isFeatureFlagEnabled(
			parseFeatureFlags(environment.FEATURE_FLAGS),
			TENANT_CONTRACT_FEATURE_FLAG,
		)
	)
		return;
	const deps =
		(environment.tenantContractDeletionDependencies as
			| DeleteDueTenantDataDependencies
			| undefined) ??
		(environment.DB !== undefined && environment.RECORDINGS !== undefined
			? {
					tenantContractRepository: createD1TenantContractRepository(
						environment.DB,
					),
					tenantDataStore: createD1TenantDataDeleter(environment.DB),
					objectStore: createR2TenantObjectDeleter(environment.RECORDINGS),
				}
			: undefined);
	if (deps === undefined)
		throw new Error("Tenant contract deletion bindings are required");
	const nowIso = new Date(scheduledTime).toISOString();
	const ending = await endTenantContractsAtPeriodEnd(
		{ tenantContractRepository: deps.tenantContractRepository },
		nowIso,
	);
	const deletion = await deleteDueTenantData(deps, nowIso);
	if (ending.failures.length > 0)
		throw new Error(
			`Tenant contract ending failures: ${ending.failures.map((failure) => failure.tenantId).join(", ")}`,
		);
	if (deletion.failures.length > 0)
		throw new Error(
			`Tenant deletion failures: ${deletion.failures.map((failure) => failure.tenantId).join(", ")}`,
		);
};
