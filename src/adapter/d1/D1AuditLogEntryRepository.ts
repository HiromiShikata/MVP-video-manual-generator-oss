import type {
	AuditLogEntry,
	AuditLogEntryFilter,
	AuditLogEntryRepository,
} from "../../domain/auditLog/AuditLogEntry";
import type { TenantId, UserId } from "../../domain/shared/ids";
import type { D1Database } from "./D1Database";
const map = (row: Record<string, unknown>): AuditLogEntry => ({
	auditLogEntryId: row.audit_log_entry_id as string,
	tenantId: row.tenant_id as TenantId | null,
	actorUserId: row.actor_user_id as UserId | null,
	operation: row.operation as string,
	targetKind: row.target_kind as string | null,
	targetId: row.target_id as string | null,
	result: row.result as AuditLogEntry["result"],
	occurredAt: row.occurred_at as AuditLogEntry["occurredAt"],
	clientIpAddress: row.client_ip_address as string | null,
});
export class D1AuditLogEntryRepository implements AuditLogEntryRepository {
	constructor(private readonly database: D1Database) {}
	async saveAuditLogEntry(entry: AuditLogEntry): Promise<void> {
		await this.database
			.prepare(
				"INSERT INTO audit_log_entries (audit_log_entry_id, tenant_id, actor_user_id, operation, target_kind, target_id, result, occurred_at, client_ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
			)
			.bind(
				entry.auditLogEntryId,
				entry.tenantId,
				entry.actorUserId,
				entry.operation,
				entry.targetKind,
				entry.targetId,
				entry.result,
				entry.occurredAt,
				entry.clientIpAddress,
			)
			.run();
	}
	async listAuditLogEntries(
		filter: AuditLogEntryFilter,
	): Promise<AuditLogEntry[]> {
		const conditions = [
			filter.includeUnassigned
				? "(tenant_id = ? OR tenant_id IS NULL)"
				: "tenant_id = ?",
		];
		const values: unknown[] = [filter.tenantId];
		if (filter.from !== undefined) {
			conditions.push("occurred_at >= ?");
			values.push(filter.from);
		}
		if (filter.to !== undefined) {
			conditions.push("occurred_at < ?");
			values.push(filter.to);
		}
		if (filter.actorUserId !== undefined) {
			conditions.push("actor_user_id = ?");
			values.push(filter.actorUserId);
		}
		if (filter.operation !== undefined) {
			conditions.push("operation = ?");
			values.push(filter.operation);
		}
		values.push(filter.limit, filter.offset);
		const result = await this.database
			.prepare(
				`SELECT * FROM audit_log_entries WHERE ${conditions.join(" AND ")} ORDER BY occurred_at DESC, audit_log_entry_id DESC LIMIT ? OFFSET ?`,
			)
			.bind(...values)
			.all<Record<string, unknown>>();
		return result.results.map(map);
	}
	async listAuditLogOperations(
		tenantId: TenantId,
		includeUnassigned: boolean,
	): Promise<string[]> {
		const result = await this.database
			.prepare(
				`SELECT DISTINCT operation FROM audit_log_entries WHERE ${
					includeUnassigned
						? "(tenant_id = ? OR tenant_id IS NULL)"
						: "tenant_id = ?"
				} ORDER BY operation`,
			)
			.bind(tenantId)
			.all<{ operation: string }>();
		return result.results.map((row) => row.operation);
	}
}
