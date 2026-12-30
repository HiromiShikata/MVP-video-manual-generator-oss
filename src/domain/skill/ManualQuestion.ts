import type { ManualId, ManualQuestionId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import { normalizeNameForMatch } from "./normalizeNameForMatch";

export interface ManualQuestionAnswer {
	answeredByUserId: UserId;
	answerText: string;
	answeredAt: UtcIso8601;
}

export interface ManualQuestion {
	manualQuestionId: ManualQuestionId;
	manualId: ManualId;
	manualVersionNumber: number;
	stepNumber: number;
	askedByUserId: UserId;
	questionText: string;
	askedAt: UtcIso8601;
	answer: ManualQuestionAnswer | null;
}

export interface ManualQuestionCreationInput {
	manualQuestionId: ManualQuestionId;
	manualId: ManualId;
	manualVersionNumber: number;
	stepNumber: number;
	askedByUserId: UserId;
	questionText: string;
	askedAt: UtcIso8601;
}

export type ManualQuestionCreationResult =
	| { status: "ok"; question: ManualQuestion }
	| {
			status: "error";
			reason:
				| "invalidManualVersionNumber"
				| "invalidStepNumber"
				| "emptyQuestionText";
	  };

export const createManualQuestion = (
	input: ManualQuestionCreationInput,
): ManualQuestionCreationResult => {
	if (
		!Number.isInteger(input.manualVersionNumber) ||
		input.manualVersionNumber < 1
	)
		return { status: "error", reason: "invalidManualVersionNumber" };
	if (!Number.isInteger(input.stepNumber) || input.stepNumber < 1)
		return { status: "error", reason: "invalidStepNumber" };
	const questionText = input.questionText.trim();
	if (normalizeNameForMatch(questionText) === "")
		return { status: "error", reason: "emptyQuestionText" };
	return {
		status: "ok",
		question: { ...input, questionText, answer: null },
	};
};

export interface ManualQuestionAnswerInput {
	answeredByUserId: UserId;
	isAnswererPermitted: boolean;
	answerText: string;
	answeredAt: UtcIso8601;
}

export type ManualQuestionAnswerResult =
	| { status: "ok"; question: ManualQuestion }
	| {
			status: "error";
			reason: "emptyAnswerText" | "alreadyAnswered" | "answerNotPermitted";
	  };

export const answerManualQuestion = (
	question: ManualQuestion,
	input: ManualQuestionAnswerInput,
): ManualQuestionAnswerResult => {
	if (!input.isAnswererPermitted)
		return { status: "error", reason: "answerNotPermitted" };
	if (question.answer !== null)
		return { status: "error", reason: "alreadyAnswered" };
	const answerText = input.answerText.trim();
	if (normalizeNameForMatch(answerText) === "")
		return { status: "error", reason: "emptyAnswerText" };
	return {
		status: "ok",
		question: {
			...question,
			answer: {
				answeredByUserId: input.answeredByUserId,
				answerText,
				answeredAt: input.answeredAt,
			},
		},
	};
};
