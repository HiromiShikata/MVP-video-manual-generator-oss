import type { StorybookConfig } from "@storybook/react-vite";

const storybookConfiguration: StorybookConfig = {
	stories: ["../src/**/*.stories.@(js|jsx|mjs|ts|tsx)"],
	addons: [],
	framework: {
		name: "@storybook/react-vite",
		options: {},
	},
};

export default storybookConfiguration;
