import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import type { UserId } from "../../domain/shared/ids";
import type { D1Database, D1Statement } from "./D1Database";
import { D1UsageCountRepository } from "./D1UsageCountRepository";

type Recording = {
	queries: string[];
	boundValues: unknown[][];
	runCalls: number;
};

const recordingDatabase = (run: () => Promise<unknown>) => {
	const recording: Recording = { queries: [], boundValues: [], runCalls: 0 };
	const database: D1Database = {
		prepare: vi.fn((query: string) => {
			recording.queries.push(query);
			const statement: D1Statement = {
				bind: vi.fn((...values: unknown[]) => {
					recording.boundValues.push(values);
					return statement;
				}),
				first: vi.fn(async () => null),
				all: vi.fn(async () => ({ results: [] })),
				run: vi.fn(async () => {
					recording.runCalls += 1;
					return run();
				}),
			};
			return statement;
		}),
		batch: vi.fn(async (statements: D1Statement[]) => {
			const results: unknown[] = [];
			for (const statement of statements) results.push(await statement.run());
			return results;
		}),
	};
	return { database, recording };
};

it("saves a usage count with its user, day, count, and limit", async () => {
	const { database, recording } = recordingDatabase(async () => undefined);
	const repository = new D1UsageCountRepository(database);

	await repository.saveUsageCount({
		userId: "user-1" as never,
		usageDayJst: "2026-12-24",
		countedOperationCount: 2,
		dailyLimit: 10,
	});

	expect(recording.queries[0]).toMatch(/INSERT OR REPLACE INTO usage_counts/);
	expect(recording.boundValues).toEqual([["user-1", "2026-12-24", 2, 10]]);
	expect(recording.runCalls).toBe(1);
});

const usageCountTableDefinition = `CREATE TABLE usage_counts (
	user_id TEXT NOT NULL,
	usage_day_jst TEXT NOT NULL,
	counted_operation_count INTEGER NOT NULL,
	daily_limit INTEGER NOT NULL,
	PRIMARY KEY (user_id, usage_day_jst)
)`;

const sqliteD1Database = (database: DatabaseSync): D1Database => ({
	prepare(query: string): D1Statement {
		let values: SQLInputValue[] = [];
		const statement: D1Statement = {
			bind: (...bound: unknown[]) => {
				values = bound as SQLInputValue[];
				return statement;
			},
			first: async <T>() =>
				(database.prepare(query).get(...values) as T | undefined) ?? null,
			all: async <T>() => ({
				results: database.prepare(query).all(...values) as T[],
			}),
			run: async () => {
				const result = database.prepare(query).run(...values);
				return { success: true, meta: { changes: result.changes } };
			},
		};
		return statement;
	},
	batch: async (statements: D1Statement[]) => {
		const results = [];
		for (const statement of statements) results.push(await statement.run());
		return results;
	},
});

describe("D1UsageCountRepository.compareAndSaveUsageCount", () => {
	it.each([
		{
			label: "no stored row and expected null",
			storedCount: null,
			expectedCount: null,
			nextCount: 1,
			saved: true,
			storedCountAfter: 1,
		},
		{
			label: "a stored row and expected null",
			storedCount: 9,
			expectedCount: null,
			nextCount: 1,
			saved: false,
			storedCountAfter: 9,
		},
		{
			label: "a stored count equal to the expected count",
			storedCount: 9,
			expectedCount: 9,
			nextCount: 10,
			saved: true,
			storedCountAfter: 10,
		},
		{
			label: "a stored count below the expected count",
			storedCount: 8,
			expectedCount: 9,
			nextCount: 9,
			saved: false,
			storedCountAfter: 8,
		},
		{
			label: "a stored count above the expected count",
			storedCount: 10,
			expectedCount: 9,
			nextCount: 10,
			saved: false,
			storedCountAfter: 10,
		},
	])(
		"saves only when the stored count matches: $label",
		async ({
			storedCount,
			expectedCount,
			nextCount,
			saved,
			storedCountAfter,
		}) => {
			const database = new DatabaseSync(":memory:");
			database.exec(usageCountTableDefinition);
			const userId = "user-1" as UserId;
			if (storedCount !== null)
				database
					.prepare(
						"INSERT INTO usage_counts (user_id, usage_day_jst, counted_operation_count, daily_limit) VALUES (?, ?, ?, ?)",
					)
					.run(userId, "2026-12-24", storedCount, 10);
			const repository = new D1UsageCountRepository(sqliteD1Database(database));

			const result = await repository.compareAndSaveUsageCount({
				expectedCountedOperationCount: expectedCount,
				usageCount: {
					userId,
					usageDayJst: "2026-12-24",
					countedOperationCount: nextCount,
					dailyLimit: 10,
				},
			});

			expect(result).toBe(saved);
			expect(
				database
					.prepare(
						"SELECT user_id, usage_day_jst, counted_operation_count, daily_limit FROM usage_counts",
					)
					.all(),
			).toEqual([
				{
					user_id: "user-1",
					usage_day_jst: "2026-12-24",
					counted_operation_count: storedCountAfter,
					daily_limit: 10,
				},
			]);
		},
	);
});

describe("D1UsageCountRepository.compareAndSaveUsageCount without a change count", () => {
	const runResults = [
		{ label: "an empty run result", runResult: {} },
		{
			label: "a run result whose meta has no changes",
			runResult: { meta: {} },
		},
		{ label: "an undefined run result", runResult: undefined },
	];
	const expectedCounts = [
		{ label: "a null expected count", expectedCountedOperationCount: null },
		{ label: "a numeric expected count", expectedCountedOperationCount: 9 },
	];

	it.each(
		expectedCounts.flatMap((expected) =>
			runResults.map((run) => ({
				label: `${expected.label} and ${run.label}`,
				expectedCountedOperationCount: expected.expectedCountedOperationCount,
				runResult: run.runResult,
			})),
		),
	)(
		"rejects when the run result reports no numeric meta.changes: $label",
		async ({ expectedCountedOperationCount, runResult }) => {
			const { database } = recordingDatabase(async () => runResult);
			const repository = new D1UsageCountRepository(database);

			await expect(
				repository.compareAndSaveUsageCount({
					expectedCountedOperationCount,
					usageCount: {
						userId: "user-1" as UserId,
						usageDayJst: "2026-12-24",
						countedOperationCount: 10,
						dailyLimit: 10,
					},
				}),
			).rejects.toThrow("D1 run result does not report meta.changes");
		},
	);
});
