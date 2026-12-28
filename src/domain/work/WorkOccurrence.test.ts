import { describe, expect, it } from "vitest";
import { createWorkOccurrence } from "./WorkOccurrence";

const input = {
	workId: "work-1",
	recordingId: "recording-1",
	workerUserId: "user-1",
};

describe("work occurrence creation", () => {
	it.each([
		{ startOffsetSeconds: 0, endOffsetSeconds: 1, expected: "ok" },
		{ startOffsetSeconds: 2, endOffsetSeconds: 5, expected: "ok" },
		{ startOffsetSeconds: -1, endOffsetSeconds: 1, expected: "error" },
		{ startOffsetSeconds: 1, endOffsetSeconds: 1, expected: "error" },
		{ startOffsetSeconds: 2, endOffsetSeconds: 1, expected: "error" },
		{
			startOffsetSeconds: Number.NaN,
			endOffsetSeconds: 1,
			expected: "error",
		},
		{
			startOffsetSeconds: 0,
			endOffsetSeconds: Number.POSITIVE_INFINITY,
			expected: "error",
		},
		{
			startOffsetSeconds: 0,
			endOffsetSeconds: Number.NaN,
			expected: "error",
		},
	])(
		"returns $expected for offsets $startOffsetSeconds to $endOffsetSeconds",
		({ startOffsetSeconds, endOffsetSeconds, expected }) => {
			const result = createWorkOccurrence({
				...input,
				startOffsetSeconds,
				endOffsetSeconds,
			});
			if (expected === "ok") {
				expect(result).toEqual({
					status: "ok",
					occurrence: { ...input, startOffsetSeconds, endOffsetSeconds },
				});
				return;
			}
			expect(result).toEqual({ status: "error", reason: "invalidRange" });
		},
	);
});
