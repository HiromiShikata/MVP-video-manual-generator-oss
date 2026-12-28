import { EditedVideoRenderPanel } from "./EditedVideoRenderPanel";

export default {
	title: "Manual/EditedVideoRenderPanel",
	component: EditedVideoRenderPanel,
};

export const Idle = {
	args: {
		status: "idle",
		canRender: true,
		errorMessage: null,
		onRender: () => undefined,
	},
};

export const Rendering = {
	args: {
		status: "rendering",
		canRender: true,
		errorMessage: null,
		onRender: () => undefined,
	},
};

export const Failed = {
	args: {
		status: "failed",
		canRender: true,
		errorMessage: "Fictional render error",
		onRender: () => undefined,
	},
};

export const NoInstruction = {
	args: {
		status: "idle",
		canRender: false,
		errorMessage: null,
		onRender: () => undefined,
	},
};
