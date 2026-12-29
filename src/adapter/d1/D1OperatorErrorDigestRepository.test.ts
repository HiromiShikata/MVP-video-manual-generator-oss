import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { D1OperatorErrorDigestRepository } from "./D1OperatorErrorDigestRepository";

describe("D1OperatorErrorDigestRepository", () => {
	it("groups occurrences by kind and UTC day", async () => {
		const sqlite = new DatabaseSync(":memory:");
		sqlite.exec(
			readFileSync(
				resolve(process.cwd(), "migrations/0011_password_reset.sql"),
				"utf8",
			),
		);
		const repository = new D1OperatorErrorDigestRepository(
			sqliteDatabase(sqlite),
		);
		const occurrence = (
			kind: "password-reset-mail" | "manual-generation",
			at: string,
		) => repository.recordOccurrence({ kind, occurredAt: new Date(at) });
		await occurrence("password-reset-mail", "2026-12-27T04:00:00Z");
		await occurrence("password-reset-mail", "2026-12-27T01:00:00Z");
		await occurrence("password-reset-mail", "2026-12-27T03:00:00Z");
		await occurrence("manual-generation", "2026-12-27T02:00:00Z");
		await occurrence("password-reset-mail", "2026-12-28T02:00:00Z");
		const rows = await repository.listUnsentBefore({ utcDay: "2026-12-28" });
		expect(rows).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					kind: "password-reset-mail",
					utcDay: "2026-12-27",
					occurrenceCount: 3,
					firstOccurredAt: new Date("2026-12-27T01:00:00Z"),
					lastOccurredAt: new Date("2026-12-27T04:00:00Z"),
				}),
				expect.objectContaining({
					kind: "manual-generation",
					utcDay: "2026-12-27",
					occurrenceCount: 1,
				}),
			]),
		);
	});
});

const sqliteDatabase = (sqlite: DatabaseSync) => ({
	prepare: (query: string) => ({
		bind: (...values: Array<string | number | null>) => ({
			run: async () => {
				sqlite.prepare(query).run(...values);
			},
			first: async () => sqlite.prepare(query).get(...values) ?? null,
			all: async () => ({ results: sqlite.prepare(query).all(...values) }),
		}),
	}),
});
