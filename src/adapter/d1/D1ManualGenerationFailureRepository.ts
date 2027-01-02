import type { TenantId } from "../../domain/shared/ids";
import type {
	ManualCreationFailure,
	ManualCreationFailureListReader,
	ManualGenerationFailure,
	ManualGenerationFailureLookup,
	ManualGenerationFailureRepository,
} from "../../usecase/manual/manualPorts";
import type { D1Like } from "./D1Like";

export class D1ManualGenerationFailureRepository
	implements
		ManualGenerationFailureRepository,
		ManualGenerationFailureLookup,
		ManualCreationFailureListReader
{
	constructor(private readonly db: D1Like) {}

	async saveManualGenerationFailure(
		failure: ManualGenerationFailure,
	): Promise<void> {
		await this.db
			.prepare(
				"INSERT INTO manual_generation_failures (failure_id, work_id, trigger, reason, occurred_at) VALUES (?, ?, ?, ?, ?)",
			)
			.bind(
				failure.failureId,
				failure.workId,
				failure.trigger,
				failure.reason,
				failure.occurredAt,
			)
			.run();
	}

	async findLatestManualGenerationFailureOccurredAt(input: {
		workId: string;
		trigger: ManualGenerationFailure["trigger"];
	}): Promise<ManualGenerationFailure["occurredAt"] | null> {
		const result = await this.db
			.prepare(
				"SELECT occurred_at FROM manual_generation_failures WHERE work_id = ? AND trigger = ? ORDER BY occurred_at DESC LIMIT 1",
			)
			.bind(input.workId, input.trigger)
			.all<{ occurred_at: ManualGenerationFailure["occurredAt"] }>();
		return result.results[0]?.occurred_at ?? null;
	}

	async listManualCreationFailuresByTenantId(input: {
		tenantId: TenantId;
	}): Promise<ManualCreationFailure[]> {
		const result = await this.db
			.prepare(
				"SELECT works.work_id, works.work_name, manual_generation_failures.reason FROM manual_generation_failures INNER JOIN works ON works.work_id = manual_generation_failures.work_id INNER JOIN work_analyses ON work_analyses.work_analysis_id = works.work_analysis_id WHERE work_analyses.tenant_id = ? AND NOT EXISTS (SELECT 1 FROM manuals WHERE manuals.work_id = works.work_id) ORDER BY works.work_name ASC, works.work_id ASC, manual_generation_failures.occurred_at DESC",
			)
			.bind(input.tenantId)
			.all<{ work_id: string; work_name: string; reason: string }>();
		return result.results
			.filter(
				(row, index) => result.results[index - 1]?.work_id !== row.work_id,
			)
			.map((row) => ({
				workId: row.work_id,
				workName: row.work_name,
				reason: row.reason,
			}));
	}
}
