import type { TotpRepository } from "../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
import { generateTotpSecret } from "../../domain/totp/totp";
import type { User } from "../../domain/user/User";
const token = () =>
	btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
const hash = async (value: string) =>
	Array.from(
		new Uint8Array(
			await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
		),
		(byte) => byte.toString(16).padStart(2, "0"),
	).join("");
export const totpLoginChallengeCreate = async (input: {
	user: User;
	repository: TotpRepository;
	cipher: TotpSecretCipher;
	now: string;
}) => {
	const enrolledSecret = await input.repository.findCredential(
		input.user.userId,
	);
	const required = await input.repository.findTenantRequired(
		input.user.tenantId,
	);
	if (enrolledSecret === null && !required) return null;
	const secret = enrolledSecret === null ? generateTotpSecret() : null;
	const challengeToken = token();
	await input.repository.createChallenge({
		challengeHash: await hash(challengeToken),
		userId: input.user.userId,
		step: secret === null ? "totpCode" : "totpEnrollment",
		encryptedSecret:
			secret === null ? null : await input.cipher.encrypt(secret),
		createdAt: input.now as never,
	});
	return secret === null
		? { step: "totpCode" as const, challengeToken }
		: {
				step: "totpEnrollment" as const,
				challengeToken,
				secret: undefined,
				otpauthUri: undefined,
			};
};
export const totpChallengeHash = hash;
