import type { UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";

export const DAILY_OPERATION_LIMIT = 10;
export type CountedOperation =
	| "startSharingSession"
	| "requestVideoEdit"
	| "regenerateManual"
	| "transcribeWorkNote"
	| "createManualDraft"
	| "createInquiryReplyDraft";

export interface UsageCount {
	userId: UserId;
	usageDayJst: string;
	countedOperationCount: number;
	dailyLimit: number;
}

export interface CountOperationInput {
	usageCount: UsageCount | null;
	userId: UserId;
	operation: CountedOperation;
	occurredAt: UtcIso8601;
}

export type CountOperationResult =
	| { status: "counted"; usageCount: UsageCount }
	| { status: "limitReached"; usageCount: UsageCount };

const usageDayJst = (occurredAt: UtcIso8601): string => {
	const occurredAtMilliseconds = Date.parse(occurredAt);
	const japanDayMilliseconds = occurredAtMilliseconds + 9 * 60 * 60 * 1000;
	const japanDate = new Date(japanDayMilliseconds);
	const year = japanDate.getUTCFullYear();
	const month = String(japanDate.getUTCMonth() + 1).padStart(2, "0");
	const day = String(japanDate.getUTCDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
};

const JAPAN_OFFSET_MILLISECONDS = 9 * 60 * 60 * 1000;

export const nextUsageAvailableAt = (occurredAt: UtcIso8601): UtcIso8601 => {
	const japanDate = new Date(
		Date.parse(occurredAt) + JAPAN_OFFSET_MILLISECONDS,
	);
	const nextJapanMidnightAsUtc = Date.UTC(
		japanDate.getUTCFullYear(),
		japanDate.getUTCMonth(),
		japanDate.getUTCDate() + 1,
	);
	return new Date(
		nextJapanMidnightAsUtc - JAPAN_OFFSET_MILLISECONDS,
	).toISOString() as UtcIso8601;
};

export const countOperation = (
	input: CountOperationInput,
): CountOperationResult => {
	const currentUsageDayJst = usageDayJst(input.occurredAt);
	const usageCount =
		input.usageCount === null ||
		input.usageCount.userId !== input.userId ||
		input.usageCount.usageDayJst !== currentUsageDayJst
			? {
					userId: input.userId,
					usageDayJst: currentUsageDayJst,
					countedOperationCount: 0,
					dailyLimit: DAILY_OPERATION_LIMIT,
				}
			: input.usageCount;
	if (usageCount.countedOperationCount >= usageCount.dailyLimit)
		return { status: "limitReached", usageCount };
	return {
		status: "counted",
		usageCount: {
			...usageCount,
			countedOperationCount: usageCount.countedOperationCount + 1,
		},
	};
};
