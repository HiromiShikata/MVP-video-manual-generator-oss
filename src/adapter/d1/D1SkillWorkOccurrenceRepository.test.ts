import { describe, expect, it } from "vitest";
import type { TenantId } from "../../domain/shared/ids";
import type { D1SkillDatabase, D1SkillStatement } from "./D1SkillDatabase";
import { D1SkillWorkOccurrenceRepository } from "./D1SkillWorkOccurrenceRepository";

const tenantId = "tenant-1" as TenantId;

const createFakeDatabase = (rowsPerQuery: unknown[][]) => {
	const boundValueCounts: number[] = [];
	let queryIndex = 0;
	const database: D1SkillDatabase = {
		prepare: () => {
			const statement: D1SkillStatement = {
				bind: (...values: unknown[]) => {
					boundValueCounts.push(values.length);
					return statement;
				},
				run: async () => undefined,
				all: async <T>() => ({
					results: (rowsPerQuery[queryIndex++] ?? []) as T[],
				}),
				first: async () => null,
			};
			return statement;
		},
		batch: async () => [],
	};
	return { database, boundValueCounts };
};

describe("D1SkillWorkOccurrenceRepository.listSkillWorkOccurrences", () => {
	it.each([
		{
			name: "no work ids runs no query",
			workIdCount: 0,
			expectedQueryCount: 0,
		},
		{
			name: "fewer work ids than one chunk runs one query",
			workIdCount: 3,
			expectedQueryCount: 1,
		},
		{
			name: "more work ids than one chunk splits the bound parameters",
			workIdCount: 200,
			expectedQueryCount: 3,
		},
	])("$name", async ({ workIdCount, expectedQueryCount }) => {
		const workIds = Array.from(
			{ length: workIdCount },
			(_, index) => `work-${index}`,
		);
		const { database, boundValueCounts } = createFakeDatabase(
			Array.from({ length: expectedQueryCount }, () => []),
		);
		await new D1SkillWorkOccurrenceRepository(
			database,
		).listSkillWorkOccurrences({ tenantId, workIds });
		expect(boundValueCounts).toHaveLength(expectedQueryCount);
		for (const boundValueCount of boundValueCounts)
			expect(boundValueCount).toBeLessThanOrEqual(90);
		expect(boundValueCounts.reduce((sum, count) => sum + count, 0)).toBe(
			workIdCount + expectedQueryCount,
		);
	});

	it("concatenates the rows of every chunk in query order", async () => {
		const row = (workId: string) => ({
			work_id: workId,
			recording_id: "recording-1",
			worker_user_id: "user-1",
			start_offset_seconds: 0,
			end_offset_seconds: 5,
			work_analysis_id: "analysis-1",
			analyzed_at: "2026-01-01T00:00:00Z",
		});
		const { database } = createFakeDatabase([
			[row("work-a")],
			[row("work-b"), row("work-c")],
		]);
		const occurrences = await new D1SkillWorkOccurrenceRepository(
			database,
		).listSkillWorkOccurrences({
			tenantId,
			workIds: Array.from({ length: 91 }, (_, index) => `work-${index}`),
		});
		expect(occurrences.map((occurrence) => occurrence.workId)).toEqual([
			"work-a",
			"work-b",
			"work-c",
		]);
		expect(occurrences[0]).toEqual({
			workId: "work-a",
			recordingId: "recording-1",
			workerUserId: "user-1",
			startOffsetSeconds: 0,
			endOffsetSeconds: 5,
			workAnalysisId: "analysis-1",
			workAnalyzedAt: "2026-01-01T00:00:00Z",
		});
	});
});
