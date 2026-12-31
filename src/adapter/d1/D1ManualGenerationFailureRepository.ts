import type {
	ManualGenerationFailure,
	ManualGenerationFailureLookup,
	ManualGenerationFailureRepository,
} from "../../usecase/manual/manualPorts";
import type { D1Like } from "./D1Like";

export class D1ManualGenerationFailureRepository
	implements ManualGenerationFailureRepository, ManualGenerationFailureLookup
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
}
