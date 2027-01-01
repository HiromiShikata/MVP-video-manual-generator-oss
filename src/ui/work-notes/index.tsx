import { WorkNoteEditorContainer } from "./adapter/repository/WorkNoteEditorContainer";
import { WorkNotesContainer } from "./adapter/repository/WorkNotesContainer";

export const WorkNotesScreen = ({ detailId }: { detailId: string | null }) =>
	detailId === "new" ? <WorkNoteEditorContainer /> : <WorkNotesContainer />;
