import { describe, expect, it } from "vitest";
import { formatRecordingTime } from "./formatRecordingTime";

describe("formatRecordingTime", () => {
	it.each([
		[0, "00:00"],
		[65, "01:05"],
		[3599, "59:59"],
		[3600, "1:00:00"],
		[3661, "1:01:01"],
	])("formats %i whole seconds as %s", (totalSeconds, expected) => {
		expect(formatRecordingTime(totalSeconds)).toBe(expected);
	});
});
