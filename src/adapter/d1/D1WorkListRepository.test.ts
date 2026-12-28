import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { D1Like } from "./D1Like";
import { D1WorkListRepository } from "./D1WorkListRepository";

const createSqliteD1 = (database: DatabaseSync): D1Like => ({
	prepare: (sql) => ({
		bind: (...values: unknown[]) => ({
			run: async () =>
				(database.prepare(sql).run as (...input: unknown[]) => unknown)(
					...values,
				),
			all: async <T>() => ({
				results: database.prepare(sql).all(...(values as never[])) as T[],
			}),
			first: async <T>() =>
				(database.prepare(sql).get as (...input: unknown[]) => T | undefined)(
					...values,
				) ?? null,
		}),
	}),
});

const createDatabase = () => {
	const database = new DatabaseSync(":memory:");
	database.exec(
		[
			"0002_work_sharing.sql",
			"0003_manual.sql",
			"0003_recordings.sql",
			"0004_work_analysis.sql",
		]
			.map((file) => readFileSync(`migrations/${file}`, "utf8"))
			.join("\n"),
	);
	return database;
};

describe("D1WorkListRepository", () => {
	it("reads the newest tenant analysis with all domain rows", async () => {
		const database = createDatabase();
		database.exec(
			"INSERT INTO work_analyses VALUES ('old', 'tenant-a', '2026-12-22T00:00:00Z', 3), ('new', 'tenant-a', '2026-12-23T00:00:00Z', 4), ('other', 'tenant-b', '2026-12-24T00:00:00Z', 3)",
		);
		database.exec(
			"INSERT INTO works VALUES ('work-new', 'new', '支払処理', 2.5, 120)",
		);
		database.exec(
			"INSERT INTO work_occurrences VALUES ('work-new', 'recording-1', 'user-1', 10, 40)",
		);
		database.exec(
			"INSERT INTO work_user_statistics VALUES ('work-new', 'user-1', 1.5, 30, 25)",
		);

		await expect(
			new D1WorkListRepository(createSqliteD1(database)).readLatestWorkAnalysis(
				"tenant-a",
			),
		).resolves.toEqual({
			workAnalysis: {
				workAnalysisId: "new",
				tenantId: "tenant-a",
				analyzedAt: "2026-12-23T00:00:00Z",
				analyzedRecordingDayCount: 4,
			},
			works: [
				{
					workId: "work-new",
					workAnalysisId: "new",
					workName: "支払処理",
					dailyOccurrenceCount: 2.5,
					dailyTimeSpentSeconds: 120,
				},
			],
			occurrences: [
				{
					workId: "work-new",
					recordingId: "recording-1",
					workerUserId: "user-1",
					startOffsetSeconds: 10,
					endOffsetSeconds: 40,
				},
			],
			workUserStatistics: [
				{
					workId: "work-new",
					workName: "支払処理",
					workerUserId: "user-1",
					dailyOccurrenceCount: 1.5,
					dailyTimeSpentSeconds: 30,
					workingTimeSharePercent: 25,
				},
			],
		});
	});

	it("returns null when the tenant has no analysis", async () => {
		await expect(
			new D1WorkListRepository(
				createSqliteD1(createDatabase()),
			).readLatestWorkAnalysis("tenant-a"),
		).resolves.toBeNull();
	});

	it("classifies manual status by tenant, work name and version existence", async () => {
		const database = createDatabase();
		database.exec(
			"INSERT INTO work_analyses VALUES ('a', 'tenant-a', '2026-12-23T00:00:00Z', 3), ('b', 'tenant-b', '2026-12-23T00:00:00Z', 3)",
		);
		database.exec(
			"INSERT INTO works VALUES ('a1', 'a', '支払処理', 1, 1), ('a2', 'a', '請求処理', 1, 1), ('b1', 'b', '支払処理', 1, 1)",
		);
		database.exec(
			"INSERT INTO manuals VALUES ('manual-creating', 'a1', 0), ('manual-available', 'a2', 0), ('manual-other-tenant', 'b-manual', 0)",
		);
		database.exec(
			"INSERT INTO manual_versions VALUES ('manual-available', 1, '2026-12-23T00:00:00Z', '[]')",
		);

		await expect(
			new D1WorkListRepository(
				createSqliteD1(database),
			).listManualStatusesByWorkName("tenant-a"),
		).resolves.toEqual([
			{ workName: "支払処理", manualStatus: "creating" },
			{ workName: "請求処理", manualStatus: "available" },
		]);
	});
});
