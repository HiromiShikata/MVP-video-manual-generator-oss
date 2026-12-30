import { describe, expect, it } from "vitest";
import type { AccountStatus, User } from "../user/User";
import { canViewSharingConversation } from "./canViewSharingConversation";
import type { WorkSharingRequest } from "./WorkSharingRequest";

const request: WorkSharingRequest = {
	workSharingRequestId: "request-1",
	recipientUserId: "recipient-1",
	workId: "work-1",
	deliveredAt: "2026-12-23T00:00:00Z",
	estimatedRequiredMinutes: 30,
	requestStatus: "unanswered",
};
const viewer = (userId: string): User => ({
	userId: userId as User["userId"],
	tenantId: "tenant-1" as User["tenantId"],
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
});

describe("sharing conversation visibility", () => {
	const activeAccountStatus: AccountStatus = "active";
	const stoppedAccountStatus: AccountStatus = "stopped";
	const unknownAccountStatus = "unknown" as unknown as AccountStatus;

	it.each([
		{
			viewerUserId: "recipient-1",
			accountStatus: activeAccountStatus,
			expected: true,
		},
		{
			viewerUserId: "other-user",
			accountStatus: activeAccountStatus,
			expected: false,
		},
		{
			viewerUserId: "recipient-1",
			accountStatus: stoppedAccountStatus,
			expected: false,
		},
		{
			viewerUserId: "recipient-1",
			accountStatus: unknownAccountStatus,
			expected: false,
		},
	])(
		"returns $expected for the viewer",
		({ viewerUserId, accountStatus, expected }) => {
			expect(
				canViewSharingConversation({
					viewer: { ...viewer(viewerUserId), accountStatus },
					request,
				}),
			).toBe(expected);
		},
	);
});
