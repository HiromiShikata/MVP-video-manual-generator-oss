import type { ManualDraftId, TenantId } from "../shared/ids";
import type { ManualDraft } from "./ManualDraft";

export interface ManualDraftRepository {
	listManualDraftsByWork(input: {
		tenantId: TenantId;
		workId: string;
	}): Promise<ManualDraft[]>;
	findManualDraftById(input: {
		tenantId: TenantId;
		manualDraftId: ManualDraftId;
	}): Promise<ManualDraft | null>;
	saveManualDraft(input: { manualDraft: ManualDraft }): Promise<void>;
}
