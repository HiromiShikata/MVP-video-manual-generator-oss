import type { TenantId, UserId } from "../../domain/shared/ids";
import type { TotpRepository } from "../../domain/totp/TotpRepository";

export const totpTenantSecurityUpdate = async (input: {
	tenantId: TenantId;
	ownerUserId: UserId;
	required: boolean;
	repository: TotpRepository;
}) => {
	if (
		input.required &&
		(await input.repository.findCredential(input.ownerUserId)) === null
	)
		return "ownerNotEnrolled" as const;
	await input.repository.setTenantRequired(input.tenantId, input.required);
	if (input.required)
		await input.repository.deleteSessionsForUsersWithoutTotp(input.tenantId);
	return "updated" as const;
};
