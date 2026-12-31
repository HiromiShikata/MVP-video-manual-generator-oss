import { describe, expect, it, vi } from "vitest";
import { parseTenantId } from "../../domain/shared/ids";
import type { ApplicationDependencies } from "../ApplicationDependencies";
import { handleRequest } from "../handleRequest";

vi.mock("../../domain/account/passwordHashing", () => ({
	hashPassword: vi.fn(
		async ({ password }: { password: string }) => `hash:${password}`,
	),
}));

const tenantId = parseTenantId("tenant-1");
if (tenantId === null) throw new Error("invalid test tenant id");
const body = (
	csvText: string,
	commit = true,
	extra: Record<string, unknown> = {},
) => ({ csvText, commit, ...extra });
const request = (
	method: string,
	path: string,
	value?: unknown,
	cookie?: string,
) =>
	new Request(`https://example.test${path}`, {
		method,
		headers: {
			...(value === undefined ? {} : { "Content-Type": "application/json" }),
			...(cookie ? { Cookie: cookie } : {}),
		},
		body: value === undefined ? undefined : JSON.stringify(value),
	});

class ImportFakeDependencies {
	savedUsers: Array<Array<{ user: Record<string, unknown> }>> = [];
	savedOrganizations: unknown[] = [];
	savedPositions: unknown[] = [];
	batchFails = false;
	canManage = true;
	superUser = false;
	asDependencies(): ApplicationDependencies {
		const admin = {
			userId: "admin",
			tenantId,
			displayName: "Admin",
			loginEmail: "admin@example.com",
			roleIds: ["admin-role"],
			userOrganizationPositions: [],
			accountStatus: "active",
		};
		return {
			userRepository: {
				findUserById: async () => admin,
				findCredentialByLoginEmail: async () => null,
				listUsers: async () => [],
				saveUser: async () => undefined,
				saveUsers: async (
					entries: Array<{ user: Record<string, unknown> }>,
				) => {
					if (this.batchFails) throw new Error("unique constraint");
					this.savedUsers.push(entries);
				},
			},
			sessionRepository: {
				findUserIdBySessionTokenHash: async () => "admin",
				saveSession: async () => undefined,
				deleteSession: async () => undefined,
			},
			usageCountRepository: {},
			organizationRepository: {
				listOrganizations: async () => [],
				saveOrganization: async () => undefined,
				saveOrganizations: async (entries: unknown[]) => {
					this.savedOrganizations.push(entries);
				},
			},
			positionRepository: {
				listPositions: async () => [],
				savePosition: async () => undefined,
				savePositions: async (entries: unknown[]) => {
					this.savedPositions.push(entries);
				},
			},
			roleRepository: {
				listRoles: async () => [
					{
						roleId: "admin-role",
						roleKind: this.superUser
							? "superUser"
							: this.canManage
								? "tenantAdministrator"
								: "tenantDefined",
						tenantId: this.superUser ? null : tenantId,
						roleName: "Admin",
						permissionCodes: this.canManage ? ["registerUser"] : [],
					},
				],
				saveRole: async () => undefined,
			},
			tenantRepository: {
				findTenantById: async () => ({ tenantId, tenantName: "Tenant" }),
				listTenants: async () => [],
			},
			now: () => "2026-12-26T00:00:00Z",
		} as unknown as ApplicationDependencies;
	}
}
type ImportResponseBody = {
	error?: string;
	fileErrors?: unknown[];
	rows?: { rowNumber: number; status: "valid" | "error"; errors: unknown[] }[];
	registered?: boolean;
};
const json = (response: Response) =>
	response.json() as Promise<ImportResponseBody>;
const csv = {
	users:
		"displayName,loginEmail,password,roleName,organizationName,positionName\nAlice,alice@example.com,12345678,Admin,,",
	organizations: "organizationName\nSales",
	positions: "positionName,positionRank\nLead,1",
};

