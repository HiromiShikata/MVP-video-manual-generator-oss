import { describe, expect, it } from "vitest";
import type { WorkOccurrence } from "../work/WorkOccurrence";
import { computeWorkUserStatistics } from "./computeWorkUserStatistics";

const occurrence = (
	workId: string,
	workerUserId: string,
	startOffsetSeconds: number,
	endOffsetSeconds: number,
): WorkOccurrence => ({
	workId,
	recordingId: `recording-${workerUserId}`,
	workerUserId,
	startOffsetSeconds,
	endOffsetSeconds,
});

describe("computeWorkUserStatistics", () => {
	it.each([
		{
			name: "computes daily values per work and per worker from that worker's own working time",
			input: {
				analyzedRecordingDayCount: 3,
				workingSecondsByWorker: [
					{ workerUserId: "worker-a", workingSeconds: 600 },
					{ workerUserId: "worker-b", workingSeconds: 3600 },
				],
				works: [
					{
						workId: "work-1",
						workName: "Packing",
						occurrences: [
							occurrence("work-1", "worker-a", 0, 60),
							occurrence("work-1", "worker-a", 100, 220),
						],
					},
					{
						workId: "work-2",
						workName: "Shipping",
						occurrences: [occurrence("work-2", "worker-b", 0, 1800)],
					},
				],
			},
			expected: {
				status: "ok",
				statistics: [
					{
						workId: "work-1",
						workName: "Packing",
						workerUserId: "worker-a",
						dailyOccurrenceCount: 2 / 3,
						dailyTimeSpentSeconds: 60,
						workingTimeSharePercent: 30,
					},
					{
						workId: "work-1",
						workName: "Packing",
						workerUserId: "worker-b",
						dailyOccurrenceCount: 0,
						dailyTimeSpentSeconds: 0,
						workingTimeSharePercent: 0,
					},
					{
						workId: "work-2",
						workName: "Shipping",
						workerUserId: "worker-a",
						dailyOccurrenceCount: 0,
						dailyTimeSpentSeconds: 0,
						workingTimeSharePercent: 0,
					},
					{
						workId: "work-2",
						workName: "Shipping",
						workerUserId: "worker-b",
						dailyOccurrenceCount: 1 / 3,
						dailyTimeSpentSeconds: 600,
						workingTimeSharePercent: 50,
					},
				],
			},
		},
		{
			name: "returns an empty result for no works",
			input: {
				analyzedRecordingDayCount: 1,
				workingSecondsByWorker: [
					{ workerUserId: "worker-a", workingSeconds: 1 },
				],
				works: [],
			},
			expected: { status: "ok", statistics: [] },
		},
		{
			name: "rejects an invalid analyzed day count",
			input: {
				analyzedRecordingDayCount: 0,
				workingSecondsByWorker: [
					{ workerUserId: "worker-a", workingSeconds: 1 },
				],
				works: [],
			},
			expected: { status: "error", reason: "noAnalyzedDay" },
		},
		{
			name: "rejects a fractional analyzed day count",
			input: {
				analyzedRecordingDayCount: 1.5,
				workingSecondsByWorker: [
					{ workerUserId: "worker-a", workingSeconds: 1 },
				],
				works: [],
			},
			expected: { status: "error", reason: "noAnalyzedDay" },
		},
		{
			name: "rejects a worker with zero working seconds",
			input: {
				analyzedRecordingDayCount: 1,
				workingSecondsByWorker: [
					{ workerUserId: "worker-a", workingSeconds: 0 },
				],
				works: [],
			},
			expected: { status: "error", reason: "noRecordedWorkingTime" },
		},
		{
			name: "rejects a worker with negative working seconds",
			input: {
				analyzedRecordingDayCount: 1,
				workingSecondsByWorker: [
					{ workerUserId: "worker-a", workingSeconds: -1 },
				],
				works: [],
			},
			expected: { status: "error", reason: "noRecordedWorkingTime" },
		},
		{
			name: "rejects an occurrence whose worker has no recorded working time",
			input: {
				analyzedRecordingDayCount: 1,
				workingSecondsByWorker: [
					{ workerUserId: "worker-a", workingSeconds: 60 },
				],
				works: [
					{
						workId: "work-1",
						workName: "Packing",
						occurrences: [occurrence("work-1", "worker-b", 0, 30)],
					},
				],
			},
			expected: { status: "error", reason: "noRecordedWorkingTime" },
		},
	])("$name", ({ input, expected }) => {
		expect(computeWorkUserStatistics(input)).toEqual(expected);
	});
});
