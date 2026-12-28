import type { Recording } from "../../domain/recording/Recording";
import type { RecordingSegment } from "../../domain/recording/RecordingSegment";
import type { RecordingId, UserId } from "../../domain/shared/ids";
import {
	RecordingAlreadyActiveError,
	type RecordingRepository,
	type RecordingSegmentRepository,
	type RecordingWorkOccurrenceRepository,
} from "../../domain/usecase/ports";

type RecordingRow = {
	recording_id?: string;
	recorder_user_id?: string;
	started_at?: string;
	stopped_at?: string | null;
	recording_status?: Recording["recordingStatus"];
	recordingId?: string;
	recorderUserId?: string;
	startedAt?: string;
	stoppedAt?: string | null;
	recordingStatus?: Recording["recordingStatus"];
	duration_seconds?: number | null;
	durationSeconds?: number;
	interrupted?: number;
	recorder_display_name?: string;
	work_occurrence_count?: number;
};
type RecordingSegmentRow = {
	segment_sequence_number?: number;
	segment_byte_size?: number;
	received_at?: string;
	segmentSequenceNumber?: number;
	segmentByteSize?: number;
	receivedAt?: string;
	duration_seconds?: number;
	durationSeconds?: number;
};
type RecordingWorkOccurrenceRow = {
	work_id: string;
	recording_id: string;
	worker_user_id: string;
	work_name: string;
	start_offset_seconds: number;
	end_offset_seconds: number;
};
type D1DatabaseLike = {
	prepare(query: string): {
		bind(...values: unknown[]): {
			run(): Promise<unknown>;
			first<Result>(): Promise<Result | null>;
			all<Result>(): Promise<{ results: Result[] }>;
		};
	};
};

export type D1RecordingRepository = RecordingRepository &
	RecordingSegmentRepository &
	RecordingWorkOccurrenceRepository;

const isActiveRecordingConflict = (error: unknown): boolean =>
	error instanceof Error &&
	error.message.includes(
		"UNIQUE constraint failed: recordings.recorder_user_id",
	);

const isMissingInterruptedColumn = (error: unknown): boolean =>
	error instanceof Error &&
	(error.message.includes("no such column: interrupted") ||
		error.message.includes("no column named interrupted"));

const recordingFromRow = (row: RecordingRow): Recording => {
	const recording: Recording = {
		recordingId: (row.recording_id ?? row.recordingId) as RecordingId,
		recorderUserId: (row.recorder_user_id ?? row.recorderUserId) as UserId,
		startedAt: row.started_at ?? row.startedAt ?? "",
		stoppedAt: row.stopped_at ?? row.stoppedAt ?? null,
		recordingStatus: row.recording_status ?? row.recordingStatus ?? "failed",
	};
	if (row.interrupted !== undefined)
		recording.interrupted = row.interrupted === 1;
	if (row.recorder_display_name !== undefined)
		recording.recorderDisplayName = row.recorder_display_name;
	if (row.work_occurrence_count !== undefined)
		recording.workOccurrenceCount = row.work_occurrence_count;
	if (row.duration_seconds !== undefined && row.duration_seconds !== null)
		recording.durationSeconds = row.duration_seconds;
	return recording;
};

