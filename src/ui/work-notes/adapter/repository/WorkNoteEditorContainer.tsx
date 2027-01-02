import { useState } from "react";
import type { WorkNoteInputKind } from "../../domain/workNotePayload";
import {
	WorkNoteEditorPage,
	type WorkNoteTargetMode,
} from "../presentation/WorkNoteEditorPage";
import { useWorkNoteVoiceRecorder } from "./useWorkNoteVoiceRecorder";
import { useWorkNoteWorks } from "./useWorkNoteWorks";
import {
	createWorkNote,
	transcribeWorkNoteVoice,
	type WorkNoteTarget,
} from "./workNoteApiClient";

const toError = (error: unknown): Error =>
	error instanceof Error ? error : new Error(String(error));

export const WorkNoteEditorContainer = () => {
	const worksState = useWorkNoteWorks();
	const recorder = useWorkNoteVoiceRecorder();
	const [targetMode, setTargetMode] = useState<WorkNoteTargetMode>("existing");
	const [selectedWorkId, setSelectedWorkId] = useState("");
	const [newWorkName, setNewWorkName] = useState("");
	const [noteText, setNoteText] = useState("");
	const [inputKind, setInputKind] = useState<WorkNoteInputKind>("text");
	const [voiceTranscribing, setVoiceTranscribing] = useState(false);
	const [voiceError, setVoiceError] = useState<Error | null>(null);
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState<Error | null>(null);

	const target: WorkNoteTarget | null =
		targetMode === "existing"
			? selectedWorkId === ""
				? null
				: { workId: selectedWorkId }
			: newWorkName.trim() === ""
				? null
				: { newWorkName: newWorkName.trim() };
	const canSave = target !== null && noteText.trim() !== "";

	const stopVoiceRecording = async () => {
		const audio = await recorder.stop();
		if (audio === null || audio.size === 0) return;
		setVoiceTranscribing(true);
		setVoiceError(null);
		try {
			const transcriptText = await transcribeWorkNoteVoice(audio);
			setNoteText(transcriptText);
			setInputKind("voice");
		} catch (error) {
			setVoiceError(toError(error));
		} finally {
			setVoiceTranscribing(false);
		}
	};

	return (
		<WorkNoteEditorPage
			works={worksState.works}
			targetMode={targetMode}
			selectedWorkId={selectedWorkId}
			newWorkName={newWorkName}
			noteText={noteText}
			voiceRecording={recorder.recording}
			voiceTranscribing={voiceTranscribing}
			voiceError={voiceError ?? recorder.error}
			saving={saving}
			saveError={saveError}
			canSave={canSave}
			onChangeTargetMode={setTargetMode}
			onChangeSelectedWorkId={setSelectedWorkId}
			onChangeNewWorkName={setNewWorkName}
			onChangeNoteText={setNoteText}
			onStartVoiceRecording={() => {
				void recorder.start();
			}}
			onStopVoiceRecording={() => {
				void stopVoiceRecording();
			}}
			onSave={() => {
				if (target === null) return;
				setSaving(true);
				setSaveError(null);
				createWorkNote(target, { inputKind, noteText: noteText.trim() })
					.then((workNote) => {
						window.location.assign(
							`/work-notes?workId=${encodeURIComponent(workNote.workId)}`,
						);
					})
					.catch((error: unknown) => {
						setSaving(false);
						setSaveError(toError(error));
					});
			}}
			onCancel={() => window.location.assign("/work-notes")}
		/>
	);
};
