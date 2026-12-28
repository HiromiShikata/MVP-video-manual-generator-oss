import { describe, expect, it } from "vitest";
import { toJstCalendarDate } from "./toJstCalendarDate";

describe("toJstCalendarDate", () => {
	it.each([
		{
			instant: "2026-12-23T14:59:59Z",
			expected: { status: "ok", jstCalendarDate: "2026-12-23" },
		},
		{
			instant: "2026-12-23T15:30:00Z",
			expected: { status: "ok", jstCalendarDate: "2026-12-24" },
		},
		{
			instant: "2026-12-23T15:30:00+09:00",
			expected: { status: "ok", jstCalendarDate: "2026-12-23" },
		},
		{
			instant: "not-an-iso-instant",
			expected: { status: "error", reason: "invalidInstant" },
		},
	])(
		"returns the JST calendar date or an invalid instant error",
		({ instant, expected }) => {
			expect(toJstCalendarDate(instant)).toEqual(expected);
		},
	);
});
