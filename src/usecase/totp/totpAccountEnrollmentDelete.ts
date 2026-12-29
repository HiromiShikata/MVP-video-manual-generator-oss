import type { TotpRepository } from "../../domain/totp/TotpRepository";
import type { TotpSecretCipher } from "../../domain/totp/TotpSecretCipher";
import type { User } from "../../domain/user/User";
import { totpCodeVerify } from "./totpCodeVerify";

export const totpAccountEnrollmentDelete = async (input: {
	user: User;
	repository: TotpRepository;
	cipher: TotpSecretCipher;
	code: string;
	nowMilliseconds: number;
	now: string;
}) => {
	if ((await input.repository.findCredential(input.user.userId)) === null)
		return "notEnrolled" as const;
	if (await input.repository.findTenantRequired(input.user.tenantId))
		return "required" as const;
	const result = await totpCodeVerify({
		userId: input.user.userId,
		code: input.code,
		allowRecovery: true,
		repository: input.repository,
		cipher: input.cipher,
		nowMilliseconds: input.nowMilliseconds,
		nowIso: input.now,
	});
	if (result === "blocked") return "blocked" as const;
	if (result === "invalid") return "invalid" as const;
	await input.repository.deleteEnrollment(input.user.userId);
	return "deleted" as const;
};
