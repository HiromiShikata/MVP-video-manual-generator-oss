import type { Work } from "../../domain/work/Work";
import type { WorkOccurrence } from "../../domain/work/WorkOccurrence";
import type { WorkAnalysis } from "../../domain/workAnalysis/WorkAnalysis";
import type { WorkUserStatistics } from "../../domain/workAnalysis/computeWorkUserStatistics";

export interface WorkListSnapshot {
	workAnalysis: WorkAnalysis;
	works: Work[];
	occurrences: WorkOccurrence[];
	workUserStatistics: WorkUserStatistics[];
}

export interface WorkListRepository {
	readLatestWorkAnalysis(tenantId: string): Promise<WorkListSnapshot | null>;
	listManualStatusesByWorkName(
		tenantId: string,
	): Promise<
		Array<{ workName: string; manualStatus: "creating" | "available" }>
	>;
}
