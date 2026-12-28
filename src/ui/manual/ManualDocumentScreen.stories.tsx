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
