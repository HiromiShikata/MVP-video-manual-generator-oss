import { describe, expect, it, vi } from "vitest";
import type {
	AuditLogEntry,
	AuditLogEntryRepository,
} from "../../../domain/auditLog/AuditLogEntry";
import type { PermissionCode, Role } from "../../../domain/role/Role";
import type { RoleRepository } from "../../../domain/role/RoleRepository";
import type { UserDirectory } from "../../../domain/usecase/ports";
import type { User } from "../../../domain/user/User";
import { handleAuditLogRequest } from "./auditLogEndpoint";

const viewer = (permissions: PermissionCode[] = ["viewAuditLog"]): User => ({
	userId: "user-1" as User["userId"],
	tenantId: "tenant-1" as User["tenantId"],
	roleIds: ["role-1"],
	displayName: "Owner",
	loginEmail: "owner@example.com",
	userOrganizationPositions: [],
	accountStatus: "active",
});
const entry = (id: string): AuditLogEntry => ({
	auditLogEntryId: id,
	tenantId: "tenant-1" as AuditLogEntry["tenantId"],
	actorUserId: "user-1" as AuditLogEntry["actorUserId"],
	operation: "POST /api/users",
	targetKind: "users",
	targetId: id,
	result: "succeeded",
	occurredAt: "2026-12-28T00:00:00Z" as AuditLogEntry["occurredAt"],
	clientIpAddress: "203.0.113.1",
});
type ViewerResolver = (request: Request) => Promise<User | null>;
class ClassUserDirectory implements UserDirectory {
	private readonly users: User[];

	constructor(users: User[]) {
		this.users = users;
	}

	findUserById(): Promise<User | null> {
		return Promise.resolve(null);
	}

	listUsersByTenantId(tenantId: User["tenantId"]): Promise<User[]> {
		return Promise.resolve(
			this.users.filter((user) => user.tenantId === tenantId),
		);
	}

	listPositionsByTenantId(): Promise<never[]> {
		return Promise.resolve([]);
	}

	listRolesByTenantId(): Promise<never[]> {
		return Promise.resolve([]);
	}

	listSuperUserRoles(): Promise<never[]> {
		return Promise.resolve([]);
	}
}
const dependencies = (
	entries = [entry("e1")],
	permissions: PermissionCode[] = ["viewAuditLog"],
	roleKind: Role["roleKind"] = "tenantAdministrator",
) => {
	const viewerResolver = vi
		.fn<ViewerResolver>()
		.mockResolvedValue(viewer(permissions));
	const listRoles = vi.fn<RoleRepository["listRoles"]>().mockResolvedValue([
		{
			roleId: "role-1",
			tenantId: "tenant-1" as AuditLogEntry["tenantId"],
			roleKind,
			roleName: "Owner",
			permissionCodes: permissions,
		},
	]);
	const listAuditLogEntries = vi
		.fn<AuditLogEntryRepository["listAuditLogEntries"]>()
		.mockResolvedValue(entries);
	const listAuditLogOperations = vi
		.fn<AuditLogEntryRepository["listAuditLogOperations"]>()
		.mockResolvedValue(["POST /api/users"]);
	const listUsersByTenantId = vi
		.fn<UserDirectory["listUsersByTenantId"]>()
		.mockResolvedValue([
			{
				userId: "user-1" as User["userId"],
				tenantId: "tenant-1" as User["tenantId"],
				displayName: "Owner",
				loginEmail: "owner@example.com",
				roleIds: [],
				userOrganizationPositions: [],
				accountStatus: "active",
			},
		]);
	return {
		viewerResolver,
		roleRepository: {
			listRoles,
			saveRole: vi.fn<RoleRepository["saveRole"]>(),
		},
		auditLogEntryRepository: {
			saveAuditLogEntry: vi.fn<AuditLogEntryRepository["saveAuditLogEntry"]>(),
			listAuditLogEntries,
			listAuditLogOperations,
		},
		userDirectory: {
			findUserById: vi.fn<UserDirectory["findUserById"]>(),
			listUsersByTenantId,
			listPositionsByTenantId:
				vi.fn<UserDirectory["listPositionsByTenantId"]>(),
			listRolesByTenantId: vi.fn<UserDirectory["listRolesByTenantId"]>(),
			listSuperUserRoles: vi.fn<UserDirectory["listSuperUserRoles"]>(),
		},
	} satisfies {
		viewerResolver: ViewerResolver;
		roleRepository: RoleRepository;
		auditLogEntryRepository: AuditLogEntryRepository;
		userDirectory: UserDirectory;
	};
};
const request = (path: string, method = "GET") =>
	new Request(`https://example.test${path}`, { method });

