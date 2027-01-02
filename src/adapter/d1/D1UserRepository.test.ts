import { describe, expect, it } from "vitest";
import type { TenantId, UserId } from "../../domain/shared/ids";
import type { User } from "../../domain/user/User";
import type { D1Database, D1Statement } from "./D1Database";
import { D1UserRepository } from "./D1UserRepository";

type RecordedStatement = { query: string; values: unknown[] };

class FakeD1Database {
	readonly statements: RecordedStatement[] = [];
	readonly batches: RecordedStatement[][] = [];
	readonly directRuns: RecordedStatement[] = [];
	batchError: Error | null = null;
	private readonly records = new Map<D1Statement, RecordedStatement>();
	constructor(
		private readonly rowsByQuery: Record<
			string,
			| Record<string, unknown>[]
			| ((values: unknown[]) => Record<string, unknown>[])
		> = {},
	) {}
	private rowsFor(record: RecordedStatement): Record<string, unknown>[] {
		const rows = this.rowsByQuery[record.query] ?? [];
		return typeof rows === "function" ? rows(record.values) : rows;
	}
	prepare(query: string): D1Statement {
		const record = { query, values: [] as unknown[] };
		this.statements.push(record);
		const statement: D1Statement = {
			bind: (...values) => {
				record.values = values;
				return statement;
			},
			first: async <T>() => (this.rowsFor(record)[0] as T | undefined) ?? null,
			all: async <T>() => ({ results: this.rowsFor(record) as T[] }),
			run: async () => {
				this.directRuns.push(record);
				return undefined;
			},
		};
		this.records.set(statement, record);
		return statement;
	}
	async batch(statements: D1Statement[]): Promise<unknown[]> {
		const recorded = statements.map((statement) => {
			const record = this.records.get(statement);
			if (record === undefined) throw new Error("unknown statement");
			return record;
		});
		this.batches.push(recorded);
		if (this.batchError !== null) throw this.batchError;
		return recorded.map(() => undefined);
	}
}

const user: User = {
	userId: "user-1" as UserId,
	tenantId: "tenant-1" as TenantId,
	displayName: "Alice",
	loginEmail: "alice@example.com",
	roleIds: ["role-a", "role-b"],
	userOrganizationPositions: [
		{ userId: "user-1", organizationId: "org-1", positionId: "pos-1" },
	],
	userOrganizations: [],
	accountStatus: "active",
};

