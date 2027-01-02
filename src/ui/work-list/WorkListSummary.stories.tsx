import type { Meta, StoryObj } from "@storybook/react";
import { WorkListSummary } from "./WorkListSummary";

const workListSummaryMeta = {
	title: "Work List/WorkListSummary",
	component: WorkListSummary,
} satisfies Meta<typeof WorkListSummary>;

export default workListSummaryMeta;
type WorkListSummaryStory = StoryObj<typeof workListSummaryMeta>;

export const Default: WorkListSummaryStory = {
	args: {
		analyzedAt: "2026-01-15T00:30:00.000Z",
		analyzedRecordingDayCount: 3,
		recorderCount: 2,
	},
};

export const LongValues: WorkListSummaryStory = {
	args: {
		analyzedAt: "2026-12-31T23:59:00.000Z",
		analyzedRecordingDayCount: 120,
		recorderCount: 48,
	},
};
