import { describe, expect, it } from "vitest";
import type { ManualId } from "../shared/ids";
import { createVideoEditInstruction } from "./VideoEditInstruction";

const manualId = "manual-1" as ManualId;
const validInput = {
	manualId,
	manualVersionNumber: 1,
	editAction: "cut",
	startOffsetSeconds: 0,
	endOffsetSeconds: 5,
};

describe("video edit instruction", () => {
	it("creates an instruction for a non-negative valid range", () => {
		expect(createVideoEditInstruction(validInput)).toEqual({
			status: "ok",
			instruction: { ...validInput, appliedAt: null },
		});
	});

	it.each([
		{ startOffsetSeconds: 5, endOffsetSeconds: 5 },
		{ startOffsetSeconds: 5, endOffsetSeconds: 4 },
	])(
		"rejects an end offset that is not after the start offset",
		({ startOffsetSeconds, endOffsetSeconds }) => {
			expect(
				createVideoEditInstruction({
					...validInput,
					startOffsetSeconds,
					endOffsetSeconds,
				}),
			).toEqual({ status: "error", reason: "invalidRange" });
		},
	);

	it("rejects a negative start offset", () => {
		expect(
			createVideoEditInstruction({ ...validInput, startOffsetSeconds: -1 }),
		).toEqual({ status: "error", reason: "negativeOffset" });
	});
});
