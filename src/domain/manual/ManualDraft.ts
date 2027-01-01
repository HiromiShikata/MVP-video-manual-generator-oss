import type {
	ManualDraftId,
	TenantId,
	UserId,
	WorkNoteId,
} from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { WorkNote } from "../work/WorkNote";

export interface ManualDraftStep {
	stepNumber: number;
	stepTitle: string;
	stepBody: string;
	citedWorkNoteIds: WorkNoteId[];
}

export interface ManualDraft {
	manualDraftId: ManualDraftId;
	workId: string;
	tenantId: TenantId;
	createdByUserId: UserId;
	createdAt: UtcIso8601;
	publishedAt: UtcIso8601 | null;
	publishedManualId?: string;
	publishedManualVersionNumber?: number;
	prerequisites: string[];
	steps: ManualDraftStep[];
	completionCriteria: string[];
	status: "draft";
}

export interface ManualDraftStepInput {
	stepTitle: string;
	stepBody: string;
	citedWorkNoteIds: WorkNoteId[];
}

export type ManualDraftCreationResult =
	| { status: "ok"; manualDraft: ManualDraft }
	| {
			status: "error";
			reason:
				| "emptyPrerequisite"
				| "noSteps"
				| "emptyStepTitle"
				| "emptyStepBody"
				| "stepWithoutCitation"
				| "citedWorkNoteNotInWork"
				| "noCompletionCriteria"
				| "emptyCompletionCriterion";
	  };

const isBlank = (value: string): boolean => value.trim() === "";

export const createManualDraft = (input: {
	manualDraftId: ManualDraftId;
	workId: string;
	tenantId: TenantId;
	createdByUserId: UserId;
	createdAt: UtcIso8601;
	prerequisites: string[];
	steps: ManualDraftStepInput[];
	completionCriteria: string[];
	sourceWorkNotes: WorkNote[];
}): ManualDraftCreationResult => {
	if (input.prerequisites.some(isBlank))
		return { status: "error", reason: "emptyPrerequisite" };
	if (input.steps.length === 0) return { status: "error", reason: "noSteps" };
	if (input.completionCriteria.length === 0)
		return { status: "error", reason: "noCompletionCriteria" };
	if (input.completionCriteria.some(isBlank))
		return { status: "error", reason: "emptyCompletionCriterion" };

	const workNoteIdsOfWork = new Set(
		input.sourceWorkNotes
			.filter(
				(workNote) =>
					workNote.workId === input.workId &&
					workNote.tenantId === input.tenantId,
			)
			.map((workNote) => workNote.workNoteId),
	);

	const steps: ManualDraftStep[] = [];
	for (const [index, step] of input.steps.entries()) {
		if (isBlank(step.stepTitle))
			return { status: "error", reason: "emptyStepTitle" };
		if (isBlank(step.stepBody))
			return { status: "error", reason: "emptyStepBody" };
		if (step.citedWorkNoteIds.length === 0)
			return { status: "error", reason: "stepWithoutCitation" };
		if (
			step.citedWorkNoteIds.some(
				(workNoteId) => !workNoteIdsOfWork.has(workNoteId),
			)
		)
			return { status: "error", reason: "citedWorkNoteNotInWork" };
		steps.push({
			stepNumber: index + 1,
			stepTitle: step.stepTitle.trim(),
			stepBody: step.stepBody.trim(),
			citedWorkNoteIds: step.citedWorkNoteIds,
		});
	}

	return {
		status: "ok",
		manualDraft: {
			manualDraftId: input.manualDraftId,
			workId: input.workId,
			tenantId: input.tenantId,
			createdByUserId: input.createdByUserId,
			createdAt: input.createdAt,
			publishedAt: null,
			prerequisites: input.prerequisites.map((item) => item.trim()),
			steps,
			completionCriteria: input.completionCriteria.map((item) => item.trim()),
			status: "draft",
		},
	};
};
