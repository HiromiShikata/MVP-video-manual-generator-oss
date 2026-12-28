import { describe, expect, it } from "vitest";
import type { PermissionCode } from "../domain/role/Role";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type {
	OrganizationId,
	PositionId,
	RoleId,
	TenantId,
	UserId,
} from "../domain/shared/ids";
import { buildInitialAccountStatements } from "./initialAccount";

const input = {
	tenantId: "tenant-1" as TenantId,
	tenantName: "Tenant One",
	organizationId: "org-1" as OrganizationId,
	organizationName: "Sales",
	positionId: "pos-1" as PositionId,
	positionRank: 1,
	positionName: "Lead",
	roleId: "role-1" as RoleId,
	roleKind: "tenantAdministrator" as const,
	roleName: "Owner",
	permissionCodes: ["shareKnowledge", "registerUser"] as PermissionCode[],
	userId: "user-1" as UserId,
	displayName: "Alice",
	loginEmail: "alice@example.com",
	passwordHash: "pbkdf2-sha256$100000$hash",
	createdAt: "2026-12-23T12:00:00Z" as UtcIso8601,
};

describe("buildInitialAccountStatements", () => {
	it.each([
		{
			label: "tenant administrator",
			roleKind: "tenantAdministrator" as const,
			permissionCodes: ["shareKnowledge", "registerUser"] as PermissionCode[],
		},
		{
			label: "super user",
			roleKind: "superUser" as const,
			permissionCodes: ["viewAcrossOrganizations"] as PermissionCode[],
		},
	])(
		"builds an idempotent initial account transaction: $label",
		({ roleKind, permissionCodes }) => {
			const statements = buildInitialAccountStatements({
				...input,
				roleKind,
				permissionCodes,
			});
			const queries = statements.map((statement) => statement.query);
			expect(queries).toEqual([
				expect.stringContaining("INSERT INTO tenants"),
				expect.stringContaining("INSERT INTO organizations"),
				expect.stringContaining("INSERT INTO positions"),
				expect.stringContaining("INSERT INTO roles"),
				...permissionCodes.map(() =>
					expect.stringContaining("INSERT INTO role_permissions"),
				),
				expect.stringContaining("INSERT INTO users"),
				expect.stringContaining("INSERT INTO user_roles"),
				expect.stringContaining("INSERT INTO user_organization_positions"),
			]);
			for (const query of queries.slice(0, 4))
				expect(query).toContain("ON CONFLICT");
			const roleStatement = statements.find((statement) =>
				statement.query.includes("INSERT INTO roles"),
			);
			expect(roleStatement?.values).toContain(
				roleKind === "superUser" ? null : input.tenantId,
			);
			const userStatement = statements.find((statement) =>
				statement.query.includes("INSERT INTO users"),
			);
			expect(userStatement?.values).toEqual(
				expect.arrayContaining([
					input.loginEmail,
					input.passwordHash,
					"active",
				]),
			);
			expect(statements.flatMap((statement) => statement.values)).not.toContain(
				"raw-password",
			);
		},
	);

	it("rejects an empty password hash with a TypeError", () => {
		expect(() =>
			buildInitialAccountStatements({ ...input, passwordHash: "" }),
		).toThrow(TypeError);
	});
});
