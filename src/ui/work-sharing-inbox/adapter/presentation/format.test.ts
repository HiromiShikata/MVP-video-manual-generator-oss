import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { formatMonthDay, formatUtcDateTime } from "./format";

describe("work sharing request date display", () => {
	const originalTimeZone = process.env.TZ;
	beforeEach(() => {
		process.env.TZ = "Asia/Tokyo";
	});
	afterEach(() => {
		process.env.TZ = originalTimeZone;
	});
	it("shows the UTC clock when the display zone is utc, which is the default", () => {
		const cases = [
			{
				name: "date time",
				actual: formatUtcDateTime("2026-12-29T02:00:00.000Z"),
				expected: "2026-12-29 02:00",
			},
			{
				name: "month and day",
				actual: formatMonthDay("2026-12-29T16:30:00.000Z"),
				expected: "12/29",
			},
		];
		for (const c of cases) {
			expect({ name: c.name, value: c.actual }).toEqual({
				name: c.name,
				value: c.expected,
			});
		}
	});
	it("shows the viewer device clock when the display zone is device", () => {
		const cases = [
			{
				name: "date time",
				actual: formatUtcDateTime("2026-12-29T02:00:00.000Z", "device"),
				expected: "2026-12-29 11:00",
			},
			{
				name: "month and day crosses midnight",
				actual: formatMonthDay("2026-12-29T16:30:00.000Z", "device"),
				expected: "12/30",
			},
		];
		for (const c of cases) {
			expect({ name: c.name, value: c.actual }).toEqual({
				name: c.name,
				value: c.expected,
			});
		}
	});
});
