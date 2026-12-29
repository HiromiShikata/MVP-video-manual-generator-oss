import { describe, expect, it } from "vitest";
import type { AuditLogEntryFilter } from "../../domain/auditLog/AuditLogEntry";
import { D1AuditLogEntryRepository } from "./D1AuditLogEntryRepository";
import type { D1Database, D1Statement } from "./D1Database";

const databaseWithTrace = (rows: Record<string, unknown>[]) => {
	const trace: { query: string; values: unknown[] }[] = [];
	const database = {
		prepare(query: string): D1Statement {
			const statement = {
				bind: (...values: unknown[]) => {
					trace.push({ query, values });
					return statement;
				},
				all: async <T>() => ({ results: rows as T[] }),
				first: async <T>() => (rows[0] as T) ?? null,
				run: async () => undefined,
			};
			return statement;
		},
	} as unknown as D1Database;
	return { database, trace };
};

describe("D1AuditLogEntryRepository", () => {
	it("only executes insert and select statements and exposes no mutation methods", async () => {
		const { database, trace } = databaseWithTrace([]);
		const repository = new D1AuditLogEntryRepository(database);
		await repository.saveAuditLogEntry({
			auditLogEntryId: "e1",
			tenantId: "t1" as never,
			actorUserId: "u1" as never,
			operation: "POST /api/users",
			targetKind: "users",
			targetId: "u1",
			result: "succeeded",
			occurredAt: "2026-12-28T00:00:00Z" as never,
			clientIpAddress: null,
		});
		await repository.listAuditLogEntries({
			tenantId: "t1" as never,
			includeUnassigned: false,
			limit: 50,
			offset: 0,
		});
		await repository.listAuditLogOperations("t1" as never, false);

		expect(
			Object.getOwnPropertyNames(Object.getPrototypeOf(repository)).filter(
				(name) => name !== "constructor" && /update|delete/i.test(name),
			),
		).toEqual([]);
		expect(
			trace.every(({ query }) => !/\bUPDATE\b|\bDELETE\b/i.test(query)),
		).toBe(true);
	});

	it("saves and lists entries using the audit_log_entries table", async () => {
		const { database, trace } = databaseWithTrace([
			{
				audit_log_entry_id: "e2",
				tenant_id: "t1",
				actor_user_id: null,
				operation: "DELETE /api/users/:id",
				target_kind: "users",
				target_id: "u2",
				result: "failed",
				occurred_at: "2026-12-28T01:00:00Z",
				client_ip_address: null,
			},
		]);
		const repository = new D1AuditLogEntryRepository(database);
		await repository.saveAuditLogEntry({
			auditLogEntryId: "e1",
			tenantId: "t1" as never,
			actorUserId: "u1" as never,
			operation: "POST /api/users",
			targetKind: "users",
			targetId: "u1",
			result: "succeeded",
			occurredAt: "2026-12-28T00:00:00Z" as never,
			clientIpAddress: "127.0.0.1",
		});
		expect(trace[0].values).toEqual([
			"e1",
			"t1",
			"u1",
			"POST /api/users",
			"users",
			"u1",
			"succeeded",
			"2026-12-28T00:00:00Z",
			"127.0.0.1",
		]);
		const listed = await repository.listAuditLogEntries({
			tenantId: "t1" as never,
			includeUnassigned: false,
			from: "2026-12-01T00:00:00Z" as never,
			to: "2027-01-01T00:00:00Z" as never,
			actorUserId: "u1" as never,
			operation: "POST /api/users",
			limit: 20,
			offset: 40,
		} satisfies AuditLogEntryFilter);
		expect(listed).toEqual([
			{
				auditLogEntryId: "e2",
				tenantId: "t1",
				actorUserId: null,
				operation: "DELETE /api/users/:id",
				targetKind: "users",
				targetId: "u2",
				result: "failed",
				occurredAt: "2026-12-28T01:00:00Z",
				clientIpAddress: null,
			},
		]);
		expect(trace[0].query).toContain("audit_log_entries");
		expect(trace[1].query).toContain("tenant_id = ?");
		expect(trace[1].query).toContain("occurred_at >= ?");
		expect(trace[1].query).toContain("occurred_at < ?");
		expect(trace[1].query).toContain("actor_user_id = ?");
		expect(trace[1].query).toContain("operation = ?");
		expect(trace[1].query).toContain(
			"ORDER BY occurred_at DESC, audit_log_entry_id DESC",
		);
		expect(trace[1].query).toContain("LIMIT ? OFFSET ?");
		expect(trace[1].values).toEqual([
			"t1",
			"2026-12-01T00:00:00Z",
			"2027-01-01T00:00:00Z",
			"u1",
			"POST /api/users",
			20,
			40,
		]);
	});
	it("always binds the tenant, limit, and offset", async () => {
		const { database, trace } = databaseWithTrace([]);
		await new D1AuditLogEntryRepository(database).listAuditLogEntries({
			tenantId: "tenant-a" as never,
			includeUnassigned: false,
			limit: 1,
			offset: 0,
		});
		expect(trace[0].values).toEqual(["tenant-a", 1, 0]);
	});
	it("uses tenant-only SQL without unassigned rows", async () => {
		const { database, trace } = databaseWithTrace([]);
		await new D1AuditLogEntryRepository(database).listAuditLogEntries({
			tenantId: "tenant-a" as never,
			includeUnassigned: false,
			limit: 50,
			offset: 0,
		});

		expect(trace[0].query).toContain("tenant_id = ?");
		expect(trace[0].query).not.toContain("IS NULL");
	});
	it.each([
		{
			includeUnassigned: false,
			query: "tenant_id = ?",
		},
		{
			includeUnassigned: true,
			query: "(tenant_id = ? OR tenant_id IS NULL)",
		},
	])(
		"lists entries with the expected tenant scope for includeUnassigned=$includeUnassigned",
		async ({ includeUnassigned, query }) => {
			const { database, trace } = databaseWithTrace([]);
			await new D1AuditLogEntryRepository(database).listAuditLogEntries({
				tenantId: "tenant-a" as never,
				includeUnassigned,
				limit: 1,
				offset: 0,
			});
			expect(trace[0].query).toContain(query);
			expect(trace[0].query.includes("IS NULL")).toBe(includeUnassigned);
			expect(trace[0].values).toEqual(["tenant-a", 1, 0]);
		},
	);
	it("lists operations with unassigned entries for a super user scope", async () => {
		const { database, trace } = databaseWithTrace([]);
		await new D1AuditLogEntryRepository(database).listAuditLogOperations(
			"tenant-a" as never,
			true,
		);
		expect(trace[0].query).toContain("(tenant_id = ? OR tenant_id IS NULL)");
		expect(trace[0].query).toContain("SELECT DISTINCT operation");
		expect(trace[0].values).toEqual(["tenant-a"]);
	});
});
