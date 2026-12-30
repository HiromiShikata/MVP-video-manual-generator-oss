import type { TenantId } from "../../domain/shared/ids";
import type {
	SkillWorkLookup,
	WorkAnalysisWorkReader,
} from "../../usecase/skill/skillPorts";
import type { D1Database } from "./D1Database";

type WorkRow = {
	work_id: string;
	work_name: string;
};

export class D1WorkAnalysisWorkReader
	implements WorkAnalysisWorkReader, SkillWorkLookup
{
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

	async listWorksByTenantId(input: { tenantId: TenantId }) {
		const rows = await this.database
			.prepare(
				"SELECT works.work_id, works.work_name, work_analyses.analyzed_at FROM works INNER JOIN work_analyses ON work_analyses.work_analysis_id = works.work_analysis_id WHERE work_analyses.tenant_id = ?",
			)
			.bind(input.tenantId)
			.all<WorkRow & { analyzed_at: string }>();
		return rows.results.map((row) => ({
			workId: row.work_id,
			workName: row.work_name,
			analyzedAt: row.analyzed_at,
		}));
	}

	async findWorkTenantId(input: { workId: string }): Promise<TenantId | null> {
		const row = await this.database
			.prepare(
				"SELECT work_analyses.tenant_id FROM works INNER JOIN work_analyses ON work_analyses.work_analysis_id = works.work_analysis_id WHERE works.work_id = ?",
			)
			.bind(input.workId)
			.first<{ tenant_id: string }>();
		return row === null ? null : (row.tenant_id as TenantId);
	}
}
