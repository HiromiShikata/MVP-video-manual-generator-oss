import type { Work } from "../../domain/work/Work";
import type { WorkOccurrence } from "../../domain/work/WorkOccurrence";
import type { WorkUserStatistics } from "../../domain/workAnalysis/computeWorkUserStatistics";
import type { WorkAnalysis } from "../../domain/workAnalysis/WorkAnalysis";
import type {
	WorkListRepository,
	WorkListSnapshot,
} from "../../usecase/workList/workListPorts";
import type { D1Like } from "./D1Like";

type WorkAnalysisRow = {
	work_analysis_id: string;
	tenant_id: string;
	analyzed_at: string;
	analyzed_recording_day_count: number;
};
type WorkRow = {
	work_id: string;
	work_analysis_id: string;
	work_name: string;
	daily_occurrence_count: number;
	daily_time_spent_seconds: number;
};
type OccurrenceRow = {
	work_id: string;
	recording_id: string;
	worker_user_id: string;
	start_offset_seconds: number;
	end_offset_seconds: number;
};
type StatisticRow = {
	work_id: string;
	work_name: string;
	worker_user_id: string;
	daily_occurrence_count: number;
	daily_time_spent_seconds: number;
	working_time_share_percent: number;
};
type ManualStatusRow = {
	work_name: string;
	manual_id: string;
	manual_version_number: number | null;
};

export class D1WorkListRepository implements WorkListRepository {
	constructor(private readonly database: D1Like) {}

	async readLatestWorkAnalysis(
		tenantId: string,
	): Promise<WorkListSnapshot | null> {
		const analysisRow = await this.database
			.prepare(
				"SELECT work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count FROM work_analyses WHERE tenant_id = ? ORDER BY analyzed_at DESC LIMIT 1",
			)
			.bind(tenantId)
			.first<WorkAnalysisRow>();
		if (analysisRow === null) return null;
		const workAnalysis: WorkAnalysis = {
			workAnalysisId: analysisRow.work_analysis_id,
			tenantId: analysisRow.tenant_id,
			analyzedAt: analysisRow.analyzed_at,
			analyzedRecordingDayCount: analysisRow.analyzed_recording_day_count,
		};
		const works = (
			await this.database
				.prepare(
					"SELECT work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds FROM works WHERE work_analysis_id = ?",
				)
				.bind(workAnalysis.workAnalysisId)
				.all<WorkRow>()
		).results.map(
			(row): Work => ({
				workId: row.work_id,
				workAnalysisId: row.work_analysis_id,
				workName: row.work_name,
				dailyOccurrenceCount: row.daily_occurrence_count,
				dailyTimeSpentSeconds: row.daily_time_spent_seconds,
			}),
		);
		const occurrences = (
			await this.database
				.prepare(
					"SELECT work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds FROM work_occurrences WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id = ?)",
				)
				.bind(workAnalysis.workAnalysisId)
				.all<OccurrenceRow>()
		).results.map(
			(row): WorkOccurrence => ({
				workId: row.work_id,
				recordingId: row.recording_id,
				workerUserId: row.worker_user_id,
				startOffsetSeconds: row.start_offset_seconds,
				endOffsetSeconds: row.end_offset_seconds,
			}),
		);
		const workUserStatistics = (
			await this.database
				.prepare(
					"SELECT statistics.work_id, works.work_name, statistics.worker_user_id, statistics.daily_occurrence_count, statistics.daily_time_spent_seconds, statistics.working_time_share_percent FROM work_user_statistics AS statistics JOIN works ON works.work_id = statistics.work_id WHERE works.work_analysis_id = ?",
				)
				.bind(workAnalysis.workAnalysisId)
				.all<StatisticRow>()
		).results.map(
			(row): WorkUserStatistics => ({
				workId: row.work_id,
				workName: row.work_name,
				workerUserId: row.worker_user_id,
				dailyOccurrenceCount: row.daily_occurrence_count,
				dailyTimeSpentSeconds: row.daily_time_spent_seconds,
				workingTimeSharePercent: row.working_time_share_percent,
			}),
		);
		return { workAnalysis, works, occurrences, workUserStatistics };
	}

	async listManualStatusesByWorkName(
		tenantId: string,
	): Promise<
		Array<{ workName: string; manualStatus: "creating" | "available" }>
	> {
		const rows = (
			await this.database
				.prepare(
					"SELECT works.work_name, manuals.manual_id, manual_versions.manual_version_number FROM works JOIN work_analyses ON work_analyses.work_analysis_id = works.work_analysis_id JOIN manuals ON manuals.work_id = works.work_id LEFT JOIN manual_versions ON manual_versions.manual_id = manuals.manual_id WHERE work_analyses.tenant_id = ?",
				)
				.bind(tenantId)
				.all<ManualStatusRow>()
		).results;
		const statusByWorkName = new Map<string, "creating" | "available">();
		for (const row of rows) {
			const currentStatus = statusByWorkName.get(row.work_name);
			if (row.manual_version_number !== null)
				statusByWorkName.set(row.work_name, "available");
			else if (currentStatus === undefined)
				statusByWorkName.set(row.work_name, "creating");
		}
		return [...statusByWorkName].map(([workName, manualStatus]) => ({
			workName,
			manualStatus,
		}));
	}
}
