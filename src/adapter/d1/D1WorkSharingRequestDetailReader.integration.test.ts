import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type PlatformProxy, getPlatformProxy } from "wrangler";
import type { D1Like } from "./D1Like";
import { D1WorkSharingRequestDetailReader } from "./D1WorkSharingRequestDetailReader";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-work-sharing-detail-"));
const migrationFiles = [
	"0001_schema.sql",
	"0002_work_sharing.sql",
	"0003_recordings.sql",
	"0004_work_analysis.sql",
];
type Proxy = PlatformProxy<{ DB: D1Like }>;
let proxy: Proxy;

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1Like }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	for (const migrationFile of migrationFiles) {
		const sql = readFileSync(
			join(process.cwd(), "migrations", migrationFile),
			"utf8",
		);
		for (const statement of sql
			.split(";")
			.map((value) => value.trim())
			.filter(Boolean))
			await proxy.env.DB.prepare(statement).bind().run();
	}
	await proxy.env.DB.prepare(
		"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
	)
		.bind("tenant-detail", "Detail tenant")
		.run();
	for (const [userId, displayName, email] of [
		["recipient-detail", "Recipient", "recipient-detail@example.test"],
		["other-detail", "Other", "other-detail@example.test"],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		)
			.bind(userId, "tenant-detail", displayName, email, "hash", "active")
			.run();
	await proxy.env.DB.prepare(
		"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
	)
		.bind("analysis-detail", "tenant-detail", "2026-12-24T00:00:00Z", 3)
		.run();
	for (const [workId, workName] of [
		["work-with-recipient-statistics", "Recipient statistics work"],
		["work-without-recipient-statistics", "Recipient no statistics work"],
		["work-without-statistics-rows", "No statistics rows work"],
		["work-with-recording-clips", "Recording clips work"],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
		)
			.bind(workId, "analysis-detail", workName, 1, 60)
			.run();
	await proxy.env.DB.prepare(
		"INSERT INTO work_user_statistics (work_id, worker_user_id, daily_occurrence_count, daily_time_spent_seconds, working_time_share_percent) VALUES (?, ?, ?, ?, ?)",
	)
		.bind("work-with-recipient-statistics", "recipient-detail", 3, 1800, 25)
		.run();
	await proxy.env.DB.prepare(
		"INSERT INTO work_user_statistics (work_id, worker_user_id, daily_occurrence_count, daily_time_spent_seconds, working_time_share_percent) VALUES (?, ?, ?, ?, ?)",
	)
		.bind("work-without-recipient-statistics", "other-detail", 9, 3600, 75)
		.run();
	for (const [recordingId, startedAt, recordingStatus] of [
		["recording-failed-with-segment", "2026-12-24T00:30:00Z", "failed"],
		["recording-without-video", "2026-12-24T01:00:00Z", "saved"],
		["recording-with-video", "2026-12-24T02:00:00Z", "saved"],
		["recording-with-gap", "2026-12-24T03:00:00Z", "saved"],
		["recording-without-sequence-one", "2026-12-24T04:00:00Z", "saved"],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO recordings (recording_id, recorder_user_id, started_at, stopped_at, recording_status) VALUES (?, ?, ?, ?, ?)",
		)
			.bind(
				recordingId,
				"recipient-detail",
				startedAt,
				"2026-12-24T03:00:00Z",
				recordingStatus,
			)
			.run();
	for (const [recordingId, segmentSequenceNumber, receivedAt] of [
		["recording-failed-with-segment", 1, "2026-12-24T00:45:00Z"],
		["recording-with-video", 1, "2026-12-24T02:30:00Z"],
		["recording-with-video", 2, "2026-12-24T02:31:00Z"],
		["recording-with-video", 3, "2026-12-24T02:32:00Z"],
		["recording-with-gap", 1, "2026-12-24T03:30:00Z"],
		["recording-with-gap", 3, "2026-12-24T03:32:00Z"],
		["recording-without-sequence-one", 2, "2026-12-24T04:31:00Z"],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO recording_segments (recording_id, segment_sequence_number, segment_byte_size, received_at) VALUES (?, ?, ?, ?)",
		)
			.bind(recordingId, segmentSequenceNumber, 100, receivedAt)
			.run();
	for (const [recordingId, startOffsetSeconds, endOffsetSeconds] of [
		["recording-failed-with-segment", 5, 15],
		["recording-without-video", 10, 20],
		["recording-with-video", 30, 40],
		["recording-with-gap", 50, 60],
		["recording-without-sequence-one", 70, 80],
	])
		await proxy.env.DB.prepare(
			"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
		)
			.bind(
				"work-with-recording-clips",
				recordingId,
				"recipient-detail",
				startOffsetSeconds,
				endOffsetSeconds,
			)
			.run();
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("D1WorkSharingRequestDetailReader against local D1", () => {
	it.each([
		[
			"recipient statistics",
			"work-with-recipient-statistics",
			{ dailyOperationCount: 3, dailyMinutes: 30, shareOfWorkPercent: 25 },
		],
		["recipient without statistics", "work-without-recipient-statistics", null],
		["work without statistics rows", "work-without-statistics-rows", null],
		[
			"recording clips with and without video",
			"work-with-recording-clips",
			null,
		],
	] as const)(
		"returns the work name and %s result",
		async (_label, workId, workStatistics) => {
			const result = await new D1WorkSharingRequestDetailReader(
				proxy.env.DB,
			).readWorkSharingRequestDetail({
				workId,
				recipientUserId: "recipient-detail",
			});
			expect(result).toEqual({
				workName: expect.any(String),
				workStatistics,
				recordingClips:
					workId === "work-with-recording-clips"
						? [
								{
									recordingId: "recording-failed-with-segment",
									startOffsetSeconds: 5,
									endOffsetSeconds: 15,
									hasRecordingVideo: false,
								},
								{
									recordingId: "recording-with-gap",
									startOffsetSeconds: 50,
									endOffsetSeconds: 60,
									hasRecordingVideo: false,
								},
								{
									recordingId: "recording-with-video",
									startOffsetSeconds: 30,
									endOffsetSeconds: 40,
									hasRecordingVideo: true,
								},
								{
									recordingId: "recording-without-sequence-one",
									startOffsetSeconds: 70,
									endOffsetSeconds: 80,
									hasRecordingVideo: false,
								},
								{
									recordingId: "recording-without-video",
									startOffsetSeconds: 10,
									endOffsetSeconds: 20,
									hasRecordingVideo: false,
								},
							]
						: [],
			});
		},
	);

	it.each([
		[false, "recording-with-gap"],
		[false, "recording-without-sequence-one"],
		[true, "recording-with-video"],
		[false, "recording-failed-with-segment"],
	] as const)(
		"returns hasRecordingVideo=%s for %s",
		async (expectedHasRecordingVideo, recordingId) => {
			const result = await new D1WorkSharingRequestDetailReader(
				proxy.env.DB,
			).readWorkSharingRequestDetail({
				workId: "work-with-recording-clips",
				recipientUserId: "recipient-detail",
			});

			expect(
				result.recordingClips.find(
					(recordingClip) => recordingClip.recordingId === recordingId,
				)?.hasRecordingVideo,
			).toBe(expectedHasRecordingVideo);
		},
	);
});
