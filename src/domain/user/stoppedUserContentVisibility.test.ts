import { describe, expect, it } from "vitest";
import { canViewManual } from "../manual/canViewManual";
import { canViewRecording } from "../permission/canViewRecording";
import type { TenantId, UserId } from "../shared/ids";
import type { User } from "./User";

const tenant = "tenant-1" as TenantId;
const userFixture = (
	userId: string,
	accountStatus: User["accountStatus"],
	organizationId: string,
): User => ({
	userId: userId as UserId,
	tenantId: tenant,
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds: [],
	userOrganizationPositions: [
		{ userId: userId as UserId, organizationId, positionId: "position-1" },
	],
	userOrganizations: [{ userId: userId as UserId, organizationId }],
	accountStatus,
});

describe("content of a stopped user stays visible to other active users", () => {
	const viewer = userFixture("viewer", "active", "org-1");
	it.each([
		{ label: "active author", authorStatus: "active" as const, expected: true },
		{
			label: "stopped author",
			authorStatus: "stopped" as const,
			expected: true,
		},
	])(
		"recording by a $label is still visible to the same-organization viewer",
		({ authorStatus, expected }) => {
			const author = userFixture("author", authorStatus, "org-1");
			expect(
				canViewRecording({
					viewer,
					recorder: author,
					positions: [],
					roles: [],
				}),
			).toBe(expected);
		},
	);
	it.each([
		{ label: "active author", authorStatus: "active" as const },
		{ label: "stopped author", authorStatus: "stopped" as const },
	])(
		"manual visibility does not depend on the $label status",
		({ authorStatus }) => {
			const author = userFixture("author", authorStatus, "org-1");
			expect(
				canViewManual({
					viewer: { ...viewer, userId: author.userId },
					manualTenantId: tenant,
				}),
			).toBe(true);
			expect(canViewManual({ viewer, manualTenantId: tenant })).toBe(true);
		},
	);
});