describe("D1UserRepository", () => {
	it("updates a user's display name", async () => {
		const database = new FakeD1Database();
		await new D1UserRepository(
			database as unknown as D1Database,
		).updateDisplayName({
			userId: user.userId,
			displayName: "Updated Alice",
		});
		expect(database.statements).toEqual([
			{
				query: "UPDATE users SET display_name = ? WHERE user_id = ?",
				values: ["Updated Alice", user.userId],
			},
		]);
	});

	it("updates a user's password hash without changing the plain password", async () => {
		const database = new FakeD1Database();
		const passwordHash = "hash-of-new-password";
		await new D1UserRepository(
			database as unknown as D1Database,
		).updatePasswordHash({
			userId: user.userId,
			passwordHash,
		});
		expect(database.statements).toEqual([
			{
				query: "UPDATE users SET password_hash = ? WHERE user_id = ?",
				values: [passwordHash, user.userId],
			},
		]);
	});

	it("updates assignments in one batch and propagates a failed insert", async () => {
		const directRunCalls: string[] = [];
		const batchCalls: D1Statement[][] = [];
		let inBatch = false;
		const database = {
			prepare(query: string): D1Statement {
				const statement: D1Statement = {
					bind: () => statement,
					first: async () => null,
					all: async () => ({ results: [] }),
					run: async () => {
						if (!inBatch) directRunCalls.push(query);
						if (
							inBatch &&
							query.includes("INSERT INTO user_organization_positions")
						)
							throw new Error("insert failed");
					},
				};
				return statement;
			},
			async batch(statements: D1Statement[]) {
				batchCalls.push(statements);
				inBatch = true;
				try {
					for (const statement of statements) await statement.run();
				} finally {
					inBatch = false;
				}
			},
		};
		await expect(
			new D1UserRepository(
				database as unknown as D1Database,
			).updateUserAssignments({
				user: {
					...user,
					roleIds: ["role-new"],
					userOrganizationPositions: [
						{
							userId: user.userId,
							organizationId: "org-new",
							positionId: "pos-new",
						},
					],
					userOrganizations: [
						{ userId: user.userId, organizationId: "org-viewable" },
					],
				},
			}),
		).rejects.toThrow("insert failed");
		expect(batchCalls).toHaveLength(1);
		expect(directRunCalls).toEqual([]);
	});
	it.each([
		{ label: "no roles", roleIds: [] },
		{ label: "one role", roleIds: ["role-a"] },
		{ label: "two roles", roleIds: ["role-a", "role-b"] },
	])(
		"persists role and organization position rows: $label",
		async ({ roleIds }) => {
			const database = new FakeD1Database();
			const repository = new D1UserRepository(
				database as unknown as D1Database,
			);
			await repository.saveUser({
				user: { ...user, roleIds },
				passwordHash: "hash",
			});
			const roleStatements = database.statements.filter((statement) =>
				statement.query.includes("INSERT INTO user_roles"),
			);
			const positionStatements = database.statements.filter((statement) =>
				statement.query.includes("INSERT INTO user_organization_positions"),
			);
			expect(
				database.statements.some((statement) =>
					statement.query.includes("INSERT INTO users"),
				),
			).toBe(true);
			expect(roleStatements.map((statement) => statement.values)).toEqual(
				roleIds.map((roleId) => [user.userId, roleId]),
			);
			expect(positionStatements.map((statement) => statement.values)).toEqual([
				[user.userId, "org-1", "pos-1"],
			]);
		},
	);

	it.each([
		{
			label: "rows exist",
			relatedRows: { user_id: "user-1", role_id: "role-a" },
			positionRows: {
				user_id: "user-1",
				organization_id: "org-1",
				position_id: "pos-1",
			},
			expectedRoles: ["role-a"],
			expectedPositions: [
				{ userId: "user-1", organizationId: "org-1", positionId: "pos-1" },
			],
		},
		{
			label: "no rows exist",
			relatedRows: undefined,
			positionRows: undefined,
			expectedRoles: [],
			expectedPositions: [],
		},
	])(
		"loads related persistence rows for credentials: $label",
		async ({ relatedRows, positionRows, expectedRoles, expectedPositions }) => {
			const database = new FakeD1Database({
				"SELECT * FROM users WHERE login_email = ?": [
					{
						user_id: "user-1",
						tenant_id: "tenant-1",
						display_name: "Alice",
						login_email: "alice@example.com",
						password_hash: "hash",
						account_status: "active",
					},
				],
				"SELECT user_id, role_id FROM user_roles WHERE user_id = ?": relatedRows
					? [relatedRows]
					: [],
				"SELECT user_id, organization_id, position_id FROM user_organization_positions WHERE user_id = ?":
					positionRows ? [positionRows] : [],
			});
			const result = await new D1UserRepository(
				database as unknown as D1Database,
			).findCredentialByLoginEmail("alice@example.com");
			expect(result?.user.roleIds).toEqual(expectedRoles);
			expect(result?.user.userOrganizationPositions).toEqual(expectedPositions);
		},
	);

	it("loads role and organization position rows for every tenant-filtered user", async () => {
		const database = new FakeD1Database({
			"SELECT * FROM users WHERE tenant_id = ?": [
				{
					user_id: "user-1",
					tenant_id: "tenant-1",
					display_name: "Alice",
					login_email: "alice@example.com",
					account_status: "active",
				},
				{
					user_id: "user-2",
					tenant_id: "tenant-1",
					display_name: "Bob",
					login_email: "bob@example.com",
					account_status: "active",
				},
			],
			"SELECT ur.user_id, ur.role_id FROM user_roles ur INNER JOIN users u ON u.user_id = ur.user_id WHERE u.tenant_id = ?":
				[
					{ user_id: "user-1", role_id: "role-a" },
					{ user_id: "user-2", role_id: "role-b" },
				],
			"SELECT uop.user_id, uop.organization_id, uop.position_id FROM user_organization_positions uop INNER JOIN users u ON u.user_id = uop.user_id WHERE u.tenant_id = ?":
				[
					{
						user_id: "user-1",
						organization_id: "org-1",
						position_id: "pos-1",
					},
					{
						user_id: "user-2",
						organization_id: "org-2",
						position_id: "pos-2",
					},
				],
			"SELECT uo.user_id, uo.organization_id FROM user_organizations uo INNER JOIN users u ON u.user_id = uo.user_id WHERE u.tenant_id = ?":
				[],
		});
		const users = await new D1UserRepository(
			database as unknown as D1Database,
		).listUsers({ tenantId: "tenant-1" as TenantId });
		expect(users.map((candidate) => candidate.roleIds)).toEqual([
			["role-a"],
			["role-b"],
		]);
		expect(
			users.map((candidate) => candidate.userOrganizationPositions),
		).toEqual([
			[{ userId: "user-1", organizationId: "org-1", positionId: "pos-1" }],
			[{ userId: "user-2", organizationId: "org-2", positionId: "pos-2" }],
		]);
	});

	it("writes viewable organizations with user assignments", async () => {
		const database = new FakeD1Database();
		await new D1UserRepository(
			database as unknown as D1Database,
		).updateUserAssignments({
			user: {
				...user,
				roleIds: ["role-new"],
				userOrganizationPositions: [
					{
						userId: user.userId,
						organizationId: "org-new",
						positionId: "pos-new",
					},
				],
				userOrganizations: [
					{ userId: user.userId, organizationId: "org-viewable" },
				],
			},
		});
		expect(
			database.statements
				.filter((statement) => statement.query.includes("user_organizations"))
				.map((statement) => statement.values),
		).toContainEqual([user.userId, "org-viewable"]);
	});
});

