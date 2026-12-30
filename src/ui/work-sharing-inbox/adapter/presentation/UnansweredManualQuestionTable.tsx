import { useState } from "react";
import { Button } from "../../../../components/ui/button";
import { Textarea } from "../../../../components/ui/textarea";
import { formatSkillDate } from "../../../skill/formatSkillDate";
import type { ManualQuestionValue } from "../../../skill/skillRequests";

export type UnansweredManualQuestionTableProperties = {
	questions: ManualQuestionValue[];
	onAnswerQuestion: (manualQuestionId: string, answerText: string) => void;
};

const headers = ["マニュアル", "手順", "質問", "質問者", "日付"];

function AnswerRow({ onAnswer }: { onAnswer: (answerText: string) => void }) {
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
					onClick={() => {
						onAnswer(draftText);
						setDraftText("");
					}}
					type="button"
				>
					送信
				</Button>
			</div>
		</div>
	);
}

export function UnansweredManualQuestionTable({
	questions,
	onAnswerQuestion,
}: UnansweredManualQuestionTableProperties) {
	const [answeringQuestionId, setAnsweringQuestionId] = useState<string | null>(
		null,
	);
	return (
		<table className="w-full border border-neutral-300 text-left text-sm">
			<thead className="bg-neutral-100 text-neutral-600">
				<tr>
					{headers.map((header) => (
						<th className="px-4 py-3 font-normal" key={header} scope="col">
							{header}
						</th>
					))}
					<th className="px-4 py-3 font-normal" scope="col">
						<span className="sr-only">操作</span>
					</th>
				</tr>
			</thead>
			<tbody>
				{questions.map((question) => (
					<QuestionRows
						answering={answeringQuestionId === question.manualQuestionId}
						key={question.manualQuestionId}
						onAnswer={(answerText) => {
							onAnswerQuestion(question.manualQuestionId, answerText);
							setAnsweringQuestionId(null);
						}}
						onToggleAnswering={() =>
							setAnsweringQuestionId((current) =>
								current === question.manualQuestionId
									? null
									: question.manualQuestionId,
							)
						}
						question={question}
					/>
				))}
			</tbody>
		</table>
	);
}

function QuestionRows({
	question,
	answering,
	onToggleAnswering,
	onAnswer,
}: {
	question: ManualQuestionValue;
	answering: boolean;
	onToggleAnswering: () => void;
	onAnswer: (answerText: string) => void;
}) {
	return (
		<>
			<tr className="border-t border-neutral-200">
				<td className="px-4 py-3 font-bold text-neutral-950">
					{question.manualName}
				</td>
				<td className="px-4 py-3">
					{question.stepNumber} {question.stepTitle}
				</td>
				<td className="px-4 py-3">{question.questionText}</td>
				<td className="px-4 py-3">{question.askedByUserName}</td>
				<td className="px-4 py-3">{formatSkillDate(question.askedAt)}</td>
				<td className="px-4 py-3">
					<Button onClick={onToggleAnswering} type="button">
						答える
					</Button>
				</td>
			</tr>
			{answering ? (
				<tr>
					<td className="px-4 pb-4" colSpan={6}>
						<AnswerRow onAnswer={onAnswer} />
					</td>
				</tr>
			) : null}
		</>
	);
}
