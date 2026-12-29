import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import colors from "tailwindcss/colors";
import { describe, expect, it } from "vitest";
import tailwindConfiguration from "../../../tailwind.config";

const styles = readFileSync(
	resolve(process.cwd(), "src/ui/styles.css"),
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

describe("brand palette variables", () => {
	it.each(shades)(
		"keeps neutral-%i equal to the Tailwind palette when the flag is off",
		(shade) => {
			expect(flagOff[`--color-neutral-${shade}`].toLowerCase()).toBe(
				colors.neutral[shade].toLowerCase(),
			);
		},
	);

	it("keeps the action and sidebar defaults equal to the values used before the flag", () => {
		expect(flagOff["--color-action"].toLowerCase()).toBe("#0a0a0a");
		expect(flagOff["--color-action-hover"].toLowerCase()).toBe("#262626");
		expect(flagOff["--color-login-action"].toLowerCase()).toBe("#404040");
		expect(flagOff["--color-sidebar"].toLowerCase()).toBe("#ffffff");
		expect(flagOff["--color-sidebar-ink"].toLowerCase()).toBe("#0a0a0a");
		expect(flagOff["--color-sidebar-muted"].toLowerCase()).toBe("#737373");
		expect(flagOff["--color-sidebar-line"].toLowerCase()).toBe("#e5e5e5");
		expect(flagOff["--color-sidebar-hover"].toLowerCase()).toBe("#f5f5f5");
		expect(flagOff["--color-sidebar-active"]).toBe("transparent");
	});

	it("keeps the status and page colours equal to the values used before the flag", () => {
		expect(flagOff["--color-error"].toLowerCase()).toBe("#b91c1c");
		expect(flagOff["--color-recording"].toLowerCase()).toBe("#dc2626");
		expect(flagOff["--color-page"].toLowerCase()).toBe("#ffffff");
		expect(flagOff["--color-progress"].toLowerCase()).toBe(
			colors.slate[500].toLowerCase(),
		);
		expect(flagOff["--color-error"]).toBe(colors.red[700].toLowerCase());
		expect(flagOff["--color-recording"]).toBe(colors.red[600].toLowerCase());
	});

	it("maps the brand values from the approved palette when the flag is on", () => {
		expect(hexOf(flagOn["--color-page"])).toBe("FBFAF7");
		expect(hexOf(flagOn["--color-error"])).toBe("B91C1C");
		expect(hexOf(flagOn["--color-recording"])).toBe("DC2626");
		expect(hexOf(flagOn["--color-success"])).toBe("166534");
		expect(hexOf(flagOn["--color-progress"])).toBe("596579");
		expect(hexOf(flagOn["--color-neutral-50"])).toBe("FBFAF7");
		expect(hexOf(flagOn["--color-neutral-200"])).toBe("D9D7D1");
		expect(hexOf(flagOn["--color-neutral-500"])).toBe("596579");
		expect(hexOf(flagOn["--color-neutral-950"])).toBe("1F2937");
		expect(hexOf(flagOn["--color-neutral-800"])).toBe("1D4E89");
		expect(hexOf(flagOn["--color-action"])).toBe("1D4E89");
		expect(hexOf(flagOn["--color-login-action"])).toBe("1D4E89");
		expect(hexOf(flagOn["--color-sidebar"])).toBe("163B65");
		expect(hexOf(flagOn["--color-sidebar-ink"])).toBe("F8FAFC");
		expect(hexOf(flagOn["--color-sidebar-active"])).toBe("1D4E89");
	});

	it("keeps every text colour at least 4.5 to 1 against its background when the flag is on", () => {
		const pairs: Array<[string, string]> = [
			[flagOn["--color-neutral-950"], flagOn["--color-neutral-50"]],
			[flagOn["--color-neutral-950"], "#FFFFFF"],
			[flagOn["--color-neutral-500"], flagOn["--color-neutral-50"]],
			[flagOn["--color-neutral-500"], "#FFFFFF"],
			[flagOn["--color-neutral-400"], "#FFFFFF"],
			[flagOn["--color-neutral-600"], "#FFFFFF"],
			[flagOn["--color-neutral-700"], "#FFFFFF"],
			["#FFFFFF", flagOn["--color-action"]],
			["#FFFFFF", flagOn["--color-action-hover"]],
			[flagOn["--color-sidebar-ink"], flagOn["--color-sidebar"]],
			[flagOn["--color-sidebar-ink"], flagOn["--color-sidebar-hover"]],
			[flagOn["--color-sidebar-ink"], flagOn["--color-sidebar-active"]],
			[flagOn["--color-sidebar-muted"], flagOn["--color-sidebar"]],
			["#B91C1C", "#FFFFFF"],
			["#B91C1C", flagOn["--color-page"]],
			["#166534", "#FFFFFF"],
		];
		for (const [foreground, background] of pairs)
			expect(
				contrastRatio(hexOf(foreground), hexOf(background)),
			).toBeGreaterThanOrEqual(4.5);
	});
});

describe("tailwind red shades resolve to the status tokens", () => {
	it("maps red-700 to the error token, red-600 to the recording token and slate-500 to the progress token", () => {
		expect(tailwindConfiguration.theme?.extend?.colors).toMatchObject({
			red: {
				600: "var(--color-recording)",
				700: "var(--color-error)",
			},
			slate: {
				500: "var(--color-progress)",
			},
		});
	});
});
