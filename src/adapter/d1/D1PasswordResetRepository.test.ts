import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { D1PasswordResetRepository } from "./D1PasswordResetRepository";

const database = () => {
	const sqlite = new DatabaseSync(":memory:");
	sqlite.exec(
		"CREATE TABLE users (user_id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, display_name TEXT NOT NULL, login_email TEXT NOT NULL, password_hash TEXT NOT NULL, account_status TEXT NOT NULL); CREATE TABLE sessions (session_token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL);",
	);
	sqlite.exec(readFileSync("migrations/0011_password_reset.sql", "utf8"));
	return sqlite;
};
const d1 = (sqlite: DatabaseSync) => ({
	prepare: (query: string) => {
		let values: unknown[] = [];
		const statement = {
			bind: (...input: unknown[]) => {
				values = input;
				return statement;
			},
			run: async () => {
				sqlite.prepare(query).run(...(values as never[]));
			},
			first: async <T>() =>
				sqlite.prepare(query).get(...(values as never[])) as T | null,
			all: async <T>() => ({
				results: sqlite.prepare(query).all(...(values as never[])) as T[],
			}),
		};
		return statement;
	},
	batch: async (statements: unknown[]) => {
		for (const statement of statements as { run: () => Promise<void> }[])
			await statement.run();
	},
});

describe("D1PasswordResetRepository", () => {
	it("stores only the hash and performs a single-use reset with session revocation", async () => {
		const sqlite = database();
		sqlite
			.prepare(
				"INSERT INTO users VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)",
			)
			.run(
				"u1",
				"t",
				"A",
				"a@example.com",
				"old",
				"active",
				"u2",
				"t",
				"B",
				"b@example.com",
				"old2",
				"active",
			);
		sqlite
			.prepare("INSERT INTO sessions VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)")
			.run(
				"s1",
				"u1",
				"2026-12-29T00:00:00Z",
				"s2",
				"u1",
				"2026-12-29T00:00:00Z",
				"s3",
				"u2",
				"2026-12-29T00:00:00Z",
			);
		const repository = new D1PasswordResetRepository(d1(sqlite) as never);
		const expiresAt = new Date("2026-12-29T00:00:00Z");
		await repository.saveToken({
			tokenHash: "hash-token",
			userId: "u1",
			expiresAt,
			usedAt: null,
		});
		const dump = sqlite.prepare("SELECT * FROM password_reset_tokens").all();
		expect(JSON.stringify(dump)).toContain("hash-token");
		expect(JSON.stringify(dump)).not.toContain("raw-token");
		expect(
			await repository.completeReset({
				tokenHash: "hash-token",
				passwordHash: "new-hash",
				now: new Date("2026-12-28T12:00:00Z"),
			}),
		).toBe("reset");
		expect(
			await repository.completeReset({
				tokenHash: "hash-token",
				passwordHash: "other",
				now: new Date("2026-12-28T12:00:00Z"),
			}),
		).toBe("invalid-or-expired");
		expect(sqlite.prepare("SELECT * FROM sessions").all()).toEqual([
			{
				session_token_hash: "s3",
				user_id: "u2",
				expires_at: expect.any(String),
			},
		]);
		expect(
			sqlite
				.prepare("SELECT password_hash FROM users WHERE user_id = ?")
				.get("u1"),
		).toEqual({ password_hash: "new-hash" });
	});

	it("rejects expired tokens without changing the password", async () => {
		const sqlite = database();
		sqlite
			.prepare("INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)")
			.run("u1", "t", "A", "a@example.com", "old", "active");
		const repository = new D1PasswordResetRepository(d1(sqlite) as never);
		await repository.saveToken({
			tokenHash: "expired",
			userId: "u1",
			expiresAt: new Date("2026-12-27T00:00:00Z"),
			usedAt: null,
		});
		expect(
			await repository.completeReset({
				tokenHash: "expired",
				passwordHash: "new",
				now: new Date("2026-12-28T00:00:00Z"),
			}),
		).toBe("invalid-or-expired");
		expect(
			sqlite
				.prepare("SELECT password_hash FROM users WHERE user_id = ?")
				.get("u1"),
		).toEqual({ password_hash: "old" });
	});
});

describe("D1PasswordResetRepository failed reset", () => {
	it("gives the link back and keeps the password when the reset batch fails", async () => {
		const sqlite = database();
		sqlite
			.prepare("INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)")
			.run("u1", "t", "A", "a@example.com", "old", "active");
		const failingDatabase = {
			...d1(sqlite),
			batch: async () => {
				throw new Error("batch failed");
			},
		};
		const repository = new D1PasswordResetRepository(failingDatabase as never);
		await repository.saveToken({
			tokenHash: "live",
			userId: "u1",
			expiresAt: new Date("2026-12-29T01:00:00Z"),
			usedAt: null,
		});
		await expect(
			repository.completeReset({
				tokenHash: "live",
				passwordHash: "new",
				now: new Date("2026-12-29T00:00:00Z"),
			}),
		).rejects.toThrow("batch failed");
		expect(
			sqlite
				.prepare(
					"SELECT used_at FROM password_reset_tokens WHERE token_hash = ?",
				)
				.get("live"),
		).toEqual({ used_at: null });
		expect(
			sqlite
				.prepare("SELECT password_hash FROM users WHERE user_id = ?")
				.get("u1"),
		).toEqual({ password_hash: "old" });
	});
});