describe("handleAuditLogRequest", () => {
	it.each([
		["other path", "/api/users", "GET"],
		["non-GET", "/api/audit-logs", "POST"],
	])("returns null for %s", async (_label, path, method) =>
		expect(
			await handleAuditLogRequest(request(path, method), dependencies()),
		).toBeNull(),
	);
	it("returns 401 and 403 JSON errors for unauthenticated and unauthorized viewers", async () => {
		const unauth = dependencies();
		unauth.viewerResolver.mockResolvedValue(null);
		const unauthorized = dependencies([], []);
		await expect(
			(await handleAuditLogRequest(request("/api/audit-logs"), unauth))?.json(),
		).resolves.toEqual({ error: "unauthenticated" });
		await expect(
			(
				await handleAuditLogRequest(request("/api/audit-logs"), unauthorized)
			)?.json(),
		).resolves.toEqual({ error: "forbidden" });
	});
	it("returns tenant-scoped JSON entries, operations, and actors", async () => {
		const deps = dependencies();
		const response = await handleAuditLogRequest(
			request("/api/audit-logs?tenantId=other"),
			deps,
		);
		expect(response?.status).toBe(200);
		await expect(response?.json()).resolves.toEqual({
			entries: [
				{
					auditLogEntryId: "e1",
					occurredAt: "2026-12-28T00:00:00Z",
					actorUserId: "user-1",
					actorDisplayName: "Owner",
					operation: "POST /api/users",
					targetKind: "users",
					targetId: "e1",
					result: "succeeded",
					clientIpAddress: "203.0.113.1",
				},
			],
			operations: ["POST /api/users"],
			actors: [{ userId: "user-1", displayName: "Owner" }],
		});
		expect(
			deps.auditLogEntryRepository.listAuditLogEntries,
		).toHaveBeenCalledWith(
			expect.objectContaining({
				tenantId: "tenant-1",
				includeUnassigned: false,
			}),
		);
		expect(
			deps.auditLogEntryRepository.listAuditLogOperations,
		).toHaveBeenCalledWith("tenant-1", false);
	});
	it("maps actor names from a class-based user directory", async () => {
		const deps = dependencies([entry("e1")]);
		deps.userDirectory = new ClassUserDirectory([
			{
				userId: "user-1" as User["userId"],
				tenantId: "tenant-1" as User["tenantId"],
				displayName: "Class User",
				loginEmail: "class-user@example.com",
				roleIds: [],
				userOrganizationPositions: [],
				accountStatus: "active",
			},
		]) as never;

		const response = await handleAuditLogRequest(
			request("/api/audit-logs"),
			deps,
		);
		expect(response?.status).toBe(200);
		const body = (await response?.json()) as {
			entries: Array<{ actorDisplayName: string | null }>;
			actors: Array<{ userId: string; displayName: string }>;
		};
		expect(body.entries[0]?.actorDisplayName).toBe("Class User");
		expect(body.actors).toContainEqual({
			userId: "user-1",
			displayName: "Class User",
		});
	});
	it.each([
		["from", "from=no-date"],
		["to", "to=no-date"],
		["limit zero", "limit=0"],
		["limit too large", "limit=201"],
		["limit decimal", "limit=1.5"],
		["offset", "offset=-1"],
		["offset decimal", "offset=1.5"],
	])("returns 400 invalidRequest for %s", async (_label, query) => {
		const response = await handleAuditLogRequest(
			request(`/api/audit-logs?${query}`),
			dependencies(),
		);
		expect(response?.status).toBe(400);
		await expect(response?.json()).resolves.toEqual({
			error: "invalidRequest",
		});
	});
	it("pages all CSV entries and neutralizes the CSV body", async () => {
		const deps = dependencies([entry("=unsafe")]);
		deps.auditLogEntryRepository.listAuditLogEntries.mockImplementation(
			async ({ offset }: { offset: number }) =>
				offset === 0
					? Array.from({ length: 200 }, (_, index) => entry(String(index)))
					: [entry("=unsafe")],
		);
		const response = await handleAuditLogRequest(
			request("/api/audit-logs/csv"),
			deps,
		);
		expect(response?.headers.get("content-type")).toBe(
			"text/csv; charset=utf-8",
		);
		expect(response?.headers.get("content-disposition")).toBe(
			'attachment; filename="audit-logs.csv"',
		);
		expect(
			deps.auditLogEntryRepository.listAuditLogEntries,
		).toHaveBeenCalledTimes(2);
		expect(
			deps.auditLogEntryRepository.listAuditLogEntries,
		).toHaveBeenCalledWith(
			expect.objectContaining({ includeUnassigned: false }),
		);
		expect(await response?.text()).toContain("'=unsafe");
	});
	it.each([
		["super user", "superUser", false],
		["tenant administrator", "tenantAdministrator", false],
		["tenant-defined role", "tenantDefined", false],
	] as const)(
		"uses includeUnassigned=$expected for %s across JSON, CSV, and operations",
		async (_label, roleKind, expected) => {
			const listDependencies = dependencies(
				[entry("e1")],
				["viewAuditLog"],
				roleKind,
			);
			await handleAuditLogRequest(request("/api/audit-logs"), listDependencies);
			expect(
				listDependencies.auditLogEntryRepository.listAuditLogEntries,
			).toHaveBeenCalledWith(
				expect.objectContaining({ includeUnassigned: expected }),
			);
			expect(
				listDependencies.auditLogEntryRepository.listAuditLogOperations,
			).toHaveBeenCalledWith("tenant-1", expected);

			const csvDependencies = dependencies(
				[entry("e1")],
				["viewAuditLog"],
				roleKind,
			);
			await handleAuditLogRequest(
				request("/api/audit-logs/csv"),
				csvDependencies,
			);
			expect(
				csvDependencies.auditLogEntryRepository.listAuditLogEntries,
			).toHaveBeenCalledWith(
				expect.objectContaining({ includeUnassigned: expected }),
			);
		},
	);
});
