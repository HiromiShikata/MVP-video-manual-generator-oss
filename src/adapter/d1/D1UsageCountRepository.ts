import type { UserId } from "../../domain/shared/ids";
import type { UsageCount } from "../../domain/usage/UsageCount";
import type { UsageCountRepository } from "../../domain/usage/UsageCountRepository";
import type { D1Database } from "./D1Database";

const changedRowCount = (runResult: unknown): number => {
	if (
		typeof runResult === "object" &&
		runResult !== null &&
		"meta" in runResult &&
		typeof runResult.meta === "object" &&
		runResult.meta !== null &&
		"changes" in runResult.meta &&
		typeof runResult.meta.changes === "number"
	)
		return runResult.meta.changes;
	throw new Error("D1 run result does not report meta.changes");
};

const map = (row: Record<string, unknown>): UsageCount => ({
	userId: row.user_id as UserId,
	usageDayJst: row.usage_day_jst as string,
	countedOperationCount: row.counted_operation_count as number,
	dailyLimit: row.daily_limit as number,
});
export class D1UsageCountRepository implements UsageCountRepository {
	constructor(private readonly database: D1Database) {}
	async findUsageCount(input: { userId: UserId; usageDayJst: string }) {
		const row = await this.database
			.prepare(
				"SELECT * FROM usage_counts WHERE user_id = ? AND usage_day_jst = ?",
			)
			.bind(input.userId, input.usageDayJst)
			.first<Record<string, unknown>>();
		return row === null ? null : map(row);
	}
	async saveUsageCount(usageCount: UsageCount) {
		await this.database
			.prepare(
				"INSERT OR REPLACE INTO usage_counts (user_id, usage_day_jst, counted_operation_count, daily_limit) VALUES (?, ?, ?, ?)",
			)
			.bind(
				usageCount.userId,
				usageCount.usageDayJst,
				usageCount.countedOperationCount,
				usageCount.dailyLimit,
			)
			.run();
	}

	async compareAndSaveUsageCount(input: {
		expectedCountedOperationCount: number | null;
		usageCount: UsageCount;
	}): Promise<boolean> {
		const { usageCount, expectedCountedOperationCount } = input;
		const runResult =
			expectedCountedOperationCount === null
				? await this.database
						.prepare(
							"INSERT INTO usage_counts (user_id, usage_day_jst, counted_operation_count, daily_limit) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, usage_day_jst) DO NOTHING",
						)
						.bind(
							usageCount.userId,
							usageCount.usageDayJst,
							usageCount.countedOperationCount,
							usageCount.dailyLimit,
						)
						.run()
				: await this.database
						.prepare(
							"UPDATE usage_counts SET counted_operation_count = ?, daily_limit = ? WHERE user_id = ? AND usage_day_jst = ? AND counted_operation_count = ?",
						)
						.bind(
							usageCount.countedOperationCount,
							usageCount.dailyLimit,
							usageCount.userId,
							usageCount.usageDayJst,
							expectedCountedOperationCount,
						)
						.run();
		return changedRowCount(runResult) === 1;
	}
}
