import type { TenantContract } from "./TenantContract";
export const TENANT_DELETION_RETENTION_DAYS = 90;
export const isTenantRestrictedToExport = (
	contract: TenantContract | null,
): boolean =>
	contract?.status === "suspendedForPayment" || contract?.status === "ended";
export const isTenantDeletionDue = (
	contract: TenantContract | null,
	nowIso: string,
): boolean =>
	contract?.status === "ended" &&
	contract.endedAt !== null &&
	Date.parse(nowIso) - Date.parse(contract.endedAt) >
		TENANT_DELETION_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const isTenantContractPeriodEnded = (
	contract: TenantContract,
	nowIso: string,
): boolean =>
	contract.status === "cancellationRequested" &&
	contract.paidPeriodEnd !== null &&
	Date.parse(contract.paidPeriodEnd) <= Date.parse(nowIso);
