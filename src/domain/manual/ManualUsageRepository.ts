import type { ManualId, TenantId } from "../shared/ids";
import type { ManualUsage } from "./ManualUsage";

export interface ManualUsageRepository {
	listManualUsagesByManual(input: {
		tenantId: TenantId;
		manualId: ManualId;
	}): Promise<ManualUsage[]>;
	saveManualUsage(input: { manualUsage: ManualUsage }): Promise<void>;
}
