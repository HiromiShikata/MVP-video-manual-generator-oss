import { describe, expect, it } from "vitest";
import type { TenantId, UserId } from "../shared/ids";
import { canChangeUserAccountStatus } from "./canChangeUserAccountStatus";
import type { User } from "./User";

const tenantOne = "tenant-1" as TenantId;
const tenantTwo = "tenant-2" as TenantId;
const alice = "alice" as UserId;
const bob = "bob" as UserId;

const userFixture = (overrides: Partial<User>): User => ({
	userId: bob,
	tenantId: tenantOne,
	displayName: "Bob",
	loginEmail: "bob@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
	...overrides,
});

describe("canChangeUserAccountStatus", () => {
	it.each([
		{
			label: "stops another active user in the same tenant",
			actorUserId: alice,
			target: userFixture({ userId: bob }),
			nextStatus: "stopped" as const,
			activeOwnerUserIds: [alice],
			expected: { allowed: true },
		},
		{
			label: "resumes a stopped user in the same tenant",
			actorUserId: alice,
			target: userFixture({ userId: bob, accountStatus: "stopped" }),
			nextStatus: "active" as const,
			activeOwnerUserIds: [alice],
			expected: { allowed: true },
		},
		{
			label: "refuses to stop the caller's own account",
			actorUserId: alice,
			target: userFixture({ userId: alice }),
			nextStatus: "stopped" as const,
			activeOwnerUserIds: [alice, bob],
			expected: { allowed: false, reason: "self" },
		},
		{
			label: "refuses to stop the last active Owner of the tenant",
			actorUserId: alice,
			target: userFixture({ userId: bob, roleIds: ["owner"] }),
			nextStatus: "stopped" as const,
			activeOwnerUserIds: [bob],
			expected: { allowed: false, reason: "lastActiveOwner" },
		},
		{
			label: "allows stopping an Owner while another active Owner remains",
			actorUserId: alice,
			target: userFixture({ userId: bob, roleIds: ["owner"] }),
			nextStatus: "stopped" as const,
			activeOwnerUserIds: [bob, alice],
			expected: { allowed: true },
		},
		{
			label: "refuses to stop a user of another tenant",
			actorUserId: alice,
			target: userFixture({ userId: bob, tenantId: tenantTwo }),
			nextStatus: "stopped" as const,
			activeOwnerUserIds: [alice],
			expected: { allowed: false, reason: "otherTenant" },
		},
		{
			label: "refuses to resume a user of another tenant",
			actorUserId: alice,
			target: userFixture({
				userId: bob,
				tenantId: tenantTwo,
				accountStatus: "stopped",
			}),
			nextStatus: "active" as const,
			activeOwnerUserIds: [alice],
			expected: { allowed: false, reason: "otherTenant" },
		},
	])(
		"$label",
		({ actorUserId, target, nextStatus, activeOwnerUserIds, expected }) => {
			expect(
				canChangeUserAccountStatus({
					actor: { userId: actorUserId, tenantId: tenantOne },
					target,
					nextStatus,
					activeOwnerUserIds,
				}),
			).toEqual(expected);
		},
	);
});
