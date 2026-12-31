import type { Meta, StoryObj } from "@storybook/react";
import { RecordingDetailPage } from "./RecordingDetailPage";
import type { RecordingApiValue } from "./recordingApiClient";

const recording: RecordingApiValue = {
	recordingId: "recording-002",
	startedAt: "2026-12-22T09:15:00",
	recorderUserId: "経理部 担当",
	recorderDisplayName: "利用者 C",
	stoppedAt: "2026-12-22T13:48:00",
	recordingStatus: "saved",
};

const recordingDetailPageMeta = {
	title: "Recording/RecordingDetailPage",
	component: RecordingDetailPage,
} satisfies Meta<typeof RecordingDetailPage>;

export default recordingDetailPageMeta;
type RecordingDetailPageStory = StoryObj<typeof recordingDetailPageMeta>;

export const WithRecordedLength: RecordingDetailPageStory = {
	args: {
		recording: { ...recording, durationSeconds: 16380 },
		date: "2026-12-22",
		person: "利用者 C",
		playbackControlsEnabled: true,
	},
};

export const WithVideoAndWorkOccurrences: RecordingDetailPageStory = {
	args: {
		recording,
		date: "2026-12-22",
		person: "利用者 C",
		workOccurrences: [
			{
				workOccurrenceId: "work-001",
				title: "売掛金の消込",
				startTime: "09:15",
				endTime: "10:02",
				startMinuteOfDay: 9 * 60 + 15,
				endMinuteOfDay: 10 * 60 + 2,
			},
			{
				workOccurrenceId: "work-002",
				title: "経費精算のチェック",
				startTime: "10:10",
				endTime: "10:55",
				startMinuteOfDay: 10 * 60 + 10,
				endMinuteOfDay: 10 * 60 + 55,
			},
			{
				workOccurrenceId: "work-003",
				title: "請求書の発行",
				startTime: "13:05",
				endTime: "13:48",
				startMinuteOfDay: 13 * 60 + 5,
				endMinuteOfDay: 13 * 60 + 48,
			},
		],
	},
};
