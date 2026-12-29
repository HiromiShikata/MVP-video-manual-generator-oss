import { describe, expect, it } from "vitest";
import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type {
	OrganizationId,
	PositionId,
	RoleId,
	TenantId,
	UserId,
} from "../shared/ids";
import type { AccountStatus, User } from "../user/User";
import { canViewRecording } from "./canViewRecording";

const user = (
	userId: string,
	tenantId: string,
	userOrganizationPositions: Array<
		[organizationId: string, positionId: string]
	> = [],
	roleIds: string[] = [],
) =>
	({
		userId: userId as UserId,
		tenantId: tenantId as TenantId,
		displayName: userId,
		loginEmail: `${userId}@example.com`,
		roleIds: roleIds as RoleId[],
		userOrganizationPositions: userOrganizationPositions.map(
			([organizationId, positionId]) => ({
				userId: userId as UserId,
				organizationId: organizationId as OrganizationId,
				positionId: positionId as PositionId,
			}),
		),
		userOrganizations: [],
		accountStatus: "active",
	}) as User;
const position = (positionId: string, tenantId: string, positionRank: number) =>
	({
		positionId: positionId as PositionId,
		tenantId: tenantId as TenantId,
		positionName: positionId,
		positionRank,
	}) as Position;
const role = (
	roleId: string,
	tenantId: string | null,
	permissionCodes: string[],
) =>
	({
		roleId,
		tenantId: tenantId as Role["tenantId"],
		roleName: roleId,
		roleKind: tenantId === null ? "superUser" : "tenantDefined",
		permissionCodes,
	}) as Role;

