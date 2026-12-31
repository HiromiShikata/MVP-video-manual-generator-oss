import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { verifyPassword } from "../domain/account/hashPassword";
import type { Organization } from "../domain/organization/Organization";
import type { Position } from "../domain/position/Position";
import type { Role } from "../domain/role/Role";
import type { TenantId, UserId } from "../domain/shared/ids";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { Tenant } from "../domain/tenant/Tenant";
import type { UsageCountRepository } from "../domain/usage/UsageCountRepository";
import type { User } from "../domain/user/User";
import type { ApplicationDependencies } from "./ApplicationDependencies";
import { handleRequest } from "./handleRequest";

vi.mock("../domain/account/hashPassword", () => ({
	verifyPassword: vi.fn(
		async ({ password }: { password: string }) => password === "password",
	),
}));

const tenantOne = "tenant-1" as TenantId;
const tenantTwo = "tenant-2" as TenantId;
const userId = "user-1" as UserId;
const activeUser: User = {
	userId,
	tenantId: tenantOne,
	displayName: "Alice",
	loginEmail: "alice@example.com",
	roleIds: ["owner"],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};
const ownerRole: Role = {
	roleId: "owner",
	roleKind: "tenantAdministrator",
	tenantId: tenantOne,
	roleName: "Owner",
	permissionCodes: ["shareKnowledge", "registerUser"],
};

class FakeDependencies {
	users = [activeUser];
	roles = [ownerRole];
	organizations: Organization[] = [];
	positions: (Position & { positionName?: string })[] = [];
	tenant: Tenant = { tenantId: tenantOne, tenantName: "Tenant One" };
	tenants: Tenant[] = [
		this.tenant,
		{ tenantId: tenantTwo, tenantName: "Tenant Two" },
	];
	sessions = new Map<string, { userId: UserId; expiresAt: UtcIso8601 }>();
	savedUsers: { user: User; passwordHash: string }[] = [];
	updatedUsers: User[] = [];
	savedRoles: Role[] = [];
	savedUserBatches: unknown[][] = [];
	savedOrganizationBatches: unknown[][] = [];
	savedPositionBatches: unknown[][] = [];
	readonly now = () => "2026-12-23T12:00:00Z" as UtcIso8601;

	asDependencies(): ApplicationDependencies {
		return {
			userRepository: {
				findCredentialByLoginEmail: async (email) => {
					const user = this.users.find(
						(candidate) => candidate.loginEmail === email,
					);
					return user ? { user, passwordHash: "stored-hash" } : null;
				},
				findUserById: async (id) =>
					this.users.find((user) => user.userId === id) ?? null,
				listUsers: async (filter) =>
					filter.tenantId === null
						? this.users
						: this.users.filter((user) => user.tenantId === filter.tenantId),
				saveUser: async (input) => {
					this.savedUsers.push(input);
					this.users.push(input.user);
				},
				updateUserAssignments: async ({ user }) => {
					this.updatedUsers.push(user);
					this.users = this.users.map((candidate) =>
						candidate.userId === user.userId ? user : candidate,
					);
				},
				saveUsers: async (entries) => {
					this.savedUserBatches.push(entries);
				},
			},
			sessionRepository: {
				saveSession: async (session) => {
					this.sessions.set(session.sessionTokenHash, {
						userId: session.userId,
						expiresAt: session.expiresAt,
					});
				},
				findUserIdBySessionTokenHash: async (input) =>
					this.sessions.get(input.sessionTokenHash)?.userId ?? null,
				deleteSession: async (tokenHash) => {
					this.sessions.delete(tokenHash);
				},
			},
			usageCountRepository: {} as UsageCountRepository,
			organizationRepository: {
				listOrganizations: async ({ tenantId }) =>
					tenantId === null
						? this.organizations
						: this.organizations.filter(
								(organization) => organization.tenantId === tenantId,
							),
				saveOrganization: async (organization) => {
					this.organizations.push(organization);
				},
				saveOrganizations: async (entries) => {
					this.savedOrganizationBatches.push(entries);
				},
			},
			positionRepository: {
				listPositions: async ({ tenantId }) =>
					tenantId === null
						? this.positions
						: this.positions.filter(
								(position) => position.tenantId === tenantId,
							),
				savePosition: async (position) => {
					this.positions.push(position);
				},
				savePositions: async (entries) => {
					this.savedPositionBatches.push(entries);
				},
			},
			roleRepository: {
				listRoles: async () => this.roles,
				saveRole: async (role) => {
					this.savedRoles.push(role);
					this.roles.push(role);
				},
			},
			tenantRepository: {
				findTenantById: async (tenantId: TenantId) =>
					this.tenant.tenantId === tenantId ? this.tenant : null,
				listTenants: async (): Promise<Tenant[]> => this.tenants,
			},
			now: this.now,
		} as ApplicationDependencies;
	}
}

const request = (
	method: string,
	path: string,
	body?: unknown,
	cookie?: string,
) =>
	new Request(`https://example.test${path}`, {
		method,
		headers: {
			...(body ? { "Content-Type": "application/json" } : {}),
			...(cookie ? { Cookie: cookie } : {}),
		},
		body: body ? JSON.stringify(body) : undefined,
	});
const json = async (response: Response) => response.json();
const cookieValue = (response: Response) =>
	response.headers.get("set-cookie")?.match(/session=([^;]+)/)?.[1] ?? "";

