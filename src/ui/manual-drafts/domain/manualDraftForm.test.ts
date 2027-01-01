import { describe, expect, it } from "vitest";
import type { WorkNoteResponse } from "../../work-notes/domain/workNotePayload";
import {
	isManualDraftFormChanged,
	type ManualDraftForm,
	manualDraftFormOf,
	manualDraftSavePayloadOf,
	validateManualDraftForm,
} from "./manualDraftForm";
import type { ManualDraftResponse } from "./manualDraftPayload";

const note = (workNoteId: string): WorkNoteResponse => ({
	workNoteId,
	workId: "work-sample",
	workName: "架空の業務",
	authorUserId: "user-sample",
	authorDisplayName: "架空 利用者",
	inputKind: "text",
	noteText: "架空のメモ",
	createdAt: "2027-01-01T00:00:00.000Z",
});

const draft: ManualDraftResponse = {
	manualDraftId: "draft-sample",
	workId: "work-sample",
	workName: "架空の業務",
	createdByUserId: "user-sample",
	createdAt: "2027-01-01T00:00:00.000Z",
	publishedAt: null,
	prerequisites: [],
	steps: [
		{
			stepNumber: 1,
			stepTitle: "架空の手順 1",
			stepBody: "架空の本文 1",
			workNotes: [note("note-1"), note("note-2")],
		},
		{
			stepNumber: 2,
			stepTitle: "架空の手順 2",
			stepBody: "架空の本文 2",
			workNotes: [note("note-3")],
		},
	],
	completionCriteria: ["架空の完了の条件"],
};

const formWith = (patch: Partial<ManualDraftForm>): ManualDraftForm => ({
	...manualDraftFormOf(draft),
	...patch,
});

describe("validateManualDraftForm", () => {
	it.each<{
		name: string;
		form: ManualDraftForm;
		expected: ReturnType<typeof validateManualDraftForm>;
	}>([
		{
			name: "accepts a form with steps and completion criteria and no prerequisites",
			form: manualDraftFormOf(draft),
			expected: [],
		},
		{
			name: "rejects a form without steps",
			form: formWith({ steps: [] }),
			expected: [{ code: "stepsEmpty" }],
		},
		{
			name: "rejects a blank step title and names the step",
			form: formWith({
				steps: [{ ...draft.steps[0], stepTitle: "  " }, draft.steps[1]],
			}),
			expected: [{ code: "stepTitleEmpty", stepIndex: 0 }],
		},
		{
			name: "rejects a blank step body",
			form: formWith({
				steps: [draft.steps[0], { ...draft.steps[1], stepBody: "" }],
			}),
			expected: [{ code: "stepBodyEmpty", stepIndex: 1 }],
		},
		{
			name: "rejects completion criteria that are all blank",
			form: formWith({ completionCriteriaText: " \n " }),
			expected: [{ code: "completionCriteriaEmpty" }],
		},
	])("$name", ({ form, expected }) => {
		expect(validateManualDraftForm(form)).toEqual(expected);
	});
});

describe("manualDraftSavePayloadOf", () => {
	it.each<{
		name: string;
		form: ManualDraftForm;
		expected: ReturnType<typeof manualDraftSavePayloadOf>;
	}>([
		{
			name: "drops blank lines and trims the text fields",
			form: formWith({
				prerequisitesText: " 架空の前提 A \n\n  \n架空の前提 B ",
				completionCriteriaText: "架空の完了の条件\n ",
			}),
			expected: {
				prerequisites: ["架空の前提 A", "架空の前提 B"],
				steps: [
					{
						stepTitle: "架空の手順 1",
						stepBody: "架空の本文 1",
						workNoteIds: ["note-1", "note-2"],
					},
					{
						stepTitle: "架空の手順 2",
						stepBody: "架空の本文 2",
						workNoteIds: ["note-3"],
					},
				],
				completionCriteria: ["架空の完了の条件"],
			},
		},
		{
			name: "sends an empty prerequisites list when the note has none",
			form: manualDraftFormOf(draft),
			expected: {
				prerequisites: [],
				steps: [
					{
						stepTitle: "架空の手順 1",
						stepBody: "架空の本文 1",
						workNoteIds: ["note-1", "note-2"],
					},
					{
						stepTitle: "架空の手順 2",
						stepBody: "架空の本文 2",
						workNoteIds: ["note-3"],
					},
				],
				completionCriteria: ["架空の完了の条件"],
			},
		},
	])("$name", ({ form, expected }) => {
		expect(manualDraftSavePayloadOf(form)).toEqual(expected);
	});
});

describe("isManualDraftFormChanged", () => {
	it.each<{ name: string; form: ManualDraftForm; expected: boolean }>([
		{
			name: "is unchanged right after loading",
			form: manualDraftFormOf(draft),
			expected: false,
		},
		{
			name: "is changed when a step title is edited",
			form: formWith({
				steps: [
					{ ...draft.steps[0], stepTitle: "架空の別の手順" },
					draft.steps[1],
				],
			}),
			expected: true,
		},
		{
			name: "is changed when a prerequisite is added",
			form: formWith({ prerequisitesText: "架空の前提" }),
			expected: true,
		},
	])("$name", ({ form, expected }) => {
		expect(isManualDraftFormChanged(form, manualDraftFormOf(draft))).toBe(
			expected,
		);
	});
});
