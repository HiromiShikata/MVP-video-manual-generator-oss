import type { InquiryReplyDraftResponse } from "../../domain/inquiryPayload";

export interface InquiryReplyDraftCardProperties {
	draft: InquiryReplyDraftResponse;
	canApprove: boolean;
	approving: boolean;
	onApprove: (inquiryReplyDraftId: string) => void;
}

const authorLabelOf = (draft: InquiryReplyDraftResponse): string =>
	draft.author.kind === "ai" ? "AI の回答案" : "担当者の回答";

export const InquiryReplyDraftCard = ({
	draft,
	canApprove,
	approving,
	onApprove,
}: InquiryReplyDraftCardProperties) => {
	return (
		<article className="flex flex-col gap-3 rounded-md border border-neutral-200 bg-white p-4">
			<h3 className="text-sm font-semibold">{authorLabelOf(draft)}</h3>
			<p className="whitespace-pre-wrap break-words text-sm">
				{draft.replyText}
			</p>
			{draft.citedManualSteps.length > 0 ? (
				<div className="flex flex-col gap-1">
					<h4 className="text-xs font-medium text-neutral-600">根拠の手順</h4>
					<ul className="flex flex-col gap-1">
						{draft.citedManualSteps.map((step) => (
							<li
								key={`${step.manualId}-${step.manualVersionNumber}-${step.stepNumber}`}
							>
								<a
									href={`/manuals/${encodeURIComponent(step.manualId)}`}
									className="text-sm text-sky-800 underline underline-offset-2"
								>
									{`${step.manualName ?? "名前のないマニュアル"} 版${step.manualVersionNumber} 手順${step.stepNumber} ${step.stepTitle}`}
								</a>
							</li>
						))}
					</ul>
				</div>
			) : null}
			<div className="flex flex-wrap items-center gap-3 text-sm">
				{draft.approvedByUserId !== null ? (
					<span className="font-medium text-emerald-900">
						{draft.approvedByDisplayName !== null
							? `承認済み（${draft.approvedByDisplayName}）`
							: "承認済み"}
					</span>
				) : canApprove ? (
					<button
						type="button"
						onClick={() => onApprove(draft.inquiryReplyDraftId)}
						disabled={approving}
						className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:bg-neutral-300"
					>
						承認する
					</button>
				) : (
					<span className="text-neutral-600">承認する権限がありません</span>
				)}
			</div>
		</article>
	);
};
