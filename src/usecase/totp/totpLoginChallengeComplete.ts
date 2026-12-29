import type { TotpRepository } from "../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
import {
	generateRecoveryCodes,
	hashRecoveryCode,
} from "../../domain/totp/recoveryCode";
import { findMatchingTotpTimeStep } from "../../domain/totp/totp";
import type { User } from "../../domain/user/User";
import { totpCodeVerify } from "./totpCodeVerify";
import { totpChallengeHash } from "./totpLoginChallengeCreate";

export const totpLoginChallengeComplete = async (input: {
	challengeToken: string;
	code: string;
	user: User;
	repository: TotpRepository;
	cipher: TotpSecretCipher;
	nowMilliseconds: number;
	now: string;
}) => {
	const challenge = await input.repository.findChallenge(
		await totpChallengeHash(input.challengeToken),
	);
	if (
		challenge === null ||
		input.nowMilliseconds - Date.parse(challenge.createdAt) > 300_000
	)
		return { kind: "expired" as const };
	if (challenge.step === "totpEnrollment") {
		const since = new Date(
			input.nowMilliseconds - 15 * 60_000,
		).toISOString() as never;
		if (
			(await input.repository.countRecentAttempts(input.user.userId, since)) >=
			5
		)
			return { kind: "blocked" as const };
		if (challenge.enrollmentCodeAcceptedAt == null)
			return { kind: "invalidEnrollmentCode" as const };
		if (challenge.encryptedSecret === null) return { kind: "expired" as const };
		const secret = await input.cipher.decrypt(challenge.encryptedSecret);
		const step = await findMatchingTotpTimeStep(
			secret,
			input.code,
			input.nowMilliseconds,
		);
		if (step === null) {
			await input.repository.recordAttempt(
				input.user.userId,
				input.now as never,
			);
			return { kind: "invalid" as const };
		}
		if (
			!(await input.repository.consumeTimeStep({
				userId: input.user.userId,
				timeStep: step,
			}))
		)
			return { kind: "invalid" as const };
		const recoveryCodes = generateRecoveryCodes();
		if (
			!(await input.repository.consumeChallenge(
				challenge.challengeHash,
				input.now as never,
			))
		)
			return { kind: "expired" as const };
		await input.repository.saveEnrollment({
			userId: input.user.userId,
			encryptedSecret: challenge.encryptedSecret,
			recoveryCodeHashes: await Promise.all(
				recoveryCodes.map(hashRecoveryCode),
			),
		});
		return { kind: "success" as const, recoveryCodes };
	}
	const result = await totpCodeVerify({
		userId: input.user.userId,
		code: input.code,
		allowRecovery: true,
		repository: input.repository,
		cipher: input.cipher,
		nowMilliseconds: input.nowMilliseconds,
		nowIso: input.now,
	});
	if (result === "blocked") return { kind: "blocked" as const };
	if (result === "invalid") return { kind: "invalid" as const };
	if (
		!(await input.repository.consumeChallenge(
			challenge.challengeHash,
			input.now as never,
		))
	)
		return { kind: "expired" as const };
	return { kind: "success" as const, recoveryCodes: [] };
};
