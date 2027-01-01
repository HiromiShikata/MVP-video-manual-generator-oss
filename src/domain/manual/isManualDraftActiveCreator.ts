import type { User } from "../user/User";
import type { ManualDraft } from "./ManualDraft";

export const isManualDraftActiveCreator = (input: {
	viewer: User;
	draft: ManualDraft;
}): boolean =>
	input.viewer.accountStatus === "active" &&
	input.viewer.tenantId === input.draft.tenantId &&
	input.viewer.userId === input.draft.createdByUserId;
