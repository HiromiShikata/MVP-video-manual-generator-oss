import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApplicationDependencies } from "../ApplicationDependencies";
import { handleRequest } from "../handleRequest";

vi.mock("../../domain/account/passwordHashing", () => ({
	hashPassword: vi.fn(
		async ({ password }: { password: string }) => `hash:${password}`,
	),
}));

const tenantId = "tenant-1";

class WriteFailureFakeDependencies {
	savedUsers: unknown[] = [];
	constructor(private readonly batchFailureMessage: string) {}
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
				saveUsers: async () => {
					throw new Error(this.batchFailureMessage);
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
	}
}

const importUsers = (dependencies: WriteFailureFakeDependencies) =>
	handleRequest(
		new Request("https://example.test/api/users/import", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Cookie: "session=known",
			},
			body: JSON.stringify({
				csvText:
					"displayName,loginEmail,password,roleName,organizationName,positionName\nAlice,alice@example.com,12345678,Admin,,",
				commit: true,
			}),
		}),
		dependencies.asDependencies(),
	);

describe("bulk import write failure", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("returns 409 and writes nothing on a unique constraint violation", async () => {
		const dependencies = new WriteFailureFakeDependencies(
			"D1_ERROR: UNIQUE constraint failed: users.login_email: SQLITE_CONSTRAINT",
		);
		const response = await importUsers(dependencies);
		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			error: "conflict",
			registered: false,
		});
		expect(dependencies.savedUsers).toEqual([]);
	});

	it("returns 500 and logs only the message on any other write failure", async () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const response = await importUsers(
			new WriteFailureFakeDependencies("D1_ERROR: database is locked"),
		);
		expect(response.status).toBe(500);
		expect(await response.json()).toEqual({
			error: "internalError",
			registered: false,
			rows: [
				{
					rowNumber: 1,
					status: "valid",
					errors: [],
					displayValues: {
						displayName: "Alice",
						loginEmail: "alice@example.com",
						organizationName: "",
						roleName: "Admin",
					},
				},
			],
		});
		expect(consoleError.mock.calls).toEqual([
			["bulk import could not be saved", "D1_ERROR: database is locked"],
		]);
	});
});
