import type { UserId } from "../../domain/shared/ids";
import type { TotpRepository } from "../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
import { hashRecoveryCode } from "../../domain/totp/recoveryCode";
import { findMatchingTotpTimeStep } from "../../domain/totp/totp";
export const totpCodeVerify = async (input: {
	userId: UserId;
	code: string;
	allowRecovery: boolean;
	repository: TotpRepository;
	cipher: TotpSecretCipher;
	nowMilliseconds: number;
	nowIso: string;
}) => {
	const since = new Date(
		input.nowMilliseconds - 15 * 60_000,
	).toISOString() as never;
	if ((await input.repository.countRecentAttempts(input.userId, since)) >= 5)
		return "blocked" as const;
	const encrypted = await input.repository.findCredential(input.userId);
	if (encrypted !== null) {
		const step = await findMatchingTotpTimeStep(
			await input.cipher.decrypt(encrypted),
			input.code,
			input.nowMilliseconds,
		);
		if (
			step !== null &&
			(await input.repository.consumeTimeStep({
				userId: input.userId,
				timeStep: step,
			}))
		)
			return "totp" as const;
	}
	if (
		input.allowRecovery &&
		(await input.repository.consumeRecoveryCode({
			userId: input.userId,
			codeHash: await hashRecoveryCode(input.code),
			consumedAt: input.nowIso as never,
		}))
	)
		return "recovery" as const;
	await input.repository.recordAttempt(input.userId, input.nowIso as never);
	return "invalid" as const;
};
