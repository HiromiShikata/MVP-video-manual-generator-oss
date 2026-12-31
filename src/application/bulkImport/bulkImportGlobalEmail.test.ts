import { describe, expect, it, vi } from "vitest";
import type { ApplicationDependencies } from "../ApplicationDependencies";
import { handleRequest } from "../handleRequest";

vi.mock("../../domain/account/passwordHashing", () => ({
	hashPassword: vi.fn(
		async ({ password }: { password: string }) => `hash:${password}`,
	),
}));

const tenantId = "tenant-1";
const otherTenantEmail = "alice@example.com";

describe("bulk user import across tenants", () => {
	it("rejects a loginEmail that exists only in another tenant", async () => {
		const savedUsers: unknown[] = [];
		const admin = {
			userId: "admin",
			tenantId,
			displayName: "Admin",
			loginEmail: "admin@example.com",
			roleIds: ["admin-role"],
			userOrganizationPositions: [],
			accountStatus: "active",
		};
		const dependencies = {
			userRepository: {
				findUserById: async () => admin,
				findCredentialByLoginEmail: async (loginEmail: string) =>
					loginEmail === otherTenantEmail
						? {
								user: { ...admin, userId: "other", tenantId: "tenant-2" },
								passwordHash: "hash",
							}
						: null,
				listUsers: async () => [admin],
				saveUsers: async (entries: unknown[]) => {
					savedUsers.push(entries);
				},
			},
			sessionRepository: {
				findUserIdBySessionTokenHash: async () => "admin",
			},
			organizationRepository: { listOrganizations: async () => [] },
			positionRepository: { listPositions: async () => [] },
			roleRepository: {
				listRoles: async () => [
					{
						roleId: "admin-role",
						roleKind: "tenantAdministrator",
						tenantId,
						roleName: "Admin",
						permissionCodes: ["registerUser"],
					},
				],
			},
			tenantRepository: {
				findTenantById: async () => ({ tenantId, tenantName: "Tenant" }),
			},
			now: () => "2026-12-26T00:00:00Z",
		} as unknown as ApplicationDependencies;

		const response = await handleRequest(
			new Request("https://example.test/api/users/import", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Cookie: "session=known",
				},
				body: JSON.stringify({
					csvText: `displayName,loginEmail,password,roleName,organizationName,positionName\nAlice,${otherTenantEmail},12345678,Admin,,`,
					commit: true,
				}),
			}),
			dependencies,
		);

		expect(response.status).toBe(422);
		expect(await response.json()).toMatchObject({
			registered: false,
			rows: [
				{
					status: "error",
					errors: [{ column: "loginEmail", code: "duplicateInDatabase" }],
				},
			],
		});
		expect(savedUsers).toEqual([]);
	});
});
