import { ManualVideoPlayer } from "./ManualVideoPlayer";

export default {
	title: "Manual/ManualVideoPlayer",
	component: ManualVideoPlayer,
};

export const WithoutVideo = {
	args: {
		src: null,
	},
};

export const WithVideo = {
	args: {
		src: "/storybook/fictional-manual.webm",
	},
};
