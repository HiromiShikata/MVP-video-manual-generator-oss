import type { Meta, StoryObj } from "@storybook/react";
import { RecordingVideoPlayer } from "./RecordingVideoPlayer";

const recordingVideoPlayerMeta = {
	title: "Recording/RecordingVideoPlayer",
	component: RecordingVideoPlayer,
} satisfies Meta<typeof RecordingVideoPlayer>;

export default recordingVideoPlayerMeta;
type RecordingVideoPlayerStory = StoryObj<typeof recordingVideoPlayerMeta>;

export const Recording: RecordingVideoPlayerStory = {
	args: {
		source: "/recording.webm",
		durationSeconds: 28092,
	},
};
