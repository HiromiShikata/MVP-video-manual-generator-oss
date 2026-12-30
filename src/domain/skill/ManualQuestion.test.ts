import { describe, expect, it } from "vitest";
import type { ManualId, ManualQuestionId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import {
	answerManualQuestion,
	createManualQuestion,
	type ManualQuestion,
	type ManualQuestionCreationInput,
} from "./ManualQuestion";

const at = "2026-12-30T00:00:00.000Z" as UtcIso8601;
const askedByUserId = "staff" as UserId;
const answeredByUserId = "trainer" as UserId;

const questionInput = (
	overrides: Partial<ManualQuestionCreationInput>,
): ManualQuestionCreationInput => ({
	manualQuestionId: "question-1" as ManualQuestionId,
	manualId: "manual-1" as ManualId,
	manualVersionNumber: 1,
	stepNumber: 2,
	askedByUserId,
	questionText: "Where is the button?",
	askedAt: at,
	...overrides,
});

const unansweredQuestion = (): ManualQuestion => {
	const created = createManualQuestion(questionInput({}));
	if (created.status !== "ok") throw new Error("the fixture must be valid");
	return created.question;
};

describe("manual question creation", () => {
	it.each([
		{
			title: "rejects an empty question",
			input: questionInput({ questionText: "" }),
			reason: "emptyQuestionText",
		},
		{
			title: "rejects a question that is only spaces",
			input: questionInput({ questionText: "  　 " }),
			reason: "emptyQuestionText",
		},
		{
			title: "rejects a step number below 1",
			input: questionInput({ stepNumber: 0 }),
			reason: "invalidStepNumber",
		},
		{
			title: "rejects a manual version number below 1",
			input: questionInput({ manualVersionNumber: 0 }),
			reason: "invalidManualVersionNumber",
		},
	])("$title", ({ input, reason }) => {
		expect(createManualQuestion(input)).toEqual({ status: "error", reason });
	});

	it("creates an unanswered question with the trimmed text", () => {
		expect(
			createManualQuestion(questionInput({ questionText: " Where? " })),
		).toEqual({
			status: "ok",
			question: {
				manualQuestionId: "question-1",
				manualId: "manual-1",
				manualVersionNumber: 1,
				stepNumber: 2,
				askedByUserId,
				questionText: "Where?",
				askedAt: at,
				answer: null,
			},
		});
	});
});

describe("manual question answer", () => {
	it.each([
		{
			title: "rejects an empty answer",
			answerText: "",
			reason: "emptyAnswerText",
		},
		{
			title: "rejects an answer that is only spaces",
			answerText: "   ",
			reason: "emptyAnswerText",
		},
	])("$title", ({ answerText, reason }) => {
		expect(
			answerManualQuestion(unansweredQuestion(), {
				answeredByUserId,
				answerText,
				answeredAt: at,
				isAnswererPermitted: true,
			}),
		).toEqual({ status: "error", reason });
	});

	it("attaches the answer under the question and keeps the question", () => {
		const question = unansweredQuestion();
		expect(
			answerManualQuestion(question, {
				answeredByUserId,
				answerText: "Right of the save button",
				answeredAt: at,
				isAnswererPermitted: true,
			}),
		).toEqual({
			status: "ok",
			question: {
				...question,
				answer: {
					answeredByUserId,
					answerText: "Right of the save button",
					answeredAt: at,
				},
			},
		});
	});

	it("rejects a second answer to the same question", () => {
		const answered = answerManualQuestion(unansweredQuestion(), {
			answeredByUserId,
			answerText: "First answer",
			answeredAt: at,
			isAnswererPermitted: true,
		});
		if (answered.status !== "ok") throw new Error("the fixture must be valid");
		expect(
			answerManualQuestion(answered.question, {
				answeredByUserId,
				answerText: "Second answer",
				answeredAt: at,
				isAnswererPermitted: true,
			}),
		).toEqual({ status: "error", reason: "alreadyAnswered" });
	});

	it.each([
		{
			title: "rejects an unpermitted answer",
			isAnswererPermitted: false,
			expected: { status: "error", reason: "answerNotPermitted" },
		},
		{
			title: "accepts a permitted answer",
			isAnswererPermitted: true,
			expected: { status: "ok" },
		},
	])("$title", ({ isAnswererPermitted, expected }) => {
		expect(
			answerManualQuestion(unansweredQuestion(), {
				answeredByUserId,
				answerText: "Right of the save button",
				answeredAt: at,
				isAnswererPermitted,
			}),
		).toMatchObject(expected);
	});
});
