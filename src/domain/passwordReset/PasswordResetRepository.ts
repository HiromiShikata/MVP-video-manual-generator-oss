export type PasswordResetTokenRecord = {
	tokenHash: string;
	userId: string;
	expiresAt: Date;
	usedAt: Date | null;
};
export interface PasswordResetRepository {
	recordRequest(input: { emailHash: string; requestedAt: Date }): Promise<void>;
	countRequestsSince(input: {
		emailHash: string;
		since: Date;
	}): Promise<number>;
	saveToken(token: PasswordResetTokenRecord): Promise<void>;
	completeReset(input: {
		tokenHash: string;
		passwordHash: string;
		now: Date;
	}): Promise<"reset" | "invalid-or-expired">;
}
