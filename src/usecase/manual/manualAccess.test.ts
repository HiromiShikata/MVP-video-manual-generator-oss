import { describe, expect, it, vi } from "vitest";
import type {
	ManualId,
	OrganizationId,
	PositionId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import { USER_EDIT_FEATURE_FLAG } from "../../featureFlags";
import { checkManualAccess } from "./manualAccess";
import type { ManualLookup } from "./manualPorts";

const manualId = "manual-1" as ManualId;
const tenantId = "tenant-1" as TenantId;
const otherTenantId = "tenant-2" as TenantId;
const organizationOne = "organization-1" as OrganizationId;
const organizationTwo = "organization-2" as OrganizationId;
const flagOn = new Set([USER_EDIT_FEATURE_FLAG]);
const flagOff = new Set<string>();

const viewer = (
	userTenantId: TenantId = tenantId,
	accountStatus: User["accountStatus"] = "active",
	userOrganizations: User["userOrganizations"] = [],
): User => ({
	userId: "user-1" as UserId,
	tenantId: userTenantId,
	displayName: "Viewer",
	loginEmail: "viewer@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations,
	accountStatus,
});

const recorderIn = (userId: string, organizationId: OrganizationId): User => ({
	userId: userId as UserId,
	tenantId,
	displayName: "Recorder",
	loginEmail: `${userId}@example.com`,
	roleIds: [],
	userOrganizationPositions: [
		{
			userId: userId as UserId,
			organizationId,
			positionId: "position-1" as PositionId,
		},
	],
	userOrganizations: [],
	accountStatus: "active",
});

const lookupOf = ({
	manualExists,
	manualTenantId,
	sourceRecorderUserIds = [],
}: {
	manualExists: boolean;
	manualTenantId: TenantId | null;
	sourceRecorderUserIds?: UserId[];
}): ManualLookup => ({
	findManualById: vi.fn(async () =>
		manualExists
			? { manualId, workId: "work-1", voiceReuseAllowed: false }
			: null,
	),
	findManualTenantId: vi.fn(async () => manualTenantId),
	listManualSourceRecorderUserIds: vi.fn(async () => sourceRecorderUserIds),
});

const directoryOf = (users: User[]): UserDirectory => ({
	findUserById: vi.fn(
		async (userId: UserId) =>
			users.find((user) => user.userId === userId) ?? null,
	),
	listUsersByTenantId: vi.fn(async () => users),
	listPositionsByTenantId: vi.fn(async () => []),
	listRolesByTenantId: vi.fn(async () => []),
	listSuperUserRoles: vi.fn(async () => []),
});

describe("checkManualAccess without the user-edit flag", () => {
	it("returns ok for an active viewer of the manual's tenant", async () => {
		const lookup = lookupOf({ manualExists: true, manualTenantId: tenantId });
		await expect(
			checkManualAccess(
				{ manualLookup: lookup, userDirectory: directoryOf([]) },
				viewer(),
				manualId,
				flagOff,
			),
		).resolves.toBe("ok");
	});

	it("returns notAllowed for a viewer of another tenant", async () => {
		const lookup = lookupOf({ manualExists: true, manualTenantId: tenantId });
		await expect(
			checkManualAccess(
				{ manualLookup: lookup, userDirectory: directoryOf([]) },
				viewer(otherTenantId),
				manualId,
				flagOff,
			),
		).resolves.toBe("notAllowed");
	});

	it("returns notAllowed for a stopped viewer of the manual's tenant", async () => {
		const lookup = lookupOf({ manualExists: true, manualTenantId: tenantId });
		await expect(
			checkManualAccess(
				{ manualLookup: lookup, userDirectory: directoryOf([]) },
				viewer(tenantId, "stopped"),
				manualId,
				flagOff,
			),
		).resolves.toBe("notAllowed");
	});

	it("does not look up source recorders", async () => {
		const lookup = lookupOf({
			manualExists: true,
			manualTenantId: tenantId,
			sourceRecorderUserIds: ["recorder-1" as UserId],
		});
		await checkManualAccess(
			{ manualLookup: lookup, userDirectory: directoryOf([]) },
			viewer(),
			manualId,
			flagOff,
		);
		expect(lookup.listManualSourceRecorderUserIds).not.toHaveBeenCalled();
	});

	it("returns notFound when the manual does not exist", async () => {
		const lookup = lookupOf({ manualExists: false, manualTenantId: tenantId });
		await expect(
			checkManualAccess(
				{ manualLookup: lookup, userDirectory: directoryOf([]) },
				viewer(),
				manualId,
				flagOff,
			),
		).resolves.toBe("notFound");
	});

	it("returns notFound when the tenant lookup finds no manual", async () => {
		const lookup = lookupOf({ manualExists: true, manualTenantId: null });
		await expect(
			checkManualAccess(
				{ manualLookup: lookup, userDirectory: directoryOf([]) },
				viewer(),
				manualId,
				flagOff,
			),
		).resolves.toBe("notFound");
	});
});

describe("checkManualAccess with the user-edit flag", () => {
	const sharedRecorder = recorderIn("recorder-1", organizationOne);
	const otherRecorder = recorderIn("recorder-2", organizationTwo);

	it.each([
		{
			name: "a viewer sharing an organization with every source recorder",
			viewer: viewer(tenantId, "active", [
				{ userId: "user-1" as UserId, organizationId: organizationOne },
			]),
			sourceRecorderUserIds: [sharedRecorder.userId],
			users: [sharedRecorder],
			expected: "ok",
		},
		{
			name: "a same-tenant viewer sharing no organization with one source recorder",
			viewer: viewer(tenantId, "active", [
				{ userId: "user-1" as UserId, organizationId: organizationOne },
			]),
			sourceRecorderUserIds: [sharedRecorder.userId, otherRecorder.userId],
			users: [sharedRecorder, otherRecorder],
			expected: "ok",
		},
		{
			name: "a source recorder that no longer exists",
			viewer: viewer(tenantId, "active", [
				{ userId: "user-1" as UserId, organizationId: organizationOne },
			]),
			sourceRecorderUserIds: ["deleted-recorder" as UserId],
			users: [sharedRecorder],
			expected: "notAllowed",
		},
		{
			name: "a viewer of another tenant even when the organizations match",
			viewer: viewer(otherTenantId, "active", [
				{ userId: "user-1" as UserId, organizationId: organizationOne },
			]),
			sourceRecorderUserIds: [sharedRecorder.userId],
			users: [sharedRecorder],
			expected: "notAllowed",
		},
	])(
		"returns $expected for $name",
		async ({ viewer: candidate, sourceRecorderUserIds, users, expected }) => {
			const lookup = lookupOf({
				manualExists: true,
				manualTenantId: tenantId,
				sourceRecorderUserIds,
			});
			await expect(
				checkManualAccess(
					{ manualLookup: lookup, userDirectory: directoryOf(users) },
					candidate,
					manualId,
					flagOn,
				),
			).resolves.toBe(expected);
		},
	);

	it("returns notFound before any recorder lookup when the manual does not exist", async () => {
		const lookup = lookupOf({ manualExists: false, manualTenantId: tenantId });
		await expect(
			checkManualAccess(
				{ manualLookup: lookup, userDirectory: directoryOf([]) },
				viewer(),
				manualId,
				flagOn,
			),
		).resolves.toBe("notFound");
		expect(lookup.listManualSourceRecorderUserIds).not.toHaveBeenCalled();
	});
});
