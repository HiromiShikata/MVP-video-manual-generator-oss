import type { ManualId, TenantId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { ManualReading } from "./ManualReading";

export interface ManualReadingStatus {
	manualId: ManualId;
	currentVersionNumber: number;
	readAt: UtcIso8601 | null;
}

export interface ManualReadingRepository {
	listManualReadingStatuses(input: {
		tenantId: TenantId;
		readerUserId: UserId;
	}): Promise<ManualReadingStatus[]>;
	saveManualReading(input: {
		tenantId: TenantId;
		reading: ManualReading;
	}): Promise<void>;
	listManualReadings(input: {
		tenantId: TenantId;
		manualId: ManualId;
	}): Promise<ManualReading[]>;
	listManualReadingsByTenant?(input: {
		tenantId: TenantId;
	}): Promise<ManualReading[]>;
}