describe("D1UserRepository.saveUsers", () => {
	const secondUser: User = {
		...user,
		userId: "user-2" as UserId,
		loginEmail: "bob@example.com",
		displayName: "Bob",
		roleIds: [],
		userOrganizationPositions: [],
	};

	it("writes every entry through one batch call and stores only the password hash", async () => {
		const database = new FakeD1Database();
		const repository = new D1UserRepository(database as unknown as D1Database);
		await repository.saveUsers([
			{ user, passwordHash: "hash-1" },
			{ user: secondUser, passwordHash: "hash-2" },
		]);
		expect(database.batches).toHaveLength(1);
		const userInserts = database.batches[0].filter((statement) =>
			statement.query.startsWith("INSERT INTO users "),
		);
		expect(userInserts.map((statement) => statement.values)).toEqual([
			["user-1", "tenant-1", "Alice", "alice@example.com", "hash-1", "active"],
			["user-2", "tenant-1", "Bob", "bob@example.com", "hash-2", "active"],
		]);
		expect(database.directRuns).toEqual([]);
	});

	it("writes the role, organization position and organization rows of the entries, inside the batch", async () => {
		const database = new FakeD1Database();
		const repository = new D1UserRepository(database as unknown as D1Database);
		await repository.saveUsers([
			{
				user: {
					...user,
					userOrganizations: [
						{ userId: user.userId, organizationId: "org-viewable" },
					],
				},
				passwordHash: "hash-1",
			},
		]);
		expect(database.batches[0].map((statement) => statement.query)).toEqual([
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
			"INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
			"INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
			"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
			"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
		]);
		expect(database.directRuns).toEqual([]);
	});

	it("persists each imported user's organization memberships as user_organizations rows", async () => {
		const database = new FakeD1Database();
		const repository = new D1UserRepository(database as unknown as D1Database);
		await repository.saveUsers([
			{
				user: {
					...user,
					userOrganizations: [
						{ userId: user.userId, organizationId: "org-viewable" },
					],
				},
				passwordHash: "hash-1",
			},
			{
				user: {
					...secondUser,
					userOrganizations: [
						{ userId: secondUser.userId, organizationId: "org-a" },
						{ userId: secondUser.userId, organizationId: "org-b" },
					],
				},
				passwordHash: "hash-2",
			},
		]);
		const membershipInserts = database.batches[0]
			.filter((statement) =>
				statement.query.startsWith("INSERT INTO user_organizations "),
			)
			.map((statement) => statement.values);
		expect(membershipInserts).toEqual([
			["user-1", "org-viewable"],
			["user-2", "org-a"],
			["user-2", "org-b"],
		]);
	});

	it("writes no rows for an empty array", async () => {
		const database = new FakeD1Database();
		const repository = new D1UserRepository(database as unknown as D1Database);
		await repository.saveUsers([]);
		const writes = database.batches
			.flat()
			.filter((statement) => statement.query.startsWith("INSERT"));
		expect(writes).toEqual([]);
		expect(database.directRuns).toEqual([]);
	});

	it("propagates a rejected batch to the caller", async () => {
		const database = new FakeD1Database();
		database.batchError = new Error("UNIQUE constraint failed");
		const repository = new D1UserRepository(database as unknown as D1Database);
		await expect(
			repository.saveUsers([{ user, passwordHash: "hash-1" }]),
		).rejects.toThrow("UNIQUE constraint failed");
	});
});

describe("D1UserRepository.updateUserAssignments account status", () => {
	it.each([
		{ accountStatus: "active" as const },
		{ accountStatus: "stopped" as const },
	])(
		"writes the account status column when it is $accountStatus",
		async ({ accountStatus }) => {
			const database = new FakeD1Database();
			await new D1UserRepository(
				database as unknown as D1Database,
			).updateUserAssignments({ user: { ...user, accountStatus } });
			expect(
				database.batches
					.flat()
					.filter((statement) => statement.query.startsWith("UPDATE users"))
					.map((statement) => statement.values),
			).toEqual([[accountStatus, user.userId]]);
		},
	);
});
