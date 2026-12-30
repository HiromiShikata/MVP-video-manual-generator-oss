import type { WorkAnalysisWorkReader } from "../../usecase/skill/skillPorts";
import type { D1Database } from "./D1Database";

type WorkRow = {
	work_id: string;
	work_name: string;
};

export class D1WorkAnalysisWorkReader implements WorkAnalysisWorkReader {
	constructor(private readonly database: D1Database) {}

	async listWorksByWorkAnalysisId(input: {
		workAnalysisId: string;
	}): Promise<Array<{ workId: string; workName: string }>> {
		const rows = await this.database
			.prepare(
				"SELECT work_id, work_name FROM works WHERE work_analysis_id = ?",
			)
			.bind(input.workAnalysisId)
			.all<WorkRow>();
		return rows.results.map((row) => ({
			workId: row.work_id,
			workName: row.work_name,
		}));
	}
}
