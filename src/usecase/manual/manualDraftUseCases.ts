import { canEditManualDraft } from "../../domain/manual/canEditManualDraft";
import { canPublishManualDraft } from "../../domain/manual/canPublishManualDraft";
import { canViewManualDraft } from "../../domain/manual/canViewManualDraft";
import { createManualDocument } from "../../domain/manual/createManualDocument";
import { isManualDraftActiveCreator } from "../../domain/manual/isManualDraftActiveCreator";
import {
	createManualDraft,
	type ManualDraft,
	type ManualDraftStepInput,
} from "../../domain/manual/ManualDraft";
import type { ManualDraftRepository } from "../../domain/manual/ManualDraftRepository";
import { appendManualVersion } from "../../domain/manual/ManualVersion";
import type {
	ManualDraftId,
	ManualId,
	WorkNoteId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import {
	type CountOperationResult,
	nextUsageAvailableAt,
} from "../../domain/usage/UsageCount";
import type { User } from "../../domain/user/User";
import type { WorkNoteWithNames } from "../workNote/workNoteUseCases";
import { findNumbersNotInWorkNotes } from "./manualDraftGrounding";
import type { ManualDraftWriter } from "./manualDraftPorts";
import type { ManualRepository } from "./manualPorts";

export type ListVisibleWorkNotes = (
	viewer: User,
	workId: string,
) => Promise<
	| { status: "forbidden" }
	| { status: "workNotFound" }
	| { status: "ok"; workName: string; workNotes: WorkNoteWithNames[] }
>;

export type ManualDraftUseCaseDependencies = {
	manualDraftRepository: ManualDraftRepository;
	manualDraftWriter: ManualDraftWriter;
	manualRepository: Pick<
		ManualRepository,
		"findManualByWorkId" | "listManualVersionsByManualId"
	>;
	listVisibleWorkNotes: ListVisibleWorkNotes;
	consumeDailyOperation: (input: {
		userId: User["userId"];
		operation: "createManualDraft";
		occurredAt: UtcIso8601;
	}) => Promise<CountOperationResult>;
	newId: () => string;
	now: () => UtcIso8601;
};

export type ManualDraftWithWorkNotes = {
	manualDraft: ManualDraft;
	workName: string;
	workNotes: WorkNoteWithNames[];
};

export type ManualDraftInputError =
	| "emptyPrerequisite"
	| "noSteps"
	| "emptyStepTitle"
	| "emptyStepBody"
	| "stepWithoutCitation"
	| "citedWorkNoteNotInWork"
	| "noCompletionCriteria"
	| "emptyCompletionCriterion";

export type PublishManualDraftResult =
	| { status: "notFound" }
	| { status: "rejected"; reason: string }
	| { status: "published"; manualId: string; manualVersionNumber: number };

export type CreateManualDraftResult =
	| { status: "forbidden" }
	| { status: "workNotFound" }
	| { status: "noWorkNotes" }
	| { status: "limitReached"; availableAt: UtcIso8601 }
	| {
			status: "rejected";
			reason: ManualDraftInputError | "numberNotInWorkNotes";
	  }
	| { status: "created"; result: ManualDraftWithWorkNotes };

export const createManualDraftForViewer =
	(deps: ManualDraftUseCaseDependencies) =>
	async (viewer: User, workId: string): Promise<CreateManualDraftResult> => {
		const visible = await deps.listVisibleWorkNotes(viewer, workId);
		if (visible.status !== "ok") return { status: visible.status };
		if (visible.workNotes.length === 0) return { status: "noWorkNotes" };

		const occurredAt = deps.now();
		const counted = await deps.consumeDailyOperation({
			userId: viewer.userId,
			operation: "createManualDraft",
			occurredAt,
		});
		if (counted.status === "limitReached")
			return {
				status: "limitReached",
				availableAt: nextUsageAvailableAt(occurredAt),
			};

		const workName = visible.workName;
		const written = await deps.manualDraftWriter.writeManualDraft({
			workName,
			workNotes: visible.workNotes.map((note) => ({
				workNoteId: note.workNoteId,
				noteText: note.noteText,
			})),
		});
		const ungrounded = findNumbersNotInWorkNotes({
			draftTexts: [
				...written.prerequisites,
				...written.completionCriteria,
				...written.steps.flatMap((step) => [step.stepTitle, step.stepBody]),
			],
			workNoteTexts: visible.workNotes.map((note) => note.noteText),
		});
		if (ungrounded.length > 0)
			return { status: "rejected", reason: "numberNotInWorkNotes" };

		const creation = createManualDraft({
			manualDraftId: deps.newId() as ManualDraftId,
			workId,
			tenantId: viewer.tenantId,
			createdByUserId: viewer.userId,
			createdAt: occurredAt,
			prerequisites: written.prerequisites,
			steps: written.steps,
			completionCriteria: written.completionCriteria,
			sourceWorkNotes: visible.workNotes,
		});
		if (creation.status === "error")
			return { status: "rejected", reason: creation.reason };
		await deps.manualDraftRepository.saveManualDraft({
			manualDraft: creation.manualDraft,
		});
		return {
			status: "created",
			result: {
				manualDraft: creation.manualDraft,
				workName,
				workNotes: visible.workNotes,
			},
		};
	};

export type GetManualDraftResult =
	{ status: "notFound" } | { status: "ok"; result: ManualDraftWithWorkNotes };

const loadVisibleDraft = async (
	deps: ManualDraftUseCaseDependencies,
	viewer: User,
	manualDraftId: string,
): Promise<ManualDraft | null> => {
	const draft = await deps.manualDraftRepository.findManualDraftById({
		tenantId: viewer.tenantId,
		manualDraftId: manualDraftId as ManualDraftId,
	});
	if (draft === null || !canViewManualDraft({ viewer, draft })) return null;
	return draft;
};

export const getManualDraftForViewer =
	(deps: ManualDraftUseCaseDependencies) =>
	async (
		viewer: User,
		manualDraftId: string,
	): Promise<GetManualDraftResult> => {
		const draft = await loadVisibleDraft(deps, viewer, manualDraftId);
		if (draft === null) return { status: "notFound" };
		const visible = await deps.listVisibleWorkNotes(viewer, draft.workId);
		if (visible.status !== "ok") return { status: "notFound" };
		return {
			status: "ok",
			result: {
				manualDraft: draft,
				workName: visible.workName,
				workNotes: visible.workNotes,
			},
		};
	};

export type UpdateManualDraftResult =
	| { status: "notFound" }
	| { status: "alreadyPublished" }
	| { status: "forbidden" }
	| { status: "rejected"; reason: ManualDraftInputError }
	| { status: "ok"; result: ManualDraftWithWorkNotes };

export const updateManualDraftForViewer =
	(deps: ManualDraftUseCaseDependencies) =>
	async (
		viewer: User,
		manualDraftId: string,
		input: {
			prerequisites: string[];
			steps: {
				stepTitle: string;
				stepBody: string;
				workNoteIds: WorkNoteId[];
			}[];
			completionCriteria: string[];
		},
	): Promise<UpdateManualDraftResult> => {
		const draft = await loadVisibleDraft(deps, viewer, manualDraftId);
		if (draft === null) return { status: "notFound" };
		if (draft.publishedAt !== null) return { status: "alreadyPublished" };
		if (!canEditManualDraft({ viewer, draft })) return { status: "forbidden" };
		const visible = await deps.listVisibleWorkNotes(viewer, draft.workId);
		if (visible.status !== "ok") return { status: "notFound" };
		const steps: ManualDraftStepInput[] = input.steps.map((step) => ({
			stepTitle: step.stepTitle,
			stepBody: step.stepBody,
			citedWorkNoteIds: step.workNoteIds,
		}));
		const creation = createManualDraft({
			manualDraftId: draft.manualDraftId,
			workId: draft.workId,
			tenantId: draft.tenantId,
			createdByUserId: draft.createdByUserId,
			createdAt: draft.createdAt,
			prerequisites: input.prerequisites,
			steps,
			completionCriteria: input.completionCriteria,
			sourceWorkNotes: visible.workNotes,
		});
		if (creation.status === "error")
			return { status: "rejected", reason: creation.reason };
		await deps.manualDraftRepository.saveManualDraft({
			manualDraft: creation.manualDraft,
		});
		return {
			status: "ok",
			result: {
				manualDraft: creation.manualDraft,
				workName: visible.workName,
				workNotes: visible.workNotes,
			},
		};
	};

export const publishManualDraftForViewer =
	(deps: ManualDraftUseCaseDependencies) =>
	async (
		viewer: User,
		manualDraftId: string,
	): Promise<PublishManualDraftResult> => {
		const draft = await deps.manualDraftRepository.findManualDraftById({
			tenantId: viewer.tenantId,
			manualDraftId: manualDraftId as ManualDraftId,
		});
		if (draft === null) return { status: "notFound" };
		if (draft.publishedAt !== null) {
			if (!isManualDraftActiveCreator({ viewer, draft }))
				return { status: "notFound" };
			const { publishedManualId, publishedManualVersionNumber } = draft;
			if (
				publishedManualId === undefined ||
				publishedManualVersionNumber === undefined
			)
				throw new Error(
					`published manual draft ${draft.manualDraftId} has no stored manual identity`,
				);
			return {
				status: "published",
				manualId: publishedManualId as ManualId,
				manualVersionNumber: publishedManualVersionNumber,
			};
		}
		if (!canPublishManualDraft({ viewer, draft }))
			return { status: "notFound" };
		const existingManual = await deps.manualRepository.findManualByWorkId({
			workId: draft.workId,
		});
		const manualId = (existingManual?.manualId ?? deps.newId()) as ManualId;
		const existingVersions =
			existingManual === null
				? []
				: await deps.manualRepository.listManualVersionsByManualId({
						manualId,
					});
		const publishedAt = deps.now();
		const documentResult = createManualDocument({
			manualId,
			manualVersionNumber: appendManualVersion(
				existingVersions,
				manualId,
				publishedAt,
			).manualVersionNumber,
			prerequisites: draft.prerequisites,
			completionCriteria: draft.completionCriteria.join("\n"),
			steps: draft.steps.map((step) => ({
				heading: step.stepTitle,
				instruction: step.stepBody,
				sceneRecordingId: null,
				sceneRecordingOffsetSeconds: null,
			})),
		});
		if (documentResult.status === "error")
			return { status: "rejected", reason: documentResult.reason };
		const result = await deps.manualDraftRepository.publishManualDraft({
			draft,
			document: documentResult.document,
			publishedAt,
		});
		return { status: "published", ...result };
	};
