import { describe, expect, it } from "vitest";
import { calculateWorkingTimeSharePercent } from "./calculateWorkingTimeSharePercent";

describe("working time share percent", () => {
	it.each([
		{ workSeconds: 0, totalSeconds: 0, expected: 0 },
		{ workSeconds: 50, totalSeconds: 200, expected: 25 },
		{ workSeconds: 1, totalSeconds: 3, expected: 33 },
		{ workSeconds: 300, totalSeconds: 200, expected: 100 },
		{ workSeconds: 50, totalSeconds: -1, expected: 0 },
	])(
		"returns $expected for $workSeconds of $totalSeconds seconds",
		({ workSeconds, totalSeconds, expected }) => {
			expect(calculateWorkingTimeSharePercent(workSeconds, totalSeconds)).toBe(
				expected,
			);
		},
	);
});
