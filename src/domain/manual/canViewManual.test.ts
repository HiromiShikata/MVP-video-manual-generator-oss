import { describe, expect, it } from "vitest";
import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type { PositionId } from "../shared/ids";
import type { User } from "../user/User";
import { canViewManual } from "./canViewManual";

let userCount = 0;

const user = (
	tenantId: string,
	accountStatus: User["accountStatus"],
	userOrganizations: User["userOrganizations"] = [],
	userOrganizationPositions: User["userOrganizationPositions"] = [],
): User => {
	userCount += 1;
	return {
		userId: `user-${userCount}` as User["userId"],
		tenantId: tenantId as User["tenantId"],
		displayName: "User",
		loginEmail: "user@example.com",
		roleIds: [],
		userOrganizationPositions,
		userOrganizations,
		accountStatus,
	};
};

const organizationOne =
	"organization-1" as User["userOrganizations"][number]["organizationId"];
const organizationTwo =
	"organization-2" as User["userOrganizations"][number]["organizationId"];
const noPositions: Position[] = [];
const noRoles: Role[] = [];

describe("manual visibility", () => {
	it.each([
		{
			name: "an active viewer in the manual tenant without source recorders",
			viewer: user("tenant-1", "active"),
			manualTenantId: "tenant-1",
			sourceRecorders: [],
			expected: true,
		},
		{
			name: "a stopped viewer in the manual tenant",
			viewer: user("tenant-1", "stopped"),
			manualTenantId: "tenant-1",
			sourceRecorders: [],
			expected: false,
		},
		{
			name: "a viewer from another tenant",
			viewer: user("tenant-2", "active"),
			manualTenantId: "tenant-1",
			sourceRecorders: [],
			expected: false,
		},
		{
			name: "a viewer who shares an organization with every source recorder",
			viewer: user("tenant-1", "active", [
				{ userId: "user-1", organizationId: organizationOne },
			]),
			manualTenantId: "tenant-1",
			sourceRecorders: [
				user(
					"tenant-1",
					"active",
					[],
					[
						{
							userId: "recorder-1" as User["userId"],
							organizationId: organizationOne,
							positionId: "position-1" as PositionId,
						},
					],
				),
			],
			expected: true,
		},
		{
			name: "a viewer who shares no organization with one of the source recorders",
			viewer: user("tenant-1", "active", [
				{ userId: "user-1", organizationId: organizationOne },
			]),
			manualTenantId: "tenant-1",
			sourceRecorders: [
				user(
					"tenant-1",
					"active",
					[],
					[
						{
							userId: "recorder-1" as User["userId"],
							organizationId: organizationOne,
							positionId: "position-1" as PositionId,
						},
					],
				),
				user(
					"tenant-1",
					"active",
					[],
					[
						{
							userId: "recorder-2" as User["userId"],
							organizationId: organizationTwo,
							positionId: "position-1" as PositionId,
						},
					],
				),
			],
			expected: false,
		},
	])(
		"returns $expected for $name",
		({ viewer, manualTenantId, sourceRecorders, expected }) => {
			expect(
				canViewManual({
					viewer,
					manualTenantId: manualTenantId as User["tenantId"],
					sourceRecorders,
					positions: noPositions,
					roles: noRoles,
				}),
			).toBe(expected);
		},
	);
});
