import { describe, expect, it } from "vitest";
import { isSkillLevel } from "./SkillLevel";

describe("skill level membership", () => {
	it.each([
		{ value: 0, expected: false },
		{ value: 1, expected: true },
		{ value: 2, expected: true },
		{ value: 3, expected: true },
		{ value: 4, expected: true },
		{ value: 5, expected: false },
		{ value: 1.5, expected: false },
		{ value: -1, expected: false },
	])("isSkillLevel($value) is $expected", ({ value, expected }) => {
		expect(isSkillLevel(value)).toBe(expected);
	});
});
