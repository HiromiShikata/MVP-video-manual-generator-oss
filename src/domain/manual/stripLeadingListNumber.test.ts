import { describe, expect, it } from "vitest";
import { stripLeadingListNumber } from "./stripLeadingListNumber";

describe("stripLeadingListNumber", () => {
	it.each([
		{
			title: "an ASCII number followed by a dot",
			input: "1. 保存する",
			expected: "保存する",
		},
		{
			title: "an ASCII number followed by a parenthesis",
			input: "1) 保存する",
			expected: "保存する",
		},
		{
			title: "a full-width number followed by a full-width dot",
			input: "１．保存する",
			expected: "保存する",
		},
		{
			title: "a two-digit number followed by a full-width parenthesis",
			input: "12）保存する",
			expected: "保存する",
		},
		{
			title: "a number directly followed by a Japanese character",
			input: "10日までに提出する",
			expected: "10日までに提出する",
		},
		{
			title: "a decimal number without whitespace after the dot",
			input: "1.5kg を量る",
			expected: "1.5kg を量る",
		},
		{
			title: "a number in the middle of the text",
			input: "保存する 1. 終わり",
			expected: "保存する 1. 終わり",
		},
		{ title: "an empty string", input: "", expected: "" },
		{
			title: "leading whitespace and extra whitespace after the marker",
			input: "   3.  送信",
			expected: "送信",
		},
	])("returns the expected text for $title", ({ input, expected }) => {
		expect(stripLeadingListNumber(input)).toBe(expected);
	});
});
