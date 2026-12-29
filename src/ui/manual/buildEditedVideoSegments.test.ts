import { describe, expect, it } from "vitest";
import {
	buildEditedVideoSegments,
	type EditedVideoInstructionRange,
	type EditedVideoTimelineSegment,
} from "./buildEditedVideoSegments";

const cut = (
	startOffsetSeconds: number,
	endOffsetSeconds: number,
): EditedVideoInstructionRange => ({
	editAction: "cut",
	startOffsetSeconds,
	endOffsetSeconds,
});
const blackout = (
	startOffsetSeconds: number,
	endOffsetSeconds: number,
): EditedVideoInstructionRange => ({
	editAction: "blackout",
	startOffsetSeconds,
	endOffsetSeconds,
});

describe("buildEditedVideoSegments", () => {
	it.each<
		[
			string,
			number,
			EditedVideoInstructionRange[],
			EditedVideoTimelineSegment[],
		]
	>([
		[
			"no instructions keeps the whole video",
			60,
			[],
			[{ kind: "keep", startOffsetSeconds: 0, endOffsetSeconds: 60 }],
		],
		[
			"a cut in the middle splits the keep ranges",
			60,
			[cut(10, 20)],
			[
				{ kind: "keep", startOffsetSeconds: 0, endOffsetSeconds: 10 },
				{ kind: "cut", startOffsetSeconds: 10, endOffsetSeconds: 20 },
				{ kind: "keep", startOffsetSeconds: 20, endOffsetSeconds: 60 },
			],
		],
		[
			"a blackout at the start keeps only the rest",
			30,
			[blackout(0, 5)],
			[
				{ kind: "blackout", startOffsetSeconds: 0, endOffsetSeconds: 5 },
				{ kind: "keep", startOffsetSeconds: 5, endOffsetSeconds: 30 },
			],
		],
		[
			"instructions are ordered and an overlap is clipped to the earlier one",
			40,
			[cut(20, 30), blackout(5, 22)],
			[
				{ kind: "keep", startOffsetSeconds: 0, endOffsetSeconds: 5 },
				{ kind: "blackout", startOffsetSeconds: 5, endOffsetSeconds: 22 },
				{ kind: "cut", startOffsetSeconds: 22, endOffsetSeconds: 30 },
				{ kind: "keep", startOffsetSeconds: 30, endOffsetSeconds: 40 },
			],
		],
		[
			"a range beyond the duration is clipped and an empty range is ignored",
			30,
			[cut(25, 99), cut(12, 12)],
			[
				{ kind: "keep", startOffsetSeconds: 0, endOffsetSeconds: 25 },
				{ kind: "cut", startOffsetSeconds: 25, endOffsetSeconds: 30 },
			],
		],
	])("%s", (_name, durationSeconds, instructions, expected) => {
		expect(buildEditedVideoSegments(durationSeconds, instructions)).toEqual(
			expected,
		);
	});
});
