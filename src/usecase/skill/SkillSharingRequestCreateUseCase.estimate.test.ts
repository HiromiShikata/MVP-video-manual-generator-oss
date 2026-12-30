import { describe, expect, it } from "vitest";
import type { Position } from "../../domain/position/Position";
import type { Role } from "../../domain/role/Role";
import type { Skill } from "../../domain/skill/Skill";
import type { User } from "../../domain/user/User";
import { planDailyWorkSharingRequests } from "../../domain/workAnalysis/planDailyWorkSharingRequests";
import { createSkillSharingRequestCreateUseCase } from "./SkillSharingRequestCreateUseCase";
import {
	fixedId,
	fixedNow,
	InMemorySkillRepository,
	InMemorySkillSharingRequestRepository,
	InMemoryUserDirectory,
} from "./skillTestDoubles";

const viewer = {
	userId: "viewer",
	tenantId: "tenant",
	displayName: "Viewer",
	loginEmail: "viewer@example.test",
	roleIds: ["manager-role"],
	userOrganizationPositions: [
		{ userId: "viewer", organizationId: "organization", positionId: "senior" },
	],
	userOrganizations: [],
	accountStatus: "active",
} as unknown as User;

const recipient = {
	userId: "recipient",
	tenantId: "tenant",
	displayName: "Recipient",
	loginEmail: "recipient@example.test",
	roleIds: [],
	userOrganizationPositions: [
		{
			userId: "recipient",
			organizationId: "organization",
			positionId: "junior",
		},
	],
	userOrganizations: [],
	accountStatus: "active",
} as unknown as User;

const managerRole: Role = {
	roleId: "manager-role",
	roleKind: "tenantDefined",
	tenantId: "tenant" as never,
	roleName: "Manager",
	permissionCodes: ["manageProficiency"],
};

const positions: Position[] = [
	{
		positionId: "junior" as never,
		tenantId: "tenant" as never,
		positionRank: 1,
	},
	{
		positionId: "senior" as never,
		tenantId: "tenant" as never,
		positionRank: 2,
	},
];

describe("skill sharing request estimate", () => {
	it.each([
		{ workId: "work-short", dailyTimeSpentSeconds: 61 },
		{ workId: "work-long", dailyTimeSpentSeconds: 181 },
	])(
		"delivers the planner estimate for $workId",
		async ({ workId, dailyTimeSpentSeconds }) => {
			const skillRepository = new InMemorySkillRepository();
			skillRepository.skills.push({
				skillId: "skill-1",
				tenantId: "tenant",
				skillName: "Invoice",
				createdByUserId: "viewer",
				createdAt: fixedNow(),
			} as unknown as Skill);
			skillRepository.skillWorks.push({
				skillId: "skill-1" as never,
				workId,
				linkStatus: "linked",
			});
			const requests = new InMemorySkillSharingRequestRepository();
			const deliveredWorkSharingRequestId = `${workId}-sharing-request`;
			const delivered: Array<{ workId: string }> = [];
			const useCase = createSkillSharingRequestCreateUseCase({
				skillRepository,
				skillSharingRequestRepository: requests,
				userDirectory: new InMemoryUserDirectory(
					[viewer, recipient],
					[managerRole],
					positions,
				),
				workLookup: {
					findWorkTenantId: async () => "tenant" as never,
					listWorksByTenantId: async () => [
						{ workId, workName: "Invoice", analyzedAt: fixedNow() },
					],
					listWorkUserStatisticsByTenantId: async () => [
						{
							workId,
							workName: "Invoice",
							workerUserId: recipient.userId,
							dailyOccurrenceCount: 1,
							dailyTimeSpentSeconds,
							workingTimeSharePercent: 100,
						},
					],
				},
				workSharingRequestDeliverer: {
					deliver: async (input) => {
						delivered.push(input);
						return { workSharingRequestId: deliveredWorkSharingRequestId };
					},
				},
				now: fixedNow,
				newId: fixedId,
			});
			await expect(
				useCase({
					viewer,
					skillId: "skill-1",
					recipientUserId: recipient.userId,
				}),
			).resolves.toMatchObject({ status: "ok" });
			const expected = planDailyWorkSharingRequests({
				recorderUserIds: [recipient.userId],
				statistics: [
					{
						workId,
						workName: "Invoice",
						workerUserId: recipient.userId,
						dailyOccurrenceCount: 1,
						dailyTimeSpentSeconds,
						workingTimeSharePercent: 100,
					},
				],
				deliveredAt: fixedNow(),
			})[0];
			expect(expected?.estimatedRequiredMinutes).toBeGreaterThan(0);
			expect(requests.workSharingRequests[0]).toMatchObject({
				workSharingRequestId: deliveredWorkSharingRequestId,
				estimatedRequiredMinutes: expected?.estimatedRequiredMinutes,
			});
			expect(delivered[0]?.workId).toBe(workId);
		},
	);
});
