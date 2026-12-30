import { describe, expect, it } from "vitest";
import type { UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import {
	calculateMedianSeconds,
	calculateSkillLevelEvidence,
	calculateSkillReferenceDurationSeconds,
	type SkillWorkOccurrence,
	selectCountedSkillWorkOccurrences,
} from "./skillOccurrences";

const occurrence = (
	overrides: Partial<SkillWorkOccurrence>,
): SkillWorkOccurrence => ({
	workId: "analysis-1:work:1",
	recordingId: "recording-1",
	workerUserId: "staff",
	startOffsetSeconds: 0,
	endOffsetSeconds: 60,
	workAnalysisId: "analysis-1",
	workAnalyzedAt: "2026-12-01T00:00:00.000Z" as UtcIso8601,
	...overrides,
});

describe("counted occurrences", () => {
	const olderAnalysis = {
		workId: "analysis-1:work:1",
		workAnalysisId: "analysis-1",
		workAnalyzedAt: "2026-12-01T00:00:00.000Z" as UtcIso8601,
	};
	const newerAnalysis = {
		workId: "analysis-2:work:1",
		workAnalysisId: "analysis-2",
		workAnalyzedAt: "2026-12-02T00:00:00.000Z" as UtcIso8601,
	};

	it.each([
		{
			title:
				"counts a recording's segment once when two analyses both yield it",
			occurrences: [
				occurrence({
					...olderAnalysis,
					recordingId: "r1",
					startOffsetSeconds: 0,
				}),
				occurrence({
					...newerAnalysis,
					recordingId: "r1",
					startOffsetSeconds: 0,
				}),
			],
			linkedWorkIds: ["analysis-1:work:1", "analysis-2:work:1"],
			expectedWorkIds: ["analysis-2:work:1"],
		},
		{
			title:
				"keeps the older analysis when the newest analysis did not yield the recording",
			occurrences: [
				occurrence({ ...olderAnalysis, recordingId: "r1" }),
				occurrence({ ...newerAnalysis, recordingId: "r2" }),
			],
			linkedWorkIds: ["analysis-1:work:1", "analysis-2:work:1"],
			expectedWorkIds: ["analysis-1:work:1", "analysis-2:work:1"],
		},
		{
			title: "ignores occurrences of works that are not linked to the skill",
			occurrences: [
				occurrence({ ...olderAnalysis, recordingId: "r1" }),
				occurrence({ ...newerAnalysis, recordingId: "r1" }),
			],
			linkedWorkIds: ["analysis-1:work:1"],
			expectedWorkIds: ["analysis-1:work:1"],
		},
	])("$title", ({ occurrences, linkedWorkIds, expectedWorkIds }) => {
		expect(
			selectCountedSkillWorkOccurrences({ occurrences, linkedWorkIds }).map(
				(counted) => counted.workId,
			),
		).toEqual(expectedWorkIds);
	});
});

describe("median", () => {
	it.each([
		{ values: [], expected: null },
		{ values: [30], expected: 30 },
		{ values: [50, 10, 30], expected: 30 },
		{ values: [10, 20, 30, 40], expected: 25 },
	])("returns $expected for $values", ({ values, expected }) => {
		expect(calculateMedianSeconds(values)).toEqual(expected);
	});
});

describe("reference duration", () => {
	const sharers = ["sharer-a", "sharer-b"];
	const pooled = (durations: number[]) =>
		durations.map((duration, index) =>
			occurrence({
				recordingId: `r${index}`,
				workerUserId: index % 2 === 0 ? "sharer-a" : "sharer-b",
				startOffsetSeconds: 0,
				endOffsetSeconds: duration,
			}),
		);

	it.each([
		{
			title: "gives no reference with two pooled occurrences",
			durations: [60, 120],
			expected: null,
		},
		{
			title: "gives the median with exactly three pooled occurrences",
			durations: [60, 120, 180],
			expected: 120,
		},
		{
			title: "gives the median of an even pool",
			durations: [60, 120, 180, 240],
			expected: 150,
		},
	])("$title", ({ durations, expected }) => {
		expect(
			calculateSkillReferenceDurationSeconds({
				countedOccurrences: pooled(durations),
				sharerUserIds: sharers,
			}),
		).toEqual(expected);
	});

	it("ignores occurrences of people who did not finish sharing", () => {
		expect(
			calculateSkillReferenceDurationSeconds({
				countedOccurrences: [
					...pooled([60, 120]),
					occurrence({ workerUserId: "not-a-sharer", endOffsetSeconds: 999 }),
				],
				sharerUserIds: sharers,
			}),
		).toEqual(null);
	});
});

describe("skill level evidence", () => {
	it("counts only the person's occurrences and uses the person's median", () => {
		expect(
			calculateSkillLevelEvidence({
				countedOccurrences: [
					occurrence({ workerUserId: "staff", endOffsetSeconds: 100 }),
					occurrence({ workerUserId: "staff", endOffsetSeconds: 300 }),
					occurrence({ workerUserId: "other", endOffsetSeconds: 999 }),
				],
				userId: "staff",
				referenceDurationSeconds: 100,
				hasReadCurrentManual: true,
				hasSharedManual: false,
			}),
		).toEqual({
			occurrenceCount: 2,
			personMedianDurationSeconds: 200,
			referenceDurationSeconds: 100,
			hasReadCurrentManual: true,
			hasSharedManual: false,
		});
	});

	it("reports no median for a person with no occurrence", () => {
		expect(
			calculateSkillLevelEvidence({
				countedOccurrences: [],
				userId: "staff" as UserId,
				referenceDurationSeconds: null,
				hasReadCurrentManual: false,
				hasSharedManual: false,
			}),
		).toEqual({
			occurrenceCount: 0,
			personMedianDurationSeconds: null,
			referenceDurationSeconds: null,
			hasReadCurrentManual: false,
			hasSharedManual: false,
		});
	});
});
