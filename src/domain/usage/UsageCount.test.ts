import { describe, expect, it } from "vitest";
import type { UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { CountedOperation, UsageCount } from "./UsageCount";
import { countOperation, DAILY_OPERATION_LIMIT } from "./UsageCount";

const userId = "user-1" as UserId;
const occurredAt = "2026-12-23T00:00:00Z" as UtcIso8601;
const countedOperations: CountedOperation[] = [
	"startSharingSession",
	"requestVideoEdit",
	"regenerateManual",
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
