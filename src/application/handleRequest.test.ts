import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { AuditLogEntry } from "../domain/auditLog/AuditLogEntry";
import type { Organization } from "../domain/organization/Organization";
import type { Position } from "../domain/position/Position";
import type { Role } from "../domain/role/Role";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { TenantId, UserId } from "../domain/shared/ids";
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
	savedRoles: Role[] = [];
	auditLogEntries: AuditLogEntry[] = [
		{
			auditLogEntryId: "audit-1",
			tenantId: tenantOne,
			actorUserId: userId,
			operation: "GET /api/users",
			targetKind: "users",
			targetId: null,
			result: "succeeded",
			occurredAt: "2026-12-23T11:00:00Z" as UtcIso8601,
			clientIpAddress: "203.0.113.1",
		},
	];
	auditLogSaveCalls: AuditLogEntry[] = [];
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
			auditLogEntryRepository: {
				saveAuditLogEntry: async (entry) => {
					this.auditLogSaveCalls.push(entry);
				},
				listAuditLogEntries: async () => [...this.auditLogEntries],
				listAuditLogOperations: async () => [],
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
				expect(await json(response)).toEqual({ error: "invalidRequest" });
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

	it.each(
		["PUT", "PATCH", "DELETE", "POST"].flatMap((method) =>
			["/api/audit-logs", "/api/audit-logs/csv", "/api/audit-logs/audit-1"].map(
				(path) => ({ method, path }),
			),
		),
	)(
		"rejects $method $path requests without storing audit-log changes",
		async ({ method, path }) => {
			const dependencies = authenticated({
				...ownerRole,
				permissionCodes: ["viewAuditLog"],
			});
			const before = [...dependencies.auditLogEntries];
			const response = await handleRequest(
				request(method, path, undefined, "session=known"),
				dependencies.asDependencies(),
			);

			expect(response.status < 200 || response.status >= 300).toBe(true);
			expect(dependencies.auditLogEntries).toEqual(before);
			expect(dependencies.auditLogSaveCalls).toEqual([]);
		},
	);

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
			expect(await json(response)).toEqual({ error: "loginEmailAlreadyUsed" });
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

describe("audit log recording in handleRequest", () => {
	const repository = () => ({
		saveAuditLogEntry: vi.fn().mockResolvedValue(undefined),
		listAuditLogEntries: vi.fn(),
		listAuditLogOperations: vi.fn(),
	});
	it.each([
		[
			"successful login",
			{ loginEmail: "alice@example.com", password: "password" },
			201,
			"tenant-1",
			"user-1",
			"succeeded",
		],
		[
			"wrong password",
			{ loginEmail: "alice@example.com", password: "wrong" },
			401,
			"tenant-1",
			"user-1",
			"failed",
		],
		[
			"unknown email",
			{ loginEmail: "unknown@example.com", password: "wrong" },
			401,
			null,
			null,
			"failed",
		],
	])(
		"records $0 with tenant and actor values",
		async (_label, body, status, tenantId, actorUserId, result) => {
			const dependencies = new FakeDependencies();
			const auditLogEntryRepository = repository();
			const response = await handleRequest(
				request("POST", "/api/sessions", body, undefined),
				{
					...dependencies.asDependencies(),
					auditLogEntryRepository,
				} as never,
			);
			expect(response.status).toBe(status);
			expect(auditLogEntryRepository.saveAuditLogEntry).toHaveBeenCalledWith(
				expect.objectContaining({
					tenantId,
					actorUserId,
					operation: "POST /api/sessions",
					targetKind: "sessions",
					targetId: null,
					result,
					clientIpAddress: null,
				}),
			);
		},
	);
	it("does not record an invalid body and records a signed-in logout", async () => {
		const dependencies = new FakeDependencies();
		const auditLogEntryRepository = repository();
		const applicationDependencies = {
			...dependencies.asDependencies(),
			auditLogEntryRepository,
		} as never;
		await handleRequest(
			request("POST", "/api/sessions", { loginEmail: "bad" }),
			applicationDependencies,
		);
		expect(auditLogEntryRepository.saveAuditLogEntry).not.toHaveBeenCalled();
		dependencies.sessions.set(
			createHash("sha256").update("known").digest("hex"),
			{ userId, expiresAt: "2026-12-24T00:00:00Z" as UtcIso8601 },
		);
		await handleRequest(
			request("DELETE", "/api/sessions", undefined, "session=known"),
			applicationDependencies,
		);
		expect(auditLogEntryRepository.saveAuditLogEntry).toHaveBeenCalledWith(
			expect.objectContaining({
				tenantId: tenantOne,
				actorUserId: userId,
				operation: "DELETE /api/sessions",
				result: "succeeded",
			}),
		);
	});
	it("does not record when no repository is provided and preserves the response when saving fails", async () => {
		const dependencies = new FakeDependencies();
		const withoutRepository = await handleRequest(
			request("POST", "/api/sessions", {
				loginEmail: "unknown@example.com",
				password: "wrong",
			}),
			dependencies.asDependencies(),
		);
		expect(withoutRepository.status).toBe(401);
		const auditLogEntryRepository = {
			...repository(),
			saveAuditLogEntry: vi.fn().mockRejectedValue(new Error("save failed")),
		};
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const response = await handleRequest(
			request("POST", "/api/sessions", {
				loginEmail: "alice@example.com",
				password: "password",
			}),
			{ ...dependencies.asDependencies(), auditLogEntryRepository } as never,
		);
		expect(response.status).toBe(201);
		expect(consoleError).toHaveBeenCalledWith(expect.any(Error));
		consoleError.mockRestore();
	});
});
