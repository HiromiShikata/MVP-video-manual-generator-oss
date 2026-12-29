import type { Config } from "tailwindcss";

// Colours are read from CSS variables defined in src/ui/styles.css, so the
// brand flag changes them at the root without touching the components.
const variable = (name: string) => `var(--color-${name})`;

const neutralShades = [
	50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
] as const;

const tailwindConfiguration: Config = {
	content: ["./src/**/*.{js,ts,jsx,tsx}"],
	theme: {
		extend: {
			colors: {
				border: "#e5e5e5",
				foreground: "#171717",
				muted: "#737373",
				surface: "#ffffff",
				neutral: Object.fromEntries(
					neutralShades.map((shade) => [shade, variable(`neutral-${shade}`)]),
				),
				action: {
					DEFAULT: variable("action"),
					hover: variable("action-hover"),
				},
				"login-action": variable("login-action"),
				sidebar: {
					DEFAULT: variable("sidebar"),
					ink: variable("sidebar-ink"),
					muted: variable("sidebar-muted"),
					line: variable("sidebar-line"),
					hover: variable("sidebar-hover"),
					active: variable("sidebar-active"),
				},
			},
		},
	},
	plugins: [],
};

export default tailwindConfiguration;
