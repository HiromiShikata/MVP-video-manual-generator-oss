import type { ManualId } from "../shared/ids";

export type VideoEditAction = "cut" | "blackout";

export interface VideoEditInstructionInput {
	manualId: ManualId;
	manualVersionNumber: number;
	editAction: VideoEditAction;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
}

export interface VideoEditInstruction extends VideoEditInstructionInput {
	appliedAt: string | null;
}

export type VideoEditInstructionResult =
	| { status: "ok"; instruction: VideoEditInstruction }
	| {
			status: "error";
			reason: "negativeOffset" | "invalidRange" | "unknownEditAction";
	  };

type VideoEditInstructionCreationInput = Omit<
	VideoEditInstructionInput,
	"editAction"
> & { editAction: string };

export const createVideoEditInstruction = (
	input: VideoEditInstructionCreationInput,
): VideoEditInstructionResult => {
	const editAction = input.editAction;
	if (editAction !== "cut" && editAction !== "blackout")
		return { status: "error", reason: "unknownEditAction" };
	if (input.startOffsetSeconds < 0 || input.endOffsetSeconds < 0)
		return { status: "error", reason: "negativeOffset" };
	if (input.endOffsetSeconds <= input.startOffsetSeconds)
		return { status: "error", reason: "invalidRange" };
	return {
		status: "ok",
		instruction: { ...input, editAction, appliedAt: null },
	};
};
