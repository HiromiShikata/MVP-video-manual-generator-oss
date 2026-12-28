import { AppShellFrame } from "./AppShellFrame";

export default {
	title: "App Shell/AppShellFrame",
	component: AppShellFrame,
};

export const Default = {
	args: {
		title: "動画から手順書",
		children: "本文",
	},
};

export const WithAdministration = {
	args: {
		showAdministration: true,
		title: "動画から手順書",
		children: "本文",
	},
};
