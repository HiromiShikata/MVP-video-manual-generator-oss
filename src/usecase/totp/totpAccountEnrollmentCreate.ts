import type { TotpRepository } from "../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
import { buildTotpAuthUri, generateTotpSecret } from "../../domain/totp/totp";
import type { User } from "../../domain/user/User";
import { totpChallengeHash } from "./totpLoginChallengeCreate";

const challengeToken = () =>
	btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));

export const totpAccountEnrollmentCreate = async (input: {
	user: User;
	repository: TotpRepository;
	cipher: TotpSecretCipher;
	now: string;
}) => {
	if ((await input.repository.findCredential(input.user.userId)) !== null)
		return { kind: "alreadyEnrolled" as const };
	const secret = generateTotpSecret();
	await input.repository.createChallenge({
		challengeHash: await totpChallengeHash(challengeToken()),
		userId: input.user.userId,
		step: "accountEnrollment",
		encryptedSecret: await input.cipher.encrypt(secret),
		createdAt: input.now as never,
	});
	return {
		kind: "created" as const,
		secret,
		otpauthUri: buildTotpAuthUri({
			issuer: "MVP Video Manual Generator",
			accountName: input.user.loginEmail,
			secretBase32: secret,
		}),
	};
};
