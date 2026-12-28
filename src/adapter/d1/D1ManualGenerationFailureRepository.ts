import type {
	ManualGenerationFailure,
	ManualGenerationFailureRepository,
} from "../../usecase/manual/manualPorts";
import type { D1Like } from "./D1Like";

export class D1ManualGenerationFailureRepository
	implements ManualGenerationFailureRepository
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
}
