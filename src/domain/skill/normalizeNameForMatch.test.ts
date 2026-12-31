import { describe, expect, it } from "vitest";
import { normalizeNameForMatch } from "./normalizeNameForMatch";

describe("skill name normalization for matching", () => {
	it.each([
		{
			title: "trims surrounding spaces",
			input: "  Expense check ",
			expected: "Expense check",
		},
		{
			title: "applies NFKC to full-width letters and the ideographic space",
			input: "　Ｅｘｐｅｎｓｅ check",
			expected: "Expense check",
		},
		{
			title: "applies NFKC to half-width katakana",
			input: "ｶﾀｶﾅ",
			expected: "カタカナ",
		},
		{
			title:
				"keeps a name with no surrounding spaces or compatibility characters",
			input: "Expense check",
			expected: "Expense check",
		},
		{
			title:
				"keeps capital letters, so a name with other capitals is another name",
			input: "Expense CHECK",
			expected: "Expense CHECK",
		},
		{
			title: "returns an empty string for a blank name",
			input: "   ",
			expected: "",
		},
	])("$title", ({ input, expected }) => {
		expect(normalizeNameForMatch(input)).toBe(expected);
	});
});
