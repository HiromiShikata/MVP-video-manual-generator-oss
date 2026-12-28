import type { UserId } from "../shared/ids";
import type { UsageCount } from "./UsageCount";

export interface UsageCountRepository {
	findUsageCount(input: {
		userId: UserId;
		usageDayJst: string;
	}): Promise<UsageCount | null>;
	saveUsageCount(usageCount: UsageCount): Promise<void>;
	compareAndSaveUsageCount(input: {
		expectedCountedOperationCount: number | null;
		usageCount: UsageCount;
	}): Promise<boolean>;
}
