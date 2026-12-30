import { describe, expect, it, vi } from "vitest";
import { tokenHash } from "../../../application/sessionToken";
import { hashPassword } from "../../../domain/account/hashPassword";
import type { User } from "../../../domain/user/User";
import { handleSettingsRequest } from "./settingsEndpoint";

const viewer: User = {
	userId: "user-1" as never,
	tenantId: "tenant-1" as never,
	displayName: "Alice",
	loginEmail: "alice@example.com",
	roleIds: ["owner-role"],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};

const dependencies = (resolvedViewer: User | null = viewer) => ({
	viewerResolver: vi.fn().mockResolvedValue(resolvedViewer),
	userRepository: {
		findUserById: vi.fn().mockResolvedValue(viewer),
		updateDisplayName: vi.fn(),
		updatePasswordHash: vi.fn(),
		findCredentialByLoginEmail: vi
			.fn()
			.mockResolvedValue({ user: viewer, passwordHash: "hash" }),
	},
	tenantRepository: {
		findTenantById: vi
			.fn()
			.mockResolvedValue({ tenantId: "tenant-1", tenantName: "Tenant" }),
		updateTenantName: vi.fn(),
	},
	roleRepository: {
		listRoles: vi.fn().mockResolvedValue([
			{
				roleId: "owner-role",
				roleKind: "tenantAdministrator",
				permissionCodes: [],
			},
		]),
	},
	userDirectory: { listSuperUserRoles: vi.fn().mockResolvedValue([]) },
	sessionRepository: { deleteOtherSessionsOfUser: vi.fn() },
});

