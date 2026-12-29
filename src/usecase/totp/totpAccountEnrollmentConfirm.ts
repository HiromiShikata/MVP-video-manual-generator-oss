import type { UserId } from "../../domain/shared/ids";
import type { TotpRepository } from "../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
import {
	generateRecoveryCodes,
	hashRecoveryCode,
} from "../../domain/totp/recoveryCode";
import { findMatchingTotpTimeStep } from "../../domain/totp/totp";

export const totpAccountEnrollmentConfirm = async (input: {
	userId: UserId;
	code: string;
	repository: TotpRepository;
	cipher: TotpSecretCipher;
	nowMilliseconds: number;
	now: string;
}) => {
	const pending = await input.repository.findPendingEnrollment(input.userId);
	if (pending === null) return null;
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
	)
		return null;
	if (
		!(await input.repository.consumeChallenge(
			pending.challengeHash,
			input.now as never,
		))
	)
		return null;
	const recoveryCodes = generateRecoveryCodes();
	await input.repository.saveEnrollment({
		userId: input.userId,
		encryptedSecret: pending.encryptedSecret as string,
		recoveryCodeHashes: await Promise.all(recoveryCodes.map(hashRecoveryCode)),
	});
	return recoveryCodes;
};
