import { describe, expect, it } from "vitest";
import type { D1Database, D1Statement } from "./D1Database";
import { D1RoleRepository } from "./D1RoleRepository";

const databaseWithRoles = (rows: Record<string, unknown>[]) => {
	const database = {
		prepare(): D1Statement {
			const statement = {
				bind: () => statement,
				all: async <T>() => ({ results: rows as T[] }),
				first: async <T>() => (rows[0] as T) ?? null,
				run: async () => undefined,
			};
			return statement;
		},
	} as unknown as D1Database;
	return database;
};

describe("D1RoleRepository", () => {
	it("adds viewAuditLog to tenant administrators without granting it to tenant-defined roles", async () => {
		const repository = new D1RoleRepository(
			databaseWithRoles([
				{
					role_id: "owner",
					role_kind: "tenantAdministrator",
					tenant_id: "tenant-1",
					role_name: "Owner",
					permission_codes: JSON.stringify(["registerUser"]),
				},
				{
					role_id: "editor",
					role_kind: "tenantDefined",
					tenant_id: "tenant-1",
					role_name: "Editor",
					permission_codes: JSON.stringify(["registerUser"]),
				},
			]),
		);

		const roles = await repository.listRoles({ tenantId: "tenant-1" as never });

		expect(
			roles.find((role) => role.roleId === "owner")?.permissionCodes,
		).toContain("viewAuditLog");
		expect(
			roles.find((role) => role.roleId === "editor")?.permissionCodes,
		).not.toContain("viewAuditLog");
	});
});
