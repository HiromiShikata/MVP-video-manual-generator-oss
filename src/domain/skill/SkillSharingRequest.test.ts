import { describe, expect, it } from "vitest";
import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type {
	PositionId,
	RoleId,
	SkillId,
	SkillSharingRequestId,
	TenantId,
	UserId,
} from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";
import {
	answerSkillSharingRequest,
	createSkillSharingRequest,
	type SkillSharingRequest,
} from "./SkillSharingRequest";

const tenantId = "tenant-1" as TenantId;
const skillId = "skill-1" as SkillId;
const requestedAt = "2026-12-30T00:00:00.000Z" as UtcIso8601;
const managerRoleId = "owner-role" as RoleId;
const noPermissionRoleId = "staff-role" as RoleId;

const managerRole: Role = {
	roleId: managerRoleId,
	roleKind: "tenantAdministrator",
	tenantId,
	roleName: "Owner",
	permissionCodes: ["manageProficiency", "exportProficiency"],
};
const staffRole: Role = {
	roleId: noPermissionRoleId,
	roleKind: "tenantDefined",
	tenantId,
	roleName: "Staff",
	permissionCodes: ["shareKnowledge"],
};

const user = (
	userId: string,
	roleId: RoleId,
	positionId: PositionId | null,
	overrides: Partial<User> = {},
): User => ({
	userId: userId as UserId,
	tenantId,
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds: [roleId],
	userOrganizations: [],
	userOrganizationPositions:
		positionId === null
			? []
			: [
					{
						userId: userId as UserId,
						organizationId: "org-1",
						positionId,
					},
				],
	accountStatus: "active",
	...overrides,
});

const seniorPosition: Position = {
	positionId: "senior" as PositionId,
	tenantId,
	positionRank: 2,
};
const juniorPosition: Position = {
	positionId: "junior" as PositionId,
	tenantId,
	positionRank: 1,
};
const positions = [seniorPosition, juniorPosition];
const roles = [managerRole, staffRole];

const supervisor = user("supervisor", managerRoleId, "senior");
const staff = user("staff", noPermissionRoleId, "junior");

const existing = (
	recipientUserId: string,
	requestStatus: SkillSharingRequest["requestStatus"],
	targetSkillId: SkillId = skillId,
): SkillSharingRequest => ({
	skillSharingRequestId: `request-${recipientUserId}` as SkillSharingRequestId,
	skillId: targetSkillId,
	requesterUserId: "supervisor" as UserId,
	recipientUserId: recipientUserId as UserId,
	requestedAt,
	requestStatus,
});

describe("skill sharing request creation", () => {
	it.each([
		{
			title:
				"creates an unanswered request when the superior can manage and view the recipient",
			requester: supervisor,
			recipient: staff,
			existingRequests: [] as SkillSharingRequest[],
			reason: undefined,
		},
		{
			title: "rejects a requester who lacks the manage permission",
			requester: staff,
			recipient: supervisor,
			existingRequests: [] as SkillSharingRequest[],
			reason: "notAllowed",
		},
		{
			title: "rejects a recipient outside the requester's visible range",
			requester: supervisor,
			recipient: user("other-branch", noPermissionRoleId, null),
			existingRequests: [] as SkillSharingRequest[],
			reason: "notAllowed",
		},
		{
			title: "rejects a recipient in another company",
			requester: supervisor,
			recipient: user("outsider", noPermissionRoleId, "junior", {
				tenantId: "tenant-2" as TenantId,
			}),
			existingRequests: [] as SkillSharingRequest[],
			reason: "notAllowed",
		},
		{
			title:
				"rejects a second unanswered request for the same skill and person",
			requester: supervisor,
			recipient: staff,
			existingRequests: [existing("staff", "unanswered")],
			reason: "duplicateUnansweredRequest",
		},
		{
			title: "allows a new request when the earlier one is answered",
			requester: supervisor,
			recipient: staff,
			existingRequests: [existing("staff", "answered")],
			reason: undefined,
		},
		{
			title:
				"allows a new request when the unanswered one is for another skill",
			requester: supervisor,
			recipient: staff,
			existingRequests: [existing("staff", "unanswered", "skill-2" as SkillId)],
			reason: undefined,
		},
	])("$title", ({ requester, recipient, existingRequests, reason }) => {
		const result = createSkillSharingRequest({
			skillSharingRequestId: "new-request" as SkillSharingRequestId,
			skillId,
			requester,
			recipient,
			positions,
			roles,
			requestedAt,
			existingSkillSharingRequests: existingRequests,
		});
		if (reason === undefined) {
			expect(result).toEqual({
				status: "ok",
				request: {
					skillSharingRequestId: "new-request",
					skillId,
					requesterUserId: supervisor.userId,
					recipientUserId: recipient.userId,
					requestedAt,
					requestStatus: "unanswered",
				},
			});
		} else {
			expect(result).toEqual({ status: "error", reason });
		}
	});
});

describe("skill sharing request answer", () => {
	it.each([
		{
			title: "marks an unanswered request as answered",
			request: existing("staff", "unanswered"),
			expected: {
				status: "ok",
				request: {
					...existing("staff", "unanswered"),
					requestStatus: "answered",
				},
			},
		},
		{
			title: "rejects an answer to a request already answered",
			request: existing("staff", "answered"),
			expected: { status: "error", reason: "alreadyAnswered" },
		},
	])("$title", ({ request, expected }) => {
		expect(answerSkillSharingRequest(request)).toEqual(expected);
	});
});
