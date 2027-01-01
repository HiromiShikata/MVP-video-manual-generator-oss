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
		<table className="block w-full border border-neutral-300 text-left text-sm md:table">
			<thead className="!hidden bg-neutral-100 text-neutral-600 md:!table-header-group">
				<tr>
					{headers.map((header) => (
						<th
							className="whitespace-nowrap px-4 py-3 font-normal"
							key={header}
							scope="col"
						>
							{header}
						</th>
					))}
					<th className="whitespace-nowrap px-4 py-3 font-normal" scope="col">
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
			<tr className="block border-t border-neutral-200 md:table-row">
				<td className="flex justify-between gap-4 px-4 py-2 font-bold text-neutral-950 md:table-cell md:px-4 md:py-3">
					{question.manualName}
				</td>
				<td
					className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:whitespace-nowrap before:content-[attr(data-label)] before:text-neutral-500 md:table-cell md:px-4 md:py-3 md:before:hidden"
					data-label="手順"
				>
					{question.stepNumber} {question.stepTitle}
				</td>
				<td
					className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:whitespace-nowrap before:content-[attr(data-label)] before:text-neutral-500 md:table-cell md:px-4 md:py-3 md:before:hidden"
					data-label="質問"
				>
					{question.questionText}
				</td>
				<td
					className="whitespace-nowrap flex justify-between gap-4 px-4 py-2 before:shrink-0 before:whitespace-nowrap before:content-[attr(data-label)] before:text-neutral-500 md:table-cell md:px-4 md:py-3 md:before:hidden"
					data-label="質問者"
				>
					{question.askedByUserName}
				</td>
				<td
					className="whitespace-nowrap flex justify-between gap-4 px-4 py-2 before:shrink-0 before:whitespace-nowrap before:content-[attr(data-label)] before:text-neutral-500 md:table-cell md:px-4 md:py-3 md:before:hidden"
					data-label="日付"
				>
					{formatSkillDate(question.askedAt)}
				</td>
				<td className="px-4 py-2 md:table-cell md:px-4 md:py-3">
					{question.canAnswer ? (
						<Button onClick={onToggleAnswering} type="button">
							答える
						</Button>
					) : null}
				</td>
			</tr>
			{answering ? (
				<tr>
					<td className="block px-4 pb-4 md:table-cell" colSpan={6}>
						<AnswerRow onAnswer={onAnswer} />
					</td>
				</tr>
			) : null}
		</>
	);
}
