import { describe, expect, it } from "vitest";
import type { TenantId, UserId } from "../shared/ids";
import type { AuditLogEntry } from "./AuditLogEntry";
import { auditLogEntriesToCsv, neutralizeCsvCell } from "./auditLogCsv";

const entry = (overrides: Partial<AuditLogEntry> = {}): AuditLogEntry => ({
	auditLogEntryId: "entry-1",
	tenantId: "tenant-1" as TenantId,
	actorUserId: "user-1" as UserId,
	operation: "POST /api/users",
	targetKind: "users",
	targetId: "user-1",
	result: "succeeded",
	occurredAt: "2026-12-28T00:00:00Z" as AuditLogEntry["occurredAt"],
	clientIpAddress: "203.0.113.1",
	...overrides,
});

describe("neutralizeCsvCell", () => {
	it.each([
		["equals", "=SUM(A1)", "'=SUM(A1)"],
		["plus", "+formula", "'+formula"],
		["minus", "-formula", "'-formula"],
		["at", "@formula", "'@formula"],
		["tab", "\tvalue", "'\tvalue"],
		["carriage return", "\rvalue", "'\rvalue"],
		["normal", "plain", "plain"],
		["empty", "", ""],
	])("handles %s", (_label, value, expected) =>
		expect(neutralizeCsvCell(value)).toBe(expected),
	);
});

describe("auditLogEntriesToCsv", () => {
	it("writes RFC 4180 rows with every cell neutralized and quoted as needed", () => {
		const csv = auditLogEntriesToCsv([
			entry({
				tenantId: null,
				actorUserId: null,
				operation: '=unsafe,"quoted"\nnext',
				targetKind: null,
				targetId: null,
				clientIpAddress: null,
			}),
		]);
		expect(csv).toBe(
			'occurredAtUtc,tenantId,actorUserId,operation,targetKind,targetId,result,clientIpAddress\r\n2026-12-28T00:00:00Z,,,"\'=unsafe,""quoted""\nnext",,,succeeded,\r\n',
		);
	});
	it("neutralizes every non-null cell, including identifiers and IP addresses", () => {
		const csv = auditLogEntriesToCsv([
			entry({
				tenantId: "=tenant" as TenantId,
				actorUserId: "+actor" as UserId,
				operation: "-operation",
				targetKind: "@kind",
				targetId: "\t-id",
				clientIpAddress: "\r-ip",
			}),
		]);
		expect(csv).toContain("'=tenant");
		expect(csv).toContain("'+actor");
		expect(csv).toContain("'-operation");
		expect(csv).toContain("'@kind");
		expect(csv).toContain("'\t-id");
		expect(csv).toContain("'\r-ip");
	});
});
