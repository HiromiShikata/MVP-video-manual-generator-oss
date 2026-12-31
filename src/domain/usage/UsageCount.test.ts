import { describe, expect, it } from "vitest";
import type { UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { CountedOperation, UsageCount } from "./UsageCount";
import {
	countOperation,
	DAILY_OPERATION_LIMIT,
	nextUsageAvailableAt,
} from "./UsageCount";

const userId = "user-1" as UserId;
const occurredAt = "2026-12-23T00:00:00Z" as UtcIso8601;
const countedOperations: CountedOperation[] = [
	"startSharingSession",
	"requestVideoEdit",
	"regenerateManual",
	"transcribeWorkNote",
	"createManualDraft",
	"createInquiryReplyDraft",
];
const usageDayJst = (utcIso8601: UtcIso8601) => {
	const japanTime = new Date(utcIso8601);
	japanTime.setUTCHours(japanTime.getUTCHours() + 9);
	return japanTime.toISOString().slice(0, 10);
};

describe("usage count", () => {
	it("starts a new usage count for a user and Japan day", () => {
		const result = countOperation({
			usageCount: null,
			userId,
			operation: "startSharingSession",
			occurredAt,
		});
		expect(result.status).toBe("counted");
		if (result.status === "counted") {
			expect(result.usageCount).toEqual({
				userId,
				usageDayJst: usageDayJst(occurredAt),
				countedOperationCount: 1,
				dailyLimit: 10,
			});
		}
	});

	it.each([
		{
			occurredAt: "2026-12-23T14:59:59Z" as UtcIso8601,
			expected: "2026-12-23",
		},
		{
			occurredAt: "2026-12-23T15:00:00Z" as UtcIso8601,
			expected: "2026-12-24",
		},
	])(
		"derives the Japan day by adding nine hours to UTC",
		({ occurredAt, expected }) => {
			expect(usageDayJst(occurredAt)).toBe(expected);
		},
	);

	it("starts the count again on the new Japan day", () => {
		const previous: UsageCount = {
			userId,
			usageDayJst: "2026-12-23",
			countedOperationCount: 10,
			dailyLimit: 10,
		} as UsageCount;
		const result = countOperation({
			usageCount: previous,
			userId,
			operation: "requestVideoEdit",
			occurredAt: "2026-12-23T15:00:00Z" as UtcIso8601,
		});
		expect(result.status).toBe("counted");
		if (result.status === "counted")
			expect(result.usageCount.countedOperationCount).toBe(1);
	});

	it("counts the first ten operations and rejects the eleventh", () => {
		let usageCount: UsageCount | null = null;
		for (let operationIndex = 0; operationIndex < 10; operationIndex += 1) {
			const result = countOperation({
				usageCount,
				userId,
				operation: countedOperations[operationIndex % countedOperations.length],
				occurredAt,
			});
			expect(result.status).toBe("counted");
			if (result.status === "counted") {
				expect(result.usageCount.countedOperationCount).toBe(
					operationIndex + 1,
				);
				usageCount = result.usageCount;
			}
		}
		const result = countOperation({
			usageCount,
			userId,
			operation: "startSharingSession",
			occurredAt,
		});
		expect(result).toEqual({ status: "limitReached", usageCount });
	});

	it("accepts every counted operation and keeps the daily limit at ten", () => {
		expect(DAILY_OPERATION_LIMIT).toBe(10);
		for (const operation of countedOperations) {
			expect(
				countOperation({ usageCount: null, userId, operation, occurredAt })
					.status,
			).toBe("counted");
		}
	});
});

describe("next usage available time", () => {
	it.each([
		{
			name: "mid-day in Japan",
			occurredAt: "2026-12-23T00:00:00.000Z",
			expected: "2026-12-23T15:00:00.000Z",
		},
		{
			name: "one millisecond before the Japan midnight",
			occurredAt: "2026-12-31T14:59:59.999Z",
			expected: "2027-01-01T15:00:00.000Z",
		},
		{
			name: "exactly at the Japan midnight of New Year's Day",
			occurredAt: "2026-12-31T15:00:00.000Z",
			expected: "2027-01-02T15:00:00.000Z",
		},
		{
			name: "last day of the year in Japan",
			occurredAt: "2027-12-31T10:00:00.000Z",
			expected: "2028-01-01T15:00:00.000Z",
		},
		{
			name: "last day of a month in Japan",
			occurredAt: "2026-01-31T16:00:00.000Z",
			expected: "2026-02-01T15:00:00.000Z",
		},
		{
			name: "February in a leap year",
			occurredAt: "2028-02-28T20:00:00.000Z",
			expected: "2028-02-29T15:00:00.000Z",
		},
	])(
		"returns the next Japan midnight in UTC: $name",
		({ occurredAt, expected }) => {
			expect(nextUsageAvailableAt(occurredAt as UtcIso8601)).toBe(
				expected as UtcIso8601,
			);
		},
	);

	it("returns a value that is the same day boundary as the usage count day", () => {
		const occurredAt = "2026-12-31T15:00:00.000Z" as UtcIso8601;
		const next = nextUsageAvailableAt(occurredAt);
		expect(usageDayJst(next)).toBe("2027-01-02");
		expect(usageDayJst(new Date(Date.parse(next) - 1).toISOString() as UtcIso8601)).toBe("2027-01-01");
	});
});
