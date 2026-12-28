export interface ManualFeedback {
	manualId: string;
	manualVersionNumber: number;
	authorUserId: string;
	submittedAt: string;
	feedbackText: string;
}

export type ManualFeedbackCreationInput = ManualFeedback;
export type ManualFeedbackCreationResult =
	| { status: "ok"; feedback: ManualFeedback }
	| { status: "error"; reason: "emptyFeedbackText" };

export const createManualFeedback = (
	input: ManualFeedbackCreationInput,
): ManualFeedbackCreationResult =>
	input.feedbackText.trim() === ""
		? { status: "error", reason: "emptyFeedbackText" }
		: { status: "ok", feedback: input };
