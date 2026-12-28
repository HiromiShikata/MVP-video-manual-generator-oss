import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { UserId } from "../shared/ids";
import {
	type CountOperationResult,
	type CountedOperation,
	countOperation,
} from "./UsageCount";
import type { UsageCountRepository } from "./UsageCountRepository";

const MAX_COMPARE_AND_SAVE_ATTEMPTS = 5;

export const consumeDailyOperation = async (input: {
	usageCountRepository: UsageCountRepository;
	userId: UserId;
	operation: CountedOperation;
	occurredAt: UtcIso8601;
}): Promise<CountOperationResult> => {
	const date = new Date(Date.parse(input.occurredAt) + 9 * 60 * 60 * 1000);
	const usageDayJst = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
	for (
		let attempt = 1;
		attempt <= MAX_COMPARE_AND_SAVE_ATTEMPTS;
		attempt += 1
	) {
		const storedUsageCount = await input.usageCountRepository.findUsageCount({
			userId: input.userId,
			usageDayJst,
		});
		const result = countOperation({
			usageCount: storedUsageCount,
			userId: input.userId,
			operation: input.operation,
			occurredAt: input.occurredAt,
		});
		if (result.status === "limitReached") return result;
		const saved = await input.usageCountRepository.compareAndSaveUsageCount({
			expectedCountedOperationCount:
				storedUsageCount?.countedOperationCount ?? null,
			usageCount: result.usageCount,
		});
		if (saved) return result;
	}
	throw new Error(
		`usage count for user ${input.userId} on ${usageDayJst} kept changing; gave up after ${MAX_COMPARE_AND_SAVE_ATTEMPTS} attempts`,
	);
};
