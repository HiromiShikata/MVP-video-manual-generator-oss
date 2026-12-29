import { describe, expect, it } from "vitest";
import { utcDayOf } from "./utcDay";

describe("utcDayOf", () => {
	it("uses UTC fields at the day boundary", () => {
		const date = new Date("2026-12-31T23:30:00.000Z");
		expect(utcDayOf(date)).toBe(
			`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`,
		);
	});
});
