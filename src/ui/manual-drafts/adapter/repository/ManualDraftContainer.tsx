import { useEffect, useState } from "react";
import { WorkNoteApiError } from "../../../work-notes/domain/workNoteApiError";
import {
	isManualDraftFormChanged,
	type ManualDraftForm,
	manualDraftFormOf,
	manualDraftSavePayloadOf,
	validateManualDraftForm,
} from "../../domain/manualDraftForm";
import {
	type ManualDraftActionError,
	ManualDraftPage,
} from "../presentation/ManualDraftPage";
import { publishManualDraft, saveManualDraft } from "./manualDraftApiClient";
import { useManualDraft } from "./useManualDraft";

const genericFailure = "通信に失敗しました。時間をおいてもう一度お試しください";

const actionErrorOf = (error: unknown): ManualDraftActionError =>
	error instanceof WorkNoteApiError
		? { message: error.message, availableAt: error.availableAt }
		: { message: genericFailure, availableAt: null };

export const ManualDraftContainer = ({
	manualDraftId,
}: {
	manualDraftId: string;
}) => {
	const loaded = useManualDraft(manualDraftId);
	const [form, setForm] = useState<ManualDraftForm | null>(null);
	const [savedForm, setSavedForm] = useState<ManualDraftForm | null>(null);
	const [saving, setSaving] = useState(false);
	const [saved, setSaved] = useState(false);
	const [publishing, setPublishing] = useState(false);
	const [publishDialogOpen, setPublishDialogOpen] = useState(false);
	const [actionError, setActionError] = useState<ManualDraftActionError | null>(
		null,
	);
	const draft = loaded.draft;

	useEffect(() => {
		if (draft === null) return;
		const initial = manualDraftFormOf(draft);
		setForm(initial);
		setSavedForm(initial);
	}, [draft]);

	const dirty =
		form !== null &&
		savedForm !== null &&
		isManualDraftFormChanged(form, savedForm);

	useEffect(() => {
		if (!dirty) return;
		const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
			event.preventDefault();
		};
		window.addEventListener("beforeunload", warnBeforeLeaving);
		return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
	}, [dirty]);

	const updateForm = (
		update: (previous: ManualDraftForm) => ManualDraftForm,
	) => {
		setSaved(false);
		setForm((previous) => (previous === null ? previous : update(previous)));
	};

	return (
		<ManualDraftPage
			status={loaded.status}
			failureMessage={loaded.failureMessage}
			draft={draft}
			form={form}
			dirty={dirty}
			problems={form === null ? [] : validateManualDraftForm(form)}
			saving={saving}
			saved={saved}
			publishing={publishing}
			actionError={actionError}
			publishDialogOpen={publishDialogOpen}
			workListHref={
				draft === null
					? "/work-notes"
					: `/work-notes?workId=${encodeURIComponent(draft.workId)}`
			}
			onChangePrerequisitesText={(text) =>
				updateForm((previous) => ({ ...previous, prerequisitesText: text }))
			}
			onChangeStepTitle={(stepIndex, text) =>
				updateForm((previous) => ({
					...previous,
					steps: previous.steps.map((step, index) =>
						index === stepIndex ? { ...step, stepTitle: text } : step,
					),
				}))
			}
			onChangeStepBody={(stepIndex, text) =>
				updateForm((previous) => ({
					...previous,
					steps: previous.steps.map((step, index) =>
						index === stepIndex ? { ...step, stepBody: text } : step,
					),
				}))
			}
			onChangeCompletionCriteriaText={(text) =>
				updateForm((previous) => ({
					...previous,
					completionCriteriaText: text,
				}))
			}
			onSave={() => {
				if (form === null) return;
				setSaving(true);
				setSaved(false);
				setActionError(null);
				saveManualDraft(manualDraftId, manualDraftSavePayloadOf(form))
					.then((savedDraft) => {
						const nextForm = manualDraftFormOf(savedDraft);
						loaded.setDraft(savedDraft);
						setForm(nextForm);
						setSavedForm(nextForm);
						setSaved(true);
					})
					.catch((error: unknown) => setActionError(actionErrorOf(error)))
					.finally(() => setSaving(false));
			}}
			onOpenPublishDialog={() => setPublishDialogOpen(true)}
			onClosePublishDialog={() => setPublishDialogOpen(false)}
			onConfirmPublish={() => {
				setPublishing(true);
				setActionError(null);
				publishManualDraft(manualDraftId)
					.then(({ manualId }) => {
						window.location.assign(`/manuals/${encodeURIComponent(manualId)}`);
					})
					.catch((error: unknown) => {
						setPublishing(false);
						setPublishDialogOpen(false);
						setActionError(actionErrorOf(error));
					});
			}}
		/>
	);
};
