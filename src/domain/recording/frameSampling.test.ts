import { describe, expect, it } from "vitest";
import { firstOffsetPerBucket } from "./frameSampling";
import {
	frameIntervalMillisecondsFor,
	recordingEncoding,
} from "./recordingEncoding";

describe("firstOffsetPerBucket", () => {
	it("keeps only the earliest offset of each bucket", () => {
		expect(firstOffsetPerBucket([0, 5, 10, 55, 60, 65, 120], 60)).toEqual([
			0, 60, 120,
		]);
	});

	it("sorts the offsets before choosing the earliest of each bucket", () => {
		expect(firstOffsetPerBucket([65, 5, 60, 0], 60)).toEqual([0, 60]);
	});

	it("returns an empty list for no offsets", () => {
		expect(firstOffsetPerBucket([], 60)).toEqual([]);
	});
});

describe("recordingEncoding frame timing", () => {
	it("captures a recording frame every 5 seconds when step scenes are enabled", () => {
		expect(recordingEncoding.frameIntervalMilliseconds).toBe(5000);
	});

	it.each([
		{ stepScenesEnabled: true, expectedIntervalMilliseconds: 5000 },
		{ stepScenesEnabled: false, expectedIntervalMilliseconds: 60000 },
	])(
		"selects the frame interval for step scenes flag $stepScenesEnabled",
		({ stepScenesEnabled, expectedIntervalMilliseconds }) => {
			expect(frameIntervalMillisecondsFor(stepScenesEnabled)).toBe(
				expectedIntervalMilliseconds,
			);
		},
	);

	it("keeps one analysis frame per 60-second bucket", () => {
		expect(recordingEncoding.analysisFrameBucketSeconds).toBe(60);
	});
});
