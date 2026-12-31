import { describe, expect, it } from "vitest";
import { parseCsv } from "./parseCsv";

describe("parseCsv", () => {
	it.each([
		{
			name: "parses BOM, CRLF, quoted commas and newlines, and escaped quotes",
			text: '\uFEFFname,note\r\nAlice,"hello,\r\nworld"\r\nBob,"said ""yes"""\r\n',
			expected: [
				["name", "note"],
				["Alice", "hello,\r\nworld"],
				["Bob", 'said "yes"'],
			],
		},
		{
			name: "accepts LF and skips empty lines without a phantom trailing row",
			text: "name,note\n\nAlice,one\n\n",
			expected: [
				["name", "note"],
				["Alice", "one"],
			],
		},
	])("$name", ({ text, expected }) => expect(parseCsv(text)).toEqual(expected));
});
