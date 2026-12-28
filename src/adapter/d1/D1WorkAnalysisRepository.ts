import type {
	WorkAnalysisRepository,
	WorkAnalysisSnapshot,
} from "../../usecase/workAnalysis/workAnalysisPorts";

export interface D1PreparedStatementLike {
	bind(...values: unknown[]): D1PreparedStatementLike;
}

export interface D1DatabaseLike {
	prepare(sql: string): D1PreparedStatementLike;
	batch(statements: D1PreparedStatementLike[]): Promise<unknown[]>;
}

export class D1WorkAnalysisRepository implements WorkAnalysisRepository {
	constructor(private readonly database: D1DatabaseLike) {}

	async saveWorkAnalysisSnapshot(
		snapshot: WorkAnalysisSnapshot,
	): Promise<void> {
		const statements: D1PreparedStatementLike[] = [
			this.database
				.prepare(
					"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
				)
				.bind(
					snapshot.workAnalysis.workAnalysisId,
					snapshot.workAnalysis.tenantId,
					snapshot.workAnalysis.analyzedAt,
					snapshot.workAnalysis.analyzedRecordingDayCount,
				),
		];
		for (const work of snapshot.works) {
			statements.push(
				this.database
					.prepare(
						"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
					)
					.bind(
						work.workId,
						work.workAnalysisId,
						work.workName,
						work.dailyOccurrenceCount,
						work.dailyTimeSpentSeconds,
					),
			);
		}
		for (const occurrence of snapshot.occurrences) {
			statements.push(
				this.database
					.prepare(
						"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
					)
					.bind(
						occurrence.workId,
						occurrence.recordingId,
						occurrence.workerUserId,
						occurrence.startOffsetSeconds,
						occurrence.endOffsetSeconds,
					),
			);
		}
		for (const statistic of snapshot.workUserStatistics) {
			statements.push(
				this.database
					.prepare(
						"INSERT INTO work_user_statistics (work_id, worker_user_id, daily_occurrence_count, daily_time_spent_seconds, working_time_share_percent) VALUES (?, ?, ?, ?, ?)",
					)
					.bind(
						statistic.workId,
						statistic.workerUserId,
						statistic.dailyOccurrenceCount,
						statistic.dailyTimeSpentSeconds,
						statistic.workingTimeSharePercent,
					),
			);
		}
		for (const request of snapshot.sharingRequests) {
			statements.push(
				this.database
					.prepare(
						"INSERT INTO work_sharing_requests (work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status) VALUES (?, ?, ?, ?, ?, ?)",
					)
					.bind(
						request.workSharingRequestId,
						request.recipientUserId,
						request.workId,
						request.deliveredAt,
						request.estimatedRequiredMinutes,
						request.requestStatus,
					),
			);
		}
		await this.database.batch(statements);
	}
}
