import { describe, expect, it } from "vitest";
import {
	formatDailyOccurrenceCount,
	formatDailyTimeSpan,
	formatWorkingTimeSharePercent,
} from "./formatWorkListValues";

describe("formatWorkListValues", () => {
	it.each([
		{ caseName: "one decimal", input: 6.1, expected: "6.1回" },
		{ caseName: "whole number", input: 1, expected: "1.0回" },
	])("formats the daily count with $caseName", ({ input, expected }) => {
		expect(formatDailyOccurrenceCount(input)).toBe(expected);
	});

	it.each([
		{ caseName: "under an hour", seconds: 58 * 60, expected: "58分" },
		{
			caseName: "an hour and five minutes",
			seconds: 65 * 60,
			expected: "1時間05分",
		},
		{ caseName: "a round hour", seconds: 2 * 3600 + 14, expected: "2時間00分" },
	])("formats a time span of $caseName", ({ seconds, expected }) => {
		expect(formatDailyTimeSpan(seconds)).toBe(expected);
	});

	it.each([
		{
			caseName: "a fraction rounds to the nearest percent",
			input: 12.4,
			expected: "12%",
		},
		{ caseName: "a fraction rounds up", input: 12.5, expected: "13%" },
	])("formats the share with $caseName", ({ input, expected }) => {
		expect(formatWorkingTimeSharePercent(input)).toBe(expected);
	});
});
