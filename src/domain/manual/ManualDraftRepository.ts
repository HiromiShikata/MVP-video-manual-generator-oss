import type { ManualDraftId, ManualId, TenantId } from "../shared/ids";
import type { ManualDraft } from "./ManualDraft";

export interface PublishedNoteBasedManualStep {
	tenantId: TenantId;
	manualId: ManualId;
	manualVersionNumber: number;
	stepNumber: number;
	stepTitle: string;
	workId: string;
}

export interface ManualDraftRepository {
	listPublishedNoteBasedManualSteps(input: {
		tenantId: TenantId;
	}): Promise<PublishedNoteBasedManualStep[]>;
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
