import type { Session } from "../../domain/session/Session";
import type { SessionRepository } from "../../domain/session/SessionRepository";
import type { UserId } from "../../domain/shared/ids";
import type { D1Database } from "./D1Database";
export class D1SessionRepository implements SessionRepository {
	constructor(private readonly database: D1Database) {}
	async saveSession(session: Session) {
		await this.database
			.prepare(
				"INSERT INTO sessions (session_token_hash, user_id, expires_at) VALUES (?, ?, ?)",
			)
			.bind(session.sessionTokenHash, session.userId, session.expiresAt)
			.run();
	}
	async findUserIdBySessionTokenHash(input: { sessionTokenHash: string }) {
		const row = await this.database
			.prepare(
				"SELECT user_id FROM sessions WHERE session_token_hash = ? AND expires_at > ?",
			)
			.bind(input.sessionTokenHash, new Date().toISOString())
			.first<{ user_id: string }>();
		return (row?.user_id as UserId | undefined) ?? null;
	}
	async deleteSession(sessionTokenHash: string) {
		await this.database
			.prepare("DELETE FROM sessions WHERE session_token_hash = ?")
			.bind(sessionTokenHash)
			.run();
	}
	async deleteOtherSessionsOfUser(input: {
		userId: UserId;
		keepSessionTokenHash: string;
	}) {
		await this.database
			.prepare(
				"DELETE FROM sessions WHERE user_id = ? AND session_token_hash != ?",
			)
			.bind(input.userId, input.keepSessionTokenHash)
			.run();
	}
}
