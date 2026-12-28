import type { Position } from "../../domain/position/Position";
import type { Role } from "../../domain/role/Role";
import type { TenantId, UserId } from "../../domain/shared/ids";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import type { D1Database } from "./D1Database";
import { D1PositionRepository } from "./D1PositionRepository";
import { D1RoleRepository } from "./D1RoleRepository";
import { D1UserRepository } from "./D1UserRepository";

export class D1UserDirectory implements UserDirectory {
	private readonly users: D1UserRepository;
	private readonly positions: D1PositionRepository;
	private readonly roles: D1RoleRepository;

	constructor(database: D1Database) {
		this.users = new D1UserRepository(database);
		this.positions = new D1PositionRepository(database);
		this.roles = new D1RoleRepository(database);
	}

	findUserById(userId: UserId): Promise<User | null> {
		return this.users.findUserById(userId);
	}

	listUsersByTenantId(tenantId: TenantId): Promise<User[]> {
		return this.users.listUsers({ tenantId });
	}

	listPositionsByTenantId(tenantId: TenantId): Promise<Position[]> {
		return this.positions.listPositions({ tenantId });
	}

	listRolesByTenantId(tenantId: TenantId): Promise<Role[]> {
		return this.roles.listRoles({ tenantId });
	}

	async listSuperUserRoles(): Promise<Role[]> {
		const roles = await this.roles.listRoles({ tenantId: null });
		return roles.filter((role) => role.roleKind === "superUser");
	}
}
