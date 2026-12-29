export type ManualFeedbackHistoryItem = {
	manualVersionNumber: number;
	submittedAt: string;
	feedbackText: string;
};

export type ManualFeedbackHistoryProperties = {
	feedbacks: ManualFeedbackHistoryItem[];
};

const formatFeedbackDate = (submittedAt: string): string =>
	new Date(submittedAt).toLocaleDateString("ja-JP", {
		month: "numeric",
		day: "numeric",
		timeZone: "Asia/Tokyo",
	});

export function ManualFeedbackHistory({
	feedbacks,
}: ManualFeedbackHistoryProperties) {
	if (feedbacks.length === 0) return null;
	return (
		<section className="flex flex-col gap-3">
			<ul className="flex flex-col gap-3">
				{feedbacks.map((feedback) => (
					<li
						key={`${feedback.manualVersionNumber}-${feedback.submittedAt}-${feedback.feedbackText}`}
						className="flex flex-col gap-1 text-sm"
					>
						<p className="text-xs text-neutral-500">
							<span>{formatFeedbackDate(feedback.submittedAt)}</span>{" "}
							<span>版 {feedback.manualVersionNumber}</span>
						</p>
						<p>{feedback.feedbackText}</p>
					</li>
				))}
			</ul>
		</section>
	);
}
