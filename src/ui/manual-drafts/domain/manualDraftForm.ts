import type { WorkNoteResponse } from "../../work-notes/domain/workNotePayload";
import type {
	ManualDraftResponse,
	ManualDraftSavePayload,
} from "./manualDraftPayload";

export type ManualDraftFormStep = {
	stepTitle: string;
	stepBody: string;
	workNotes: WorkNoteResponse[];
};

export type ManualDraftForm = {
	prerequisitesText: string;
	steps: ManualDraftFormStep[];
	completionCriteriaText: string;
};

export type ManualDraftFormProblem =
	| { code: "stepsEmpty" }
	| { code: "stepTitleEmpty"; stepIndex: number }
	| { code: "stepBodyEmpty"; stepIndex: number }
	| { code: "completionCriteriaEmpty" };

const linesOf = (text: string): string[] =>
	text
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "");

export const manualDraftFormOf = (
	draft: ManualDraftResponse,
): ManualDraftForm => ({
	prerequisitesText: draft.prerequisites.join("\n"),
	steps: draft.steps.map((step) => ({
		stepTitle: step.stepTitle,
		stepBody: step.stepBody,
		workNotes: step.workNotes,
	})),
	completionCriteriaText: draft.completionCriteria.join("\n"),
});

export const manualDraftSavePayloadOf = (
	form: ManualDraftForm,
): ManualDraftSavePayload => ({
	prerequisites: linesOf(form.prerequisitesText),
	steps: form.steps.map((step) => ({
		stepTitle: step.stepTitle.trim(),
		stepBody: step.stepBody.trim(),
		workNoteIds: step.workNotes.map((note) => note.workNoteId),
	})),
	completionCriteria: linesOf(form.completionCriteriaText),
});

export const validateManualDraftForm = (
	form: ManualDraftForm,
): ManualDraftFormProblem[] => {
	const problems: ManualDraftFormProblem[] = [];
	if (form.steps.length === 0) problems.push({ code: "stepsEmpty" });
	form.steps.forEach((step, stepIndex) => {
		if (step.stepTitle.trim() === "")
			problems.push({ code: "stepTitleEmpty", stepIndex });
		if (step.stepBody.trim() === "")
			problems.push({ code: "stepBodyEmpty", stepIndex });
	});
	if (linesOf(form.completionCriteriaText).length === 0)
		problems.push({ code: "completionCriteriaEmpty" });
	return problems;
};

export const isManualDraftFormChanged = (
	form: ManualDraftForm,
	savedForm: ManualDraftForm,
): boolean =>
	JSON.stringify(manualDraftSavePayloadOf(form)) !==
	JSON.stringify(manualDraftSavePayloadOf(savedForm));