describe("recording visibility", () => {
	const _viewer = user("viewer", "tenant-1");
	const recorder = user("recorder", "tenant-1");
	const stoppedAccountStatus: AccountStatus = "stopped";
	const unknownAccountStatus = "unknown" as unknown as AccountStatus;

	it.each([
		{
			name: "a viewer with a viewable organization and a lower recorder rank",
			viewer: {
				...viewer,
				userOrganizations: [
					{ userId: "viewer", organizationId: "organization-1" },
				],
			},
			recorder: user("recorder", "tenant-1", [["organization-1", "senior"]]),
			positions: [position("senior", "tenant-1", 5)],
			expected: true,
		},
		{
			name: "a viewer with a viewable organization and no recorder position rank",
			viewer: {
				...viewer,
				userOrganizations: [
					{ userId: "viewer", organizationId: "organization-1" },
				],
			},
			recorder: user("recorder", "tenant-1", [["organization-1", "junior"]]),
			positions: [position("junior", "tenant-1", 1)],
			expected: true,
		},
		{
			name: "a viewer without the recorder organization",
			viewer: {
				...viewer,
				userOrganizations: [
					{ userId: "viewer", organizationId: "organization-2" },
				],
			},
			recorder: user("recorder", "tenant-1", [["organization-1", "junior"]]),
			positions: [position("junior", "tenant-1", 1)],
			expected: false,
		},
		{
			name: "an inactive viewer with a viewable organization",
			viewer: {
				...viewer,
				accountStatus: stoppedAccountStatus,
				userOrganizations: [
					{ userId: "viewer", organizationId: "organization-1" },
				],
			},
			recorder: user("recorder", "tenant-1", [["organization-1", "junior"]]),
			positions: [position("junior", "tenant-1", 1)],
			expected: false,
		},
	])(
		"returns $expected for $name",
		({ viewer, recorder, positions, expected }) => {
			expect(canViewRecording({ viewer, recorder, positions, roles: [] })).toBe(
				expected,
			);
		},
	);

	it.each([
		{
			name: "their own recording",
			viewer: recorder,
			recorder,
			positions: [],
			roles: [],
			expected: true,
		},
		{
			name: "a viewer with a higher-rank position in the same organization",
			viewer: user("viewer", "tenant-1", [["organization-1", "senior"]]),
			recorder: user("recorder", "tenant-1", [["organization-1", "junior"]]),
			positions: [
				position("senior", "tenant-1", 5),
				position("junior", "tenant-1", 2),
			],
			roles: [],
			expected: true,
		},
		{
			name: "a higher-rank position in a different organization than the shared one",
			viewer: user("viewer", "tenant-1", [
				["organization-1", "junior"],
				["organization-2", "senior"],
			]),
			recorder: user("recorder", "tenant-1", [["organization-1", "middle"]]),
			positions: [
				position("senior", "tenant-1", 5),
				position("middle", "tenant-1", 3),
				position("junior", "tenant-1", 1),
			],
			roles: [],
			expected: false,
		},
		{
			name: "an equal-rank position in the same organization",
			viewer: user("viewer", "tenant-1", [["organization-1", "equal-viewer"]]),
			recorder: user("recorder", "tenant-1", [
				["organization-1", "equal-recorder"],
			]),
			positions: [
				position("equal-viewer", "tenant-1", 3),
				position("equal-recorder", "tenant-1", 3),
			],
			roles: [],
			expected: false,
		},
		{
			name: "a lower-rank position in the same organization",
			viewer: user("viewer", "tenant-1", [["organization-1", "junior"]]),
			recorder: user("recorder", "tenant-1", [["organization-1", "senior"]]),
			positions: [
				position("senior", "tenant-1", 5),
				position("junior", "tenant-1", 2),
			],
			roles: [],
			expected: false,
		},
		{
			name: "no shared organization",
			viewer: user("viewer", "tenant-1", [["organization-1", "senior"]]),
			recorder: user("recorder", "tenant-1", [["organization-2", "junior"]]),
			positions: [
				position("senior", "tenant-1", 5),
				position("junior", "tenant-1", 2),
			],
			roles: [],
			expected: false,
		},
		{
			name: "a recording in another organization with the cross-organization permission in the same tenant",
			viewer: user("viewer", "tenant-1", [], ["cross-organization-viewer"]),
			recorder: user("recorder", "tenant-1", [["organization-2", "junior"]]),
			positions: [position("junior", "tenant-1", 2)],
			roles: [
				role("cross-organization-viewer", "tenant-1", [
					"viewAcrossOrganizations",
				]),
			],
			expected: true,
		},
		{
			name: "a cross-organization role from a different tenant",
			viewer: user("viewer", "tenant-1", [], ["different-tenant-viewer"]),
			recorder: user("recorder", "tenant-1", [["organization-2", "junior"]]),
			positions: [position("junior", "tenant-1", 2)],
			roles: [
				role("different-tenant-viewer", "tenant-2", [
					"viewAcrossOrganizations",
				]),
			],
			expected: false,
		},
		{
			name: "a different-tenant cross-organization role viewing its own tenant",
			viewer: user("viewer", "tenant-1", [], ["different-tenant-viewer"]),
			recorder: user("recorder", "tenant-2"),
			positions: [],
			roles: [
				role("different-tenant-viewer", "tenant-2", [
					"viewAcrossOrganizations",
				]),
			],
			expected: false,
		},
		{
			name: "a same-tenant cross-organization role viewing another tenant",
			viewer: user("viewer", "tenant-1", [], ["cross-organization-viewer"]),
			recorder: user("recorder", "tenant-2"),
			positions: [],
			roles: [
				role("cross-organization-viewer", "tenant-1", [
					"viewAcrossOrganizations",
				]),
			],
			expected: false,
		},
		{
			name: "a recording in another tenant with a SuperAdmin role",
			viewer: user("viewer", "tenant-1", [], ["super-user-role"]),
			recorder: user("recorder", "tenant-2"),
			positions: [],
			roles: [
				{
					roleId: "super-user-role" as RoleId,
					tenantId: null,
					roleName: "super-user-role",
					roleKind: "superUser",
					permissionCodes: ["viewAcrossOrganizations"],
				} as Role,
			],
			expected: true,
		},
		{
			name: "a role without the cross-organization permission",
			viewer: user("viewer", "tenant-1", [], ["limited-viewer"]),
			recorder: recorder,
			positions: [],
			roles: [role("limited-viewer", "tenant-1", ["shareKnowledge"])],
			expected: false,
		},
		{
			name: "a stopped SuperAdmin viewer of their own recording",
			viewer: {
				...recorder,
				accountStatus: stoppedAccountStatus,
				roleIds: ["super-user-role"],
			},
			recorder,
			positions: [],
			roles: [
				{
					roleId: "super-user-role" as RoleId,
					tenantId: null,
					roleName: "super-user-role",
					roleKind: "superUser",
					permissionCodes: ["viewAcrossOrganizations"],
				} as Role,
			],
			expected: false,
		},
		{
			name: "a viewer with an account status outside the approved values viewing their own recording",
			viewer: {
				...recorder,
				accountStatus: unknownAccountStatus,
			},
			recorder,
			positions: [],
			roles: [],
			expected: false,
		},
	])(
		"returns $expected when viewing $name",
		({
			viewer: caseViewer,
			recorder: caseRecorder,
			positions,
			roles,
			expected,
		}) => {
			expect(
				canViewRecording({
					viewer: caseViewer,
					recorder: caseRecorder,
					positions,
					roles,
				}),
			).toBe(expected);
		},
	);
});
