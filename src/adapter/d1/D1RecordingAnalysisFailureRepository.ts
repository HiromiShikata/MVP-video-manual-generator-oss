import type {
	RecordingAnalysisFailure,
	RecordingAnalysisFailureRepository,
} from "../../usecase/workAnalysis/workAnalysisPorts";
import type { D1Like } from "./D1Like";

export class D1RecordingAnalysisFailureRepository
	implements RecordingAnalysisFailureRepository
{
	constructor(private readonly db: D1Like) {}

	async saveRecordingAnalysisFailure(
		failure: RecordingAnalysisFailure,
	): Promise<void> {
		await this.db
			.prepare(
				"INSERT INTO recording_analysis_failures (tenant_id, work_analysis_id, recording_id, reason) VALUES (?, ?, ?, ?)",
			)
			.bind(
				failure.tenantId,
				failure.workAnalysisId,
				failure.recordingId,
				failure.reason,
			)
			.run();
	}
}
