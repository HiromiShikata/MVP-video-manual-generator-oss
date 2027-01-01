import type { Meta, StoryObj } from "@storybook/react";
import { manualDraftFormOf } from "../../domain/manualDraftForm";
import { ManualDraftPage } from "./ManualDraftPage";
import {
	sampleManualDraft,
	sampleManualDraftWithoutPrerequisites,
	samplePublishedManualDraft,
} from "./manualDraftSamples";

const handlers = {
	onChangePrerequisitesText: () => undefined,
	onChangeStepTitle: () => undefined,
	onChangeStepBody: () => undefined,
	onChangeCompletionCriteriaText: () => undefined,
	onSave: () => undefined,
	onOpenPublishDialog: () => undefined,
	onClosePublishDialog: () => undefined,
	onConfirmPublish: () => undefined,
};

const meta = {
	title: "Manual Drafts/ManualDraftPage",
	component: ManualDraftPage,
	args: {
		status: "ready",
		failureMessage: null,
		draft: sampleManualDraft,
		form: manualDraftFormOf(sampleManualDraft),
		dirty: false,
		problems: [],
		saving: false,
		saved: false,
		publishing: false,
		actionError: null,
		publishDialogOpen: false,
		workListHref: "/work-notes?workId=work-sample-invoice",
		...handlers,
	},
} satisfies Meta<typeof ManualDraftPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Draft: Story = {};
export const EditedAndSaveable: Story = { args: { dirty: true } };
export const WithoutPrerequisites: Story = {
	args: {
		draft: sampleManualDraftWithoutPrerequisites,
		form: manualDraftFormOf(sampleManualDraftWithoutPrerequisites),
	},
};
export const SavedMessage: Story = { args: { saved: true } };
export const BlankStepTitle: Story = {
	args: {
		dirty: true,
		problems: [{ code: "stepTitleEmpty", stepIndex: 1 }],
		form: {
			...manualDraftFormOf(sampleManualDraft),
			steps: manualDraftFormOf(sampleManualDraft).steps.map((step, index) =>
				index === 1 ? { ...step, stepTitle: "" } : step,
			),
		},
	},
};
export const PublishConfirmation: Story = {
	args: { publishDialogOpen: true },
};
export const DailyLimitReached: Story = {
	args: {
		actionError: {
			message: "AI の利用上限に達しました",
			availableAt: "2027-01-02T00:00:00.000Z",
		},
	},
};
export const Published: Story = {
	args: {
		draft: samplePublishedManualDraft,
		form: manualDraftFormOf(samplePublishedManualDraft),
	},
};
export const Loading: Story = {
	args: { status: "loading", draft: null, form: null },
};
export const NotFound: Story = {
	args: { status: "notFound", draft: null, form: null },
};
export const LoadFailed: Story = {
	args: {
		status: "failed",
		failureMessage: "通信に失敗しました。時間をおいてもう一度お試しください",
		draft: null,
		form: null,
	},
};
