import { describe, expect, it } from "vitest";
import type {
	ManualDraftId,
	ManualId,
	TenantId,
	UserId,
	WorkNoteId,
} from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { WorkNote } from "../work/WorkNote";
import { createManualDraft, type ManualDraftStepInput } from "./ManualDraft";
import { createManualVersionWorkNotes } from "./ManualVersionWorkNote";

const tenantId = "tenant-1" as TenantId;
const createdAt = "2026-12-31T00:00:00.000Z" as UtcIso8601;

const note = (id: string, workId: string): WorkNote => ({
	workNoteId: id as WorkNoteId,
	workId,
	tenantId,
	authorUserId: "user-1" as UserId,
	inputKind: "text",
	noteText: "note",
	createdAt,
});

const otherTenantNote: WorkNote = {
	...note("tenant-two", "work-1"),
	tenantId: "tenant-2" as TenantId,
};

const sourceWorkNotes = [
	note("n1", "work-1"),
	note("n2", "work-1"),
	note("other", "work-2"),
	otherTenantNote,
];

const openStep: ManualDraftStepInput = {
	stepTitle: "Open",
	stepBody: "Open the panel",
	citedWorkNoteIds: ["n1" as WorkNoteId],
};
const saveStep: ManualDraftStepInput = {
	stepTitle: "Save",
	stepBody: "Save the file",
	citedWorkNoteIds: ["n1" as WorkNoteId, "n2" as WorkNoteId],
};
const validSteps: ManualDraftStepInput[] = [openStep, saveStep];

const baseInput = {
	manualDraftId: "draft-1" as ManualDraftId,
	workId: "work-1",
	tenantId,
	createdByUserId: "user-1" as UserId,
	createdAt,
	prerequisites: ["Login is done"],
	steps: validSteps,
	completionCriteria: ["File is saved"],
	sourceWorkNotes,
};

describe("createManualDraft", () => {
	it("builds a draft with numbered steps and draft status", () => {
		const result = createManualDraft(baseInput);
		expect(result.status).toBe("ok");
		if (result.status !== "ok") return;
		expect(result.manualDraft.status).toBe("draft");
		expect(result.manualDraft.steps.map((step) => step.stepNumber)).toEqual([
			1, 2,
		]);
	});

	it("records the creator and leaves publishedAt null until publication", () => {
		const result = createManualDraft(baseInput);
		expect(result.status).toBe("ok");
		if (result.status !== "ok") return;
		expect(result.manualDraft.createdByUserId).toBe("user-1");
		expect(result.manualDraft.publishedAt).toBeNull();
	});

	it("accepts a draft with zero prerequisites when notes give none", () => {
		const result = createManualDraft({ ...baseInput, prerequisites: [] });
		expect(result).toMatchObject({
			status: "ok",
			manualDraft: { prerequisites: [] },
		});
	});

	it.each([
		{
			name: "blank prerequisite",
			input: { prerequisites: [" "] },
			reason: "emptyPrerequisite",
		},
		{ name: "no steps", input: { steps: [] }, reason: "noSteps" },
		{
			name: "blank step title",
			input: { steps: [{ ...openStep, stepTitle: " " }] },
			reason: "emptyStepTitle",
		},
		{
			name: "blank step body",
			input: { steps: [{ ...openStep, stepBody: "" }] },
			reason: "emptyStepBody",
		},
		{
			name: "step without citation",
			input: { steps: [{ ...openStep, citedWorkNoteIds: [] }] },
			reason: "stepWithoutCitation",
		},
		{
			name: "citation from another tenant with the same work id",
			input: {
				steps: [
					{ ...openStep, citedWorkNoteIds: ["tenant-two" as WorkNoteId] },
				],
			},
			reason: "citedWorkNoteNotInWork",
		},
		{
			name: "citation from another work",
			input: {
				steps: [{ ...openStep, citedWorkNoteIds: ["other" as WorkNoteId] }],
			},
			reason: "citedWorkNoteNotInWork",
		},
		{
			name: "no completion criteria",
			input: { completionCriteria: [] },
			reason: "noCompletionCriteria",
		},
		{
			name: "blank completion criterion",
			input: { completionCriteria: [""] },
			reason: "emptyCompletionCriterion",
		},
	])("rejects $name", ({ input, reason }) => {
		expect(createManualDraft({ ...baseInput, ...input })).toEqual({
			status: "error",
			reason,
		});
	});
});

describe("createManualVersionWorkNotes", () => {
	it("lists each cited work note once, in first-cited order", () => {
		const draft = createManualDraft(baseInput);
		if (draft.status !== "ok") throw new Error("fixture must be valid");
		expect(
			createManualVersionWorkNotes({
				manualId: "manual-1" as ManualId,
				manualVersionNumber: 2,
				manualDraft: draft.manualDraft,
			}),
		).toEqual([
			{ manualId: "manual-1", manualVersionNumber: 2, workNoteId: "n1" },
			{ manualId: "manual-1", manualVersionNumber: 2, workNoteId: "n2" },
		]);
	});
});
