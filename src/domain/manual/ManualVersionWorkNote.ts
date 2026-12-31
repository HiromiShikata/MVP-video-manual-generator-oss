import type { ManualId, WorkNoteId } from "../shared/ids";
import type { ManualDraft } from "./ManualDraft";

export interface ManualVersionWorkNote {
	manualId: ManualId;
	manualVersionNumber: number;
	workNoteId: WorkNoteId;
}

export const createManualVersionWorkNotes = (input: {
	manualId: ManualId;
	manualVersionNumber: number;
	manualDraft: ManualDraft;
}): ManualVersionWorkNote[] => {
	const citedWorkNoteIds = new Set<WorkNoteId>();
	for (const step of input.manualDraft.steps)
		for (const workNoteId of step.citedWorkNoteIds)
			citedWorkNoteIds.add(workNoteId);
	return [...citedWorkNoteIds].map((workNoteId) => ({
		manualId: input.manualId,
		manualVersionNumber: input.manualVersionNumber,
		workNoteId,
	}));
};
