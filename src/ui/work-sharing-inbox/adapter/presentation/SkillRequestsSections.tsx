import type { ManualQuestionValue } from "../../../skill/skillRequests";
import { UnansweredManualQuestionTable } from "./UnansweredManualQuestionTable";

export type SkillRequestsSectionsProperties = {
	questions: ManualQuestionValue[];
	onAnswerQuestion: (manualQuestionId: string, answerText: string) => void;
};

export function SkillRequestsSections({
	questions,
	onAnswerQuestion,
}: SkillRequestsSectionsProperties) {
	return (
		<section className="flex flex-col gap-3">
			<h2 className="flex items-center gap-2 text-lg font-semibold">
				未回答の質問
				<span className="rounded-full bg-neutral-100 px-2 text-sm text-neutral-700">
					{questions.length}
				</span>
			</h2>
			{questions.length === 0 ? (
				<p className="text-sm text-neutral-600">未回答の質問はありません</p>
			) : (
				<UnansweredManualQuestionTable
					onAnswerQuestion={onAnswerQuestion}
					questions={questions}
				/>
			)}
		</section>
	);
}
