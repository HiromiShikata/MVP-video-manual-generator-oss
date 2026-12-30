import type {
	ManualQuestionValue,
	SkillSharingRequestValue,
} from "../../../skill/skillRequests";
import { SkillSharingRequestTable } from "./SkillSharingRequestTable";
import { UnansweredManualQuestionTable } from "./UnansweredManualQuestionTable";

export type SkillRequestsSectionsProperties = {
	sharingRequests: SkillSharingRequestValue[];
	questions: ManualQuestionValue[];
	onShareSkillRequest: (skillSharingRequestId: string) => void;
	onAnswerQuestion: (manualQuestionId: string, answerText: string) => void;
};

const SectionHeading = ({ title, count }: { title: string; count: number }) => (
	<h2 className="flex items-center gap-2 text-lg font-semibold">
		{title}
		<span className="rounded-full bg-neutral-100 px-2 text-sm text-neutral-700">
			{count}
		</span>
	</h2>
);

export function SkillRequestsSections({
	sharingRequests,
	questions,
	onShareSkillRequest,
	onAnswerQuestion,
}: SkillRequestsSectionsProperties) {
	return (
		<div className="flex flex-col gap-8">
			<section className="flex flex-col gap-3">
				<SectionHeading count={sharingRequests.length} title="共有の依頼" />
				{sharingRequests.length === 0 ? (
					<p className="text-sm text-neutral-600">共有の依頼はありません</p>
				) : (
					<SkillSharingRequestTable
						onShareSkillRequest={onShareSkillRequest}
						requests={sharingRequests}
					/>
				)}
			</section>
			<section className="flex flex-col gap-3">
				<SectionHeading count={questions.length} title="未回答の質問" />
				{questions.length === 0 ? (
					<p className="text-sm text-neutral-600">未回答の質問はありません</p>
				) : (
					<UnansweredManualQuestionTable
						onAnswerQuestion={onAnswerQuestion}
						questions={questions}
					/>
				)}
			</section>
		</div>
	);
}
