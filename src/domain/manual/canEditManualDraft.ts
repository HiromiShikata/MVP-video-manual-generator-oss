import type { User } from "../user/User";
import { isManualDraftActiveCreator } from "./isManualDraftActiveCreator";
import type { ManualDraft } from "./ManualDraft";

export const canEditManualDraft = (input: {
	viewer: User;
	draft: ManualDraft;
}): boolean =>
	input.draft.publishedAt === null && isManualDraftActiveCreator(input);
