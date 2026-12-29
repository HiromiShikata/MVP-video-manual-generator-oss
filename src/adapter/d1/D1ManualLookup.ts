import type { Manual } from "../../domain/manual/Manual";
import type { ManualId, TenantId, UserId } from "../../domain/shared/ids";
import type { ManualLookup } from "../../usecase/manual/manualPorts";
import type { D1Like } from "./D1Like";

type ManualRow = {
	manual_id: string;
	work_id: string;
	voice_reuse_allowed: number;
};

type RecorderRow = {
	recorder_user_id: string;
};

type TenantRow = {
	tenant_id: string;
};

export class D1ManualLookup implements ManualLookup {
	constructor(private readonly db: D1Like) {}

	async findManualById(input: { manualId: ManualId }): Promise<Manual | null> {
		const row = await this.db
			.prepare(
				"SELECT manual_id, work_id, voice_reuse_allowed FROM manuals WHERE manual_id = ?",
			)
			.bind(input.manualId)
			.first<ManualRow>();
		return row === null
			? null
			: {
					manualId: row.manual_id,
					workId: row.work_id,
					voiceReuseAllowed: row.voice_reuse_allowed === 1,
				};
	}

	async findManualTenantId(input: {
		manualId: ManualId;
	}): Promise<TenantId | null> {
		const row = await this.db
			.prepare(
				"SELECT work_analyses.tenant_id FROM manuals INNER JOIN works ON works.work_id = manuals.work_id INNER JOIN work_analyses ON work_analyses.work_analysis_id = works.work_analysis_id WHERE manuals.manual_id = ?",
			)
			.bind(input.manualId)
			.first<TenantRow>();
		return row === null ? null : (row.tenant_id as TenantId);
	}

	async listManualSourceRecorderUserIds(input: {
		manualId: ManualId;
	}): Promise<UserId[]> {
		const result = await this.db
			.prepare(
				"SELECT DISTINCT recordings.recorder_user_id FROM manuals INNER JOIN work_occurrences ON work_occurrences.work_id = manuals.work_id INNER JOIN recordings ON recordings.recording_id = work_occurrences.recording_id WHERE manuals.manual_id = ?",
			)
			.bind(input.manualId)
			.all<RecorderRow>();
		return result.results.map((row) => row.recorder_user_id as UserId);
	}

	async findWorkTenantId(input: { workId: string }): Promise<TenantId | null> {
		const row = await this.db
			.prepare(
				"SELECT work_analyses.tenant_id FROM works INNER JOIN work_analyses ON work_analyses.work_analysis_id = works.work_analysis_id WHERE works.work_id = ?",
			)
			.bind(input.workId)
			.first<TenantRow>();
		return row === null ? null : (row.tenant_id as TenantId);
	}
}
