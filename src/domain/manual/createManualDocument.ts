import type { ManualId, RecordingId } from "../shared/ids";
import { stripLeadingListNumber } from "./stripLeadingListNumber";

export type ManualDocumentInput = {
	manualId: ManualId;
	manualVersionNumber: number;
	prerequisites: string[];
	completionCriteria: string;
	stepScenesEnabled?: boolean;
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
		heading?: string | null;
		instruction: string;
		sceneRecordingId: RecordingId | null;
		sceneRecordingOffsetSeconds: number | null;
		sceneImageUrl?: string | null;
	}[];
};

export type ManualDocumentErrorReason =
	| "noSteps"
	| "emptyHeading"
	| "emptyInstruction"
	| "negativeSceneOffset"
	| "emptyCompletionCriteria"
	| "emptyPrerequisite";

type ManualDocumentResult =
	| { status: "ok"; document: ManualDocument }
	| { status: "error"; reason: ManualDocumentErrorReason };

export const toStepHeading = (heading: string): string | null => {
	const stripped = stripLeadingListNumber(heading);
	return stripped.trim().length === 0 ||
		/^[\s]*[0-9０-９]+[.．)）]\s*$/.test(heading)
		? null
		: stripped;
};

export const createManualDocument = (
	input: ManualDocumentInput,
): ManualDocumentResult => {
	if (input.steps.length === 0) {
		return { status: "error", reason: "noSteps" };
	}

	const steps = input.steps.map((step) => ({
		...step,
		instruction: input.stepScenesEnabled
			? stripLeadingListNumber(step.instruction)
			: step.instruction,
		...(input.stepScenesEnabled && step.heading !== undefined
			? { heading: toStepHeading(step.heading) }
			: {}),
	}));
	if (steps.some((step) => step.heading === null)) {
		return { status: "error", reason: "emptyHeading" };
	}
	if (steps.some((step) => step.instruction.trim().length === 0)) {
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
			steps: steps.map((step, index) => ({
				stepNumber: index + 1,
				...(input.stepScenesEnabled && step.heading !== undefined
					? { heading: step.heading }
					: {}),
				instruction: step.instruction,
				sceneRecordingId: step.sceneRecordingId,
				sceneRecordingOffsetSeconds: step.sceneRecordingOffsetSeconds,
				...(step.sceneImageUrl !== undefined
					? { sceneImageUrl: step.sceneImageUrl }
					: {}),
			})),
		},
	};
};
