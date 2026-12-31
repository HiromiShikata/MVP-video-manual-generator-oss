import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Textarea } from "../../components/ui/textarea";
import { formatSkillDate } from "../skill/formatSkillDate";

export type ManualStepQuestionItem = {
	manualQuestionId: string;
	stepNumber: number;
	questionText: string;
	askedByUserName: string;
	askedAt: string;
	answer: {
		answerText: string;
		answeredByUserName: string;
		answeredAt: string;
	} | null;
	canAnswer: boolean;
};

export type ManualStepQuestionsProperties = {
	questions: ManualStepQuestionItem[];
	onAskQuestion: (questionText: string) => Promise<boolean>;
	onAnswerQuestion: (
		manualQuestionId: string,
		answerText: string,
	) => Promise<boolean>;
};

const questionTag = (label: string) => (
	<span className="rounded border border-neutral-300 bg-white px-1.5 py-0.5 text-xs text-neutral-700">
		{label}
	</span>
);

function ManualQuestionAnswerForm({
	onAnswer,
}: {
	onAnswer: (answerText: string) => Promise<boolean>;
}) {
	const [draftText, setDraftText] = useState("");
	return (
		<div className="flex flex-col gap-2">
			<Textarea
				aria-label="回答"
				placeholder="回答"
				value={draftText}
				onChange={(event) => setDraftText(event.target.value)}
			/>
			<div className="flex justify-end">
				<Button
					disabled={draftText.trim() === ""}
					onClick={async () => {
						if (await onAnswer(draftText)) setDraftText("");
					}}
					type="button"
				>
					答える
				</Button>
			</div>
		</div>
	);
}

export function ManualStepQuestions({
	questions,
	onAskQuestion,
	onAnswerQuestion,
}: ManualStepQuestionsProperties) {
	const [draftText, setDraftText] = useState("");
	const [isQuestionFormOpen, setIsQuestionFormOpen] = useState(false);
	return (
		<section className="flex flex-col gap-3">
			{questions.map((question) => (
				<div
					className="flex flex-col gap-2 border-l-2 border-neutral-300 pl-3 text-sm"
					key={question.manualQuestionId}
				>
					<p className="flex flex-wrap items-center gap-2">
						{questionTag("質問")}
						<span>{question.questionText}</span>
						<span className="text-xs text-neutral-500">
							{question.askedByUserName} ・ {formatSkillDate(question.askedAt)}
						</span>
					</p>
					{question.answer !== null ? (
						<p className="flex flex-wrap items-center gap-2">
							{questionTag("回答")}
							<span>{question.answer.answerText}</span>
							<span className="text-xs text-neutral-500">
								{question.answer.answeredByUserName} ・{" "}
								{formatSkillDate(question.answer.answeredAt)}
							</span>
						</p>
					) : null}
					{question.answer === null && question.canAnswer ? (
						<ManualQuestionAnswerForm
							onAnswer={(answerText) =>
								onAnswerQuestion(question.manualQuestionId, answerText)
							}
						/>
					) : null}
				</div>
			))}
			{isQuestionFormOpen ? (
				<div className="flex flex-col gap-2">
					<Textarea
						aria-label="質問"
						placeholder="質問"
						value={draftText}
						onChange={(event) => setDraftText(event.target.value)}
					/>
					<div className="flex justify-end">
						<Button
							disabled={draftText.trim() === ""}
							onClick={async () => {
								if (!(await onAskQuestion(draftText))) return;
								setDraftText("");
								setIsQuestionFormOpen(false);
							}}
							type="button"
						>
							質問する
						</Button>
					</div>
				</div>
			) : (
				<Button
					className="self-end"
					onClick={() => setIsQuestionFormOpen(true)}
					type="button"
					variant="outline"
				>
					質問する
				</Button>
			)}
		</section>
	);
}
