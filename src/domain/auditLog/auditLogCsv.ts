import type { AuditLogEntry } from "./AuditLogEntry";

export const neutralizeCsvCell = (value: string): string =>
	/^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
const cell = (value: string | null): string => {
	const neutralized = neutralizeCsvCell(value ?? "");
	return /[,"\r\n]/.test(neutralized)
		? `"${neutralized.replaceAll('"', '""')}"`
		: neutralized;
};
export const auditLogEntriesToCsv = (
	entries: readonly AuditLogEntry[],
): string => {
	const header =
		"occurredAtUtc,tenantId,actorUserId,operation,targetKind,targetId,result,clientIpAddress";
	const rows = entries.map((entry) =>
		[
			entry.occurredAt,
			entry.tenantId,
			entry.actorUserId,
			entry.operation,
			entry.targetKind,
			entry.targetId,
			entry.result,
			entry.clientIpAddress,
		]
			.map(cell)
			.join(","),
	);
	return `${[header, ...rows].join("\r\n")}\r\n`;
};
