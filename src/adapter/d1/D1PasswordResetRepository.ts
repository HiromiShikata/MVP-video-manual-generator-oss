import type {
	PasswordResetRepository,
	PasswordResetTokenRecord,
} from "../../domain/passwordReset/PasswordResetRepository";
import type { D1Database, D1Statement } from "./D1Database";
type Database = D1Database & {
	batch(statements: D1Statement[]): Promise<unknown[]>;
};
export class D1PasswordResetRepository implements PasswordResetRepository {
	constructor(private readonly database: Database) {}
	async recordRequest(input: {
		emailHash: string;
		requestedAt: Date;
	}): Promise<void> {
		await this.database
			.prepare(
				"INSERT INTO password_reset_requests (email_hash, requested_at) VALUES (?, ?)",
			)
			.bind(input.emailHash, input.requestedAt.toISOString())
			.run();
	}
	async countRequestsSince(input: {
		emailHash: string;
		since: Date;
	}): Promise<number> {
		const row = await this.database
			.prepare(
				"SELECT COUNT(*) AS count FROM password_reset_requests WHERE email_hash = ? AND requested_at >= ?",
			)
			.bind(input.emailHash, input.since.toISOString())
			.first<{ count: number | string }>();
		return row === null ? 0 : Number(row.count);
	}
	async saveToken(token: PasswordResetTokenRecord): Promise<void> {
		await this.database
			.prepare(
				"INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, used_at) VALUES (?, ?, ?, ?)",
			)
			.bind(
				token.tokenHash,
				token.userId,
				token.expiresAt.toISOString(),
				token.usedAt?.toISOString() ?? null,
			)
			.run();
	}
	async completeReset(input: {
		tokenHash: string;
		passwordHash: string;
		now: Date;
	}): Promise<"reset" | "invalid-or-expired"> {
		const now = input.now.toISOString();
		const marked = await this.database
			.prepare(
				"UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING user_id",
			)
			.bind(now, input.tokenHash, now)
			.first<{ user_id: string }>();
		if (!marked) return "invalid-or-expired";
		try {
			// One batch is one transaction: the password change and the session
			// revocation both apply, or neither does.
			await this.database.batch([
				this.database
					.prepare("UPDATE users SET password_hash = ? WHERE user_id = ?")
					.bind(input.passwordHash, marked.user_id),
				this.database
					.prepare("DELETE FROM sessions WHERE user_id = ?")
					.bind(marked.user_id),
			]);
		} catch (error) {
			// Give the link back so the user can retry: a failed reset must not spend it.
			await this.database
				.prepare(
					"UPDATE password_reset_tokens SET used_at = NULL WHERE token_hash = ? AND used_at = ?",
				)
				.bind(input.tokenHash, now)
				.run();
			throw error;
		}
		return "reset";
	}
}
