import type { UserId } from "../../domain/shared/ids";
import type { TotpRepository } from "../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
import {
	generateRecoveryCodes,
	hashRecoveryCode,
} from "../../domain/totp/recoveryCode";
import { findMatchingTotpTimeStep } from "../../domain/totp/totp";

export type TotpAccountEnrollmentConfirmResult =
	| { kind: "confirmed"; recoveryCodes: string[] }
	| { kind: "invalid" }
	| { kind: "blocked" };

export const totpAccountEnrollmentConfirm = async (input: {
	userId: UserId;
	code: string;
	repository: TotpRepository;
	cipher: TotpSecretCipher;
	nowMilliseconds: number;
	now: string;
}): Promise<TotpAccountEnrollmentConfirmResult> => {
	const since = new Date(
		input.nowMilliseconds - 15 * 60_000,
	).toISOString() as never;
	if ((await input.repository.countRecentAttempts(input.userId, since)) >= 5)
		return { kind: "blocked" };
	const pending = await input.repository.findPendingEnrollment(input.userId);
	if (pending === null) return { kind: "invalid" };
	const secret = await input.cipher.decrypt(pending.encryptedSecret as string);
	const step = await findMatchingTotpTimeStep(
		secret,
		input.code,
		input.nowMilliseconds,
	);
	if (
		step === null ||
		!(await input.repository.consumeTimeStep({
			userId: input.userId,
			timeStep: step,
		}))
	) {
		await input.repository.recordAttempt(input.userId, input.now as never);
		return { kind: "invalid" };
	}
	if (
		!(await input.repository.consumeChallenge(
			pending.challengeHash,
			input.now as never,
		))
	)
		return { kind: "invalid" };
	const recoveryCodes = generateRecoveryCodes();
	await input.repository.saveEnrollment({
		userId: input.userId,
		encryptedSecret: pending.encryptedSecret as string,
		recoveryCodeHashes: await Promise.all(recoveryCodes.map(hashRecoveryCode)),
	});
	return { kind: "confirmed", recoveryCodes };
};
