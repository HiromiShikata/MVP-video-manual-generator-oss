import type { TenantId } from "../../domain/shared/ids";
import type {
	ManualSummary,
	ManualSummaryRepository,
} from "../../usecase/manual/manualPorts";
import type { D1Like } from "./D1Like";

type ManualSummaryRow = {
	manual_id: string;
	work_id: string;
	work_name: string;
};

export class D1ManualSummaryRepository implements ManualSummaryRepository {
	constructor(private readonly db: D1Like) {}

	async listManualSummariesByTenantId(input: {
		tenantId: TenantId;
	}): Promise<ManualSummary[]> {
		const result = await this.db
			.prepare(
				"SELECT manuals.manual_id, manuals.work_id, works.work_name FROM manuals INNER JOIN works ON works.work_id = manuals.work_id INNER JOIN work_analyses ON work_analyses.work_analysis_id = works.work_analysis_id WHERE work_analyses.tenant_id = ? ORDER BY works.work_name ASC",
			)
			.bind(input.tenantId)
			.all<ManualSummaryRow>();
		return result.results.map((row) => ({
			manualId: row.manual_id,
			workId: row.work_id,
			workName: row.work_name,
		}));
	}
}
