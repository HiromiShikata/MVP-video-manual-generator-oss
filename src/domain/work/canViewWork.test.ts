import { describe, expect, it } from "vitest";
import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type { PositionId, TenantId, UserId } from "../shared/ids";
import type { AccountStatus, User } from "../user/User";
import { canViewWork } from "./canViewWork";

const user = (userId: string, tenantId: string): User =>
	({
		userId: userId as UserId,
		tenantId: tenantId as TenantId,
		displayName: userId,
		loginEmail: `${userId}@example.com`,
		roleIds: [],
		userOrganizationPositions: [],
		userOrganizations: [],
		accountStatus: "active",
	}) as User;
const position = (positionId: string, tenantId: string, positionRank: number) =>
	({
		positionId: positionId as PositionId,
		tenantId: tenantId as TenantId,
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

describe("work visibility", () => {
	const viewer = user("viewer", "tenant-1");
	const stoppedAccountStatus: AccountStatus = "stopped";
	const unknownAccountStatus = "unknown" as unknown as AccountStatus;

	it("returns true when one recorder is visible through a viewable organization", () => {
		const viewableRecorder = {
			...user("recorder", "tenant-1"),
			userOrganizationPositions: [
				{
					userId: "recorder",
					organizationId: "organization-1",
					positionId: "position-1",
				},
			],
		};
		expect(
			canViewWork({
				viewer: {
					...viewer,
					userOrganizations: [
						{ userId: "viewer", organizationId: "organization-1" },
					],
				},
				workRecorders: [user("unviewable", "tenant-2"), viewableRecorder],
				positions: [position("position-1", "tenant-1", 1)],
				roles: [],
			}),
		).toBe(true);
	});

	it("returns false when no recorder is visible through a viewable organization", () => {
		expect(
			canViewWork({
				viewer: {
					...viewer,
					userOrganizations: [
						{ userId: "viewer", organizationId: "organization-2" },
					],
				},
				workRecorders: [
					{
						...user("recorder", "tenant-1"),
						userOrganizationPositions: [
							{
								userId: "recorder",
								organizationId: "organization-1",
								positionId: "position-1",
							},
						],
					},
				],
				positions: [position("position-1", "tenant-1", 1)],
				roles: [],
			}),
		).toBe(false);
	});

	it.each([
		{
			name: "one viewable recorder among non-viewable recorders",
			workRecorders: [user("unviewable-recorder", "tenant-2"), viewer],
			positions: [],
			roles: [],
			expected: true,
		},
		{
			name: "no viewable recorder",
			workRecorders: [user("unviewable-recorder", "tenant-2")],
			positions: [],
			roles: [],
			expected: false,
		},
		{
			name: "a same-tenant recorder in another organization without cross-organization permission",
			workRecorders: [
				{
					...user("unviewable-recorder", "tenant-1"),
					userOrganizationPositions: [
						{
							userId: "unviewable-recorder",
							organizationId: "organization-2",
							positionId: "position-1",
						},
					],
				},
			],
			positions: [],
			roles: [],
			expected: false,
		},
		{
			name: "one viewable recorder and one unviewable same-tenant recorder",
			workRecorders: [
				viewer,
				{
					...user("unviewable-recorder", "tenant-1"),
					userOrganizationPositions: [
						{
							userId: "unviewable-recorder",
							organizationId: "organization-2",
							positionId: "position-1",
						},
					],
				},
			],
			positions: [],
			roles: [],
			expected: true,
		},
		{
			name: "a tenant-two cross-organization role viewing a tenant-one recorder",
			workRecorders: [user("unviewable-recorder", "tenant-1")],
			positions: [],
			roles: [
				role("different-tenant-viewer", "tenant-2", [
					"viewAcrossOrganizations",
				]),
			],
			viewer: { ...viewer, roleIds: ["different-tenant-viewer"] },
			expected: false,
		},
		{
			name: "a same-organization senior viewing a junior's recording",
			viewer: {
				...viewer,
				userOrganizationPositions: [
					{
						userId: "viewer",
						organizationId: "organization-1",
						positionId: "senior",
					},
				],
			},
			workRecorders: [
				{
					...user("junior-recorder", "tenant-1"),
					userOrganizationPositions: [
						{
							userId: "junior-recorder",
							organizationId: "organization-1",
							positionId: "junior",
						},
					],
				},
			],
			positions: [
				position("senior", "tenant-1", 5),
				position("junior", "tenant-1", 2),
			],
			roles: [],
			expected: true,
		},
		{
			name: "a senior in a different organization viewing a junior's recording",
			viewer: {
				...viewer,
				userOrganizationPositions: [
					{
						userId: "viewer",
						organizationId: "organization-1",
						positionId: "senior",
					},
				],
			},
			workRecorders: [
				{
					...user("junior-recorder", "tenant-1"),
					userOrganizationPositions: [
						{
							userId: "junior-recorder",
							organizationId: "organization-2",
							positionId: "junior",
						},
					],
				},
			],
			positions: [
				position("senior", "tenant-1", 5),
				position("junior", "tenant-1", 2),
			],
			roles: [],
			expected: false,
		},
		{
			name: "a stopped viewer",
			viewer: { ...viewer, accountStatus: stoppedAccountStatus },
			workRecorders: [viewer],
			positions: [],
			roles: [],
			expected: false,
		},
		{
			name: "a viewer with an account status outside the approved values viewing their own work",
			viewer: { ...viewer, accountStatus: unknownAccountStatus },
			workRecorders: [viewer],
			positions: [],
			roles: [],
			expected: false,
		},
		{
			name: "no recorders",
			workRecorders: [],
			positions: [],
			roles: [],
			expected: false,
		},
	])(
		"returns $expected for $name",
		({
			viewer: caseViewer = viewer,
			workRecorders,
			positions,
			roles,
			expected,
		}) => {
			expect(
				canViewWork({ viewer: caseViewer, workRecorders, positions, roles }),
			).toBe(expected);
		},
	);
});
