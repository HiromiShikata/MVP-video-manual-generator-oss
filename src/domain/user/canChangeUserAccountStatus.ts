import type { TenantId, UserId } from "../shared/ids";
import type { AccountStatus, User } from "./User";

export type UserAccountStatusChangeDenialReason =
	"self" | "lastActiveOwner" | "otherTenant";

export type UserAccountStatusChangeDecision =
	| { allowed: true }
	| { allowed: false; reason: UserAccountStatusChangeDenialReason };

export const canChangeUserAccountStatus = (input: {
	actor: { userId: UserId; tenantId: TenantId };
	target: User;
	nextStatus: AccountStatus;
	activeOwnerUserIds: UserId[];
}): UserAccountStatusChangeDecision => {
	if (input.target.tenantId !== input.actor.tenantId)
		return { allowed: false, reason: "otherTenant" };
	if (input.nextStatus === "active") return { allowed: true };
	if (input.target.userId === input.actor.userId)
		return { allowed: false, reason: "self" };
	if (
		input.activeOwnerUserIds.length === 1 &&
		input.activeOwnerUserIds[0] === input.target.userId
	)
		return { allowed: false, reason: "lastActiveOwner" };
	return { allowed: true };
};
