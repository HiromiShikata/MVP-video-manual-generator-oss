import type { ManualId, RecordingId } from "../shared/ids";

export type ManualDocumentInput = {
	manualId: ManualId;
	manualVersionNumber: number;
	prerequisites: string[];
	completionCriteria: string;
	steps: {
		heading?: string;
		instruction: string;
		sceneRecordingId: RecordingId | null;
		sceneRecordingOffsetSeconds: number | null;
		sceneImageUrl?: string | null;
	}[];
};

export type ManualDocument = {
	manualId: ManualId;
	manualVersionNumber: number;
	prerequisites: string[];
	completionCriteria: string;
	steps: {
		stepNumber: number;
		heading?: string;
		instruction: string;
		sceneRecordingId: RecordingId;
		sceneRecordingOffsetSeconds: number;
		sceneImageUrl?: string | null;
	}[];
};

export type ManualDocumentErrorReason =
	| "noSteps"
	| "emptyInstruction"
	| "negativeSceneOffset"
	| "emptyCompletionCriteria"
	| "emptyPrerequisite";

type ManualDocumentResult =
	| { status: "ok"; document: ManualDocument }
	| { status: "error"; reason: ManualDocumentErrorReason };

export const createManualDocument = (
	input: ManualDocumentInput,
): ManualDocumentResult => {
	if (input.steps.length === 0) {
		return { status: "error", reason: "noSteps" };
	}

	if (input.steps.some((step) => step.instruction.trim().length === 0)) {
		return { status: "error", reason: "emptyInstruction" };
	}

	if (
		input.steps.some(
			(step) =>
				step.sceneRecordingOffsetSeconds !== null &&
				(!Number.isFinite(step.sceneRecordingOffsetSeconds) ||
					step.sceneRecordingOffsetSeconds < 0),
		)
	) {
		return { status: "error", reason: "negativeSceneOffset" };
	}

	if (input.completionCriteria.trim().length === 0) {
		return { status: "error", reason: "emptyCompletionCriteria" };
	}

	if (
		input.prerequisites.some((prerequisite) => prerequisite.trim().length === 0)
	) {
		return { status: "error", reason: "emptyPrerequisite" };
	}

	return {
		status: "ok",
		document: {
			manualId: input.manualId,
			manualVersionNumber: input.manualVersionNumber,
			prerequisites: input.prerequisites,
			completionCriteria: input.completionCriteria,
			steps: input.steps.map((step, index) => ({
				stepNumber: index + 1,
				...(step.heading !== undefined ? { heading: step.heading } : {}),
				instruction: step.instruction,
				sceneRecordingId: step.sceneRecordingId as RecordingId,
				sceneRecordingOffsetSeconds: step.sceneRecordingOffsetSeconds as number,
				...(step.sceneImageUrl !== undefined
					? { sceneImageUrl: step.sceneImageUrl }
					: {}),
			})),
		},
	};
};
