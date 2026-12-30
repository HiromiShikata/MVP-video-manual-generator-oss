import type { Manual } from "../../domain/manual/Manual";
import type { TenantId, UserId } from "../../domain/shared/ids";

export interface SkillManualLister {
	listManualsByTenantId(input: { tenantId: TenantId }): Promise<Manual[]>;
}

export interface WorkSharingRequestDeliverer {
	deliver(input: {
		tenantId: TenantId;
		requesterUserId: UserId;
		recipientUserId: UserId;
		workId: string;
	}): Promise<{ workSharingRequestId: string }>;
}

export interface SkillWorkLookup {
	findWorkTenantId(input: { workId: string }): Promise<TenantId | null>;
	listWorksByTenantId(input: {
		tenantId: TenantId;
	}): Promise<Array<{ workId: string; workName: string; analyzedAt: string }>>;
}

export interface WorkAnalysisWorkReader {
	listWorksByWorkAnalysisId(input: {
		workAnalysisId: string;
	}): Promise<Array<{ workId: string; workName: string }>>;
	listWorksByTenantId?(input: {
		tenantId: TenantId;
	}): Promise<Array<{ workId: string; workName: string; analyzedAt: string }>>;
}
