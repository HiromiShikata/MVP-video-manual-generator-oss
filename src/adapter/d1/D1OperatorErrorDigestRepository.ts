import type {
	OperatorErrorDigest,
	OperatorErrorDigestRepository,
} from "../../domain/operatorNotification/OperatorErrorDigestRepository";
import type { OperatorErrorKind } from "../../domain/operatorNotification/OperatorErrorKind";
import { utcDayOf } from "../../domain/operatorNotification/utcDay";
import type { D1Result } from "./D1Database";
type Database = {
	prepare(query: string): {
		bind(...values: (string | number | null)[]): {
			run(): Promise<unknown>;
			all(): Promise<{ results: Record<string, unknown>[] }>;
		};
	};
};
type DigestRow = {
	error_kind: OperatorErrorKind;
	utc_day: string;
	occurrence_count: number;
	first_occurred_at: string;
	last_occurred_at: string;
};
export class D1OperatorErrorDigestRepository
	implements OperatorErrorDigestRepository
{
	constructor(private readonly database: Database) {}
	async recordOccurrence(input: {
		kind: OperatorErrorKind;
		occurredAt: Date;
	}): Promise<void> {
		const day = utcDayOf(input.occurredAt);
		const timestamp = input.occurredAt.toISOString();
		await this.database
			.prepare(
				"INSERT INTO operator_error_digests (error_kind, utc_day, occurrence_count, first_occurred_at, last_occurred_at, sent_at) VALUES (?, ?, 1, ?, ?, NULL) ON CONFLICT(error_kind, utc_day) DO UPDATE SET occurrence_count = occurrence_count + 1, first_occurred_at = MIN(first_occurred_at, excluded.first_occurred_at), last_occurred_at = MAX(last_occurred_at, excluded.last_occurred_at)",
			)
			.bind(input.kind, day, timestamp, timestamp)
			.run();
	}
	async listUnsentBefore(input: { utcDay: string }): Promise<
		OperatorErrorDigest[]
	> {
		const result = await this.database
			.prepare(
				"SELECT error_kind, utc_day, occurrence_count, first_occurred_at, last_occurred_at FROM operator_error_digests WHERE utc_day < ? AND sent_at IS NULL ORDER BY utc_day, error_kind",
			)
			.bind(input.utcDay)
			.all();
		return result.results.map((row) => {
			const digestRow = row as unknown as DigestRow;
			return {
				kind: digestRow.error_kind,
				utcDay: digestRow.utc_day,
				occurrenceCount: Number(digestRow.occurrence_count),
				firstOccurredAt: new Date(digestRow.first_occurred_at),
				lastOccurredAt: new Date(digestRow.last_occurred_at),
			};
		});
	}
	async markSent(input: {
		kind: OperatorErrorKind;
		utcDay: string;
		sentAt: Date;
	}): Promise<void> {
		await this.database
			.prepare(
				"UPDATE operator_error_digests SET sent_at = ? WHERE error_kind = ? AND utc_day = ? AND sent_at IS NULL",
			)
			.bind(input.sentAt.toISOString(), input.kind, input.utcDay)
			.run();
	}
}
