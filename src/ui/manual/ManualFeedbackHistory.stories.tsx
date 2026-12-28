import { ManualFeedbackHistory } from "./ManualFeedbackHistory";

export default {
	title: "Manual/ManualFeedbackHistory",
	component: ManualFeedbackHistory,
};

export const Empty = {
	args: { feedbacks: [] },
};

export const PerVersion = {
	args: {
		feedbacks: [
			{
				manualVersionNumber: 1,
				submittedAt: "2026-12-21T10:00:00Z",
				feedbackText: "振込名義の列を黒塗りにしてください",
			},
			{
				manualVersionNumber: 2,
				submittedAt: "2026-12-22T09:30:00Z",
				feedbackText: "手順 3 の順番を入れ替えてください",
			},
		],
	},
};
