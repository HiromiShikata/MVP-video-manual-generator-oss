import { describe, expect, it } from "vitest";
import type { RecordingAnalysisFailure } from "../../usecase/workAnalysis/workAnalysisPorts";
import type { D1Like } from "./D1Like";
import { D1RecordingAnalysisFailureRepository } from "./D1RecordingAnalysisFailureRepository";

type RecordedStatement = { query: string; values: unknown[] };

const createRecordingDb = () => {
	const statements: RecordedStatement[] = [];
	const db: D1Like = {
		prepare: (query) => ({
			bind: (...values: unknown[]) => ({
				run: async () => {
					statements.push({ query, values });
					return {};
				},
				all: async <T>() => ({ results: [] as T[] }),
				first: async <T>() => null as T | null,
			}),
		}),
	};
	return { db, statements };
};

describe("D1RecordingAnalysisFailureRepository", () => {
	it.each([
		{
			caseName: "a transcription failure",
			failure: {
				tenantId: "tenantA",
				workAnalysisId: "wa-1",
				recordingId: "r2",
				reason: "transcription failed for r2",
			},
			expectedValues: ["tenantA", "wa-1", "r2", "transcription failed for r2"],
		},
		{
			caseName: "a failure reading the segments of a recording",
			failure: {
				tenantId: "tenantB",
				workAnalysisId: "wa-9",
				recordingId: "r7",
				reason: "reading segments failed for r7",
			},
			expectedValues: [
				"tenantB",
				"wa-9",
				"r7",
				"reading segments failed for r7",
			],
		},
	])(
		"saves $caseName with every column bound in order",
		async ({
			failure,
			expectedValues,
		}: {
			failure: RecordingAnalysisFailure;
			expectedValues: unknown[];
		}) => {
			const { db, statements } = createRecordingDb();

			await new D1RecordingAnalysisFailureRepository(
				db,
			).saveRecordingAnalysisFailure(failure);

			expect(statements).toHaveLength(1);
			expect(statements[0]?.query).toContain(
				"INSERT INTO recording_analysis_failures",
			);
			expect(statements[0]?.values).toEqual(expectedValues);
		},
	);
});
