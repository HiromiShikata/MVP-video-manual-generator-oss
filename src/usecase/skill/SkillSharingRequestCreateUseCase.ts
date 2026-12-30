import {
	parseSkillId,
	parseSkillSharingRequestId,
	parseUserId,
} from "../../domain/shared/ids";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import { createWorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import { createSkillSharingRequest } from "../../domain/skill/SkillSharingRequest";
import type { User } from "../../domain/user/User";
import { planDailyWorkSharingRequests } from "../../domain/workAnalysis/planDailyWorkSharingRequests";
import type { WorkSharingRequestDeliverer } from "./skillPorts";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
	targetUser,
} from "./skillSupport";

export const createSkillSharingRequestCreateUseCase =
	(
		deps: SkillUseCaseDependencies & {
			workSharingRequestDeliverer?: WorkSharingRequestDeliverer;
		},
	) =>
	async (input: { viewer: User; skillId: string; recipientUserId: string }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const skillId = parseSkillId(input.skillId);
		const recipientUserId = parseUserId(input.recipientUserId);
		if (skillId === null || recipientUserId === null)
			return { status: "badRequest" as const, reason: "invalidId" };
		const skill = await deps.skillRepository.findSkillById({
			tenantId: input.viewer.tenantId,
			skillId,
		});
		if (skill === null) return { status: "notFound" as const };
		const recipient = await targetUser(deps, input.viewer, recipientUserId);
		if (recipient === null || recipient.tenantId !== input.viewer.tenantId)
			return { status: "forbidden" as const };
		const { positions, roles } = await directoryData(
			deps,
			input.viewer.tenantId,
		);
		const requests =
			(await deps.skillSharingRequestRepository?.listSkillSharingRequests({
				tenantId: input.viewer.tenantId,
				filter: { skillId: skill.skillId },
			})) ?? [];
		const requester = {
			...input.viewer,
			userOrganizations: [
				...(input.viewer.userOrganizations ?? []),
				...input.viewer.userOrganizationPositions.map((position) => ({
					userId: input.viewer.userId,
					organizationId: position.organizationId,
				})),
			],
		};
		const skillSharingRequestId = parseSkillSharingRequestId(deps.newId());
		if (skillSharingRequestId === null)
			return { status: "badRequest" as const, reason: "invalidId" };
		const created = createSkillSharingRequest({
			skillSharingRequestId,
			skillId: skill.skillId,
			requester,
			recipient,
			positions,
			roles,
			requestedAt: deps.now(),
			existingSkillSharingRequests: requests,
		});
		if (created.status === "error")
			return created.reason === "duplicateUnansweredRequest"
				? { status: "conflict" as const }
				: { status: "forbidden" as const };
		const linkedWorks = (
			await deps.skillRepository.listSkillWorks({
				tenantId: input.viewer.tenantId,
				skillId: skill.skillId,
			})
		).filter((work) => work.linkStatus === "linked");
		const workDates = deps.workLookup
			? await deps.workLookup.listWorksByTenantId({
					tenantId: input.viewer.tenantId,
				})
			: [];
		const workOrder = new Map(
			workDates.map((work, index) => [
				work.workId,
				{ analyzedAt: work.analyzedAt, index },
			]),
		);
		const works = [...linkedWorks].sort((left, right) => {
			const leftOrder = workOrder.get(left.workId) ?? {
				analyzedAt: "",
				index: -1,
			};
			const rightOrder = workOrder.get(right.workId) ?? {
				analyzedAt: "",
				index: -1,
			};
			return (
				leftOrder.analyzedAt.localeCompare(rightOrder.analyzedAt) ||
				leftOrder.index - rightOrder.index
			);
		});
		if (works.length === 0 || deps.workSharingRequestDeliverer === undefined)
			return { status: "badRequest" as const, reason: "noLinkedWork" };
		const selectedWork = works[works.length - 1];
		const workSummary = workDates.find(
			(work) => work.workId === selectedWork.workId,
		);
		const storedStatistics =
			deps.workLookup?.listWorkUserStatisticsByTenantId === undefined
				? []
				: await deps.workLookup.listWorkUserStatisticsByTenantId({
						tenantId: input.viewer.tenantId,
					});
		const selectedStatistics = storedStatistics.filter(
			(statistic) =>
				statistic.workId === selectedWork.workId &&
				statistic.workerUserId === recipient.userId,
		);
		const estimate = planDailyWorkSharingRequests({
			recorderUserIds: [recipient.userId],
			statistics:
				selectedStatistics.length > 0
					? selectedStatistics
					: [
							{
								workId: selectedWork.workId,
								workName: workSummary?.workName ?? selectedWork.workId,
								workerUserId: recipient.userId,
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: workSummary?.dailyTimeSpentSeconds ?? 60,
								workingTimeSharePercent: 100,
							},
						],
			deliveredAt: deps.now(),
		})[0];
		if (estimate === undefined)
			return { status: "badRequest" as const, reason: "noLinkedWork" };
		const workSharingRequestId = deps.newId();
		const workSharingRequest = createWorkSharingRequest({
			workSharingRequestId,
			recipientUserId: recipient.userId,
			workId: selectedWork.workId,
			deliveredAt: deps.now(),
			estimatedRequiredMinutes: estimate.estimatedRequiredMinutes,
			recipientRecordedOnPreviousDayUserIds: [recipient.userId],
		});
		if (workSharingRequest.status === "error")
			return {
				status: "badRequest" as const,
				reason: workSharingRequest.reason,
			};
		const stored =
			await deps.skillSharingRequestRepository?.storeSkillSharingRequestWithWorkSharingRequest(
				{
					tenantId: input.viewer.tenantId,
					request: created.request,
					workSharingRequest: {
						workSharingRequestId,
						recipientUserId: recipient.userId,
						workId: selectedWork.workId,
						deliveredAt: deps.now(),
						estimatedRequiredMinutes: estimate.estimatedRequiredMinutes,
						requestStatus: "unanswered",
					} satisfies WorkSharingRequest,
				},
			);
		if (stored?.status === "duplicateUnansweredRequest")
			return { status: "conflict" as const };
		return {
			status: "ok" as const,
			skillSharingRequestId: created.request.skillSharingRequestId,
		};
	};
