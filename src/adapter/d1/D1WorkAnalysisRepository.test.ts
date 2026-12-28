import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { WorkAnalysisSnapshot } from "../../usecase/workAnalysis/workAnalysisPorts";
import type { D1Like } from "./D1Like";
import {
	type D1DatabaseLike,
	type D1PreparedStatementLike,
	D1WorkAnalysisRepository,
} from "./D1WorkAnalysisRepository";
import { D1WorkSharingRequestRepository } from "./D1WorkSharingRequestRepository";

const createSqliteD1 = (database: DatabaseSync): D1DatabaseLike & D1Like => {
	class BoundStatement implements D1PreparedStatementLike {
		constructor(
			readonly sql: string,
			readonly values: unknown[],
		) {}
		bind(...values: unknown[]): BoundStatement {
			return new BoundStatement(this.sql, values);
		}
		run = async () =>
			database
				.prepare(this.sql)
				.run(
					...(this.values as Parameters<
						ReturnType<DatabaseSync["prepare"]>["run"]
					>),
				);
		all = async <T>() => ({
			results: database
				.prepare(this.sql)
				.all(
					...(this.values as Parameters<
						ReturnType<DatabaseSync["prepare"]>["all"]
					>),
				) as T[],
		});
		first = async <T>() =>
			(database
				.prepare(this.sql)
				.get(
					...(this.values as Parameters<
						ReturnType<DatabaseSync["prepare"]>["get"]
					>),
				) as T | undefined) ?? null;
	}
	return {
		prepare: (sql: string) => new BoundStatement(sql, []),
		batch: async (statements: D1PreparedStatementLike[]) => {
			database.exec("BEGIN");
			try {
				const results = (statements as BoundStatement[]).map((statement) =>
					database
						.prepare(statement.sql)
						.run(
							...(statement.values as Parameters<
								ReturnType<DatabaseSync["prepare"]>["run"]
							>),
						),
				);
				database.exec("COMMIT");
				return results;
			} catch (error) {
				database.exec("ROLLBACK");
				throw error;
			}
		},
	};
};

const migrationSql = ["0002_work_sharing.sql", "0004_work_analysis.sql"]
	.map((migrationFileName) =>
		readFileSync(`migrations/${migrationFileName}`, "utf8"),
	)
	.join("\n");

const snapshot = (): WorkAnalysisSnapshot => ({
	workAnalysis: {
		workAnalysisId: "wa-1",
		tenantId: "tenantA",
		analyzedAt: "2026-12-23T20:00:00Z",
		analyzedRecordingDayCount: 3,
	},
	works: [
		{
			workId: "wa-1:work:1",
			workAnalysisId: "wa-1",
			workName: "経費精算",
			dailyOccurrenceCount: 2 / 3,
			dailyTimeSpentSeconds: 300,
		},
	],
	occurrences: [
		{
			workId: "wa-1:work:1",
			recordingId: "r1",
			workerUserId: "userA",
			startOffsetSeconds: 0,
			endOffsetSeconds: 600,
		},
	],
	workUserStatistics: [
		{
			workId: "wa-1:work:1",
			workName: "経費精算",
			workerUserId: "userA",
			dailyOccurrenceCount: 2 / 3,
			dailyTimeSpentSeconds: 300,
			workingTimeSharePercent: 12.5,
		},
	],
	sharingRequests: [
		{
			workSharingRequestId: "wa-1:work:1:userA:2026-12-23T20:00:00Z",
			recipientUserId: "userA",
			workId: "wa-1:work:1",
			deliveredAt: "2026-12-23T20:00:00Z",
			estimatedRequiredMinutes: 5,
			requestStatus: "unanswered",
		},
	],
});

describe("D1WorkAnalysisRepository", () => {
	it("stores every row of the snapshot in the migrated tables", async () => {
		const database = new DatabaseSync(":memory:");
		database.exec(migrationSql);
		const repository = new D1WorkAnalysisRepository(createSqliteD1(database));

		await repository.saveWorkAnalysisSnapshot(snapshot());

		expect(
			database
				.prepare(
					"SELECT tenant_id, analyzed_recording_day_count FROM work_analyses",
				)
				.all(),
		).toEqual([{ tenant_id: "tenantA", analyzed_recording_day_count: 3 }]);
		expect(
			database
				.prepare("SELECT name FROM pragma_table_info('works')")
				.all()
				.map(({ name }) => name),
		).not.toContain("working_time_share_percent");
		expect(
			database
				.prepare(
					"SELECT work_id, worker_user_id, daily_occurrence_count, daily_time_spent_seconds, working_time_share_percent FROM work_user_statistics",
				)
				.all(),
		).toEqual([
			{
				work_id: "wa-1:work:1",
				worker_user_id: "userA",
				daily_occurrence_count: 2 / 3,
				daily_time_spent_seconds: 300,
				working_time_share_percent: 12.5,
			},
		]);
		expect(
			database
				.prepare("SELECT recording_id, worker_user_id FROM work_occurrences")
				.all(),
		).toEqual([{ recording_id: "r1", worker_user_id: "userA" }]);
		expect(
			database.prepare("SELECT worker_user_id FROM work_user_statistics").all(),
		).toEqual([{ worker_user_id: "userA" }]);
		expect(
			database
				.prepare(
					"SELECT recipient_user_id, request_status FROM work_sharing_requests",
				)
				.all(),
		).toEqual([{ recipient_user_id: "userA", request_status: "unanswered" }]);
		expect(
			database
				.prepare(
					"SELECT name FROM pragma_index_list('work_sharing_requests') WHERE name = 'work_sharing_requests_recipient_idx'",
				)
				.all(),
		).toEqual([{ name: "work_sharing_requests_recipient_idx" }]);
		await expect(
			new D1WorkSharingRequestRepository(
				createSqliteD1(database),
			).findWorkSharingRequestById({
				workSharingRequestId:
					snapshot().sharingRequests[0].workSharingRequestId,
			}),
		).resolves.toEqual(snapshot().sharingRequests[0]);
	});

	it("stores nothing when one row violates the schema, so a failed save leaves no partial analysis", async () => {
		const database = new DatabaseSync(":memory:");
		database.exec(migrationSql);
		const repository = new D1WorkAnalysisRepository(createSqliteD1(database));
		const broken = snapshot();
		broken.occurrences[0] = {
			...broken.occurrences[0],
			endOffsetSeconds: 0,
		};

		await expect(repository.saveWorkAnalysisSnapshot(broken)).rejects.toThrow();

		expect(
			database.prepare("SELECT COUNT(*) AS count FROM work_analyses").get(),
		).toEqual({ count: 0 });
		expect(
			database.prepare("SELECT COUNT(*) AS count FROM works").get(),
		).toEqual({ count: 0 });
	});

	it("rejects an analysis that covers fewer than three recording days", async () => {
		const database = new DatabaseSync(":memory:");
		database.exec(migrationSql);
		const repository = new D1WorkAnalysisRepository(createSqliteD1(database));
		const twoDays = snapshot();
		twoDays.workAnalysis = {
			...twoDays.workAnalysis,
			analyzedRecordingDayCount: 2,
		};

		await expect(
			repository.saveWorkAnalysisSnapshot(twoDays),
		).rejects.toThrow();
	});
});
