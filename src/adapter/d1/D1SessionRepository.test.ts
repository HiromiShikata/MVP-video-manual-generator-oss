import { describe, expect, it } from "vitest";
import type { D1Database, D1Statement } from "./D1Database";
import { D1SessionRepository } from "./D1SessionRepository";

describe("D1SessionRepository", () => {
	it("deletes every other session for the user", async () => {
		const statements: { query: string; values: unknown[] }[] = [];
		const database: D1Database = {
			prepare(query: string): D1Statement {
				const statement = {
					bind(...values: unknown[]) {
						statements.push({ query, values });
						return statement;
					},
					first: async <T>() => null as T | null,
					all: async <T>() => ({ results: [] as T[] }),
					run: async () => undefined,
				};
				return statement;
			},
		};

		await new D1SessionRepository(database).deleteOtherSessionsOfUser({
			userId: "user-1" as never,
			keepSessionTokenHash: "keep-hash",
		});

		expect(statements).toEqual([
			{
				query:
					"DELETE FROM sessions WHERE user_id = ? AND session_token_hash != ?",
				values: ["user-1", "keep-hash"],
			},
		]);
	});
});
