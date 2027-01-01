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

export const DocumentOnly = {
	args: {
		...Empty.args,
		workName: "月次締め処理",
		versionNumber: 1,
		completionCriteria: "差し戻しがない",
		documentOnly: true,
		steps: [
			{
				stepNumber: 1,
				heading: "注文番号を確かめる",
				instruction: "注文番号の欄を最初に確かめる。",
				sceneRecordingOffsetSeconds: null,
				sceneImageUrl: null,
			},
			{
				stepNumber: 2,
				heading: "金額を照らし合わせる",
				instruction: "請求書の金額と注文の金額が同じことを確かめる。",
				sceneRecordingOffsetSeconds: null,
				sceneImageUrl: null,
			},
		],
	},
};
