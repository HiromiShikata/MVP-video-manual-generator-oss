export type TenantContractStatus =
	| "beforePayment"
	| "active"
	| "cancellationRequested"
	| "suspendedForPayment"
	| "ended";
export interface TenantContract {
	tenantId: string;
	status: TenantContractStatus;
	paidPeriodEnd: string | null;
	endedAt: string | null;
	updatedAt: string;
}
