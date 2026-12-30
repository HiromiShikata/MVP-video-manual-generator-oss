import type { TenantId, UserId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import { createWorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingRequestDeliverer } from "../../usecase/skill/skillPorts";
import type { D1Like } from "./D1Like";
import { D1WorkSharingRequestRepository } from "./D1WorkSharingRequestRepository";

export class D1WorkSharingRequestDeliverer
	implements WorkSharingRequestDeliverer
{
	private readonly repository: D1WorkSharingRequestRepository;

	constructor(
		database: D1Like,
		private readonly now: () => UtcIso8601,
		private readonly newId: () => string,
	) {
		this.repository = new D1WorkSharingRequestRepository(database);
	}

	async deliver(input: {
		tenantId: TenantId;
		requesterUserId: UserId;
		recipientUserId: UserId;
		workId: string;
		estimatedRequiredMinutes: number;
	}): Promise<{ workSharingRequestId: string }> {
		void input.tenantId;
		void input.requesterUserId;
		const deliveredAt = this.now();
		const created = createWorkSharingRequest({
			workSharingRequestId: this.newId(),
			recipientUserId: input.recipientUserId,
			workId: input.workId,
			deliveredAt,
			estimatedRequiredMinutes: input.estimatedRequiredMinutes,
			recipientRecordedOnPreviousDayUserIds: [input.recipientUserId],
		});
		if (created.status === "error") throw new Error(created.reason);
		await this.repository.saveWorkSharingRequest(created.request);
		return { workSharingRequestId: created.request.workSharingRequestId };
	}
}