describe("application request handling", () => {
	it.each([
		{ label: "an empty password", password: "", status: 400 },
		{ label: "a seven-character password", password: "1234567", status: 400 },
		{ label: "an eight-character password", password: "12345678", status: 201 },
	])(
		"enforces the password minimum when creating a user: $label",
		async ({ password, status }) => {
			const dependencies = new FakeDependencies();
			dependencies.sessions.set(
				createHash("sha256").update("known").digest("hex"),
				{
					userId,
					expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
				},
			);
			const response = await handleRequest(
				request(
					"POST",
					"/api/users",
					{
						tenantId: tenantOne,
						displayName: "Bob",
						loginEmail: `${password || "empty"}@example.com`,
						password,
						roleIds: [],
						userOrganizationPositions: [],
					},
					"session=known",
				),
				dependencies.asDependencies(),
			);
			expect(response.status).toBe(status);
			if (status === 400) {
				expect(await json(response)).toEqual({
					error: "passwordTooShort",
					message: "パスワードは 8 文字以上で入力してください",
				});
				expect(dependencies.savedUsers).toHaveLength(0);
			} else {
				expect(dependencies.savedUsers).toHaveLength(1);
			}
		},
	);

	it("rejects an empty session password as invalid credentials", async () => {
		const response = await handleRequest(
			request("POST", "/api/sessions", {
				loginEmail: "alice@example.com",
				password: "",
			}),
			new FakeDependencies().asDependencies(),
		);
		expect(response.status).toBe(401);
		expect(await json(response)).toEqual({ error: "invalidCredentials" });
	});

	it("logs in with a hashed session cookie and returns no credential", async () => {
		const dependencies = new FakeDependencies();
		const response = await handleRequest(
			request("POST", "/api/sessions", {
				loginEmail: "alice@example.com",
				password: "password",
			}),
			dependencies.asDependencies(),
		);
		const body = await json(response);
		const token = cookieValue(response);
		expect(response.status).toBe(201);
		expect(response.headers.get("set-cookie")).toMatch(
			/HttpOnly; SameSite=Lax; Path=\//,
		);
		expect(body).toEqual({
			user: {
				userId,
				displayName: "Alice",
				tenantId: tenantOne,
				tenantName: "Tenant One",
				roleKind: "tenantAdministrator",
				permissionCodes: ["shareKnowledge", "registerUser"],
				organizationNames: [],
				positionNames: [],
			},
		});
		expect(JSON.stringify(body)).not.toMatch(/password/i);
		expect(
			dependencies.sessions.has(
				createHash("sha256").update(token).digest("hex"),
			),
		).toBe(true);
		expect(dependencies.sessions.has(token)).toBe(false);
	});

	it.each([
		{
			label: "wrong password",
			body: { loginEmail: "alice@example.com", password: "wrong" },
		},
		{
			label: "unknown email",
			body: { loginEmail: "missing@example.com", password: "password" },
		},
	])("rejects $label with identical invalid credentials", async ({ body }) => {
		const response = await handleRequest(
			request("POST", "/api/sessions", body),
			new FakeDependencies().asDependencies(),
		);
		expect(response.status).toBe(401);
		expect(await json(response)).toEqual({ error: "invalidCredentials" });
	});

	it("rejects stopped accounts and unauthenticated sessions", async () => {
		const dependencies = new FakeDependencies();
		dependencies.users[0] = { ...activeUser, accountStatus: "stopped" };
		const stopped = await handleRequest(
			request("POST", "/api/sessions", {
				loginEmail: "alice@example.com",
				password: "password",
			}),
			dependencies.asDependencies(),
		);
		expect(stopped.status).toBe(401);
		for (const cookie of [undefined, "session=unknown", "session=expired"]) {
			if (cookie?.endsWith("expired"))
				dependencies.sessions.set(
					createHash("sha256").update("expired").digest("hex"),
					{
						userId,
						expiresAt: "2026-12-23T11:59:59Z" as UtcIso8601,
					},
				);
			const response = await handleRequest(
				request("GET", "/api/me", undefined, cookie),
				dependencies.asDependencies(),
			);
			expect(response.status).toBe(401);
			expect(await json(response)).toEqual({ error: "unauthenticated" });
		}
	});

	it("returns the current user and invalidates a session on delete", async () => {
		const dependencies = new FakeDependencies();
		dependencies.sessions.set(
			createHash("sha256").update("known").digest("hex"),
			{
				userId,
				expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
			},
		);
		const before = await handleRequest(
			request("GET", "/api/me", undefined, "session=known"),
			dependencies.asDependencies(),
		);
		expect(before.status).toBe(200);
		const deleted = await handleRequest(
			request("DELETE", "/api/sessions", undefined, "session=known"),
			dependencies.asDependencies(),
		);
		expect(deleted.status).toBe(204);
		expect(
			(
				await handleRequest(
					request("GET", "/api/me", undefined, "session=known"),
					dependencies.asDependencies(),
				)
			).status,
		).toBe(401);
	});

	it("does not accept a session hash as the session cookie", async () => {
		const dependencies = new FakeDependencies();
		const storedSessionTokenHash = createHash("sha256")
			.update("raw-session-token")
			.digest("hex");
		dependencies.sessions.set(storedSessionTokenHash, {
			userId,
			expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
		});
		const response = await handleRequest(
			request(
				"GET",
				"/api/me",
				undefined,
				`session=${createHash("sha256").update(storedSessionTokenHash).digest("hex")}`,
			),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(401);
		expect(await json(response)).toEqual({ error: "unauthenticated" });
	});

	it.each(["/api/users", "/api/roles", "/api/organizations", "/api/positions"])(
		"requires login for %s",
		async (path) => {
			expect(
				(
					await handleRequest(
						request("GET", path),
						new FakeDependencies().asDependencies(),
					)
				).status,
			).toBe(401);
		},
	);

	it("keeps health public and rejects malformed or unknown API requests", async () => {
		const dependencies = new FakeDependencies().asDependencies();
		expect(
			(await handleRequest(request("GET", "/api/health"), dependencies)).status,
		).toBe(200);
		expect(
			(await handleRequest(request("GET", "/api/not-found"), dependencies))
				.status,
		).toBe(404);
		expect(
			(
				await handleRequest(
					new Request("https://example.test/api/sessions", {
						method: "POST",
						body: "{",
					}),
					dependencies,
				)
			).status,
		).toBe(400);
	});
});

describe("authorization and management", () => {
	const authenticated = (role: Role = ownerRole) => {
		const dependencies = new FakeDependencies();
		dependencies.roles = [role];
		dependencies.users[0] = { ...activeUser, roleIds: [role.roleId ?? "role"] };
		dependencies.sessions.set(
			createHash("sha256").update("known").digest("hex"),
			{
				userId,
				expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
			},
		);
		return dependencies;
	};

	const patchUser = (
		dependencies: FakeDependencies,
		userPath: string,
		body: unknown,
		featureFlags = new Set(["user-edit"]),
	) =>
		handleRequest(
			request("PATCH", userPath, body, "session=known"),
			dependencies.asDependencies(),
			featureFlags,
		);

	it.each([
		{
			featureFlags: new Set<string>(),
			expectedKeys: ["userId", "displayName", "tenantId"],
		},
		{
			featureFlags: new Set(["user-edit"]),
			expectedKeys: [
				"userId",
				"displayName",
				"tenantId",
				"roleIds",
				"userOrganizationPositions",
				"userOrganizations",
			],
		},
	])(
		"returns the feature-flagged public user shape from POST /api/users",
		async ({ featureFlags, expectedKeys }) => {
			const dependencies = authenticated();
			const response = await handleRequest(
				request(
					"POST",
					"/api/users",
					{
						tenantId: tenantOne,
						displayName: "Bob",
						loginEmail: "bob-shape@example.com",
						password: "password",
						roleIds: [],
						userOrganizationPositions: [],
					},
					"session=known",
				),
				dependencies.asDependencies(),
				featureFlags,
			);
			expect(response.status).toBe(201);
			expect(Object.keys((await json(response)).user).sort()).toEqual(
				[...expectedKeys].sort(),
			);
		},
	);

	it("returns the feature-flagged public user shape from GET /api/users", async () => {
		for (const featureFlags of [new Set<string>(), new Set(["user-edit"])]) {
			const dependencies = authenticated();
			const response = await handleRequest(
				request("GET", "/api/users", undefined, "session=known"),
				dependencies.asDependencies(),
				featureFlags,
			);
			const keys = Object.keys((await json(response)).users[0]);
			if (featureFlags.has("user-edit"))
				expect(keys).toEqual(
					expect.arrayContaining([
						"roleIds",
						"userOrganizationPositions",
						"userOrganizations",
					]),
				);
			else
				expect(keys).not.toEqual(
					expect.arrayContaining([
						"roleIds",
						"userOrganizationPositions",
						"userOrganizations",
					]),
				);
		}
	});

	it("returns the feature-flagged public user shape from PATCH /api/users/{userId}", async () => {
		const dependencies = authenticated();
		const response = await patchUser(dependencies, `/api/users/${userId}`, {
			roleIds: [],
			userOrganizationPositions: [],
			userOrganizations: [],
		});
		expect(Object.keys((await json(response)).user).sort()).toEqual(
			[
				"displayName",
				"roleIds",
				"tenantId",
				"userId",
				"userOrganizationPositions",
				"userOrganizations",
			].sort(),
		);
	});

	it("updates all user assignments for a tenant owner", async () => {
		const dependencies = authenticated();
		dependencies.organizations = [
			{
				organizationId: "organization-1",
				tenantId: tenantOne,
				organizationName: "One",
			},
		];
		dependencies.positions = [
			{ positionId: "position-1", tenantId: tenantOne, positionRank: 1 },
		];
		dependencies.roles.push({
			roleId: "role-member",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Member",
			permissionCodes: [],
		});
		const body = {
			roleIds: ["role-member"],
			userOrganizationPositions: [
				{ organizationId: "organization-1", positionId: "position-1" },
			],
			userOrganizations: [{ organizationId: "organization-1" }],
		};
		const response = await patchUser(
			dependencies,
			`/api/users/${userId}`,
			body,
		);
		expect(response.status).toBe(200);
		expect(await json(response)).toEqual({
			user: expect.objectContaining({
				userId,
				roleIds: body.roleIds,
				userOrganizationPositions: [
					{ userId, ...body.userOrganizationPositions[0] },
				],
				userOrganizations: [{ userId, organizationId: "organization-1" }],
			}),
		});
		expect(dependencies.updatedUsers[0]).toEqual(
			expect.objectContaining({
				roleIds: body.roleIds,
				userOrganizationPositions: [
					{ userId, ...body.userOrganizationPositions[0] },
				],
				userOrganizations: [{ userId, organizationId: "organization-1" }],
			}),
		);
	});

	it("does not write when user-edit is disabled", async () => {
		const dependencies = authenticated();
		const response = await patchUser(
			dependencies,
			`/api/users/${userId}`,
			{ roleIds: [], userOrganizationPositions: [], userOrganizations: [] },
			new Set(),
		);
		expect(response.status).toBe(404);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it.each([
		{
			name: "a caller from another tenant",
			caller: { ...activeUser, tenantId: tenantTwo, roleIds: ["owner"] },
		},
		{
			name: "a caller without the owner role",
			caller: { ...activeUser, roleIds: ["member"] },
		},
	])("rejects $name without writing", async ({ caller }) => {
		const dependencies = authenticated();
		dependencies.users[0] = caller;
		const response = await patchUser(dependencies, `/api/users/${userId}`, {
			roleIds: [],
			userOrganizationPositions: [],
			userOrganizations: [],
		});
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it("rejects a target user from another tenant without writing", async () => {
		const dependencies = authenticated();
		dependencies.users.push({
			...activeUser,
			userId: "user-2" as UserId,
			tenantId: tenantTwo,
			roleIds: [],
		});
		const response = await patchUser(dependencies, "/api/users/user-2", {
			roleIds: [],
			userOrganizationPositions: [],
			userOrganizations: [],
		});
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it("refuses a registerUser caller that assigns the tenant administrator role", async () => {
		const registrarRole: Role = {
			roleId: "registrar",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Registrar",
			permissionCodes: ["registerUser"],
		};
		const dependencies = authenticated(registrarRole);
		dependencies.roles = [registrarRole, ownerRole];
		dependencies.users.push({
			...activeUser,
			userId: "user-2" as UserId,
			roleIds: [],
		});
		const response = await patchUser(dependencies, "/api/users/user-2", {
			roleIds: ["owner"],
			userOrganizationPositions: [],
			userOrganizations: [],
		});
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it("refuses a registerUser caller that removes the tenant administrator role from a holder", async () => {
		const registrarRole: Role = {
			roleId: "registrar",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Registrar",
			permissionCodes: ["registerUser"],
		};
		const dependencies = authenticated(registrarRole);
		dependencies.roles = [registrarRole, ownerRole];
		dependencies.users.push({
			...activeUser,
			userId: "user-2" as UserId,
			roleIds: ["owner"],
		});
		const response = await patchUser(dependencies, "/api/users/user-2", {
			roleIds: [],
			userOrganizationPositions: [],
			userOrganizations: [],
		});
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it("refuses a registerUser caller that grants a role to itself", async () => {
		const registrarRole: Role = {
			roleId: "registrar",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Registrar",
			permissionCodes: ["registerUser"],
		};
		const crossOrganizationRole: Role = {
			roleId: "cross-organization",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Cross organization",
			permissionCodes: ["viewAcrossOrganizations"],
		};
		const dependencies = authenticated(registrarRole);
		dependencies.roles = [registrarRole, crossOrganizationRole];
		const response = await patchUser(dependencies, `/api/users/${userId}`, {
			roleIds: ["registrar", "cross-organization"],
			userOrganizationPositions: [],
			userOrganizations: [],
		});
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it("refuses a registerUser caller that changes its own viewable organizations", async () => {
		const registrarRole: Role = {
			roleId: "registrar",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Registrar",
			permissionCodes: ["registerUser"],
		};
		const dependencies = authenticated(registrarRole);
		dependencies.roles = [registrarRole];
		dependencies.organizations = [
			{
				organizationId: "organization-1",
				tenantId: tenantOne,
				organizationName: "One",
			},
		];
		const response = await patchUser(dependencies, `/api/users/${userId}`, {
			roleIds: ["registrar"],
			userOrganizationPositions: [],
			userOrganizations: [{ organizationId: "organization-1" }],
		});
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it("refuses a registerUser caller that assigns its own organization position", async () => {
		const registrarRole: Role = {
			roleId: "registrar",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Registrar",
			permissionCodes: ["registerUser"],
		};
		const dependencies = authenticated(registrarRole);
		dependencies.roles = [registrarRole];
		dependencies.organizations = [
			{
				organizationId: "organization-1",
				tenantId: tenantOne,
				organizationName: "One",
			},
		];
		dependencies.positions = [
			{ positionId: "position-1", tenantId: tenantOne, positionRank: 1 },
		];
		const response = await patchUser(dependencies, `/api/users/${userId}`, {
			roleIds: ["registrar"],
			userOrganizationPositions: [
				{ organizationId: "organization-1", positionId: "position-1" },
			],
			userOrganizations: [],
		});
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it.each([
		{
			name: "an unknown user",
			path: "/api/users/missing",
			body: {},
			status: 404,
		},
		{
			name: "a malformed body",
			path: `/api/users/${userId}`,
			body: { roleIds: [] },
			status: 400,
		},
	])("returns $status for $name", async ({ path, body, status }) => {
		const dependencies = authenticated();
		const response = await patchUser(dependencies, path, body);
		expect(response.status).toBe(status);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it.each([
		{
			name: "duplicate viewable organization",
			body: {
				roleIds: [],
				userOrganizationPositions: [],
				userOrganizations: [
					{ organizationId: "organization-1" },
					{ organizationId: "organization-1" },
				],
			},
		},
		{
			name: "duplicate organization and position assignment",
			body: {
				roleIds: [],
				userOrganizationPositions: [
					{ organizationId: "organization-1", positionId: "position-1" },
					{ organizationId: "organization-1", positionId: "position-1" },
				],
				userOrganizations: [],
			},
		},
	])("rejects $name without writing", async ({ body }) => {
		const dependencies = authenticated();
		dependencies.organizations = [
			{
				organizationId: "organization-1",
				tenantId: tenantOne,
				organizationName: "One",
			},
		];
		dependencies.positions = [
			{ positionId: "position-1", tenantId: tenantOne, positionRank: 1 },
		];
		const response = await patchUser(
			dependencies,
			`/api/users/${userId}`,
			body,
		);
		expect(response.status).toBe(400);
		expect(await json(response)).toEqual({ error: "invalidRequest" });
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it.each([
		{
			name: "a tenantDefined role with registerUser",
			permissionCodes: ["registerUser"] as const,
			expectedStatus: 200,
		},
		{
			name: "a tenantDefined role without registerUser",
			permissionCodes: ["shareKnowledge"] as const,
			expectedStatus: 403,
		},
	])(
		"applies the user registration permission to PATCH for $name",
		async ({ permissionCodes, expectedStatus }) => {
			const dependencies = authenticated({
				roleId: "editor",
				roleKind: "tenantDefined",
				tenantId: tenantOne,
				roleName: "Editor",
				permissionCodes,
			});
			const response = await patchUser(dependencies, `/api/users/${userId}`, {
				roleIds: ["editor"],
				userOrganizationPositions: [],
				userOrganizations: [],
			});
			expect(response.status).toBe(expectedStatus);
		},
	);

	it.each([
		{
			name: "an organization from another tenant",
			body: {
				roleIds: [],
				userOrganizationPositions: [],
				userOrganizations: [{ organizationId: "organization-2" }],
			},
		},
		{
			name: "a position from another tenant",
			body: {
				roleIds: [],
				userOrganizationPositions: [
					{ organizationId: "organization-1", positionId: "position-2" },
				],
				userOrganizations: [],
			},
		},
		{
			name: "a superUser role",
			body: {
				roleIds: ["super"],
				userOrganizationPositions: [],
				userOrganizations: [],
			},
		},
	])("rejects $name without writing", async ({ body }) => {
		const dependencies = authenticated();
		dependencies.organizations = [
			{
				organizationId: "organization-1",
				tenantId: tenantOne,
				organizationName: "One",
			},
			{
				organizationId: "organization-2",
				tenantId: tenantTwo,
				organizationName: "Two",
			},
		];
		dependencies.positions = [
			{ positionId: "position-1", tenantId: tenantOne, positionRank: 1 },
			{ positionId: "position-2", tenantId: tenantTwo, positionRank: 2 },
		];
		dependencies.roles.push({
			roleId: "super",
			roleKind: "superUser",
			tenantId: null,
			roleName: "SuperAdmin",
			permissionCodes: [],
		});
		const response = await patchUser(
			dependencies,
			`/api/users/${userId}`,
			body,
		);
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});

	it("denies tenantDefined users without registerUser and allows tenant administrators", async () => {
		const denied = authenticated({
			roleId: "member",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Member",
			permissionCodes: [],
		});
		expect(
			(
				await handleRequest(
					request("GET", "/api/users", undefined, "session=known"),
					denied.asDependencies(),
				)
			).status,
		).toBe(403);
		expect(
			(
				await handleRequest(
					request(
						"POST",
						"/api/users",
						{
							tenantId: tenantOne,
							displayName: "Bob",
							loginEmail: "bob@example.com",
							password: "password",
							roleIds: [],
							userOrganizationPositions: [],
						},
						"session=known",
					),
					denied.asDependencies(),
				)
			).status,
		).toBe(403);
		const allowed = authenticated();
		expect(
			(
				await handleRequest(
					request("GET", "/api/users", undefined, "session=known"),
					allowed.asDependencies(),
				)
			).status,
		).toBe(200);
		expect(
			(
				await handleRequest(
					request(
						"POST",
						"/api/users",
						{
							tenantId: tenantOne,
							displayName: "Bob",
							loginEmail: "bob@example.com",
							password: "password",
							roleIds: [],
							userOrganizationPositions: [],
						},
						"session=known",
					),
					allowed.asDependencies(),
				)
			).status,
		).toBe(201);
	});

	it("scopes user lists to the tenant unless the requester is a super user", async () => {
		const dependencies = authenticated();
		dependencies.users.push({
			...activeUser,
			userId: "user-2" as UserId,
			tenantId: "tenant-2" as TenantId,
			displayName: "Other",
		});
		const scoped = await handleRequest(
			request("GET", "/api/users", undefined, "session=known"),
			dependencies.asDependencies(),
		);
		expect(await json(scoped)).toEqual({
			users: [expect.objectContaining({ displayName: "Alice" })],
		});
		const superUser = authenticated({
			roleId: "super",
			roleKind: "superUser",
			tenantId: null,
			roleName: "SuperAdmin",
			permissionCodes: ["registerUser", "viewAcrossOrganizations"],
		});
		superUser.users.push({
			...activeUser,
			userId: "user-2" as UserId,
			tenantId: "tenant-2" as TenantId,
			displayName: "Other",
		});
		const all = await handleRequest(
			request("GET", "/api/users", undefined, "session=known"),
			superUser.asDependencies(),
		);
		expect((await json(all)).users).toHaveLength(2);
	});

	it.each([
		{
			label: "different tenant",
			body: {
				tenantId: "tenant-2",
				displayName: "Bob",
				loginEmail: "bob@example.com",
				password: "password",
				roleIds: [],
				userOrganizationPositions: [],
			},
			status: 403,
		},
		{
			label: "duplicate email",
			body: {
				tenantId: tenantOne,
				displayName: "Bob",
				loginEmail: "alice@example.com",
				password: "password",
				roleIds: [],
				userOrganizationPositions: [],
			},
			status: 409,
		},
	])("rejects invalid user creation: $label", async ({ body, status }) => {
		const response = await handleRequest(
			request("POST", "/api/users", body, "session=known"),
			authenticated().asDependencies(),
		);
		expect(response.status).toBe(status);
		if (status === 409)
			expect(await json(response)).toEqual({
				error: "loginEmailAlreadyUsed",
				message: "このメールは登録済みです",
			});
	});

	it("does not let a tenant administrator assign a superUser role", async () => {
		const dependencies = authenticated();
		dependencies.roles.push({
			roleId: "super",
			roleKind: "superUser",
			tenantId: null,
			roleName: "SuperAdmin",
			permissionCodes: [],
		});
		const response = await handleRequest(
			request(
				"POST",
				"/api/users",
				{
					tenantId: tenantOne,
					displayName: "Bob",
					loginEmail: "bob@example.com",
					password: "password",
					roleIds: ["super"],
					userOrganizationPositions: [],
				},
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(403);
	});

	it.each([
		{
			label: "a role from another tenant",
			role: {
				roleId: "other-tenant-role",
				roleKind: "tenantDefined" as const,
				tenantId: "tenant-2" as TenantId,
				roleName: "Other tenant",
				permissionCodes: [],
			} satisfies Role,
			status: 403,
		},
		{
			label: "a tenantless non-superUser role",
			role: {
				roleId: "fixed-role",
				roleKind: "tenantDefined" as const,
				tenantId: null,
				roleName: "Fixed role",
				permissionCodes: [],
			} satisfies Role,
			status: 201,
		},
		{
			label: "a role from the requester's tenant",
			role: {
				roleId: "tenant-role",
				roleKind: "tenantDefined" as const,
				tenantId: tenantOne,
				roleName: "Tenant role",
				permissionCodes: [],
			} satisfies Role,
			status: 201,
		},
	])(
		"accepts only roles available to the requester's tenant: $label",
		async ({ role, status }) => {
			const dependencies = authenticated();
			dependencies.roles.push(role);
			const response = await handleRequest(
				request(
					"POST",
					"/api/users",
					{
						tenantId: tenantOne,
						displayName: "Bob",
						loginEmail: `${role.roleId}@example.com`,
						password: "password",
						roleIds: [role.roleId],
						userOrganizationPositions: [],
					},
					"session=known",
				),
				dependencies.asDependencies(),
			);
			expect(response.status).toBe(status);
			if (status === 403) {
				expect(await json(response)).toEqual({ error: "forbidden" });
				expect(dependencies.savedUsers).toHaveLength(0);
			} else {
				expect(dependencies.savedUsers).toHaveLength(1);
			}
		},
	);

	it("rejects user organization positions from another tenant", async () => {
		const dependencies = authenticated();
		dependencies.organizations = [
			{
				organizationId: "org-1",
				tenantId: tenantOne,
				organizationName: "Tenant one",
			},
			{
				organizationId: "org-2",
				tenantId: "tenant-2",
				organizationName: "Tenant two",
			},
		];
		dependencies.positions = [
			{ positionId: "position-1", tenantId: tenantOne, positionRank: 1 },
			{
				positionId: "position-2",
				tenantId: "tenant-2" as TenantId,
				positionRank: 2,
			},
		];
		const response = await handleRequest(
			request(
				"POST",
				"/api/users",
				{
					tenantId: tenantOne,
					displayName: "Bob",
					loginEmail: "bob@example.com",
					password: "password",
					roleIds: [],
					userOrganizationPositions: [
						{
							userId: "pending-user",
							organizationId: "org-2",
							positionId: "position-1",
						},
					],
				},
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(403);
		expect(await json(response)).toEqual({ error: "forbidden" });
		expect(dependencies.savedUsers).toHaveLength(0);
	});

	it.each([
		{
			label: "an organization of another tenant",
			organizationId: "org-2",
			positionId: "position-1",
			status: 403,
		},
		{
			label: "a position of another tenant",
			organizationId: "org-1",
			positionId: "position-2",
			status: 403,
		},
		{
			label: "an organization that does not exist",
			organizationId: "org-missing",
			positionId: "position-1",
			status: 403,
		},
		{
			label: "an organization and a position of the target tenant",
			organizationId: "org-1",
			positionId: "position-1",
			status: 201,
		},
	])(
		"checks the tenant of user organization positions for a superUser: $label",
		async ({ organizationId, positionId, status }) => {
			const dependencies = authenticated({
				roleId: "super",
				roleKind: "superUser",
				tenantId: null,
				roleName: "SuperAdmin",
				permissionCodes: ["registerUser", "viewAcrossOrganizations"],
			});
			dependencies.organizations = [
				{
					organizationId: "org-1",
					tenantId: tenantOne,
					organizationName: "Tenant one",
				},
				{
					organizationId: "org-2",
					tenantId: tenantTwo,
					organizationName: "Tenant two",
				},
			];
			dependencies.positions = [
				{ positionId: "position-1", tenantId: tenantOne, positionRank: 1 },
				{ positionId: "position-2", tenantId: tenantTwo, positionRank: 2 },
			];
			const response = await handleRequest(
				request(
					"POST",
					"/api/users",
					{
						tenantId: tenantOne,
						displayName: "Bob",
						loginEmail: "bob@example.com",
						password: "password",
						roleIds: [],
						userOrganizationPositions: [
							{ userId: "pending-user", organizationId, positionId },
						],
					},
					"session=known",
				),
				dependencies.asDependencies(),
			);
			expect(response.status).toBe(status);
			if (status === 403) {
				expect(await json(response)).toEqual({ error: "forbidden" });
				expect(dependencies.savedUsers).toHaveLength(0);
			} else {
				expect(dependencies.savedUsers).toHaveLength(1);
			}
		},
	);

	it("returns the generated role id and stores the same role id", async () => {
		const dependencies = authenticated();
		const response = await handleRequest(
			request(
				"POST",
				"/api/roles",
				{ roleName: "Reviewer", permissionCodes: ["shareKnowledge"] },
				"session=known",
			),
			dependencies.asDependencies(),
		);
		const body = (await json(response)) as { role: Role };
		expect(response.status).toBe(201);
		expect(typeof body.role.roleId).toBe("string");
		expect(body.role.roleId).not.toBe("");
		expect(dependencies.savedRoles[0]?.roleId).toBe(body.role.roleId);
	});

	it("lets a superUser choose the tenant for organization, position, and role records", async () => {
		const dependencies = authenticated({
			roleId: "super",
			roleKind: "superUser",
			tenantId: null,
			roleName: "SuperAdmin",
			permissionCodes: ["registerUser", "viewAcrossOrganizations"],
		});
		const organization = await handleRequest(
			request(
				"POST",
				"/api/organizations",
				{ organizationName: "Support", tenantId: tenantTwo },
				"session=known",
			),
			dependencies.asDependencies(),
		);
		const position = await handleRequest(
			request(
				"POST",
				"/api/positions",
				{ positionName: "Lead", positionRank: 3, tenantId: tenantTwo },
				"session=known",
			),
			dependencies.asDependencies(),
		);
		const role = await handleRequest(
			request(
				"POST",
				"/api/roles",
				{
					roleName: "Reviewer",
					permissionCodes: ["shareKnowledge"],
					tenantId: tenantTwo,
				},
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(organization.status).toBe(201);
		expect(position.status).toBe(201);
		expect(role.status).toBe(201);
		expect(dependencies.organizations.at(-1)?.tenantId).toBe(tenantTwo);
		expect(dependencies.positions.at(-1)?.tenantId).toBe(tenantTwo);
		expect(dependencies.savedRoles.at(-1)?.tenantId).toBe(tenantTwo);
	});

	it("requires a superUser to provide a tenant for organization creation", async () => {
		const dependencies = authenticated({
			roleId: "super",
			roleKind: "superUser",
			tenantId: null,
			roleName: "SuperAdmin",
			permissionCodes: ["registerUser", "viewAcrossOrganizations"],
		});
		const response = await handleRequest(
			request(
				"POST",
				"/api/organizations",
				{ organizationName: "Support" },
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(400);
		expect(await json(response)).toEqual({ error: "invalidRequest" });
		expect(dependencies.organizations).toHaveLength(0);
	});

	it("restricts tenant administrator organization creation to the administrator tenant", async () => {
		const dependencies = authenticated();
		const denied = await handleRequest(
			request(
				"POST",
				"/api/organizations",
				{ organizationName: "Other", tenantId: tenantTwo },
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(denied.status).toBe(403);
		expect(dependencies.organizations).toHaveLength(0);
		const allowed = await handleRequest(
			request(
				"POST",
				"/api/organizations",
				{ organizationName: "Support", tenantId: tenantOne },
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(allowed.status).toBe(201);
		expect(dependencies.organizations.at(-1)?.tenantId).toBe(tenantOne);
	});

	it("lists tenants for a superUser and forbids tenant administrators", async () => {
		const superUser = authenticated({
			roleId: "super",
			roleKind: "superUser",
			tenantId: null,
			roleName: "SuperAdmin",
			permissionCodes: ["registerUser", "viewAcrossOrganizations"],
		});
		const listed = await handleRequest(
			request("GET", "/api/tenants", undefined, "session=known"),
			superUser.asDependencies(),
		);
		expect(listed.status).toBe(200);
		expect(await json(listed)).toEqual({ tenants: superUser.tenants });
		const administrator = authenticated();
		const forbidden = await handleRequest(
			request("GET", "/api/tenants", undefined, "session=known"),
			administrator.asDependencies(),
		);
		expect(forbidden.status).toBe(403);
	});

	it("hashes stored user passwords and omits them from user responses", async () => {
		const dependencies = authenticated();
		const response = await handleRequest(
			request(
				"POST",
				"/api/users",
				{
					tenantId: tenantOne,
					displayName: "Bob",
					loginEmail: "bob@example.com",
					password: "plain-password",
					roleIds: [],
					userOrganizationPositions: [],
				},
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(201);
		expect(JSON.stringify(await json(response))).not.toMatch(
			/passwordHash|plain-password/,
		);
		expect(dependencies.savedUsers[0].passwordHash).not.toBe("plain-password");
	});

	it.each([
		{ roleName: "", status: 400 },
		{ roleName: "   ", status: 400 },
		{ roleName: "Reviewer", status: 201 },
	])("validates role name $roleName", async ({ roleName, status }) => {
		const dependencies = authenticated();
		const response = await handleRequest(
			request(
				"POST",
				"/api/roles",
				{ roleName, permissionCodes: ["shareKnowledge"] },
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(status);
		if (status === 201)
			expect(dependencies.roles.at(-1)).toEqual(
				expect.objectContaining({
					roleKind: "tenantDefined",
					roleName: "Reviewer",
					permissionCodes: ["shareKnowledge"],
				}),
			);
	});

	it("scopes organizations and positions and requires registerUser to create them", async () => {
		const dependencies = authenticated();
		dependencies.organizations = [
			{
				organizationId: "org-1",
				tenantId: tenantOne,
				organizationName: "Sales",
			},
			{
				organizationId: "org-2",
				tenantId: "tenant-2",
				organizationName: "Other",
			},
		];
		dependencies.positions = [
			{ positionId: "position-1", tenantId: tenantOne, positionRank: 1 },
			{
				positionId: "position-2",
				tenantId: "tenant-2" as TenantId,
				positionRank: 2,
			},
		];
		expect(
			(
				await json(
					await handleRequest(
						request("GET", "/api/organizations", undefined, "session=known"),
						dependencies.asDependencies(),
					),
				)
			).organizations,
		).toHaveLength(1);
		expect(
			(
				await json(
					await handleRequest(
						request("GET", "/api/positions", undefined, "session=known"),
						dependencies.asDependencies(),
					),
				)
			).positions,
		).toHaveLength(1);
		expect(
			(
				await handleRequest(
					request(
						"POST",
						"/api/organizations",
						{ organizationName: "Support" },
						"session=known",
					),
					dependencies.asDependencies(),
				)
			).status,
		).toBe(201);
		expect(
			(
				await handleRequest(
					request(
						"POST",
						"/api/positions",
						{ positionName: "Lead", positionRank: 3 },
						"session=known",
					),
					dependencies.asDependencies(),
				)
			).status,
		).toBe(201);
		const denied = authenticated({
			roleId: "member",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Member",
			permissionCodes: [],
		});
		expect(
			(
				await handleRequest(
					request(
						"POST",
						"/api/organizations",
						{ organizationName: "Blocked" },
						"session=known",
					),
					denied.asDependencies(),
				)
			).status,
		).toBe(403);
		expect(
			(
				await handleRequest(
					request(
						"POST",
						"/api/positions",
						{ positionName: "Blocked", positionRank: 1 },
						"session=known",
					),
					denied.asDependencies(),
				)
			).status,
		).toBe(403);
	});

	it("returns the enriched user shape after login and from the current-user endpoint", async () => {
		const dependencies = new FakeDependencies();
		dependencies.users[0] = {
			...activeUser,
			userOrganizationPositions: [
				{ userId, organizationId: "org-1", positionId: "position-1" },
			],
		};
		dependencies.organizations = [
			{
				organizationId: "org-1",
				tenantId: tenantOne,
				organizationName: "Sales",
			},
		];
		dependencies.positions = [
			{
				positionId: "position-1",
				tenantId: tenantOne,
				positionRank: 1,
				positionName: "Lead",
			},
		];
		const login = await handleRequest(
			request("POST", "/api/sessions", {
				loginEmail: "alice@example.com",
				password: "password",
			}),
			dependencies.asDependencies(),
		);
		const loginBody = await json(login);
		const me = await handleRequest(
			request("GET", "/api/me", undefined, `session=${cookieValue(login)}`),
			dependencies.asDependencies(),
		);
		const expectedUser = {
			userId,
			displayName: "Alice",
			tenantId: tenantOne,
			roleKind: "tenantAdministrator",
			permissionCodes: ["shareKnowledge", "registerUser"],
			tenantName: "Tenant One",
			organizationNames: ["Sales"],
			positionNames: ["Lead"],
		};
		expect(loginBody).toEqual({ user: expectedUser });
		expect(await json(me)).toEqual({ user: expectedUser });
	});

	it.each([
		{
			label: "superUser wins over tenantAdministrator and tenantDefined",
			roles: [
				{ ...ownerRole, roleId: "owner" },
				{
					roleId: "super",
					roleKind: "superUser" as const,
					tenantId: null,
					roleName: "SuperAdmin",
					permissionCodes: ["registerUser", "viewAcrossOrganizations"] as const,
				},
				{
					roleId: "member",
					roleKind: "tenantDefined" as const,
					tenantId: tenantOne,
					roleName: "Member",
					permissionCodes: ["shareKnowledge"] as const,
				},
			],
			roleKind: "superUser",
			permissionCodes: [
				"shareKnowledge",
				"registerUser",
				"viewAcrossOrganizations",
			],
		},
		{
			label: "no roles defaults to tenantDefined with no permissions",
			roles: [],
			roleKind: "tenantDefined",
			permissionCodes: [],
		},
	])(
		"derives role kind and the deduplicated permission union: $label",
		async ({ roles, roleKind, permissionCodes }) => {
			const dependencies = new FakeDependencies();
			dependencies.roles = roles;
			dependencies.users[0] = {
				...activeUser,
				roleIds: roles.map((role) => role.roleId),
			};
			dependencies.sessions.set(
				createHash("sha256").update("known").digest("hex"),
				{
					userId,
					expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
				},
			);
			const response = await handleRequest(
				request("GET", "/api/me", undefined, "session=known"),
				dependencies.asDependencies(),
			);
			expect((await json(response)).user).toEqual(
				expect.objectContaining({ roleKind, permissionCodes }),
			);
		},
	);
});

describe("POST /api/sessions attempt limits", () => {
	const limiter = (allowed: boolean) => ({
		isWithinLimit: vi.fn(async (_key: string) => allowed),
	});
	it("returns 503 and records the error before checking the credential when a limiter cannot run", async () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const base = new FakeDependencies().asDependencies();
		const findCredential = vi.spyOn(
			base.userRepository,
			"findCredentialByLoginEmail",
		);
		const unavailable = {
			isWithinLimit: vi.fn(async (_key: string): Promise<boolean> => {
				throw new Error(
					"rate limit binding LOGIN_ATTEMPT_BY_ADDRESS_AND_EMAIL_RATE_LIMIT is not configured",
				);
			}),
		};
		const response = await handleRequest(
			new Request("https://example.test/api/sessions", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"cf-connecting-ip": "203.0.113.7",
				},
				body: JSON.stringify({
					loginEmail: "alice@example.com",
					password: "password",
				}),
			}),
			{
				...base,
				loginAttemptRateLimiters: {
					byAddressAndEmail: unavailable,
					byAddress: limiter(true),
				},
			},
		);
		expect(response.status).toBe(503);
		expect(await json(response)).toEqual({ error: "rateLimitUnavailable" });
		expect(findCredential).not.toHaveBeenCalled();
		expect(consoleError).toHaveBeenCalledTimes(1);
		consoleError.mockRestore();
	});
	const loginRequest = (
		loginEmail: string,
		headers: Record<string, string> = {},
	) =>
		new Request("https://example.test/api/sessions", {
			method: "POST",
			headers: { "Content-Type": "application/json", ...headers },
			body: JSON.stringify({ loginEmail, password: "password" }),
		});

	it.each([
		{
			name: "rejects before checking the credential when the address and email pair is over its limit",
			pairAllowed: false,
			addressAllowed: true,
			status: 429,
		},
		{
			name: "rejects before checking the credential when the address is over its limit",
			pairAllowed: true,
			addressAllowed: false,
			status: 429,
		},
		{
			name: "accepts a valid login when both limits allow it",
			pairAllowed: true,
			addressAllowed: true,
			status: 201,
		},
	])("$name", async ({ pairAllowed, addressAllowed, status }) => {
		vi.mocked(verifyPassword).mockClear();
		const base = new FakeDependencies().asDependencies();
		const findCredential = vi.spyOn(
			base.userRepository,
			"findCredentialByLoginEmail",
		);
		const byAddressAndEmail = limiter(pairAllowed);
		const byAddress = limiter(addressAllowed);
		const response = await handleRequest(
			loginRequest("alice@example.com", {
				"cf-connecting-ip": "203.0.113.7",
			}),
			{
				...base,
				loginAttemptRateLimiters: { byAddressAndEmail, byAddress },
			},
		);
		expect(response.status).toBe(status);
		expect(byAddressAndEmail.isWithinLimit).toHaveBeenCalledWith(
			"203.0.113.7|alice@example.com",
		);
		expect(byAddress.isWithinLimit).toHaveBeenCalledWith("203.0.113.7");
		if (status === 429) {
			expect(await json(response)).toEqual({ error: "rateLimited" });
			expect(findCredential).not.toHaveBeenCalled();
			expect(verifyPassword).not.toHaveBeenCalled();
		}
	});

	it("keys the pair limit by the trimmed, lowercased email and uses a shared key when the address header is missing", async () => {
		const base = new FakeDependencies().asDependencies();
		const byAddressAndEmail = limiter(true);
		const byAddress = limiter(true);
		await handleRequest(loginRequest("  Alice@Example.com "), {
			...base,
			loginAttemptRateLimiters: { byAddressAndEmail, byAddress },
		});
		expect(byAddressAndEmail.isWithinLimit).toHaveBeenCalledWith(
			"unknown|alice@example.com",
		);
		expect(byAddress.isWithinLimit).toHaveBeenCalledWith("unknown");
	});

	it("does not consult limits for a request without an email or password", async () => {
		const base = new FakeDependencies().asDependencies();
		const byAddressAndEmail = limiter(false);
		const byAddress = limiter(false);
		const response = await handleRequest(
			new Request("https://example.test/api/sessions", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ loginEmail: "alice@example.com" }),
			}),
			{
				...base,
				loginAttemptRateLimiters: { byAddressAndEmail, byAddress },
			},
		);
		expect(response.status).toBe(400);
		expect(byAddressAndEmail.isWithinLimit).not.toHaveBeenCalled();
		expect(byAddress.isWithinLimit).not.toHaveBeenCalled();
	});
});

describe("administration permission rules across user, role and name paths", () => {
	const registrarRole: Role = {
		roleId: "registrar",
		roleKind: "tenantDefined",
		tenantId: tenantOne,
		roleName: "Registrar",
		permissionCodes: ["registerUser"],
	};
	const viewerRole: Role = {
		roleId: "viewer",
		roleKind: "tenantDefined",
		tenantId: tenantOne,
		roleName: "Viewer",
		permissionCodes: ["viewAcrossOrganizations"],
	};
	const superRole: Role = {
		roleId: "super-user-role",
		roleKind: "superUser",
		tenantId: null,
		roleName: "SuperAdmin",
		permissionCodes: [
			"shareKnowledge",
			"registerUser",
			"viewAcrossOrganizations",
		],
	};
	const ownerTwoRole: Role = {
		roleId: "owner-two",
		roleKind: "tenantAdministrator",
		tenantId: tenantTwo,
		roleName: "Owner",
		permissionCodes: ["shareKnowledge", "registerUser"],
	};
	const callers: { label: string; role: Role; tenantId: TenantId }[] = [
		{ label: "Owner", role: ownerRole, tenantId: tenantOne },
		{ label: "registrar only", role: registrarRole, tenantId: tenantOne },
		{ label: "SuperAdmin", role: superRole, tenantId: tenantOne },
		{
			label: "Owner of another tenant",
			role: ownerTwoRole,
			tenantId: tenantTwo,
		},
	];
	const signedInAs = (caller: { role: Role; tenantId: TenantId }) => {
		const dependencies = new FakeDependencies();
		dependencies.roles = [
			ownerRole,
			registrarRole,
			viewerRole,
			superRole,
			ownerTwoRole,
		];
		dependencies.users = [
			{
				...activeUser,
				userId: "caller" as UserId,
				tenantId: caller.tenantId,
				roleIds: [caller.role.roleId as string],
			},
			{
				...activeUser,
				userId: "target" as UserId,
				displayName: "Target",
				loginEmail: "target@example.com",
				roleIds: [],
			},
		];
		dependencies.sessions.set(
			createHash("sha256").update("known").digest("hex"),
			{
				userId: "caller" as UserId,
				expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
			},
		);
		return dependencies;
	};
	const createUserBody = (roleIds: string[], loginEmail: string) => ({
		tenantId: tenantOne,
		displayName: "Bob",
		loginEmail,
		password: "password",
		roleIds,
		userOrganizationPositions: [],
	});

	describe("POST /api/users assigning a role", () => {
		it.each([
			{ caller: "Owner", roleIds: ["owner"], expected: 201 },
			{ caller: "registrar only", roleIds: ["owner"], expected: 403 },
			{ caller: "registrar only", roleIds: ["registrar"], expected: 201 },
			{ caller: "registrar only", roleIds: ["viewer"], expected: 403 },
			{ caller: "SuperAdmin", roleIds: ["owner"], expected: 201 },
			{ caller: "Owner of another tenant", roleIds: ["owner"], expected: 403 },
		])(
			"returns $expected for $caller assigning $roleIds",
			async ({ caller, roleIds, expected }) => {
				const found = callers.find((candidate) => candidate.label === caller);
				const dependencies = signedInAs(found as (typeof callers)[number]);
				const response = await handleRequest(
					request(
						"POST",
						"/api/users",
						createUserBody(
							roleIds,
							`${caller.replace(/\W/g, "")}-${roleIds[0]}@example.com`,
						),
						"session=known",
					),
					dependencies.asDependencies(),
				);
				expect(response.status).toBe(expected);
				expect(dependencies.savedUsers).toHaveLength(expected === 201 ? 1 : 0);
			},
		);
	});

	describe("PATCH /api/users/{userId} assigning a role", () => {
		it.each([
			{ caller: "Owner", roleIds: ["owner"], expected: 200 },
			{ caller: "registrar only", roleIds: ["owner"], expected: 403 },
			{ caller: "registrar only", roleIds: ["registrar"], expected: 403 },
			{ caller: "Owner of another tenant", roleIds: ["owner"], expected: 403 },
		])(
			"returns $expected for $caller assigning $roleIds",
			async ({ caller, roleIds, expected }) => {
				const found = callers.find((candidate) => candidate.label === caller);
				const dependencies = signedInAs(found as (typeof callers)[number]);
				const response = await handleRequest(
					request(
						"PATCH",
						"/api/users/target",
						{ roleIds, userOrganizationPositions: [], userOrganizations: [] },
						"session=known",
					),
					dependencies.asDependencies(),
					new Set(["user-edit"]),
				);
				expect(response.status).toBe(expected);
				expect(dependencies.updatedUsers).toHaveLength(
					expected === 200 ? 1 : 0,
				);
			},
		);
	});

	describe("POST /api/users/import assigning a role by name", () => {
		const csvFor = (roleName: string) =>
			`displayName,loginEmail,password,roleName,organizationName,positionName\nBob,bulk-${roleName}@example.com,password,${roleName},,`;
		it.each([
			{ caller: "Owner", roleName: "Owner", expectedStatus: 201 },
			{ caller: "registrar only", roleName: "Owner", expectedStatus: 422 },
			{ caller: "registrar only", roleName: "Registrar", expectedStatus: 201 },
			{ caller: "registrar only", roleName: "Viewer", expectedStatus: 422 },
			{ caller: "SuperAdmin", roleName: "Owner", expectedStatus: 201 },
		])(
			"returns $expectedStatus for $caller importing role $roleName",
			async ({ caller, roleName, expectedStatus }) => {
				const found = callers.find((candidate) => candidate.label === caller);
				const dependencies = signedInAs(found as (typeof callers)[number]);
				const response = await handleRequest(
					request(
						"POST",
						"/api/users/import",
						{
							csvText: csvFor(roleName),
							commit: true,
							...(caller === "SuperAdmin" ? { tenantId: tenantOne } : {}),
						},
						"session=known",
					),
					dependencies.asDependencies(),
				);
				expect(response.status).toBe(expectedStatus);
				expect(dependencies.savedUserBatches).toHaveLength(
					expectedStatus === 201 ? 1 : 0,
				);
			},
		);
	});

	describe("POST /api/roles permissions", () => {
		it.each([
			{
				caller: "Owner",
				permissionCodes: ["viewAcrossOrganizations"],
				expected: 201,
			},
			{
				caller: "registrar only",
				permissionCodes: ["registerUser"],
				expected: 201,
			},
			{
				caller: "registrar only",
				permissionCodes: ["viewAcrossOrganizations"],
				expected: 403,
			},
			{
				caller: "registrar only",
				permissionCodes: ["shareKnowledge", "registerUser"],
				expected: 403,
			},
			{
				caller: "SuperAdmin",
				permissionCodes: ["viewAcrossOrganizations"],
				expected: 201,
			},
		])(
			"returns $expected for $caller creating a role with $permissionCodes",
			async ({ caller, permissionCodes, expected }) => {
				const found = callers.find((candidate) => candidate.label === caller);
				const dependencies = signedInAs(found as (typeof callers)[number]);
				const response = await handleRequest(
					request(
						"POST",
						"/api/roles",
						{ tenantId: tenantOne, roleName: "New role", permissionCodes },
						"session=known",
					),
					dependencies.asDependencies(),
				);
				expect(response.status).toBe(expected);
				expect(dependencies.savedRoles).toHaveLength(expected === 201 ? 1 : 0);
			},
		);
	});

	describe("organization and position names", () => {
		const existingName = "Sales";
		it.each([
			{
				name: "   ",
				error: "required",
				message: "組織名は必須です",
				status: 400,
			},
			{
				name: existingName,
				error: "duplicateInDatabase",
				message: "同じ組織名が登録済みです",
				status: 400,
			},
			{
				name: "a".repeat(101),
				error: "tooLong",
				message: "組織名は100字以内で入力してください",
				status: 400,
			},
			{
				name: "a".repeat(100),
				error: undefined,
				message: undefined,
				status: 201,
			},
		])(
			"returns $status for an organization named $name",
			async ({ name, error, message, status }) => {
				const dependencies = signedInAs(callers[0]);
				dependencies.organizations = [
					{
						organizationId: "org-1",
						tenantId: tenantOne,
						organizationName: existingName,
					},
				];
				const response = await handleRequest(
					request(
						"POST",
						"/api/organizations",
						{ organizationName: name },
						"session=known",
					),
					dependencies.asDependencies(),
				);
				expect(response.status).toBe(status);
				if (error === undefined) {
					expect(dependencies.organizations).toHaveLength(2);
				} else {
					expect(await json(response)).toEqual({ error, message });
					expect(dependencies.organizations).toHaveLength(1);
				}
			},
		);
		it.each([
			{ name: "", error: "required", message: "役職名は必須です", status: 400 },
			{
				name: "Manager",
				error: "duplicateInDatabase",
				message: "同じ役職名が登録済みです",
				status: 400,
			},
			{
				name: "a".repeat(101),
				error: "tooLong",
				message: "役職名は100字以内で入力してください",
				status: 400,
			},
		])(
			"returns $status for a position named $name",
			async ({ name, error, message, status }) => {
				const dependencies = signedInAs(callers[0]);
				dependencies.positions = [
					{
						positionId: "pos-1",
						tenantId: tenantOne,
						positionRank: 1,
						positionName: "Manager",
					},
				];
				const response = await handleRequest(
					request(
						"POST",
						"/api/positions",
						{ positionRank: 2, positionName: name },
						"session=known",
					),
					dependencies.asDependencies(),
				);
				expect(response.status).toBe(status);
				expect(await json(response)).toEqual({ error, message });
				expect(dependencies.positions).toHaveLength(1);
			},
		);
	});

	describe("user creation messages", () => {
		it("names the registered email when the email is already used", async () => {
			const dependencies = signedInAs(callers[0]);
			const response = await handleRequest(
				request(
					"POST",
					"/api/users",
					createUserBody(["owner"], "target@example.com"),
					"session=known",
				),
				dependencies.asDependencies(),
			);
			expect(response.status).toBe(409);
			expect(await json(response)).toEqual({
				error: "loginEmailAlreadyUsed",
				message: "このメールは登録済みです",
			});
		});

		it("names the minimum length when the password is too short", async () => {
			const dependencies = signedInAs(callers[0]);
			const body = {
				...createUserBody(["owner"], "short@example.com"),
				password: "1234567",
			};
			const response = await handleRequest(
				request("POST", "/api/users", body, "session=known"),
				dependencies.asDependencies(),
			);
			expect(response.status).toBe(400);
			expect(await json(response)).toEqual({
				error: "passwordTooShort",
				message: "パスワードは 8 文字以上で入力してください",
			});
			expect(dependencies.savedUsers).toHaveLength(0);
		});
	});
});

describe("user edit keeps roles the editor cannot grant", () => {
	const registrarRole: Role = {
		roleId: "registrar",
		roleKind: "tenantDefined",
		tenantId: tenantOne,
		roleName: "Registrar",
		permissionCodes: ["registerUser"],
	};
	const viewerRole: Role = {
		roleId: "viewer",
		roleKind: "tenantDefined",
		tenantId: tenantOne,
		roleName: "Viewer",
		permissionCodes: ["viewAcrossOrganizations"],
	};
	const signedInRegistrar = () => {
		const dependencies = new FakeDependencies();
		dependencies.roles = [ownerRole, registrarRole, viewerRole];
		dependencies.users = [
			{ ...activeUser, userId: "caller" as UserId, roleIds: ["registrar"] },
			{
				...activeUser,
				userId: "target" as UserId,
				displayName: "Target",
				loginEmail: "target@example.com",
				roleIds: ["viewer"],
			},
		];
		dependencies.sessions.set(
			createHash("sha256").update("known").digest("hex"),
			{
				userId: "caller" as UserId,
				expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
			},
		);
		return dependencies;
	};

	it("allows a registrar to save a user whose held role the registrar cannot grant", async () => {
		const dependencies = signedInRegistrar();
		const response = await handleRequest(
			request(
				"PATCH",
				"/api/users/target",
				{
					roleIds: ["viewer"],
					userOrganizationPositions: [],
					userOrganizations: [],
				},
				"session=known",
			),
			dependencies.asDependencies(),
			new Set(["user-edit"]),
		);
		expect(response.status).toBe(200);
		expect(dependencies.updatedUsers).toHaveLength(1);
	});

	it("still refuses a registrar that adds a role it cannot grant to that user", async () => {
		const dependencies = signedInRegistrar();
		const response = await handleRequest(
			request(
				"PATCH",
				"/api/users/target",
				{
					roleIds: ["viewer", "owner"],
					userOrganizationPositions: [],
					userOrganizations: [],
				},
				"session=known",
			),
			dependencies.asDependencies(),
			new Set(["user-edit"]),
		);
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toHaveLength(0);
	});
});

describe("user account stop and resume through PATCH /api/users/{userId}", () => {
	const callerOwner: User = {
		...activeUser,
		userId: "caller" as UserId,
		displayName: "Caller",
		loginEmail: "caller@example.com",
		roleIds: ["owner"],
	};
	const targetUser = (accountStatus: User["accountStatus"]): User => ({
		...activeUser,
		userId: "target" as UserId,
		displayName: "Target",
		loginEmail: "target@example.com",
		roleIds: [],
		accountStatus,
	});
	const sessionHash = (token: string) =>
		createHash("sha256").update(token).digest("hex");
	const signedInOwner = (
		target: User,
		extraUsers: User[] = [],
	): FakeDependencies => {
		const dependencies = new FakeDependencies();
		dependencies.users = [callerOwner, target, ...extraUsers];
		dependencies.sessions.set(sessionHash("known"), {
			userId: callerOwner.userId,
			expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
		});
		dependencies.sessions.set(sessionHash("target-session"), {
			userId: target.userId,
			expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
		});
		return dependencies;
	};
	const patchStatus = (
		dependencies: FakeDependencies,
		userPath: string,
		accountStatus: unknown,
		featureFlags = new Set(["user-edit"]),
	) =>
		handleRequest(
			request(
				"PATCH",
				userPath,
				{
					roleIds: [],
					userOrganizationPositions: [],
					userOrganizations: [],
					accountStatus,
				},
				"session=known",
			),
			dependencies.asDependencies(),
			featureFlags,
		);
	it("stops a user: sign-in is refused and the user's existing session is refused on the next request", async () => {
		const dependencies = signedInOwner(targetUser("active"));
		const stopped = await patchStatus(
			dependencies,
			"/api/users/target",
			"stopped",
		);
		expect(stopped.status).toBe(200);
		expect(dependencies.updatedUsers.at(-1)?.accountStatus).toBe("stopped");
		const loginResponse = await handleRequest(
			request("POST", "/api/sessions", {
				loginEmail: "target@example.com",
				password: "password",
			}),
			dependencies.asDependencies(),
			new Set(["user-edit"]),
		);
		expect(loginResponse.status).toBe(401);
		expect(await json(loginResponse)).toEqual({ error: "invalidCredentials" });
		const existingSession = await handleRequest(
			request("GET", "/api/me", undefined, "session=target-session"),
			dependencies.asDependencies(),
		);
		expect(existingSession.status).toBe(401);
		expect(await json(existingSession)).toEqual({
			error: "unauthenticated",
		});
	});

	it("resumes a stopped user: the same password signs in again", async () => {
		const dependencies = signedInOwner(targetUser("stopped"));
		const resumed = await patchStatus(
			dependencies,
			"/api/users/target",
			"active",
		);
		expect(resumed.status).toBe(200);
		expect(dependencies.updatedUsers.at(-1)?.accountStatus).toBe("active");
		const loginResponse = await handleRequest(
			request("POST", "/api/sessions", {
				loginEmail: "target@example.com",
				password: "password",
			}),
			dependencies.asDependencies(),
			new Set(["user-edit"]),
		);
		expect(loginResponse.status).toBe(201);
	});

	it("refuses to stop the caller's own account and leaves the status unchanged", async () => {
		const dependencies = signedInOwner(targetUser("active"));
		const response = await patchStatus(
			dependencies,
			"/api/users/caller",
			"stopped",
		);
		expect(response.status).toBe(409);
		expect(await json(response)).toEqual({ error: "cannotStopSelf" });
		expect(dependencies.updatedUsers).toEqual([]);
	});

	it("refuses to change a user of another tenant", async () => {
		const dependencies = signedInOwner({
			...targetUser("active"),
			tenantId: tenantTwo,
		});
		const response = await patchStatus(
			dependencies,
			"/api/users/target",
			"stopped",
		);
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toEqual([]);
	});

	it("refuses a caller without the user registration permission", async () => {
		const viewerRole: Role = {
			roleId: "viewer",
			roleKind: "tenantDefined",
			tenantId: tenantOne,
			roleName: "Viewer",
			permissionCodes: ["viewAcrossOrganizations"],
		};
		const dependencies = signedInOwner(targetUser("active"));
		dependencies.roles = [ownerRole, viewerRole];
		dependencies.users = [
			{ ...callerOwner, roleIds: ["viewer"] },
			targetUser("active"),
		];
		const response = await patchStatus(
			dependencies,
			"/api/users/target",
			"stopped",
		);
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toEqual([]);
	});

	it("rejects an account status outside active and stopped", async () => {
		const dependencies = signedInOwner(targetUser("active"));
		const response = await patchStatus(
			dependencies,
			"/api/users/target",
			"deleted",
		);
		expect(response.status).toBe(400);
		expect(dependencies.updatedUsers).toEqual([]);
	});

	it("returns 404 and changes nothing while the user-edit flag is off", async () => {
		const dependencies = signedInOwner(targetUser("active"));
		const response = await patchStatus(
			dependencies,
			"/api/users/target",
			"stopped",
			new Set<string>(),
		);
		expect(response.status).toBe(404);
		expect(dependencies.updatedUsers).toEqual([]);
		expect(
			dependencies.users.find((user) => user.userId === "target")
				?.accountStatus,
		).toBe("active");
	});
});

describe("user edit by a registrar without the Owner role", () => {
	const registrarRole: Role = {
		roleId: "registrar",
		roleKind: "tenantDefined",
		tenantId: tenantOne,
		roleName: "Registrar",
		permissionCodes: ["registerUser"],
	};
	const ownerUser: User = {
		...activeUser,
		userId: "owner-target" as UserId,
		displayName: "Owner Target",
		loginEmail: "owner-target@example.com",
		roleIds: ["owner"],
	};
	const registrarCaller: User = {
		...activeUser,
		userId: "registrar-caller" as UserId,
		displayName: "Registrar",
		loginEmail: "registrar@example.com",
		roleIds: ["registrar"],
	};
	const signedInRegistrar = () => {
		const dependencies = new FakeDependencies();
		dependencies.roles = [ownerRole, registrarRole];
		dependencies.users = [registrarCaller, ownerUser];
		dependencies.sessions.set(
			createHash("sha256").update("known").digest("hex"),
			{
				userId: registrarCaller.userId,
				expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601,
			},
		);
		return dependencies;
	};

	it("refuses a registrar that stops an Owner, so the last-Owner branch is not reached by a registrar", async () => {
		const dependencies = signedInRegistrar();
		const response = await handleRequest(
			request(
				"PATCH",
				"/api/users/owner-target",
				{
					roleIds: ["owner"],
					userOrganizationPositions: [],
					userOrganizations: [],
					accountStatus: "stopped",
				},
				"session=known",
			),
			dependencies.asDependencies(),
			new Set(["user-edit"]),
		);
		expect(response.status).toBe(403);
		expect(dependencies.updatedUsers).toEqual([]);
		expect(
			dependencies.users.find((user) => user.userId === "owner-target")
				?.accountStatus,
		).toBe("active");
	});
});
