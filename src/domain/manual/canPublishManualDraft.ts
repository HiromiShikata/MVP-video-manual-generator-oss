import type { User } from "../user/User";
import { canEditManualDraft } from "./canEditManualDraft";
import type { ManualDraft } from "./ManualDraft";

export const canPublishManualDraft = (input: {
	viewer: User;
	draft: ManualDraft;
}): boolean => canEditManualDraft(input);
