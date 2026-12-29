import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { TenantId, UserId } from "../../domain/shared/ids";
import type {
	TotpChallenge,
	TotpRepository,
} from "../../domain/totp/TotpRepository";
import type { D1Database } from "./D1Database";
export class D1TotpRepository implements TotpRepository {
	constructor(private readonly database: D1Database) {}
	async findCredential(userId: UserId) {
		return (
			(
				await this.database
					.prepare(
						"SELECT encrypted_secret FROM totp_credentials WHERE user_id = ?",
					)
					.bind(userId)
					.first<{ encrypted_secret: string }>()
			)?.encrypted_secret ?? null
		);
	}
	async findTenantRequired(tenantId: TenantId) {
		return (
			(
				await this.database
					.prepare(
						"SELECT totp_required FROM tenant_security WHERE tenant_id = ?",
					)
					.bind(tenantId)
					.first<{ totp_required: number }>()
			)?.totp_required === 1
		);
	}
	async countUnusedRecoveryCodes(userId: UserId) {
		return (
			(
				await this.database
					.prepare(
						"SELECT COUNT(*) AS count FROM totp_recovery_codes WHERE user_id = ? AND used_at IS NULL",
					)
					.bind(userId)
					.first<{ count: number }>()
			)?.count ?? 0
		);
	}
	async createChallenge(input: {
		challengeHash: string;
		userId: UserId;
		step: TotpChallenge["step"];
		encryptedSecret: string | null;
		createdAt: UtcIso8601;
	}) {
		await this.database
			.prepare(
				"INSERT INTO totp_challenges (challenge_hash, user_id, challenge_step, encrypted_secret, created_at) VALUES (?, ?, ?, ?, ?)",
			)
			.bind(
				input.challengeHash,
				input.userId,
				input.step,
				input.encryptedSecret,
				input.createdAt,
			)
			.run();
	}
	async acceptEnrollmentCode(input: {
		challengeHash: string;
		acceptedAt: UtcIso8601;
	}) {
		const result = (await this.database
			.prepare(
				"UPDATE totp_challenges SET enrollment_code_accepted_at = ? WHERE challenge_hash = ? AND challenge_step = 'totpEnrollment' AND used_at IS NULL",
			)
			.bind(input.acceptedAt, input.challengeHash)
			.run()) as { meta?: { changes: number } };
		return (result.meta?.changes ?? 0) === 1;
	}
	async issueEnrollmentCode(input: {
		userId: UserId;
		tenantId: TenantId;
		codeHash: string;
		expiresAt: UtcIso8601;
	}) {
		await this.database
			.prepare(
				"INSERT INTO totp_enrollment_codes (user_id, tenant_id, code_hash, expires_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tenant_id = excluded.tenant_id, code_hash = excluded.code_hash, expires_at = excluded.expires_at, used_at = NULL",
			)
			.bind(input.userId, input.tenantId, input.codeHash, input.expiresAt)
			.run();
	}
	async consumeEnrollmentCode(input: {
		userId: UserId;
		tenantId: TenantId;
		codeHash: string;
		consumedAt: UtcIso8601;
	}) {
		const result = (await this.database
			.prepare(
				"UPDATE totp_enrollment_codes SET used_at = ? WHERE user_id = ? AND tenant_id = ? AND code_hash = ? AND expires_at > ? AND used_at IS NULL",
			)
			.bind(
				input.consumedAt,
				input.userId,
				input.tenantId,
				input.codeHash,
				input.consumedAt,
			)
			.run()) as { meta?: { changes: number } };
		return (result.meta?.changes ?? 0) === 1;
	}
	async listUnenrolledUsers(tenantId: TenantId, excludedUserId: UserId) {
		const result = await this.database
			.prepare(
				"SELECT u.user_id, u.display_name, u.login_email FROM users u LEFT JOIN totp_credentials c ON c.user_id = u.user_id WHERE u.tenant_id = ? AND u.user_id <> ? AND u.account_status = 'active' AND c.user_id IS NULL ORDER BY u.display_name",
			)
			.bind(tenantId, excludedUserId)
			.all<{ user_id: string; display_name: string; login_email: string }>();
		return result.results.map((row) => ({
			userId: row.user_id as UserId,
			displayName: row.display_name,
			loginEmail: row.login_email,
		}));
	}
	async findChallenge(challengeHash: string) {
		const row = await this.database
			.prepare(
				"SELECT user_id, challenge_step, encrypted_secret, created_at, enrollment_code_accepted_at FROM totp_challenges WHERE challenge_hash = ? AND used_at IS NULL",
			)
			.bind(challengeHash)
			.first<{
				user_id: string;
				challenge_step: TotpChallenge["step"];
				encrypted_secret: string | null;
				created_at: UtcIso8601;
				enrollment_code_accepted_at: UtcIso8601 | null;
			}>();
		return row === null
			? null
			: {
					challengeHash,
					userId: row.user_id as UserId,
					step: row.challenge_step,
					encryptedSecret: row.encrypted_secret,
					createdAt: row.created_at,
					enrollmentCodeAcceptedAt: row.enrollment_code_accepted_at,
				};
	}
	async findPendingEnrollment(userId: UserId) {
		const row = await this.database
			.prepare(
				"SELECT challenge_hash, encrypted_secret, created_at FROM totp_challenges WHERE user_id = ? AND challenge_step = 'accountEnrollment' AND used_at IS NULL ORDER BY created_at DESC",
			)
			.bind(userId)
			.first<{
				challenge_hash: string;
				encrypted_secret: string;
				created_at: UtcIso8601;
			}>();
		return row === null
			? null
			: {
					challengeHash: row.challenge_hash,
					userId,
					step: "accountEnrollment" as const,
					encryptedSecret: row.encrypted_secret,
					createdAt: row.created_at,
				};
	}
	async consumeChallenge(challengeHash: string, consumedAt: UtcIso8601) {
		const result = (await this.database
			.prepare(
				"UPDATE totp_challenges SET used_at = ? WHERE challenge_hash = ? AND used_at IS NULL",
			)
			.bind(consumedAt, challengeHash)
			.run()) as { meta?: { changes: number } };
		return (result.meta?.changes ?? 0) === 1;
	}
	async consumeTimeStep(input: { userId: UserId; timeStep: number }) {
		const result = (await this.database
			.prepare(
				"INSERT INTO totp_used_steps (user_id, time_step) VALUES (?, ?) ON CONFLICT DO NOTHING",
			)
			.bind(input.userId, input.timeStep)
			.run()) as { meta?: { changes: number } };
		return (result.meta?.changes ?? 0) === 1;
	}
	async consumeRecoveryCode(input: {
		userId: UserId;
		codeHash: string;
		consumedAt: UtcIso8601;
	}) {
		const result = (await this.database
			.prepare(
				"UPDATE totp_recovery_codes SET used_at = ? WHERE user_id = ? AND code_hash = ? AND used_at IS NULL",
			)
			.bind(input.consumedAt, input.userId, input.codeHash)
			.run()) as { meta?: { changes: number } };
		return (result.meta?.changes ?? 0) === 1;
	}
	async countRecentAttempts(userId: UserId, since: UtcIso8601) {
		return (
			(
				await this.database
					.prepare(
						"SELECT COUNT(*) AS count FROM totp_attempts WHERE user_id = ? AND attempted_at > ?",
					)
					.bind(userId, since)
					.first<{ count: number }>()
			)?.count ?? 0
		);
	}
	async recordAttempt(userId: UserId, attemptedAt: UtcIso8601) {
		await this.database
			.prepare(
				"INSERT INTO totp_attempts (user_id, attempted_at) VALUES (?, ?)",
			)
			.bind(userId, attemptedAt)
			.run();
	}
	async saveEnrollment(input: {
		userId: UserId;
		encryptedSecret: string;
		recoveryCodeHashes: string[];
	}) {
		await (this.database.batch as NonNullable<D1Database["batch"]>)([
			this.database
				.prepare(
					"INSERT INTO totp_credentials (user_id, encrypted_secret) VALUES (?, ?)",
				)
				.bind(input.userId, input.encryptedSecret),
			...input.recoveryCodeHashes.map((hash) =>
				this.database
					.prepare(
						"INSERT INTO totp_recovery_codes (user_id, code_hash) VALUES (?, ?)",
					)
					.bind(input.userId, hash),
			),
		]);
	}
	async deleteEnrollment(userId: UserId) {
		await (this.database.batch as NonNullable<D1Database["batch"]>)([
			this.database
				.prepare("DELETE FROM totp_credentials WHERE user_id = ?")
				.bind(userId),
			this.database
				.prepare("DELETE FROM totp_recovery_codes WHERE user_id = ?")
				.bind(userId),
		]);
	}
	async setTenantRequired(tenantId: TenantId, required: boolean) {
		await this.database
			.prepare(
				"INSERT INTO tenant_security (tenant_id, totp_required) VALUES (?, ?) ON CONFLICT(tenant_id) DO UPDATE SET totp_required = excluded.totp_required",
			)
			.bind(tenantId, required ? 1 : 0)
			.run();
	}
	async deleteSessionsForUsersWithoutTotp(tenantId: TenantId) {
		await this.database
			.prepare(
				"DELETE FROM sessions WHERE user_id IN (SELECT u.user_id FROM users u LEFT JOIN totp_credentials c ON c.user_id = u.user_id WHERE u.tenant_id = ? AND c.user_id IS NULL)",
			)
			.bind(tenantId)
			.run();
	}
}
