import { describe, expect, it, vi } from "vitest";
import { handleRequest } from "./handleRequest";

const request = (method: string, path: string, cookie = "session=known") =>
	new Request(`https://example.test${path}`, {
		method,
		headers: { Cookie: cookie, "Content-Type": "application/json" },
		body:
			method === "POST"
				? JSON.stringify({
						displayName: "Bob",
						loginEmail: "bob@example.test",
						password: "password123",
						roleIds: [],
						userOrganizationPositions: [],
					})
				: undefined,
	});
const setup = (
	status: string | null,
	flags = "tenant-contract",
	roleKind: "tenantAdministrator" | "tenantDefined" = "tenantAdministrator",
) => {
	const contractRepository = {
		findTenantContractByTenantId: vi.fn(async () =>
			status
				? {
						tenantId: "tenant-1",
						status,
						paidPeriodEnd: null,
						endedAt: null,
						updatedAt: "2026-12-01T00:00:00Z",
					}
				: null,
		),
	};
	const dependencies = {
		contractRepository,
		userRepository: {
			findUserById: async () => ({
				userId: "user-1",
				tenantId: "tenant-1",
				displayName: "Owner",
				loginEmail: "a@example.test",
				roleIds: ["owner"],
				userOrganizationPositions: [],
				accountStatus: "active",
			}),
			listUsers: async () => [],
		},
		sessionRepository: { findUserIdBySessionTokenHash: async () => "user-1" },
		roleRepository: {
			listRoles: async () => [
				{
					roleId: "owner",
					tenantId: "tenant-1",
					roleKind,
					roleName: "Owner",
					permissionCodes: [],
				},
			],
		},
		organizationRepository: { listOrganizations: async () => [] },
		positionRepository: { listPositions: async () => [] },
		usageCountRepository: { findUsageCount: async () => null },
		now: () => "2026-12-22T00:00:00Z",
		tenantRepository: {
			findTenantById: async () => ({
				tenantId: "tenant-1",
				tenantName: "Tenant",
			}),
		},
		FEATURE_FLAGS: flags,
	};
	return { dependencies, contractRepository };
};

describe("tenant request restriction", () => {
	it.each([
		["GET", "/api/users"],
		["POST", "/api/users"],
	])("returns 403 for suspended tenant on %s %s", async (method, path) => {
		const { dependencies } = setup("suspendedForPayment");
		expect(
			(await handleRequest(request(method, path), dependencies as never))
				.status,
		).toBe(403);
	});
	it("allows me and owner export for ended tenants", async () => {
		const { dependencies } = setup("ended");
		expect(
			(await handleRequest(request("GET", "/api/me"), dependencies as never))
				.status,
		).toBe(200);
		expect(
			(
				await handleRequest(
					request("GET", "/api/tenant/export"),
					dependencies as never,
				)
			).status,
		).toBe(200);
	});
	it("returns 403 for export by a non-owner of an ended tenant", async () => {
		const { dependencies } = setup("ended", "tenant-contract", "tenantDefined");
		expect(
			(
				await handleRequest(
					request("GET", "/api/tenant/export"),
					dependencies as never,
				)
			).status,
		).toBe(403);
	});
	it("returns 403 for other operations of a non-owner of a suspended tenant while me still answers", async () => {
		const { dependencies } = setup(
			"suspendedForPayment",
			"tenant-contract",
			"tenantDefined",
		);
		expect(
			(await handleRequest(request("GET", "/api/me"), dependencies as never))
				.status,
		).toBe(200);
		expect(
			(await handleRequest(request("GET", "/api/users"), dependencies as never))
				.status,
		).toBe(403);
	});
	it("returns 404 for export when the flag is off", async () => {
		const { dependencies } = setup("ended", "");
		expect(
			(
				await handleRequest(
					request("GET", "/api/tenant/export"),
					dependencies as never,
				)
			).status,
		).toBe(404);
	});
	it("does not restrict active or contractless tenants", async () => {
		for (const status of ["active", null]) {
			const { dependencies } = setup(status);
			expect(
				(
					await handleRequest(
						request("GET", "/api/users"),
						dependencies as never,
					)
				).status,
			).not.toBe(403);
		}
	});
	it("does not read the repository when the flag is off", async () => {
		const { dependencies, contractRepository } = setup(
			"suspendedForPayment",
			"",
		);
		await handleRequest(request("GET", "/api/users"), dependencies as never);
		expect(
			contractRepository.findTenantContractByTenantId,
		).not.toHaveBeenCalled();
	});
});
