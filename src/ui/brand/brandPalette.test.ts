import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const styles = readFileSync(
	resolve(process.cwd(), "src/ui/styles.css"),
	"utf8",
);
const tailwindTheme = readFileSync(
	resolve(process.cwd(), "node_modules/tailwindcss/theme.css"),
	"utf8",
);

const declarationsOf = (selector: string): Record<string, string> => {
	const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const block = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(styles);
	if (block === null) throw new Error(`missing block ${selector}`);
	const declarations: Record<string, string> = {};
	for (const match of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
		declarations[match[1]] = match[2].trim();
	return declarations;
};

const flagOff = declarationsOf(":root");
const flagOn = {
	...flagOff,
	...declarationsOf(':root[data-brand="on"]'),
};

const tailwindDefault = (name: string): string => {
	const match = new RegExp(`--color-${name}:\\s*([^;]+);`).exec(tailwindTheme);
	if (match === null) throw new Error(`missing Tailwind default ${name}`);
	return match[1].trim();
};

const themeMapping = (name: string): string | undefined =>
	new RegExp(`--color-${name}:\\s*([^;]+);`)
		.exec(styles.slice(0, styles.indexOf(":root")))?.[1]
		.trim();

const shades = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

const luminance = (hex: string): number => {
	const channels = [0, 2, 4]
		.map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
		.map((value) =>
			value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
		);
	return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};

const contrastRatio = (foreground: string, background: string): number => {
	const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
		(a, b) => b - a,
	);
	return (lighter + 0.05) / (darker + 0.05);
};

const hexOf = (value: string): string => value.replace(/^#/, "").toUpperCase();

describe("brand palette variables when the flag is off", () => {
	it.each(shades)(
		"keeps neutral-%i equal to the Tailwind default palette",
		(shade) => {
			expect(flagOff[`--palette-neutral-${shade}`]).toBe(
				tailwindDefault(`neutral-${shade}`),
			);
		},
	);

	it("keeps the action, login and sidebar colours equal to the values used before the flag", () => {
		expect(flagOff["--palette-action"]).toBe(tailwindDefault("neutral-950"));
		expect(flagOff["--palette-action-hover"]).toBe(
			tailwindDefault("neutral-800"),
		);
		expect(flagOff["--palette-login-action"]).toBe(
			tailwindDefault("neutral-700"),
		);
		expect(flagOff["--palette-sidebar"].toLowerCase()).toBe("#ffffff");
		expect(flagOff["--palette-sidebar-ink"]).toBe(
			tailwindDefault("neutral-950"),
		);
		expect(flagOff["--palette-sidebar-muted"]).toBe(
			tailwindDefault("neutral-500"),
		);
		expect(flagOff["--palette-sidebar-line"]).toBe(
			tailwindDefault("neutral-200"),
		);
		expect(flagOff["--palette-sidebar-hover"]).toBe(
			tailwindDefault("neutral-100"),
		);
		expect(flagOff["--palette-sidebar-active"]).toBe("transparent");
	});

	it("keeps the status and progress colours equal to the Tailwind defaults used before the flag", () => {
		expect(flagOff["--palette-error"]).toBe(tailwindDefault("red-700"));
		expect(flagOff["--palette-recording"]).toBe(tailwindDefault("red-600"));
		expect(flagOff["--palette-success"]).toBe(tailwindDefault("green-800"));
		expect(flagOff["--palette-progress"]).toBe(tailwindDefault("slate-500"));
		expect(flagOff["--palette-page"].toLowerCase()).toBe("#ffffff");
	});
});

describe("brand palette variables when the flag is on", () => {
	it("maps the brand values from the approved palette", () => {
		expect(hexOf(flagOn["--palette-neutral-50"])).toBe("FBFAF7");
		expect(hexOf(flagOn["--palette-neutral-200"])).toBe("D9D7D1");
		expect(hexOf(flagOn["--palette-neutral-500"])).toBe("596579");
		expect(hexOf(flagOn["--palette-neutral-950"])).toBe("1F2937");
		expect(hexOf(flagOn["--palette-neutral-800"])).toBe("1D4E89");
		expect(hexOf(flagOn["--palette-action"])).toBe("1D4E89");
		expect(hexOf(flagOn["--palette-login-action"])).toBe("1D4E89");
		expect(hexOf(flagOn["--palette-sidebar"])).toBe("163B65");
		expect(hexOf(flagOn["--palette-sidebar-ink"])).toBe("F8FAFC");
		expect(hexOf(flagOn["--palette-sidebar-active"])).toBe("1D4E89");
		expect(hexOf(flagOn["--palette-page"])).toBe("FBFAF7");
		expect(hexOf(flagOn["--palette-error"])).toBe("B91C1C");
		expect(hexOf(flagOn["--palette-recording"])).toBe("DC2626");
		expect(hexOf(flagOn["--palette-success"])).toBe("166534");
		expect(hexOf(flagOn["--palette-progress"])).toBe("596579");
	});

	it("keeps every text colour at least 4.5 to 1 against its background", () => {
		const pairs: Array<[string, string]> = [
			[flagOn["--palette-neutral-950"], flagOn["--palette-neutral-50"]],
			[flagOn["--palette-neutral-950"], "#FFFFFF"],
			[flagOn["--palette-neutral-500"], flagOn["--palette-neutral-50"]],
			[flagOn["--palette-neutral-500"], "#FFFFFF"],
			[flagOn["--palette-neutral-400"], "#FFFFFF"],
			[flagOn["--palette-neutral-600"], "#FFFFFF"],
			[flagOn["--palette-neutral-700"], "#FFFFFF"],
			["#FFFFFF", flagOn["--palette-action"]],
			["#FFFFFF", flagOn["--palette-action-hover"]],
			["#FFFFFF", flagOn["--palette-login-action"]],
			[flagOn["--palette-sidebar-ink"], flagOn["--palette-sidebar"]],
			[flagOn["--palette-sidebar-ink"], flagOn["--palette-sidebar-hover"]],
			[flagOn["--palette-sidebar-ink"], flagOn["--palette-sidebar-active"]],
			[flagOn["--palette-sidebar-muted"], flagOn["--palette-sidebar"]],
			["#B91C1C", "#FFFFFF"],
			["#B91C1C", flagOn["--palette-page"]],
			["#166534", "#FFFFFF"],
		];
		for (const [foreground, background] of pairs)
			expect(
				contrastRatio(hexOf(foreground), hexOf(background)),
			).toBeGreaterThanOrEqual(4.5);
	});
});

describe("theme mapping to the palette variables", () => {
	it("maps the neutral, action, status and progress theme colours to the palette variables", () => {
		expect(themeMapping("neutral-950")).toBe("var(--palette-neutral-950)");
		expect(themeMapping("action")).toBe("var(--palette-action)");
		expect(themeMapping("login-action")).toBe("var(--palette-login-action)");
		expect(themeMapping("sidebar-active")).toBe(
			"var(--palette-sidebar-active)",
		);
		expect(themeMapping("page")).toBe("var(--palette-page)");
	});

	it("maps red-700 to the error palette, red-600 to the recording palette and slate-500 to the progress palette", () => {
		expect(themeMapping("red-700")).toBe("var(--palette-error)");
		expect(themeMapping("red-600")).toBe("var(--palette-recording)");
		expect(themeMapping("slate-500")).toBe("var(--palette-progress)");
	});
});
