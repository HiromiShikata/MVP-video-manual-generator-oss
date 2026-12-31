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

export const WithStepHeadings = {
	args: {
		workName: "Sample ledger",
		versionNumber: 1,
		prerequisites: ["Sign in to the sample workspace"],
		completionCriteria: "The sample ledger shows the new entry",
		steps: [
			{
				stepNumber: 1,
				heading: "Open the sample list",
				instruction: "Select Sample list in the side menu.",
				sceneRecordingOffsetSeconds: 30,
				sceneImageUrl: null,
			},
			{
				stepNumber: 2,
				heading: "Save the sample entry",
				instruction: "Enter the amount and press Save.",
				sceneRecordingOffsetSeconds: 95,
				sceneImageUrl: null,
			},
			{
				stepNumber: 3,
				heading: null,
				instruction: "Confirm the entry appears in the list.",
				sceneRecordingOffsetSeconds: 140,
				sceneImageUrl: null,
			},
		],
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

export const WithoutStepHeadings = {
	args: {
		workName: "Sample ledger",
		versionNumber: 1,
		prerequisites: ["Sign in to the sample workspace"],
		completionCriteria: "The sample ledger shows the new entry",
		steps: [
			{
				stepNumber: 1,
				instruction: "Select Sample list in the side menu.",
				sceneRecordingOffsetSeconds: 30,
				sceneImageUrl: null,
			},
			{
				stepNumber: 2,
				instruction: "Enter the amount and press Save.",
				sceneRecordingOffsetSeconds: 95,
				sceneImageUrl: null,
			},
			{
				stepNumber: 3,
				instruction: "Confirm the entry appears in the list.",
				sceneRecordingOffsetSeconds: 140,
				sceneImageUrl: null,
			},
		],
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
