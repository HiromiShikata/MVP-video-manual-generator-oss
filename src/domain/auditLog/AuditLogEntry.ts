import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { TenantId, UserId } from "../shared/ids";

export type AuditLogResult = "succeeded" | "failed";
export type AuditLogEntry = {
	auditLogEntryId: string;
	tenantId: TenantId | null;
	actorUserId: UserId | null;
	operation: string;
	targetKind: string | null;
	targetId: string | null;
	result: AuditLogResult;
	occurredAt: UtcIso8601;
	clientIpAddress: string | null;
};
export type AuditLogEntryFilter = {
	tenantId: TenantId;
	includeUnassigned: boolean;
	from?: UtcIso8601;
	to?: UtcIso8601;
	actorUserId?: UserId;
	operation?: string;
	limit: number;
	offset: number;
};
export type AuditLogEntryRepository = {
	saveAuditLogEntry(entry: AuditLogEntry): Promise<void>;
	listAuditLogEntries(filter: AuditLogEntryFilter): Promise<AuditLogEntry[]>;
	listAuditLogOperations(
		tenantId: TenantId,
		includeUnassigned: boolean,
	): Promise<string[]>;
};
