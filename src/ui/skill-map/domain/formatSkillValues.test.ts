import { describe, expect, it } from "vitest";
import type { SkillNextRequirement } from "../../../domain/skill/skillLevelRules";
import {
	formatDateOnly,
	formatMinutes,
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

	it.each([
		{ isoUtc: null, expected: "-" },
		{ isoUtc: "2026-12-20T03:00:00.000Z", expected: "2026-12-20" },
	])("keeps the UTC date of $isoUtc", ({ isoUtc, expected }) => {
		expect(formatDateOnly(isoUtc)).toBe(expected);
	});

	it.each<{ requirement: SkillNextRequirement; expected: string }>([
		{ requirement: { kind: "readCurrentManual" }, expected: "手順書を読む" },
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
			expected: "1 回の時間を 22分 以内にする",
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
