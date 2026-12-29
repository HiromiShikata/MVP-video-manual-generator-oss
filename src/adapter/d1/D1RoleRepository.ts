import type { Role } from "../../domain/role/Role";
import type { RoleRepository } from "../../domain/role/RoleRepository";
import type { TenantId } from "../../domain/shared/ids";
import type { D1Database } from "./D1Database";
const map = (row: Record<string, unknown>): Role => ({
	roleId: row.role_id as string,
	roleKind: row.role_kind as Role["roleKind"],
	tenantId: row.tenant_id as TenantId | null,
	roleName: row.role_name as string,
	permissionCodes: (() => {
		const permissionCodes = JSON.parse(
			row.permission_codes as string,
		) as Role["permissionCodes"];
		if (
			row.role_kind === "tenantAdministrator" &&
			!permissionCodes.includes("viewAuditLog")
		)
			return [...permissionCodes, "viewAuditLog"];
		return permissionCodes;
	})(),
});
export class D1RoleRepository implements RoleRepository {
	constructor(private readonly database: D1Database) {}
	async listRoles(input: { tenantId: TenantId | null }) {
		const statement =
			input.tenantId === null
				? this.database.prepare("SELECT * FROM roles")
				: this.database
						.prepare(
							"SELECT * FROM roles WHERE tenant_id = ? OR tenant_id IS NULL",
						)
						.bind(input.tenantId);
		return (await statement.all<Record<string, unknown>>()).results.map(map);
	}
	async saveRole(role: Role) {
		await this.database
			.prepare(
				"INSERT INTO roles (role_id, tenant_id, role_kind, role_name, permission_codes) VALUES (?, ?, ?, ?, ?)",
			)
			.bind(
				role.roleId ?? crypto.randomUUID(),
				role.tenantId,
				role.roleKind,
				role.roleName,
				JSON.stringify(role.permissionCodes),
			)
			.run();
	}
}
