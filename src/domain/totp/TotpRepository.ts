import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { TenantId, UserId } from "../shared/ids";
export type TotpChallenge = {
	challengeHash: string;
	userId: UserId;
	step: "totpCode" | "totpEnrollment" | "accountEnrollment";
	encryptedSecret: string | null;
	createdAt: UtcIso8601;
	enrollmentCodeAcceptedAt?: UtcIso8601 | null;
};
export interface TotpRepository {
	findCredential(userId: UserId): Promise<string | null>;
	findTenantRequired(tenantId: TenantId): Promise<boolean>;
	countUnusedRecoveryCodes(userId: UserId): Promise<number>;
	createChallenge(input: {
		challengeHash: string;
		userId: UserId;
		step: TotpChallenge["step"];
		encryptedSecret: string | null;
		createdAt: UtcIso8601;
	}): Promise<void>;
	acceptEnrollmentCode(input: {
		challengeHash: string;
		acceptedAt: UtcIso8601;
	}): Promise<boolean>;
	issueEnrollmentCode(input: {
		userId: UserId;
		tenantId: TenantId;
		codeHash: string;
		expiresAt: UtcIso8601;
	}): Promise<void>;
	consumeEnrollmentCode(input: {
		userId: UserId;
		tenantId: TenantId;
		codeHash: string;
		consumedAt: UtcIso8601;
	}): Promise<boolean>;
	listUnenrolledUsers(
		tenantId: TenantId,
		excludedUserId: UserId,
	): Promise<
		Array<{ userId: UserId; displayName: string; loginEmail: string }>
	>;
	findChallenge(challengeHash: string): Promise<TotpChallenge | null>;
	findPendingEnrollment(userId: UserId): Promise<TotpChallenge | null>;
	consumeChallenge(
		challengeHash: string,
		consumedAt: UtcIso8601,
	): Promise<boolean>;
	consumeTimeStep(input: {
		userId: UserId;
		timeStep: number;
	}): Promise<boolean>;
	consumeRecoveryCode(input: {
		userId: UserId;
		codeHash: string;
		consumedAt: UtcIso8601;
	}): Promise<boolean>;
	countRecentAttempts(userId: UserId, since: UtcIso8601): Promise<number>;
	recordAttempt(userId: UserId, attemptedAt: UtcIso8601): Promise<void>;
	saveEnrollment(input: {
		userId: UserId;
		encryptedSecret: string;
		recoveryCodeHashes: string[];
	}): Promise<void>;
	deleteEnrollment(userId: UserId): Promise<void>;
	setTenantRequired(tenantId: TenantId, required: boolean): Promise<void>;
	deleteSessionsForUsersWithoutTotp(tenantId: TenantId): Promise<void>;
}
