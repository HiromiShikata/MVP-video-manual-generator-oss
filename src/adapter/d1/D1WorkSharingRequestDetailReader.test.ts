import { describe, expect, it } from "vitest";
import type { D1Like } from "./D1Like";
import {
	D1WorkSharingRequestDetailReader,
	mapWorkSharingRequestRecordingClip,
	mapWorkSharingRequestStatistics,
} from "./D1WorkSharingRequestDetailReader";

type RecordedStatement = { query: string; values: unknown[] };

class FakeD1 implements D1Like {
	readonly statements: RecordedStatement[] = [];

	constructor(
		private readonly statisticRows: Record<string, unknown>[],
		private readonly recordingClipRows: Record<string, unknown>[],
	) {}

	prepare(query: string) {
		return {
			bind: (...values: unknown[]) => {
				const statement = { query, values };
				this.statements.push(statement);
				return {
					run: async () => ({}),
					all: async <T>() => ({
						results: (query.includes("work_occurrences")
							? this.recordingClipRows
							: []) as T[],
					}),
					first: async <T>() =>
						((query.includes("work_user_statistics")
							? this.statisticRows[0]
							: undefined) as T | undefined) ?? null,
				};
			},
		};
	}
}

describe("work sharing request detail mapping", () => {
	it.each([
		{
			label: "a missing statistics row",
			row: null,
			expected: null,
		},
		{
			label: "a statistics row with seconds converted to minutes",
			row: {
				daily_occurrence_count: 3,
				daily_time_spent_seconds: 1800,
				working_time_share_percent: 12.5,
			},
			expected: {
				dailyOperationCount: 3,
				dailyMinutes: 30,
				shareOfWorkPercent: 12.5,
			},
		},
	])("maps $label to work statistics", ({ row, expected }) => {
		expect(mapWorkSharingRequestStatistics(row)).toEqual(expected);
	});

	it("maps a recording clip row to the domain recording clip", () => {
		const recordingClipRow: Parameters<
			typeof mapWorkSharingRequestRecordingClip
		>[0] = {
			recording_id: "recording-1",
			start_offset_seconds: 15,
			end_offset_seconds: 45,
			has_recording_video: 1,
		};
		expect(mapWorkSharingRequestRecordingClip(recordingClipRow)).toEqual({
			recordingId: "recording-1",
			startOffsetSeconds: 15,
			endOffsetSeconds: 45,
			hasRecordingVideo: true,
		});
	});
});

describe("D1WorkSharingRequestDetailReader", () => {
	it.each([
		{
			label: "work does not exist",
			statisticRows: [],
			recordingClipRows: [],
			expected: { workStatistics: null, recordingClips: [] },
		},
		{
			label: "work exists without a work user statistics row",
			statisticRows: [
				{
					work_name: "Prepare report",
					daily_occurrence_count: null,
					daily_time_spent_seconds: null,
					working_time_share_percent: null,
				},
			],
			recordingClipRows: [],
			expected: {
				workName: "Prepare report",
				workStatistics: null,
				recordingClips: [],
			},
		},
		{
			label: "a statistics row and two recording clips",
			statisticRows: [
				{
					daily_occurrence_count: 3,
					daily_time_spent_seconds: 1800,
					working_time_share_percent: 12.5,
				},
			],
			recordingClipRows: [
				{
					recording_id: "recording-2",
					start_offset_seconds: 20,
					end_offset_seconds: 40,
					has_recording_video: 0,
				},
				{
					recording_id: "recording-1",
					start_offset_seconds: 5,
					end_offset_seconds: 15,
					has_recording_video: 1,
				},
			],
			expected: {
				workStatistics: {
					dailyOperationCount: 3,
					dailyMinutes: 30,
					shareOfWorkPercent: 12.5,
				},
				recordingClips: [
					{
						recordingId: "recording-2",
						startOffsetSeconds: 20,
						endOffsetSeconds: 40,
						hasRecordingVideo: false,
					},
					{
						recordingId: "recording-1",
						startOffsetSeconds: 5,
						endOffsetSeconds: 15,
						hasRecordingVideo: true,
					},
				],
			},
		},
		{
			label: "a statistics row and no recording clips",
			statisticRows: [
				{
					daily_occurrence_count: 1,
					daily_time_spent_seconds: 60,
					working_time_share_percent: 4,
				},
			],
			recordingClipRows: [],
			expected: {
				workStatistics: {
					dailyOperationCount: 1,
					dailyMinutes: 1,
					shareOfWorkPercent: 4,
				},
				recordingClips: [],
			},
		},
	])(
		"reads $label for the requested work and recipient",
		async ({ statisticRows, recordingClipRows, expected }) => {
			const database = new FakeD1(statisticRows, recordingClipRows);

			await expect(
				new D1WorkSharingRequestDetailReader(
					database,
				).readWorkSharingRequestDetail({
					workId: "work-1",
					recipientUserId: "user-1",
				}),
			).resolves.toEqual(expected);

			expect(database.statements).toHaveLength(2);
			expect(database.statements[0].query).toContain("work_user_statistics");
			expect(database.statements[1].query).toContain("work_occurrences");
			expect(database.statements[1].query).toContain("EXISTS");
			expect(database.statements.map(({ values }) => values)).toEqual([
				["work-1", "user-1"],
				["work-1", "user-1"],
			]);
		},
	);
});
