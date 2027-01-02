import { useState } from "react";
import { WorkNotesPage } from "../presentation/WorkNotesPage";
import { useWorkNotes } from "./useWorkNotes";
import { useWorkNoteWorks } from "./useWorkNoteWorks";
import { createManualDraft } from "./workNoteApiClient";

const selectedWorkIdFromLocation = (): string | null => {
	const workId = new URLSearchParams(window.location.search).get("workId");
	return workId === null || workId === "" ? null : workId;
};

export const WorkNotesContainer = () => {
	const worksState = useWorkNoteWorks();
	const [selectedWorkId, setSelectedWorkId] = useState<string | null>(
		selectedWorkIdFromLocation,
	);
	const notesState = useWorkNotes(selectedWorkId);
	const [manualDraftCreating, setManualDraftCreating] = useState(false);
	const [manualDraftError, setManualDraftError] = useState<Error | null>(null);
	return (
		<WorkNotesPage
			works={worksState.works}
			worksLoading={worksState.loading}
			worksError={worksState.error}
			selectedWorkId={selectedWorkId}
			notes={notesState.notes}
			notesLoading={notesState.loading}
			notesError={notesState.error}
			manualDraftCreating={manualDraftCreating}
			manualDraftError={manualDraftError}
			onSelectWork={(workId) => {
				setSelectedWorkId(workId);
				window.history.replaceState(
					{},
					"",
					`/work-notes?workId=${encodeURIComponent(workId)}`,
				);
			}}
			onWriteNote={() => window.location.assign("/work-notes/new")}
			onCreateManualDraft={() => {
				if (selectedWorkId === null) return;
				setManualDraftCreating(true);
				setManualDraftError(null);
				createManualDraft(selectedWorkId)
					.then((manualDraftId) => {
						window.location.assign(
							`/manual-drafts/${encodeURIComponent(manualDraftId)}`,
						);
					})
					.catch((error: unknown) => {
						setManualDraftCreating(false);
						setManualDraftError(
							error instanceof Error ? error : new Error(String(error)),
						);
					});
			}}
		/>
	);
};
