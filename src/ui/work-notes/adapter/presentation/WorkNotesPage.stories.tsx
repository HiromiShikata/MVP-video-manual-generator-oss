import type { Meta, StoryObj } from "@storybook/react";
import { WorkNoteApiError } from "../../domain/workNoteApiError";
import { WorkNotesPage } from "./WorkNotesPage";
import { sampleNotes, sampleWorks } from "./workNoteSamples";

const handlers = {
	onSelectWork: () => undefined,
	onWriteNote: () => undefined,
	onCreateManualDraft: () => undefined,
};

const meta = {
	title: "Work Notes/WorkNotesPage",
	component: WorkNotesPage,
	args: {
		works: sampleWorks,
		worksLoading: false,
		worksError: null,
		selectedWorkId: "work-sample-invoice",
		notes: sampleNotes,
		notesLoading: false,
		notesError: null,
		manualDraftCreating: false,
		manualDraftError: null,
		...handlers,
	},
} satisfies Meta<typeof WorkNotesPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithNotes: Story = {};
export const NoWorkSelected: Story = {
	args: { selectedWorkId: null, notes: [] },
};
export const Empty: Story = {
	args: { works: [], selectedWorkId: null, notes: [] },
};
export const ManualDraftLimitReached: Story = {
	args: {
		manualDraftError: new Error("AI の利用上限に達しました"),
	},
};
export const WorkWithoutNotes: Story = {
	args: { selectedWorkId: "work-sample-shipment", notes: [] },
};
export const ManualDraftCreating: Story = {
	args: { manualDraftCreating: true },
};
export const ManualDraftFailed: Story = {
	args: {
		manualDraftError: new WorkNoteApiError(
			502,
			"AI が結果を作れませんでした。メモを直すか、時間をおいてもう一度お試しください",
		),
	},
};
export const ManualDraftLimitReachedWithTime: Story = {
	args: {
		manualDraftError: new WorkNoteApiError(
			429,
			"AI の利用上限に達しました",
			"2027-01-01T15:00:00.000Z",
		),
	},
};
