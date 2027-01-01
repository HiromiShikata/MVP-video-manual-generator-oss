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

export const StepWithoutRecording = {
	args: {
		...Empty.args,
		workName: "月次処理",
		versionNumber: 2,
		prerequisites: ["会計システムにログインする"],
		completionCriteria: "処理結果を確認する",
		steps: [
			{
				stepNumber: 1,
				instruction: "取引一覧を開く",
				sceneRecordingOffsetSeconds: 65,
				sceneImageUrl: null,
			},
			{
				stepNumber: 2,
				instruction: "対象月を選ぶ",
				sceneRecordingOffsetSeconds: null,
				sceneImageUrl: null,
			},
		],
	},
};