export const createD1RecordingRepository = (
	database: unknown,
): D1RecordingRepository => {
	const typedDatabase = database as D1DatabaseLike;
	const listRecordingsWithMetadata = async (
		query: string,
		...recorderUserIds: string[]
	): Promise<Recording[]> => {
		const [recordingsResult, durationsResult] = await Promise.all([
			typedDatabase
				.prepare(query)
				.bind(...recorderUserIds)
				.all<RecordingRow>(),
			typedDatabase
				.prepare(
					"SELECT recording_id, SUM(duration_seconds) AS duration_seconds FROM recording_segments WHERE duration_seconds IS NOT NULL GROUP BY recording_id",
				)
				.bind()
				.all<RecordingRow>(),
		]);
		const durations = new Map(
			durationsResult.results.map((row) => [
				row.recording_id ?? row.recordingId,
				row.duration_seconds ?? row.durationSeconds,
			]),
		);
		return recordingsResult.results.map((row) =>
			recordingFromRow({
				...row,
				duration_seconds: durations.get(row.recording_id ?? row.recordingId),
			}),
		);
	};
	const findRecordingById = async (
		recordingId: RecordingId,
	): Promise<Recording | null> => {
		let row: RecordingRow | null;
		try {
			row = await typedDatabase
				.prepare(
					"SELECT recording_id, recorder_user_id, started_at, stopped_at, recording_status, interrupted FROM recordings WHERE recording_id = ?",
				)
				.bind(recordingId)
				.first<RecordingRow>();
		} catch (error) {
			if (!isMissingInterruptedColumn(error)) throw error;
			row = await typedDatabase
				.prepare(
					"SELECT recording_id, recorder_user_id, started_at, stopped_at, recording_status FROM recordings WHERE recording_id = ?",
				)
				.bind(recordingId)
				.first<RecordingRow>();
		}
		return row === null ? null : recordingFromRow(row);
	};
	const insertRecording = async (recording: Recording): Promise<void> => {
		try {
			try {
				await typedDatabase
					.prepare(
						"INSERT INTO recordings (recording_id, recorder_user_id, started_at, stopped_at, recording_status, interrupted) VALUES (?, ?, ?, ?, ?, ?)",
					)
					.bind(
						recording.recordingId,
						recording.recorderUserId,
						recording.startedAt,
						recording.stoppedAt,
						recording.recordingStatus,
						recording.interrupted === true ? 1 : 0,
					)
					.run();
			} catch (error) {
				if (!isMissingInterruptedColumn(error)) throw error;
				await typedDatabase
					.prepare(
						"INSERT INTO recordings (recording_id, recorder_user_id, started_at, stopped_at, recording_status) VALUES (?, ?, ?, ?, ?)",
					)
					.bind(
						recording.recordingId,
						recording.recorderUserId,
						recording.startedAt,
						recording.stoppedAt,
						recording.recordingStatus,
					)
					.run();
			}
		} catch (error) {
			if (isActiveRecordingConflict(error))
				throw new RecordingAlreadyActiveError();
			throw error;
		}
	};
	return {
		save: async (recording) => {
			const existing = await findRecordingById(recording.recordingId);
			if (existing === null) {
				await insertRecording(recording);
				return;
			}
			try {
				await typedDatabase
					.prepare(
						"UPDATE recordings SET recorder_user_id = ?, started_at = ?, stopped_at = ?, recording_status = ?, interrupted = ? WHERE recording_id = ?",
					)
					.bind(
						recording.recorderUserId,
						recording.startedAt,
						recording.stoppedAt,
						recording.recordingStatus,
						recording.interrupted === true ? 1 : 0,
						recording.recordingId,
					)
					.run();
			} catch (error) {
				if (!isMissingInterruptedColumn(error)) throw error;
				await typedDatabase
					.prepare(
						"UPDATE recordings SET recorder_user_id = ?, started_at = ?, stopped_at = ?, recording_status = ? WHERE recording_id = ?",
					)
					.bind(
						recording.recorderUserId,
						recording.startedAt,
						recording.stoppedAt,
						recording.recordingStatus,
						recording.recordingId,
					)
					.run();
			}
		},
		findRecordingById,
		listRecordingsByRecorderUserIds: async (
			recorderUserIds,
			options = { includeMetadata: true },
		) => {
			if (recorderUserIds.length === 0) return [];
			const placeholders = recorderUserIds.map(() => "?").join(", ");
			const query =
				options.includeMetadata === false
					? `SELECT recording_id, recorder_user_id, started_at, stopped_at, recording_status, interrupted FROM recordings WHERE recorder_user_id IN (${placeholders})`
					: `SELECT recordings.recording_id, recordings.recorder_user_id, recordings.started_at, recordings.stopped_at, recordings.recording_status, recordings.interrupted, recorder.display_name AS recorder_display_name, (SELECT COUNT(*) FROM work_occurrences WHERE recording_id = recordings.recording_id) AS work_occurrence_count FROM recordings JOIN users AS recorder ON recorder.user_id = recordings.recorder_user_id WHERE recordings.recorder_user_id IN (${placeholders})`;
			if (options.includeMetadata !== false)
				return listRecordingsWithMetadata(query, ...recorderUserIds);
			const result = await typedDatabase
				.prepare(query)
				.bind(...recorderUserIds)
				.all<RecordingRow>();
			return result.results.map(recordingFromRow);
		},
		listAllRecordings: async () => {
			return listRecordingsWithMetadata(
				"SELECT recordings.recording_id, recordings.recorder_user_id, recordings.started_at, recordings.stopped_at, recordings.recording_status, recordings.interrupted, recorder.display_name AS recorder_display_name, (SELECT COUNT(*) FROM work_occurrences WHERE recording_id = recordings.recording_id) AS work_occurrence_count FROM recordings JOIN users AS recorder ON recorder.user_id = recordings.recorder_user_id",
			);
		},
		listSegments: async (recordingId) => {
			const result = await typedDatabase
				.prepare(
					"SELECT segment_sequence_number, segment_byte_size, received_at, duration_seconds FROM recording_segments WHERE recording_id = ? ORDER BY segment_sequence_number ASC",
				)
				.bind(recordingId)
				.all<RecordingSegmentRow>();
			return result.results.map((row) => ({
				segmentSequenceNumber:
					row.segment_sequence_number ?? row.segmentSequenceNumber ?? 0,
				segmentByteSize: row.segment_byte_size ?? row.segmentByteSize ?? 0,
				receivedAt: row.received_at ?? row.receivedAt ?? "",
				...((row.duration_seconds ?? row.durationSeconds) === undefined
					? {}
					: { durationSeconds: row.duration_seconds ?? row.durationSeconds }),
			}));
		},
		listByRecordingId: async (recordingId) => {
			const result = await typedDatabase
				.prepare(
					"SELECT occurrences.work_id, occurrences.recording_id, occurrences.worker_user_id, works.work_name, occurrences.start_offset_seconds, occurrences.end_offset_seconds FROM work_occurrences AS occurrences JOIN works ON works.work_id = occurrences.work_id WHERE occurrences.recording_id = ? ORDER BY occurrences.start_offset_seconds ASC",
				)
				.bind(recordingId)
				.all<RecordingWorkOccurrenceRow>();
			return result.results.map((row) => ({
				workId: row.work_id,
				recordingId: row.recording_id,
				workerUserId: row.worker_user_id,
				workName: row.work_name,
				startOffsetSeconds: row.start_offset_seconds,
				endOffsetSeconds: row.end_offset_seconds,
			}));
		},
		listWorkOccurrencesByRecordingId: async (recordingId) => {
			const result = await typedDatabase
				.prepare(
					"SELECT occurrences.work_id, occurrences.recording_id, occurrences.worker_user_id, works.work_name, occurrences.start_offset_seconds, occurrences.end_offset_seconds FROM work_occurrences AS occurrences JOIN works ON works.work_id = occurrences.work_id WHERE occurrences.recording_id = ? ORDER BY occurrences.start_offset_seconds ASC",
				)
				.bind(recordingId)
				.all<RecordingWorkOccurrenceRow>();
			return result.results.map((row) => ({
				workId: row.work_id,
				recordingId: row.recording_id,
				workerUserId: row.worker_user_id,
				workName: row.work_name,
				startOffsetSeconds: row.start_offset_seconds,
				endOffsetSeconds: row.end_offset_seconds,
			}));
		},
		saveSegment: async (recordingId, segment) => {
			await typedDatabase
				.prepare(
					"INSERT OR REPLACE INTO recording_segments (recording_id, segment_sequence_number, segment_byte_size, received_at, duration_seconds) VALUES (?, ?, ?, ?, ?)",
				)
				.bind(
					recordingId,
					segment.segmentSequenceNumber,
					segment.segmentByteSize,
					segment.receivedAt,
					segment.durationSeconds ?? null,
				)
				.run();
		},
	};
};
