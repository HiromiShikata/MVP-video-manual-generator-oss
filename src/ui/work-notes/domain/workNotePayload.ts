export type WorkNoteInputKind = "text" | "voice";

export type WorkNoteResponse = {
	workNoteId: string;
	workId: string;
	workName: string;
	authorUserId: string;
	authorDisplayName: string;
	inputKind: WorkNoteInputKind;
	noteText: string;
	createdAt: string;
};

export type WorkNoteWorkOrigin = "recordingAnalysis" | "userRegistration";

export type WorkNoteWorkResponse = {
	workId: string;
	workName: string;
	workOrigin: WorkNoteWorkOrigin;
	workNoteCount: number;
	manualId: string | null;
	manualDraftId: string | null;
};

export type WorkNoteWorksResponse = { works: WorkNoteWorkResponse[] };

export type WorkNotesResponse = { workNotes: WorkNoteResponse[] };
