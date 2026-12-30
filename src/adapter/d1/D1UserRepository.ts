import type { TenantId, UserId } from "../../domain/shared/ids";
import type { User } from "../../domain/user/User";
import type { UserRepository } from "../../domain/user/UserRepository";
import type { D1Database } from "./D1Database";

const map = (row: Record<string, unknown>): User => ({
	userId: row.user_id as UserId,
	tenantId: row.tenant_id as TenantId,
	displayName: row.display_name as string,
	loginEmail: row.login_email as string,
	roleIds: [],
	userOrganizationPositions: [],
	accountStatus: row.account_status as User["accountStatus"],
});
export class D1UserRepository implements UserRepository {
	constructor(private readonly database: D1Database) {}
	private async withRelatedRows(user: User): Promise<User> {
		const [roles, positions] = await Promise.all([
			this.database
				.prepare("SELECT user_id, role_id FROM user_roles WHERE user_id = ?")
				.bind(user.userId)
				.all<{ user_id: string; role_id: string }>(),
			this.database
				.prepare(
					"SELECT user_id, organization_id, position_id FROM user_organization_positions WHERE user_id = ?",
				)
				.bind(user.userId)
				.all<{
					user_id: string;
					organization_id: string;
					position_id: string;
				}>(),
		]);
		return {
			...user,
			roleIds: roles.results.map(
				(row) => row.role_id as User["roleIds"][number],
			),
			userOrganizationPositions: positions.results.map((row) => ({
				userId: row.user_id,
				organizationId: row.organization_id,
				positionId: row.position_id,
			})),
		};
	}
	async findCredentialByLoginEmail(loginEmail: string) {
		const row = await this.database
			.prepare("SELECT * FROM users WHERE login_email = ?")
			.bind(loginEmail)
			.first<Record<string, unknown>>();
		return row === null
			? null
			: {
					user: await this.withRelatedRows(map(row)),
					passwordHash: row.password_hash as string,
				};
	}
	async findUserById(userId: UserId) {
		const row = await this.database
			.prepare("SELECT * FROM users WHERE user_id = ?")
			.bind(userId)
			.first<Record<string, unknown>>();
		return row === null ? null : this.withRelatedRows(map(row));
	}
	async listUsers(input: { tenantId: TenantId | null }) {
		const statement =
			input.tenantId === null
				? this.database.prepare("SELECT * FROM users")
				: this.database
						.prepare("SELECT * FROM users WHERE tenant_id = ?")
						.bind(input.tenantId);
		const result = await statement.all<Record<string, unknown>>();
		return Promise.all(
			result.results.map((row) => this.withRelatedRows(map(row))),
		);
	}
	async saveUser(input: { user: User; passwordHash: string }) {
		await this.database
			.prepare(
				"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind(
				input.user.userId,
				input.user.tenantId,
				input.user.displayName,
				input.user.loginEmail,
				input.passwordHash,
				input.user.accountStatus,
			)
			.run();
		for (const roleId of input.user.roleIds)
			await this.database
				.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)")
				.bind(input.user.userId, roleId)
				.run();
		for (const assignment of input.user.userOrganizationPositions)
			await this.database
				.prepare(
					"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
				)
				.bind(
					input.user.userId,
					assignment.organizationId,
					assignment.positionId,
				)
				.run();
	}
	async updateDisplayName(input: { userId: UserId; displayName: string }) {
		await this.database
			.prepare("UPDATE users SET display_name = ? WHERE user_id = ?")
			.bind(input.displayName, input.userId)
			.run();
	}
	async updatePasswordHash(input: { userId: UserId; passwordHash: string }) {
		await this.database
			.prepare("UPDATE users SET password_hash = ? WHERE user_id = ?")
			.bind(input.passwordHash, input.userId)
			.run();
	}
}
