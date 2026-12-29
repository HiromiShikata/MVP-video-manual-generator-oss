import type { Meta, StoryObj } from "@storybook/react";
import { RecordingControl } from "./RecordingControl";

const recordingControlMeta = {
	title: "Recording/RecordingControl",
	component: RecordingControl,
} satisfies Meta<typeof RecordingControl>;

export default recordingControlMeta;
type RecordingControlStory = StoryObj<typeof recordingControlMeta>;

export const Idle: RecordingControlStory = {
	args: {
		status: "idle",
		onStart: () => {},
		onStop: () => {},
	},
};

export const Saving: RecordingControlStory = {
	args: {
		status: "idle",
		saving: true,
		onStart: () => {},
		onStop: () => {},
	},
};

export const Recording: RecordingControlStory = {
	args: {
		status: "recording",
		elapsedSeconds: 125,
		microphoneOn: true,
		onStart: () => {},
		onStop: () => {},
	},
};

export const Unsupported: RecordingControlStory = {
	args: {
		status: "unsupported",
		onStart: () => {},
		onStop: () => {},
	},
};
