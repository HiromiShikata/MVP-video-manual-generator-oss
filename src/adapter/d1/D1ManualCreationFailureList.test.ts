import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { TenantId } from "../../domain/shared/ids";
import type { D1Like } from "./D1Like";
import { D1ManualGenerationFailureRepository } from "./D1ManualGenerationFailureRepository";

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
			"0007_manual_generation_failures.sql",
		]
			.map((file) => readFileSync(`migrations/${file}`, "utf8"))
			.join("\n"),
	);
	database.exec(
		"INSERT INTO work_analyses VALUES ('analysis-a', 'tenant-a', '2026-12-22T00:00:00.000Z', 3), ('analysis-b', 'tenant-b', '2026-12-22T00:00:00.000Z', 3)",
	);
	database.exec(
		"INSERT INTO works VALUES ('work-failed', 'analysis-a', '経費精算', 1, 60), ('work-manual', 'analysis-a', '請求書発行', 1, 60), ('work-untouched', 'analysis-a', '入金確認', 1, 60), ('work-other-tenant', 'analysis-b', '支払処理', 1, 60)",
	);
	database.exec("INSERT INTO manuals VALUES ('manual-1', 'work-manual', 0)");
	database.exec(
		"INSERT INTO manual_generation_failures VALUES ('f1', 'work-failed', 'sharingEnd', 'unexpectedError', '2026-12-23T00:00:00.000Z'), ('f2', 'work-failed', 'manualCreate', 'noOccurrences', '2026-12-24T00:00:00.000Z'), ('f3', 'work-manual', 'manualCreate', 'unexpectedError', '2026-12-24T00:00:00.000Z'), ('f4', 'work-other-tenant', 'sharingEnd', 'unexpectedError', '2026-12-24T00:00:00.000Z')",
	);
	return database;
};

const list = (tenantId: string) =>
	new D1ManualGenerationFailureRepository(
		createSqliteD1(createDatabase()),
	).listManualCreationFailuresByTenantId({ tenantId: tenantId as TenantId });

describe("D1ManualGenerationFailureRepository manual creation failures", () => {
	it("lists each tenant work without a manual once with its latest reason", async () => {
		await expect(list("tenant-a")).resolves.toEqual([
			{ workId: "work-failed", workName: "経費精算", reason: "noOccurrences" },
		]);
	});

	it("never returns a work of another tenant", async () => {
		await expect(list("tenant-b")).resolves.toEqual([
			{
				workId: "work-other-tenant",
				workName: "支払処理",
				reason: "unexpectedError",
			},
		]);
		await expect(list("tenant-c")).resolves.toEqual([]);
	});
});
