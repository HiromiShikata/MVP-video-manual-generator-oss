import { describe, expect, it } from "vitest";
import type { SkillNextRequirement } from "../../../domain/skill/skillLevelRules";
import {
	formatDateOnly,
	formatMinutes,
	formatOccurrenceAndMedian,
	formatSkillNextRequirement,
} from "./formatSkillValues";

describe("formatSkillValues", () => {
	it.each([
		{ seconds: null, expected: "-分" },
		{ seconds: 0, expected: "0分" },
		{ seconds: 659, expected: "11分" },
		{ seconds: 660, expected: "11分" },
	])("formats $seconds seconds as $expected", ({ seconds, expected }) => {
		expect(formatMinutes(seconds)).toBe(expected);
	});

	it("shows null as a dash", () => {
		expect(formatDateOnly(null)).toBe("-");
	});

	it("shows the date in the viewer's local time zone", () => {
		const localNoon = new Date(2026, 11, 24, 12, 0, 0);
		expect(formatDateOnly(localNoon.toISOString())).toBe("2026/12/24");
	});

	it.each([
		{ occurrenceCount: 0, medianDurationSeconds: null, expected: "0回" },
		{ occurrenceCount: 6, medianDurationSeconds: 660, expected: "6回・11分" },
		{ occurrenceCount: 1, medianDurationSeconds: null, expected: "1回" },
	])(
		"formats $occurrenceCount occurrences and median $medianDurationSeconds",
		({ occurrenceCount, medianDurationSeconds, expected }) => {
			expect(
				formatOccurrenceAndMedian(occurrenceCount, medianDurationSeconds),
			).toBe(expected);
		},
	);

	it.each<{ requirement: SkillNextRequirement; expected: string }>([
		{
			requirement: { kind: "readCurrentManual" },
			expected: "マニュアルを読む",
		},
		{
			requirement: { kind: "recordOccurrences", remainingOccurrenceCount: 2 },
			expected: "あと 2 回の実施",
		},
		{
			requirement: { kind: "referenceDurationUnavailable" },
			expected: "基準の時間が出るまで待つ",
		},
		{
			requirement: {
				kind: "reduceDurationToLimit",
				currentMedianSeconds: 1500,
				limitSeconds: 1320,
			},
			expected: "中央値 22 分以内",
		},
		{
			requirement: { kind: "shareManual" },
			expected: "自分の共有を手順書にする",
		},
		{ requirement: { kind: "none" }, expected: "なし" },
	])(
		"states the next requirement $requirement.kind",
		({ requirement, expected }) => {
			expect(formatSkillNextRequirement(requirement)).toBe(expected);
		},
	);
});