const request = (path: string, method = "GET", body?: unknown) =>
	new Request(`https://example.test${path}`, {
		method,
		headers:
			body === undefined ? undefined : { "content-type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});

describe("handleSettingsRequest", () => {
	it("falls through outside the settings API", async () => {
		expect(
			await handleSettingsRequest(request("/other"), dependencies()),
		).toBeNull();
	});

	it("rejects unauthenticated and inactive viewers", async () => {
		const unauthenticated = await handleSettingsRequest(
			request("/api/settings"),
			dependencies(null),
		);
		expect(unauthenticated?.status).toBe(401);
		expect(await unauthenticated?.json()).toEqual({ error: "unauthenticated" });
		const inactive = await handleSettingsRequest(
			request("/api/settings"),
			dependencies({ ...viewer, accountStatus: "stopped" }),
		);
		expect(inactive?.status).toBe(401);
	});

	it("gets settings and only includes the owner tenant name", async () => {
		const ownerDependencies = dependencies();
		const ownerResponse = await handleSettingsRequest(
			request("/api/settings"),
			ownerDependencies,
		);
		expect(await ownerResponse?.json()).toEqual({
			displayName: "Alice",
			tenantName: "Tenant",
		});
		const memberDependencies = dependencies();
		memberDependencies.roleRepository.listRoles.mockResolvedValue([]);
		const memberResponse = await handleSettingsRequest(
			request("/api/settings"),
			memberDependencies,
		);
		expect(await memberResponse?.json()).toEqual({
			displayName: "Alice",
			tenantName: null,
		});
	});

	it("validates and trims display names", async () => {
		const cases = [
			{ body: { displayName: "   " }, error: "invalidDisplayName" },
			{ body: { displayName: "x".repeat(51) }, error: "invalidDisplayName" },
			{ body: { displayName: 1 }, error: "invalidRequest" },
		];
		for (const testCase of cases) {
			const response = await handleSettingsRequest(
				request("/api/settings/display-name", "PUT", testCase.body),
				dependencies(),
			);
			expect(response?.status).toBe(400);
			expect(await response?.json()).toEqual({ error: testCase.error });
		}
		const dependencySet = dependencies();
		const response = await handleSettingsRequest(
			request("/api/settings/display-name", "PUT", { displayName: " Alice " }),
			dependencySet,
		);
		expect(await response?.json()).toEqual({ displayName: "Alice" });
		expect(dependencySet.userRepository.updateDisplayName).toHaveBeenCalledWith(
			{ userId: viewer.userId, displayName: "Alice" },
		);
	});

	it("validates tenant ownership before tenant-name input", async () => {
		const dependencySet = dependencies();
		dependencySet.roleRepository.listRoles.mockResolvedValue([]);
		const forbidden = await handleSettingsRequest(
			request("/api/settings/tenant-name", "PUT", {}),
			dependencySet,
		);
		expect(forbidden?.status).toBe(403);
		expect(await forbidden?.json()).toEqual({ error: "forbidden" });
	});

	it("writes only the viewer's own records, whatever ids the body names", async () => {
		const dependencySet = dependencies();
		const otherIds = {
			tenantId: "tenant-2",
			userId: "user-2",
			displayName: "Bob",
		};
		await handleSettingsRequest(
			request("/api/settings/display-name", "PUT", otherIds),
			dependencySet,
		);
		expect(dependencySet.userRepository.updateDisplayName).toHaveBeenCalledWith(
			{ userId: "user-1", displayName: "Bob" },
		);

		const notOwner = dependencies();
		notOwner.roleRepository.listRoles.mockResolvedValue([]);
		const refused = await handleSettingsRequest(
			request("/api/settings/tenant-name", "PUT", {
				...otherIds,
				tenantName: "Other Company",
			}),
			notOwner,
		);
		expect(refused?.status).toBe(403);
		expect(notOwner.tenantRepository.updateTenantName).not.toHaveBeenCalled();
	});

	it("checks the new password length before the current password", async () => {
		const dependencySet = dependencies();
		const response = await handleSettingsRequest(
			request("/api/settings/password", "PUT", {
				currentPassword: "wrong",
				newPassword: "short",
			}),
			dependencySet,
		);
		expect(response?.status).toBe(400);
		expect(await response?.json()).toEqual({ error: "invalidNewPassword" });
		expect(
			dependencySet.userRepository.findCredentialByLoginEmail,
		).not.toHaveBeenCalled();
	});

	it("does not update anything when the current password mismatches", async () => {
		const dependencySet = dependencies();
		dependencySet.userRepository.findCredentialByLoginEmail.mockResolvedValue({
			user: viewer,
			passwordHash: await hashPassword("correct-password"),
		});
		const response = await handleSettingsRequest(
			new Request("https://example.test/api/settings/password", {
				method: "PUT",
				headers: {
					"content-type": "application/json",
					cookie: "session=current-token",
				},
				body: JSON.stringify({
					currentPassword: "wrong-password",
					newPassword: "new-password",
				}),
			}),
			dependencySet,
		);
		expect(response?.status).toBe(403);
		expect(await response?.json()).toEqual({
			error: "currentPasswordMismatch",
		});
		expect(
			dependencySet.userRepository.updatePasswordHash,
		).not.toHaveBeenCalled();
		expect(
			dependencySet.sessionRepository.deleteOtherSessionsOfUser,
		).not.toHaveBeenCalled();
	});

	it("stores a new password hash and keeps the current session", async () => {
		const dependencySet = dependencies();
		dependencySet.userRepository.findCredentialByLoginEmail.mockResolvedValue({
			user: viewer,
			passwordHash: await hashPassword("current-password"),
		});
		const response = await handleSettingsRequest(
			new Request("https://example.test/api/settings/password", {
				method: "PUT",
				headers: {
					"content-type": "application/json",
					cookie: "session=current-token",
				},
				body: JSON.stringify({
					currentPassword: "current-password",
					newPassword: "new-password",
				}),
			}),
			dependencySet,
		);
		expect(response?.status).toBe(204);
		expect(await response?.text()).toBe("");
		const updateInput =
			dependencySet.userRepository.updatePasswordHash.mock.calls[0][0];
		expect(updateInput.userId).toBe(viewer.userId);
		expect(updateInput.passwordHash).not.toBe("new-password");
		expect(
			dependencySet.sessionRepository.deleteOtherSessionsOfUser,
		).toHaveBeenCalledWith({
			userId: viewer.userId,
			keepSessionTokenHash: await tokenHash("current-token"),
		});
	});

	it("treats a superuser the viewer holds as the owner, and nobody else", async () => {
		const superUserRole = {
			roleId: "superuser-role",
			roleKind: "superUser",
			permissionCodes: [],
		};
		const heldDependencies = dependencies({
			...viewer,
			roleIds: ["superuser-role"],
		});
		heldDependencies.roleRepository.listRoles.mockResolvedValue([]);
		heldDependencies.userDirectory.listSuperUserRoles.mockResolvedValue([
			superUserRole,
		]);
		const heldResponse = await handleSettingsRequest(
			request("/api/settings"),
			heldDependencies,
		);
		expect(await heldResponse?.json()).toEqual({
			displayName: "Alice",
			tenantName: "Tenant",
		});

		const notHeldDependencies = dependencies();
		notHeldDependencies.roleRepository.listRoles.mockResolvedValue([]);
		notHeldDependencies.userDirectory.listSuperUserRoles.mockResolvedValue([
			superUserRole,
		]);
		const notHeldResponse = await handleSettingsRequest(
			request("/api/settings"),
			notHeldDependencies,
		);
		expect(await notHeldResponse?.json()).toEqual({
			displayName: "Alice",
			tenantName: null,
		});
	});

	it("validates and trims an owner tenant name", async () => {
		const dependencySet = dependencies();
		const response = await handleSettingsRequest(
			request("/api/settings/tenant-name", "PUT", { tenantName: " Tenant " }),
			dependencySet,
		);
		expect(await response?.json()).toEqual({ tenantName: "Tenant" });
		expect(
			dependencySet.tenantRepository.updateTenantName,
		).toHaveBeenCalledWith({
			tenantId: viewer.tenantId,
			tenantName: "Tenant",
		});
	});

	it("returns not found for an authenticated unsupported operation", async () => {
		const response = await handleSettingsRequest(
			request("/api/settings/unknown", "PATCH"),
			dependencies(),
		);
		expect(response?.status).toBe(404);
		expect(await response?.json()).toEqual({ error: "notFound" });
	});
});
