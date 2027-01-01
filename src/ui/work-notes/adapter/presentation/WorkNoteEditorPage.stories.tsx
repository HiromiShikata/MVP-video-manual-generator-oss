import type { Meta, StoryObj } from "@storybook/react";
import { WorkNoteApiError } from "../../domain/workNoteApiError";
import { WorkNoteEditorPage } from "./WorkNoteEditorPage";
import { sampleWorks } from "./workNoteSamples";

const handlers = {
	onChangeTargetMode: () => undefined,
	onChangeSelectedWorkId: () => undefined,
	onChangeNewWorkName: () => undefined,
	onChangeNoteText: () => undefined,
	onStartVoiceRecording: () => undefined,
	onStopVoiceRecording: () => undefined,
	onSave: () => undefined,
	onCancel: () => undefined,
};

const meta = {
	title: "Work Notes/WorkNoteEditorPage",
	component: WorkNoteEditorPage,
	args: {
		works: sampleWorks,
		targetMode: "existing",
		selectedWorkId: "work-sample-invoice",
		newWorkName: "",
		noteText: "金額の欄を先に見ると、差し戻しが減る。",
		voiceRecording: false,
		voiceTranscribing: false,
		voiceError: null,
		saving: false,
		saveError: null,
		canSave: true,
		...handlers,
	},
} satisfies Meta<typeof WorkNoteEditorPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Typed: Story = {};
export const NewWorkEmpty: Story = {
	args: { targetMode: "new", noteText: "", canSave: false },
};
export const Recording: Story = { args: { voiceRecording: true } };
export const Transcribing: Story = {
	args: { voiceTranscribing: true, noteText: "" },
};
export const SaveFailed: Story = {
	args: {
		saveError: new Error(
			"通信に失敗しました。時間をおいてもう一度お試しください",
		),
	},
};
export const VoiceDailyLimit: Story = {
	args: {
		voiceError: new WorkNoteApiError(
			429,
			"AI の利用上限に達しました",
			"2027-01-02T00:00:00.000Z",
		),
		noteText: "",
	},
};
