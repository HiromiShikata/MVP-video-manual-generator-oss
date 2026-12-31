import type { Meta, StoryObj } from "@storybook/react";
import { withEmptyStateFlagOn } from "../EmptyListLine";
import { RecordingListPage } from "./RecordingListPage";
import type { RecordingApiValue } from "./recordingApiClient";

const recordings: RecordingApiValue[] = [
	{
		recordingId: "recording-001",
		startedAt: "2026-12-23T09:00:00Z",
		recorderUserId: "経理部 課長",
		recorderDisplayName: "利用者 H",
		stoppedAt: null,
		recordingStatus: "recording",
		workOccurrenceCount: 0,
	},
	{
		recordingId: "recording-002",
		startedAt: "2026-12-22T13:15:00Z",
		recorderUserId: "経理部 担当",
		recorderDisplayName: "利用者 C",
		stoppedAt: "2026-12-22T13:42:00Z",
		recordingStatus: "saved",
		workOccurrenceCount: 4,
	},
	{
		recordingId: "recording-003",
		startedAt: "2026-12-21T16:30:00Z",
		recorderUserId: "総務部 担当",
		recorderDisplayName: "利用者 I",
		stoppedAt: "2026-12-21T16:31:00Z",
		recordingStatus: "failed",
		workOccurrenceCount: 3,
	},
];

const recordingListPageMeta = {
	title: "Recording/RecordingListPage",
	component: RecordingListPage,
	decorators: [withEmptyStateFlagOn],
} satisfies Meta<typeof RecordingListPage>;

export default recordingListPageMeta;
type RecordingListPageStory = StoryObj<typeof recordingListPageMeta>;

export const Empty: RecordingListPageStory = {
	args: { recordings: [] },
};

export const WithRecordingStatuses: RecordingListPageStory = {
	args: {
		recordings,
	},
};
