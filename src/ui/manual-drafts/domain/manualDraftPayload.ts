import type { WorkNoteResponse } from "../../work-notes/domain/workNotePayload";

export type ManualDraftStepResponse = {
	stepNumber: number;
	stepTitle: string;
	stepBody: string;
	workNotes: WorkNoteResponse[];
};

export type ManualDraftResponse = {
	manualDraftId: string;
	workId: string;
	workName: string;
	createdByUserId: string;
	createdAt: string;
	publishedAt: string | null;
	prerequisites: string[];
	steps: ManualDraftStepResponse[];
	completionCriteria: string[];
};

export type ManualDraftSaveStep = {
	stepTitle: string;
	stepBody: string;
	workNoteIds: string[];
};

export type ManualDraftSavePayload = {
	prerequisites: string[];
	steps: ManualDraftSaveStep[];
	completionCriteria: string[];
};

export type ManualDraftPublishResponse = {
	manualId: string;
	manualVersionNumber: number;
};
