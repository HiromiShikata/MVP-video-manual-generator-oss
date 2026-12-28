import { describe, expect, it } from "vitest";
import { appendRecordingSegment } from "./RecordingSegment";
import type { RecordingSegment } from "./RecordingSegment";

const segment = (segmentSequenceNumber: number, segmentByteSize: number) =>
	({ segmentSequenceNumber, segmentByteSize }) as RecordingSegment;

describe("recording segment append", () => {
	it("appends the first segment to an empty list", () => {
		const result = appendRecordingSegment([], segment(1, 100));
		expect(result.status).toBe("ok");
		if (result.status === "ok") expect(result.segments).toHaveLength(1);
	});

	it.each([
		{ existing: [segment(1, 100)], next: segment(2, 100), expected: "ok" },
		{
			existing: [segment(1, 100), segment(2, 100)],
			next: segment(4, 100),
			expected: "error",
		},
	])("handles the next sequence number", ({ existing, next, expected }) => {
		const result = appendRecordingSegment(existing, next);
		expect(result.status).toBe(expected);
		if (expected === "error")
			expect(result).toEqual({ status: "error", reason: "sequenceGap" });
	});

	it("rejects a segment with a negative byte size", () => {
		expect(appendRecordingSegment([], segment(1, -1))).toEqual({
			status: "error",
			reason: "negativeByteSize",
		});
	});
});
