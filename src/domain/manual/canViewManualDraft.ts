import type { User } from "../user/User";
import { canViewManual } from "./canViewManual";
import type { ManualDraft } from "./ManualDraft";

export const canViewManualDraft = (input: {
	viewer: User;
	draft: ManualDraft;
}): boolean => {
	if (input.draft.publishedAt !== null)
		return canViewManual({
			viewer: input.viewer,
			manualTenantId: input.draft.tenantId,
		});
	if (
		input.viewer.accountStatus !== "active" ||
		input.viewer.tenantId !== input.draft.tenantId
	)
		return false;
	return input.viewer.userId === input.draft.createdByUserId;
};