describe("bulk import endpoints", () => {
	it.each(["users", "organizations", "positions"])(
		"returns 401 without a session for %s",
		async (resource) => {
			const response = await handleRequest(
				request(
					"POST",
					`/api/${resource}/import`,
					body(csv[resource as keyof typeof csv]),
				),
				new ImportFakeDependencies().asDependencies(),
			);
			expect(response.status).toBe(401);
			expect(await json(response)).toEqual({ error: "unauthorized" });
		},
	);
	it.each(["users", "organizations", "positions"])(
		"enforces method and request validation for %s",
		async (resource) => {
			const dependencies = new ImportFakeDependencies();
			const cookie = "session=known";
			expect(
				(
					await handleRequest(
						request("GET", `/api/${resource}/import`, undefined, cookie),
						dependencies.asDependencies(),
					)
				).status,
			).toBe(405);
			expect(
				(
					await handleRequest(
						request(
							"POST",
							`/api/${resource}/import`,
							{ csvText: 1, commit: true },
							cookie,
						),
						dependencies.asDependencies(),
					)
				).status,
			).toBe(400);
		},
	);
	it("returns 403 for an authenticated user without canManage", async () => {
		const dependencies = new ImportFakeDependencies();
		dependencies.canManage = false;
		const response = await handleRequest(
			request(
				"POST",
				"/api/organizations/import",
				body(csv.organizations),
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(403);
		expect(await json(response)).toEqual({ error: "forbidden" });
	});
	it("rejects a non-superUser tenant mismatch and requires tenantId for a superUser", async () => {
		const regular = new ImportFakeDependencies();
		const mismatch = await handleRequest(
			request(
				"POST",
				"/api/organizations/import",
				body(csv.organizations, false, { tenantId: "tenant-2" }),
				"session=known",
			),
			regular.asDependencies(),
		);
		expect(mismatch.status).toBe(403);
		const elevated = new ImportFakeDependencies();
		elevated.superUser = true;
		const missingTenant = await handleRequest(
			request(
				"POST",
				"/api/organizations/import",
				body(csv.organizations),
				"session=known",
			),
			elevated.asDependencies(),
		);
		expect([400, 403]).toContain(missingTenant.status);
	});
	it("returns 422 and writes nothing when any row is invalid, even with commit", async () => {
		const dependencies = new ImportFakeDependencies();
		const response = await handleRequest(
			request(
				"POST",
				"/api/organizations/import",
				body("organizationName\n   ", true),
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(422);
		expect(await json(response)).toEqual(
			expect.objectContaining({ registered: false }),
		);
		expect(dependencies.savedOrganizations).toEqual([]);
	});
	it.each(["users", "organizations", "positions"])(
		"validates without writing when commit is false for %s",
		async (resource) => {
			const dependencies = new ImportFakeDependencies();
			const response = await handleRequest(
				request(
					"POST",
					`/api/${resource}/import`,
					body(csv[resource as keyof typeof csv], false),
					"session=known",
				),
				dependencies.asDependencies(),
			);
			expect(response.status).toBe(200);
			const responseBody = await json(response);
			expect(responseBody).toEqual(
				expect.objectContaining({ registered: false, fileErrors: [] }),
			);
			expect(responseBody.rows).toHaveLength(1);
			expect(responseBody.rows?.[0]).toEqual(
				expect.objectContaining({ status: "valid" }),
			);
			expect(dependencies.savedUsers).toEqual([]);
			expect(dependencies.savedOrganizations).toEqual([]);
			expect(dependencies.savedPositions).toEqual([]);
		},
	);
	it.each([
		["users", "savedUsers"],
		["organizations", "savedOrganizations"],
		["positions", "savedPositions"],
	] as const)("commits %s in one batch", async (resource, savedProperty) => {
		const dependencies = new ImportFakeDependencies();
		const response = await handleRequest(
			request(
				"POST",
				`/api/${resource}/import`,
				body(csv[resource], true),
				"session=known",
			),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(201);
		const responseBody = await json(response);
		expect(responseBody).toEqual(expect.objectContaining({ registered: true }));
		expect(dependencies[savedProperty]).toHaveLength(1);
		expect(JSON.stringify(responseBody)).not.toMatch(/password(hash)?/i);
	});
	it("returns 409 and persists nothing when a batch rejects", async () => {
		const dependencies = new ImportFakeDependencies();
		dependencies.batchFails = true;
		const response = await handleRequest(
			request("POST", "/api/users/import", body(csv.users), "session=known"),
			dependencies.asDependencies(),
		);
		expect(response.status).toBe(409);
		expect(await json(response)).toEqual(
			expect.objectContaining({ error: "conflict", registered: false }),
		);
		expect(dependencies.savedUsers).toEqual([]);
	});
	it("uses active users, one role id, and membership pairs without exposing credentials", async () => {
		const dependencies = new ImportFakeDependencies();
		const asDependencies = dependencies.asDependencies();
		asDependencies.organizationRepository.listOrganizations = async () => [
			{
				organizationId: "organization-1",
				tenantId,
				organizationName: "Sales",
			},
		];
		asDependencies.positionRepository.listPositions = async () => [
			{
				positionId: "position-1",
				tenantId,
				positionName: "Lead",
				positionRank: 1,
			},
		];
		const response = await handleRequest(
			request(
				"POST",
				"/api/users/import",
				body(
					"displayName,loginEmail,password,roleName,organizationName,positionName\nAlice,alice@example.com,12345678,Admin,Sales,Lead",
				),
				"session=known",
			),
			asDependencies,
		);
		expect(response.status).toBe(201);
		const written = dependencies.savedUsers[0];
		expect(written[0]?.user).toEqual(
			expect.objectContaining({
				accountStatus: "active",
				roleIds: ["admin-role"],
				userOrganizationPositions: [
					{
						userId: expect.any(String),
						organizationId: "organization-1",
						positionId: "position-1",
					},
				],
				userOrganizations: [],
			}),
		);
		expect(JSON.stringify(await json(response))).not.toMatch(
			/password(hash)?/i,
		);
	});
});
