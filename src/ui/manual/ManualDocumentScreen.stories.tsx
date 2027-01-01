import { ManualDocumentScreen } from "./ManualDocumentScreen";

export default {
	title: "Manual/ManualDocumentScreen",
	component: ManualDocumentScreen,
};

export const Empty = {
	args: {
		workName: "",
		versionNumber: 0,
		prerequisites: [],
		completionCriteria: "",
		steps: [],
		feedbackDraftText: "",
		onFeedbackDraftTextChange: () => undefined,
		onFeedbackSubmit: () => undefined,
		videoEditDraft: {
			editAction: "cut" as const,
			startOffsetSeconds: 0,
			endOffsetSeconds: 0,
		},
		recordingDurationSeconds: 600,
		onVideoEditDraftChange: () => undefined,
		onVideoEditSubmit: () => undefined,
		appliedVideoEdits: [],
		voiceReuseAllowed: false,
		canChangeVoiceReuse: true,
		onVoiceReuseChange: () => undefined,
	},
};

export const WithSkillMap = {
	args: {
		...Empty.args,
		workName: "請求書の登録",
		versionNumber: 3,
		completionCriteria: "請求書を登録する",
		steps: [
			{
				stepNumber: 1,
				instruction: "請求書を開く",
				sceneRecordingOffsetSeconds: 0,
				sceneImageUrl: null,
			},
		],
		reading: { readAt: null, onMarkRead: () => undefined },
		stepQuestions: {
			questions: [
				{
					manualQuestionId: "question-1",
					stepNumber: 1,
					questionText: "どのフォルダを開くか",
					askedByUserName: "林 翔太",
					askedAt: "2026-12-14T00:00:00Z",
					answer: null,
					canAnswer: false,
				},
			],
			onAskQuestion: async () => true,
			onAnswerQuestion: async () => true,
		},
	},
};
