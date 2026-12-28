import type { PermissionCode, Role } from "../domain/role/Role";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type {
	OrganizationId,
	PositionId,
	RoleId,
	TenantId,
	UserId,
} from "../domain/shared/ids";

export type InitialAccountInput = {
	tenantId: TenantId;
	tenantName: string;
	organizationId: OrganizationId;
	organizationName: string;
	positionId: PositionId;
	positionRank: number;
	positionName: string;
	roleId: RoleId;
	roleKind: Role["roleKind"];
	roleName: string;
	permissionCodes: PermissionCode[];
	userId: UserId;
	displayName: string;
	loginEmail: string;
	passwordHash: string;
	createdAt: UtcIso8601;
};

export type InitialAccountStatement = { query: string; values: unknown[] };

export const buildInitialAccountStatements = (
	input: InitialAccountInput,
): InitialAccountStatement[] => {
	if (input.passwordHash.length === 0)
		throw new TypeError("passwordHash is required");
	return [
		{
			query:
				"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?) ON CONFLICT DO NOTHING",
			values: [input.tenantId, input.tenantName],
		},
		{
			query:
				"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
			values: [input.organizationId, input.tenantId, input.organizationName],
		},
		{
			query:
				"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING",
			values: [
				input.positionId,
				input.tenantId,
				input.positionRank,
				input.positionName,
			],
		},
		{
			query:
				"INSERT INTO roles (role_id, tenant_id, role_kind, role_name, permission_codes) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
			values: [
				input.roleId,
				input.roleKind === "superUser" ? null : input.tenantId,
				input.roleKind,
				input.roleName,
				JSON.stringify(input.permissionCodes),
			],
		},
		...input.permissionCodes.map((permissionCode) => ({
			query:
				"INSERT INTO role_permissions (role_id, permission_code) VALUES (?, ?) ON CONFLICT DO NOTHING",
			values: [input.roleId, permissionCode],
		})),
		{
			query:
				"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
			values: [
				input.userId,
				input.tenantId,
				input.displayName,
				input.loginEmail,
				input.passwordHash,
				"active",
			],
		},
		{
			query:
				"INSERT INTO user_roles (user_id, role_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
			values: [input.userId, input.roleId],
		},
		{
			query:
				"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
			values: [input.userId, input.organizationId, input.positionId],
		},
	];
};
