import type { Manual } from "../../domain/manual/Manual";
import type { TenantId } from "../../domain/shared/ids";
import type { WorkUserStatistics } from "../../domain/workAnalysis/computeWorkUserStatistics";

export interface SkillManualLister {
	listManualsByTenantId(input: { tenantId: TenantId }): Promise<Manual[]>;
}

export interface SkillWorkLookup {
	findWorkTenantId(input: { workId: string }): Promise<TenantId | null>;
	listWorksByTenantId(input: { tenantId: TenantId }): Promise<
		Array<{
			workId: string;
			workName: string;
			analyzedAt: string;
			dailyTimeSpentSeconds?: number;
		}>
	>;
	listWorkUserStatisticsByTenantId?(input: {
		tenantId: TenantId;
	}): Promise<WorkUserStatistics[]>;
}

export interface WorkAnalysisWorkReader {
	listWorksByWorkAnalysisId(input: {
		workAnalysisId: string;
	}): Promise<Array<{ workId: string; workName: string }>>;
	listWorksByTenantId?(input: {
		tenantId: TenantId;
	}): Promise<Array<{ workId: string; workName: string; analyzedAt: string }>>;
}
