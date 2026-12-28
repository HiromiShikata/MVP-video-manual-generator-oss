import type {
	WorkSharingRequestDetailReader,
	WorkSharingRequestRecordingClip,
	WorkSharingRequestWorkStatistics,
} from "../../domain/sharing/WorkSharingRequestDetailReader";
import type { D1Like } from "./D1Like";

type StatisticRow = {
	work_name?: string;
	daily_occurrence_count: number | null;
	daily_time_spent_seconds: number | null;
	working_time_share_percent: number | null;
};
type RecordingClipRow = {
	recording_id: string;
	start_offset_seconds: number;
	end_offset_seconds: number;
	has_recording_video: number;
};

export const mapWorkSharingRequestStatistics = (
	row: StatisticRow | null,
): WorkSharingRequestWorkStatistics | null =>
	row === null ||
	row.daily_occurrence_count === null ||
	row.daily_time_spent_seconds === null ||
	row.working_time_share_percent === null
		? null
		: {
				dailyOperationCount: row.daily_occurrence_count,
				dailyMinutes: row.daily_time_spent_seconds / 60,
				shareOfWorkPercent: row.working_time_share_percent,
			};

export const mapWorkSharingRequestRecordingClip = (
	row: RecordingClipRow,
): WorkSharingRequestRecordingClip => ({
	recordingId: row.recording_id,
	startOffsetSeconds: row.start_offset_seconds,
	endOffsetSeconds: row.end_offset_seconds,
	hasRecordingVideo: row.has_recording_video === 1,
});

export class D1WorkSharingRequestDetailReader
	implements WorkSharingRequestDetailReader
{
	constructor(private readonly database: D1Like) {}

	async readWorkSharingRequestDetail(input: {
		workId: string;
		recipientUserId: string;
	}) {
		const statisticRow = await this.database
			.prepare(
				"SELECT works.work_name, statistics.daily_occurrence_count, statistics.daily_time_spent_seconds, statistics.working_time_share_percent FROM works LEFT JOIN work_user_statistics AS statistics ON statistics.work_id = works.work_id AND statistics.worker_user_id = ?2 WHERE works.work_id = ?1",
			)
			.bind(input.workId, input.recipientUserId)
			.first<StatisticRow>();
		const recordingClipRows = await this.database
			.prepare(
				`SELECT recording_id, start_offset_seconds, end_offset_seconds,
					EXISTS (
						SELECT 1
						FROM recording_segments
						INNER JOIN recordings
							ON recordings.recording_id = recording_segments.recording_id
						WHERE recording_segments.recording_id = work_occurrences.recording_id
							AND recordings.recording_status != 'failed'
							AND EXISTS (
								SELECT 1
								FROM recording_segments AS first_segment
								WHERE first_segment.recording_id = recording_segments.recording_id
									AND first_segment.segment_sequence_number = 1
							)
							AND (
								SELECT COUNT(*)
								FROM recording_segments AS segments
								WHERE segments.recording_id = recording_segments.recording_id
							) = (
								SELECT MAX(segments.segment_sequence_number)
								FROM recording_segments AS segments
								WHERE segments.recording_id = recording_segments.recording_id
							)
					) AS has_recording_video
				FROM work_occurrences
				WHERE work_id = ? AND worker_user_id = ?
				ORDER BY recording_id, start_offset_seconds`,
			)
			.bind(input.workId, input.recipientUserId)
			.all<RecordingClipRow>();
		return {
			...(statisticRow?.work_name === undefined
				? {}
				: { workName: statisticRow.work_name }),
			workStatistics: mapWorkSharingRequestStatistics(statisticRow),
			recordingClips: recordingClipRows.results.map(
				mapWorkSharingRequestRecordingClip,
			),
		};
	}
}
