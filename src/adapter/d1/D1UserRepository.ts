import type { TenantId, UserId } from "../../domain/shared/ids";
import type { User } from "../../domain/user/User";
import type { UserRepository } from "../../domain/user/UserRepository";
import { type D1Database, type D1Statement, runBatch } from "./D1Database";

const map = (row: Record<string, unknown>): User => ({
	userId: row.user_id as UserId,
	tenantId: row.tenant_id as TenantId,
	displayName: row.display_name as string,
	loginEmail: row.login_email as string,
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: row.account_status as User["accountStatus"],
});
export class D1UserRepository implements UserRepository {
	constructor(private readonly database: D1Database) {}
	private async withRelatedRows(user: User): Promise<User> {
		const [roles, positions, organizations] = await Promise.all([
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
			this.database
				.prepare(
					"SELECT user_id, organization_id FROM user_organizations WHERE user_id = ?",
				)
				.bind(user.userId)
				.all<{ user_id: string; organization_id: string }>(),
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
			userOrganizations: organizations.results.map((row) => ({
				userId: row.user_id,
				organizationId: row.organization_id,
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
		const users = result.results.map(map);
		if (users.length === 0) return users;
		const tenantCondition =
			input.tenantId === null ? "" : " WHERE u.tenant_id = ?";
		const tenantValues = input.tenantId === null ? [] : [input.tenantId];
		const [roles, positions, organizations] = await Promise.all([
			this.database
				.prepare(
					`SELECT ur.user_id, ur.role_id FROM user_roles ur INNER JOIN users u ON u.user_id = ur.user_id${tenantCondition}`,
				)
				.bind(...tenantValues)
				.all<{ user_id: string; role_id: string }>(),
			this.database
				.prepare(
					`SELECT uop.user_id, uop.organization_id, uop.position_id FROM user_organization_positions uop INNER JOIN users u ON u.user_id = uop.user_id${tenantCondition}`,
				)
				.bind(...tenantValues)
				.all<{
					user_id: string;
					organization_id: string;
					position_id: string;
				}>(),
			this.database
				.prepare(
					`SELECT uo.user_id, uo.organization_id FROM user_organizations uo INNER JOIN users u ON u.user_id = uo.user_id${tenantCondition}`,
				)
				.bind(...tenantValues)
				.all<{ user_id: string; organization_id: string }>(),
		]);
		return users.map((user) => ({
			...user,
			roleIds: roles.results
				.filter((row) => row.user_id === user.userId)
				.map((row) => row.role_id as User["roleIds"][number]),
			userOrganizationPositions: positions.results
				.filter((row) => row.user_id === user.userId)
				.map((row) => ({
					userId: row.user_id,
					organizationId: row.organization_id,
					positionId: row.position_id,
				})),
			userOrganizations: organizations.results
				.filter((row) => row.user_id === user.userId)
				.map((row) => ({
					userId: row.user_id,
					organizationId: row.organization_id,
				})),
		}));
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
		for (const organization of input.user.userOrganizations ?? [])
			await this.database
				.prepare(
					"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
				)
				.bind(input.user.userId, organization.organizationId)
				.run();
	}
	async updateUserAssignments(input: { user: User }) {
		const statements = [
			this.database
				.prepare("UPDATE users SET account_status = ? WHERE user_id = ?")
				.bind(input.user.accountStatus, input.user.userId),
			this.database
				.prepare("DELETE FROM user_roles WHERE user_id = ?")
				.bind(input.user.userId),
			this.database
				.prepare("DELETE FROM user_organization_positions WHERE user_id = ?")
				.bind(input.user.userId),
			this.database
				.prepare("DELETE FROM user_organizations WHERE user_id = ?")
				.bind(input.user.userId),
		];
		for (const roleId of input.user.roleIds)
			statements.push(
				this.database
					.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)")
					.bind(input.user.userId, roleId),
			);
		for (const assignment of input.user.userOrganizationPositions)
			statements.push(
				this.database
					.prepare(
						"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
					)
					.bind(
						input.user.userId,
						assignment.organizationId,
						assignment.positionId,
					),
			);
		for (const organization of input.user.userOrganizations)
			statements.push(
				this.database
					.prepare(
						"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
					)
					.bind(input.user.userId, organization.organizationId),
			);
		if (this.database.batch !== undefined)
			await this.database.batch(statements);
		else for (const statement of statements) await statement.run();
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
	async saveUsers(entries: { user: User; passwordHash: string }[]) {
		const statements: D1Statement[] = [];
		for (const input of entries) {
			statements.push(
				this.database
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
					),
			);
			for (const roleId of input.user.roleIds)
				statements.push(
					this.database
						.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)")
						.bind(input.user.userId, roleId),
				);
			for (const assignment of input.user.userOrganizationPositions)
				statements.push(
					this.database
						.prepare(
							"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
						)
						.bind(
							input.user.userId,
							assignment.organizationId,
							assignment.positionId,
						),
				);
			for (const organization of input.user.userOrganizations ?? [])
				statements.push(
					this.database
						.prepare(
							"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
						)
						.bind(input.user.userId, organization.organizationId),
				);
		}
		await runBatch(this.database, statements);
	}
}
