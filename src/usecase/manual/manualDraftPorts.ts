import type { WorkNoteId } from "../../domain/shared/ids";

export type ManualDraftWriterInput = {
	workName: string;
	workNotes: { workNoteId: WorkNoteId; noteText: string }[];
};

export type ManualDraftWriterOutput = {
	prerequisites: string[];
	steps: {
		stepTitle: string;
		stepBody: string;
		citedWorkNoteIds: WorkNoteId[];
	}[];
	completionCriteria: string[];
};

export interface ManualDraftWriter {
	writeManualDraft(
		input: ManualDraftWriterInput,
	): Promise<ManualDraftWriterOutput>;
}
