import { afterEach, describe, expect, it } from "vitest";
import { formatSkillDate } from "./formatSkillDate";

const originalTimeZone = process.env.TZ;

afterEach(() => {
	process.env.TZ = originalTimeZone ?? "UTC";
});

describe("formatSkillDate", () => {
	it.each([
		{
			name: "shows the next day in Tokyo for a late UTC time",
			timeZone: "Asia/Tokyo",
			iso: "2026-12-09T20:00:00Z",
			expected: "2026/12/10",
		},
		{
			name: "shows the same day in Los Angeles for an early UTC time",
			timeZone: "America/Los_Angeles",
			iso: "2026-12-10T03:00:00Z",
			expected: "2026/12/09",
		},
		{
			name: "shows the UTC day in UTC",
			timeZone: "UTC",
			iso: "2026-12-09T20:00:00Z",
			expected: "2026/12/09",
		},
	])("$name", ({ timeZone, iso, expected }) => {
		process.env.TZ = timeZone;
		expect(formatSkillDate(iso)).toBe(expected);
	});
});
