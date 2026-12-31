import type { Role } from "../role/Role";
import type { User } from "../user/User";
import { canWriteWorkNote } from "../work/WorkNote";
import { canViewManual } from "./canViewManual";
import type { ManualDraft } from "./ManualDraft";

export const canViewManualDraft = (input: {
	viewer: User;
	draft: ManualDraft;
	roles: Role[];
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
	return (
		input.viewer.userId === input.draft.createdByUserId ||
		canWriteWorkNote({ user: input.viewer, roles: input.roles })
	);
};
