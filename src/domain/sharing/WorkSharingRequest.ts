import type { UserId } from "../shared/ids";

export interface WorkSharingRequest {
	workSharingRequestId: string;
	recipientUserId: string;
	workId: string;
	deliveredAt: string;
	estimatedRequiredMinutes: number;
	requestStatus: "unanswered" | "shared" | "manualReviewRequested";
}

export type WorkSharingRequestCreationInput = Omit<
	WorkSharingRequest,
	"requestStatus"
> & { recipientRecordedOnPreviousDayUserIds: UserId[] };
export type WorkSharingRequestCreationResult =
	| { status: "ok"; request: WorkSharingRequest }
	| {
			status: "error";
			reason:
				| "nonPositiveEstimatedMinutes"
				| "recipientDidNotRecordPreviousDay";
	  };

export const createWorkSharingRequest = (
	input: WorkSharingRequestCreationInput,
): WorkSharingRequestCreationResult => {
	if (
		input.estimatedRequiredMinutes <= 0 ||
		!Number.isInteger(input.estimatedRequiredMinutes)
	)
		return { status: "error", reason: "nonPositiveEstimatedMinutes" };
	if (
		!input.recipientRecordedOnPreviousDayUserIds.includes(
			input.recipientUserId as UserId,
		)
	)
		return { status: "error", reason: "recipientDidNotRecordPreviousDay" };
	return { status: "ok", request: { ...input, requestStatus: "unanswered" } };
};

export type WorkSharingRequestAnswer = "shared" | "manualReviewRequested";
export type WorkSharingRequestAnswerResult =
	| { status: "ok"; request: WorkSharingRequest }
	| { status: "error"; reason: "alreadyAnswered" };

export const answerWorkSharingRequest = (
	request: WorkSharingRequest,
	answer: WorkSharingRequestAnswer,
): WorkSharingRequestAnswerResult => {
	if (request.requestStatus !== "unanswered")
		return { status: "error", reason: "alreadyAnswered" };
	return { status: "ok", request: { ...request, requestStatus: answer } };
};
