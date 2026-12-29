import type {
	TenantContract,
	TenantContractStatus,
} from "../../domain/tenantContract/TenantContract";
import type { TenantContractRepository } from "../../domain/tenantContract/TenantContractRepository";
import type { D1Like } from "./D1Like";
const statuses = new Set<TenantContractStatus>([
	"beforePayment",
	"active",
	"cancellationRequested",
	"suspendedForPayment",
	"ended",
]);
type Row = {
	tenant_id: string;
	status: string;
	paid_period_end: string | null;
	ended_at: string | null;
	updated_at: string;
};
const map = (row: Row): TenantContract => {
	if (!statuses.has(row.status as TenantContractStatus))
		throw new Error(`Unknown tenant contract status: ${row.status}`);
	return {
		tenantId: row.tenant_id,
		status: row.status as TenantContractStatus,
		paidPeriodEnd: row.paid_period_end,
		endedAt: row.ended_at,
		updatedAt: row.updated_at,
	};
};
export const createD1TenantContractRepository = (
	db: D1Like,
): TenantContractRepository => ({
	findTenantContractByTenantId: async (tenantId) => {
		const row = await db
			.prepare(
				"SELECT tenant_id, status, paid_period_end, ended_at, updated_at FROM tenant_contracts WHERE tenant_id = ?",
			)
			.bind(tenantId)
			.first<Row>();
		return row === null ? null : map(row);
	},
	listCancellationRequestedTenantContracts: async () =>
		(
			await db
				.prepare(
					"SELECT tenant_id, status, paid_period_end, ended_at, updated_at FROM tenant_contracts WHERE status = 'cancellationRequested' ORDER BY tenant_id",
				)
				.bind()
				.all<Row>()
		).results.map(map),
	listEndedTenantContracts: async () =>
		(
			await db
				.prepare(
					"SELECT tenant_id, status, paid_period_end, ended_at, updated_at FROM tenant_contracts WHERE status = 'ended' ORDER BY tenant_id",
				)
				.bind()
				.all<Row>()
		).results.map(map),
	saveTenantContract: async (contract) => {
		await db
			.prepare(
				"INSERT INTO tenant_contracts (tenant_id, status, paid_period_end, ended_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(tenant_id) DO UPDATE SET status = excluded.status, paid_period_end = excluded.paid_period_end, ended_at = excluded.ended_at, updated_at = excluded.updated_at",
			)
			.bind(
				contract.tenantId,
				contract.status,
				contract.paidPeriodEnd,
				contract.endedAt,
				contract.updatedAt,
			)
			.run();
	},
});
