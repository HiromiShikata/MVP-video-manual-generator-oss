import { createSkillSharingRequest } from "../../domain/skill/SkillSharingRequest";
import type { User } from "../../domain/user/User";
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
		const skill = await deps.skillRepository.findSkillById({
			tenantId: input.viewer.tenantId,
			skillId: input.skillId as never,
		});
		if (skill === null) return { status: "notFound" as const };
		const recipient = await targetUser(
			deps,
			input.viewer,
			input.recipientUserId as never,
		);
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
		const created = createSkillSharingRequest({
			skillSharingRequestId: deps.newId() as never,
			skillId: skill.skillId,
			requester: input.viewer,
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
		const works = (
			await deps.skillRepository.listSkillWorks({
				tenantId: input.viewer.tenantId,
				skillId: skill.skillId,
			})
		).filter((work) => work.linkStatus === "linked");
		if (works.length === 0 || deps.workSharingRequestDeliverer === undefined)
			return { status: "badRequest" as const, reason: "noLinkedWork" };
		const delivered = await deps.workSharingRequestDeliverer.deliver({
			tenantId: input.viewer.tenantId,
			requesterUserId: input.viewer.userId,
			recipientUserId: recipient.userId,
			workId: works[works.length - 1].workId,
		});
		await deps.skillSharingRequestRepository?.saveSkillSharingRequest({
			tenantId: input.viewer.tenantId,
			request: created.request,
		});
		return {
			status: "ok" as const,
			skillSharingRequestId: created.request.skillSharingRequestId,
			workSharingRequestId: delivered.workSharingRequestId,
		};
	};
