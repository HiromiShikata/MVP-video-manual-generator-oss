import type { Config } from "tailwindcss";

const tailwindConfiguration: Config = {
	content: ["./src/**/*.{js,ts,jsx,tsx}"],
	theme: {
		extend: {
			colors: {
				border: "#e5e5e5",
				foreground: "#171717",
				muted: "#737373",
				surface: "#ffffff",
			},
		},
	},
	plugins: [],
};

export default tailwindConfiguration;
