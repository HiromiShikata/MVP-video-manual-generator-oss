import { describe, expect, it } from "vitest";
import type { ManualGenerationFailure } from "../../usecase/manual/manualPorts";
import type { D1Like } from "./D1Like";
import { D1ManualGenerationFailureRepository } from "./D1ManualGenerationFailureRepository";

type RecordedStatement = { query: string; values: unknown[] };

const createRecordingDb = (allRows: unknown[] = []) => {
	const statements: RecordedStatement[] = [];
	const db: D1Like = {
		prepare: (query) => ({
			bind: (...values: unknown[]) => {
				const statement: RecordedStatement = { query, values };
				return {
					run: async () => {
						statements.push(statement);
						return {};
					},
					all: async <T>() => {
						statements.push(statement);
						return { results: allRows as T[] };
					},
					first: async <T>() => {
						statements.push(statement);
						return null as T | null;
					},
				};
			},
		}),
	};
	return { db, statements };
};

const failure: ManualGenerationFailure = {
	failureId: "failure-1",
	workId: "work-1",
	trigger: "sharingEnd",
	reason: "noOccurrences",
	occurredAt: "2026-12-26T03:00:00Z" as never,
};

describe("D1ManualGenerationFailureRepository", () => {
	it("saves a failure with every column bound in order", async () => {
		const { db, statements } = createRecordingDb();
		await new D1ManualGenerationFailureRepository(
			db,
		).saveManualGenerationFailure(failure);
		expect(statements).toHaveLength(1);
		expect(statements[0]?.query).toContain(
			"INSERT INTO manual_generation_failures",
		);
		expect(statements[0]?.values).toEqual([
			"failure-1",
			"work-1",
			"sharingEnd",
			"noOccurrences",
			"2026-12-26T03:00:00Z",
		]);
	});

	it("finds the latest failure for a work and trigger", async () => {
		const { db, statements } = createRecordingDb([
			{ occurred_at: "2026-12-26T04:00:00Z" },
		]);
		const occurredAt = await new D1ManualGenerationFailureRepository(
			db,
		).findLatestManualGenerationFailureOccurredAt({
			workId: "work-1",
			trigger: "feedback",
		});

		expect(occurredAt).toBe("2026-12-26T04:00:00Z");
		expect(statements).toHaveLength(1);
		expect(statements[0]?.query).toContain(
			"SELECT occurred_at FROM manual_generation_failures",
		);
		expect(statements[0]?.query).toContain("ORDER BY occurred_at DESC");
		expect(statements[0]?.values).toEqual(["work-1", "feedback"]);
	});
});
