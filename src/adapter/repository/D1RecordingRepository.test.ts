import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Recording } from "@/domain/recording/Recording";
import type { RecordingSegment } from "@/domain/recording/RecordingSegment";
import type { RecordingId, UserId } from "@/domain/shared/ids";
import { describe, expect, it } from "vitest";
import { createD1RecordingRepository } from "./D1RecordingRepository";

const fakeDatabase = () => {
	const recordings = new Map<string, Recording>();
	const segments = new Map<string, RecordingSegment>();
	return {
		recordings,
		segments,
		prepare: (sql: string) => ({
			bind: (...values: unknown[]) => ({
				run: async () => {
					if (sql.includes("recordings"))
						recordings.set(String(values[0]), {
							recordingId: values[0] as RecordingId,
							recorderUserId: values[1] as UserId,
							startedAt: String(values[2]),
							stoppedAt: values[3] as string | null,
							recordingStatus: values[4] as Recording["recordingStatus"],
							interrupted: values[5] === 1,
						});
					else
						segments.set(`${values[0]}:${values[1]}`, {
							segmentSequenceNumber: Number(values[1]),
							segmentByteSize: Number(values[2]),
							receivedAt: String(values[3]),
						});
				},
				all: async () => ({
					results: sql.includes("recording_segments")
						? [...segments.values()]
						: [...recordings.values()],
				}),
				first: async () =>
					sql.includes("recordings")
						? ([...recordings.values()][0] ?? null)
						: ([...segments.values()][0] ?? null),
			}),
		}),
	};
};

describe("D1RecordingRepository", () => {
	it("maps work occurrence rows with their work name for a recording", async () => {
		const database = {
			prepare: (query: string) => ({
				bind: (...values: unknown[]) => ({
					all: async () => ({
						results:
							query.includes("work_occurrences") && values[0] === "recording"
								? [
										{
											work_id: "work-1",
											recording_id: "recording",
											worker_user_id: "user",
											work_name: "Review invoices",
											start_offset_seconds: 30,
											end_offset_seconds: 150,
										},
									]
								: [],
					}),
				}),
			}),
		};
		const repository = createD1RecordingRepository(database);

		expect(
			await repository.listWorkOccurrencesByRecordingId(
				"recording" as RecordingId,
			),
		).toEqual([
			{
				workId: "work-1",
				recordingId: "recording",
				workerUserId: "user",
				workName: "Review invoices",
				startOffsetSeconds: 30,
				endOffsetSeconds: 150,
			},
		]);
	});
	it("saves and reads recording and segment values", async () => {
		const database = fakeDatabase();
		const repository = createD1RecordingRepository(database);
		const recording: Recording = {
			recordingId: "recording" as RecordingId,
			recorderUserId: "user" as UserId,
			startedAt: "2026-12-23T00:00:00Z",
			recordingStatus: "recording",
			stoppedAt: null,
			interrupted: false,
		};
		const segment: RecordingSegment = {
			segmentSequenceNumber: 1,
			segmentByteSize: 4,
			receivedAt: "2026-12-23T00:01:00.000Z",
		};
		await repository.save(recording);
		await repository.saveSegment(recording.recordingId, segment);
		expect(await repository.findRecordingById(recording.recordingId)).toEqual(
			recording,
		);
		expect(await repository.listSegments(recording.recordingId)).toEqual([
			segment,
		]);
	});

	it("makes the database reject a second active recording for the same user", async () => {
		const sqlite = new DatabaseSync(":memory:");
		sqlite.exec(
			readFileSync(
				resolve(process.cwd(), "migrations/0003_recordings.sql"),
				"utf8",
			),
		);
		const repository = createD1RecordingRepository(sqliteDatabase(sqlite));
		const activeRecording = (recordingId: string): Recording => ({
			recordingId: recordingId as RecordingId,
			recorderUserId: "user" as UserId,
			startedAt: "2026-12-23T00:00:00Z",
			recordingStatus: "recording",
			stoppedAt: null,
		});
		await repository.save(activeRecording("first"));
		await expect(repository.save(activeRecording("second"))).rejects.toThrow();
		expect(await repository.findRecordingById("first" as RecordingId)).toEqual(
			activeRecording("first"),
		);
	});
	it("reads back the duration of each segment from the database", async () => {
		const sqlite = new DatabaseSync(":memory:");
		for (const migration of [
			"migrations/0003_recordings.sql",
			"migrations/0005_recording_durations.sql",
		])
			sqlite.exec(readFileSync(resolve(process.cwd(), migration), "utf8"));
		const repository = createD1RecordingRepository(sqliteDatabase(sqlite));
		const recordingId = "recording" as RecordingId;
		await repository.save({
			recordingId,
			recorderUserId: "user" as UserId,
			startedAt: "2026-12-23T00:00:00Z",
			recordingStatus: "recording",
			stoppedAt: null,
		});
		await repository.saveSegment(recordingId, {
			segmentSequenceNumber: 1,
			segmentByteSize: 4,
			receivedAt: "2026-12-23T00:01:00.000Z",
			durationSeconds: 12.5,
		});
		await repository.saveSegment(recordingId, {
			segmentSequenceNumber: 2,
			segmentByteSize: 4,
			receivedAt: "2026-12-23T00:02:00.000Z",
		});
		expect(await repository.listSegments(recordingId)).toEqual([
			{
				segmentSequenceNumber: 1,
				segmentByteSize: 4,
				receivedAt: "2026-12-23T00:01:00.000Z",
				durationSeconds: 12.5,
			},
			{
				segmentSequenceNumber: 2,
				segmentByteSize: 4,
				receivedAt: "2026-12-23T00:02:00.000Z",
			},
		]);
	});

	it("lists the recordings of every recorder", async () => {
		const repository = createD1RecordingRepository(fakeDatabase());
		const recordingOf = (
			recordingId: string,
			recorderUserId: string,
		): Recording => ({
			recordingId: recordingId as RecordingId,
			recorderUserId: recorderUserId as UserId,
			startedAt: "2026-12-23T00:00:00Z",
			recordingStatus: "saved",
			stoppedAt: "2026-12-23T01:00:00Z",
		});
		await repository.save(recordingOf("first", "user-1"));
		await repository.save(recordingOf("second", "user-2"));
		expect(await repository.listAllRecordings()).toHaveLength(2);
	});

	it("maps display name and work occurrence count columns from recording rows", async () => {
		const database = {
			prepare: () => ({
				bind: () => ({
					all: async () => ({
						results: [
							{
								recording_id: "recording",
								recorder_user_id: "user",
								started_at: "2026-12-23T00:00:00Z",
								stopped_at: "2026-12-23T01:00:00Z",
								recording_status: "saved",
								recorder_display_name: "Alice",
								work_occurrence_count: 3,
							},
						],
					}),
				}),
			}),
		};
		const repository = createD1RecordingRepository(database);
		await expect(repository.listAllRecordings()).resolves.toContainEqual(
			expect.objectContaining({
				recorderDisplayName: "Alice",
				workOccurrenceCount: 3,
			}),
		);
	});
});

const sqliteDatabase = (sqlite: DatabaseSync) => ({
	prepare: (query: string) => ({
		bind: (...values: Array<string | number | null>) => ({
			run: async () => {
				sqlite.prepare(query).run(...values);
			},
			first: async () => sqlite.prepare(query).get(...values) ?? null,
			all: async () => ({ results: sqlite.prepare(query).all(...values) }),
		}),
	}),
});
