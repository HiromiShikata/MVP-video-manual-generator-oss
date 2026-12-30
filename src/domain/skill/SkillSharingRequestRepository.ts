import type {
	SkillId,
	SkillSharingRequestId,
	TenantId,
	UserId,
} from "../shared/ids";
import type { WorkSharingRequest } from "../sharing/WorkSharingRequest";
import type { SkillSharingRequest } from "./SkillSharingRequest";

export interface SkillSharingRequestFilter {
	skillId?: SkillId;
	recipientUserId?: UserId;
	requestStatus?: SkillSharingRequest["requestStatus"];
}

export type SkillSharingRequestStoreResult =
	{ status: "created" } | { status: "duplicateUnansweredRequest" };

export interface SkillSharingRequestRepository {
	storeSkillSharingRequestWithWorkSharingRequest(input: {
		tenantId: TenantId;
		request: SkillSharingRequest;
		workSharingRequest: WorkSharingRequest;
	}): Promise<SkillSharingRequestStoreResult>;
	findSkillSharingRequestById(input: {
		tenantId: TenantId;
		skillSharingRequestId: SkillSharingRequestId;
	}): Promise<SkillSharingRequest | null>;
	listSkillSharingRequests(input: {
		tenantId: TenantId;
		filter: SkillSharingRequestFilter;
	}): Promise<SkillSharingRequest[]>;
	listSkillSharingRequestsByTenant?(input: {
		tenantId: TenantId;
	}): Promise<SkillSharingRequest[]>;
}
