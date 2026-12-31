import { describe, expect, it } from "vitest";
import type { RecordingId } from "../../domain/shared/ids";
import {
	type ManualFrame,
	maxManualStepFrames,
	mergeAdjacentStepsSharingFrame,
	selectManualStepFrames,
} from "./manualStepFrames";

const FIRST_RECORDING_ID = "recording-1" as RecordingId;
const SECOND_RECORDING_ID = "recording-2" as RecordingId;
const UNKNOWN_RECORDING_ID = "recording-unknown" as RecordingId;

const frame = (
	recordingId: RecordingId,
	offsetSeconds: number,
	imageDataUrl = `data:image/png;base64,${recordingId}-${offsetSeconds}`,
): ManualFrame => ({ recordingId, offsetSeconds, imageDataUrl });

const occurrence = (
	recordingId: RecordingId,
	startOffsetSeconds: number,
	endOffsetSeconds: number,
) => ({ recordingId, startOffsetSeconds, endOffsetSeconds });

const keysOf = (frames: ManualFrame[]) =>
	frames.map((item) => ({
		recordingId: item.recordingId,
		offsetSeconds: item.offsetSeconds,
	}));

describe("maxManualStepFrames", () => {
	it("is 60 and stays within the documented OpenAI per-request image limit of 1500", () => {
		expect(maxManualStepFrames).toBe(60);
		expect(maxManualStepFrames).toBeLessThanOrEqual(1500);
	});
});

describe("selectManualStepFrames", () => {
	it.each([
		{
			title: "keeps a frame inside an occurrence range",
			frames: [frame(FIRST_RECORDING_ID, 15)],
			occurrences: [occurrence(FIRST_RECORDING_ID, 10, 20)],
			maxFrames: 100,
			expected: [{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 15 }],
		},
		{
			title: "drops frames before and after an occurrence range",
			frames: [frame(FIRST_RECORDING_ID, 5), frame(FIRST_RECORDING_ID, 25)],
			occurrences: [occurrence(FIRST_RECORDING_ID, 10, 20)],
			maxFrames: 100,
			expected: [],
		},
		{
			title: "keeps frames at both inclusive boundary offsets",
			frames: [frame(FIRST_RECORDING_ID, 10), frame(FIRST_RECORDING_ID, 20)],
			occurrences: [occurrence(FIRST_RECORDING_ID, 10, 20)],
			maxFrames: 100,
			expected: [
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 10 },
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 20 },
			],
		},
		{
			title: "drops frames of a recording that no occurrence names",
			frames: [frame(UNKNOWN_RECORDING_ID, 15)],
			occurrences: [occurrence(FIRST_RECORDING_ID, 10, 20)],
			maxFrames: 100,
			expected: [],
		},
		{
			title: "sorts kept frames by recording id, then by offset",
			frames: [
				frame(SECOND_RECORDING_ID, 12),
				frame(FIRST_RECORDING_ID, 18),
				frame(FIRST_RECORDING_ID, 12),
			],
			occurrences: [
				occurrence(FIRST_RECORDING_ID, 10, 20),
				occurrence(SECOND_RECORDING_ID, 10, 20),
			],
			maxFrames: 100,
			expected: [
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 12 },
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 18 },
				{ recordingId: SECOND_RECORDING_ID, offsetSeconds: 12 },
			],
		},
		{
			title: "returns all frames when fewer than maxFrames remain",
			frames: [
				frame(FIRST_RECORDING_ID, 11),
				frame(FIRST_RECORDING_ID, 13),
				frame(FIRST_RECORDING_ID, 17),
			],
			occurrences: [occurrence(FIRST_RECORDING_ID, 10, 20)],
			maxFrames: 5,
			expected: [
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 11 },
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 13 },
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 17 },
			],
		},
		{
			title:
				"thins evenly to exactly maxFrames, keeping the first and the last",
			frames: Array.from({ length: 10 }, (_, index) =>
				frame(FIRST_RECORDING_ID, index),
			),
			occurrences: [occurrence(FIRST_RECORDING_ID, 0, 9)],
			maxFrames: 4,
			expected: [
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 0 },
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 3 },
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 6 },
				{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 9 },
			],
		},
		{
			title: "keeps only the first of frames sharing a recording and offset",
			frames: [
				frame(FIRST_RECORDING_ID, 15, "data:image/png;base64,first"),
				frame(FIRST_RECORDING_ID, 15, "data:image/png;base64,second"),
			],
			occurrences: [occurrence(FIRST_RECORDING_ID, 10, 20)],
			maxFrames: 100,
			expected: [{ recordingId: FIRST_RECORDING_ID, offsetSeconds: 15 }],
		},
		{
			title: "returns an empty list for empty input",
			frames: [],
			occurrences: [occurrence(FIRST_RECORDING_ID, 10, 20)],
			maxFrames: 100,
			expected: [],
		},
	])("$title", ({ frames, occurrences, maxFrames, expected }) => {
		const selected = selectManualStepFrames({ frames, occurrences, maxFrames });

		expect(keysOf(selected)).toEqual(expected);
		expect(selected.length).toBeLessThanOrEqual(maxFrames);
	});

	it("returns exactly maxFrames items when more frames remain", () => {
		const frames = Array.from({ length: 25 }, (_, index) =>
			frame(FIRST_RECORDING_ID, index),
		);

		const selected = selectManualStepFrames({
			frames,
			occurrences: [occurrence(FIRST_RECORDING_ID, 0, 24)],
			maxFrames: 7,
		});

		expect(selected).toHaveLength(7);
		expect(selected[0]?.offsetSeconds).toBe(0);
		expect(selected[6]?.offsetSeconds).toBe(24);
	});

	it("selects at least one frame from every recording with frames in an occurrence", () => {
		const recordingIds = ["rec-a", "rec-b", "rec-c"] as RecordingId[];
		const frames = [
			...Array.from({ length: 500 }, (_, offsetSeconds) =>
				frame(recordingIds[0], offsetSeconds),
			),
			...Array.from({ length: 5 }, (_, offsetSeconds) =>
				frame(recordingIds[1], offsetSeconds),
			),
			...Array.from({ length: 500 }, (_, offsetSeconds) =>
				frame(recordingIds[2], offsetSeconds),
			),
		];
		const occurrences = recordingIds.map((recordingId) =>
			occurrence(recordingId, 0, 499),
		);

		const selected = selectManualStepFrames({
			frames,
			occurrences,
			maxFrames: 60,
		});

		expect(new Set(selected.map(({ recordingId }) => recordingId))).toEqual(
			new Set(recordingIds),
		);
		expect(selected).toHaveLength(60);
		expect(selected.length).toBeLessThanOrEqual(60);
	});
});

describe("mergeAdjacentStepsSharingFrame", () => {
	const stepOn = (
		heading: string,
		instruction: string,
		recordingId: RecordingId | null,
		offsetSeconds: number | null,
	) => ({
		heading,
		instruction,
		sceneRecordingId: recordingId,
		sceneRecordingOffsetSeconds: offsetSeconds,
	});
	const open = stepOn("Open", "open", FIRST_RECORDING_ID, 10);
	const select = stepOn("Select", "select", FIRST_RECORDING_ID, 10);
	const choose = stepOn("Choose", "choose", FIRST_RECORDING_ID, 10);
	const confirm = stepOn("Confirm", "confirm", FIRST_RECORDING_ID, 20);

	it.each([
		{
			label: "no steps",
			steps: [],
			expected: { status: "ok", steps: [] },
		},
		{
			label: "steps that each use their own frame stay unchanged",
			steps: [open, confirm],
			expected: { status: "ok", steps: [open, confirm] },
		},
		{
			label: "frames with the same offset in different recordings are distinct",
			steps: [open, stepOn("Other", "other", SECOND_RECORDING_ID, 10)],
			expected: {
				status: "ok",
				steps: [open, stepOn("Other", "other", SECOND_RECORDING_ID, 10)],
			},
		},
		{
			label: "a run of adjacent steps on one frame becomes one step",
			steps: [open, select, choose, confirm],
			expected: {
				status: "ok",
				steps: [
					stepOn(
						"Open・Select・Choose",
						"open\nselect\nchoose",
						FIRST_RECORDING_ID,
						10,
					),
					confirm,
				],
			},
		},
		{
			label: "a frameless step after a framed step merges into the framed step",
			steps: [open, stepOn("Continue", "continue", null, null)],
			expected: {
				status: "ok",
				steps: [
					stepOn("Open・Continue", "open\ncontinue", FIRST_RECORDING_ID, 10),
				],
			},
		},
		{
			label: "leading frameless steps merge into the following framed step",
			steps: [
				stepOn("Prepare", "prepare", null, null),
				stepOn("Check", "check", null, null),
				open,
			],
			expected: {
				status: "ok",
				steps: [
					stepOn(
						"Prepare・Check・Open",
						"prepare\ncheck\nopen",
						FIRST_RECORDING_ID,
						10,
					),
				],
			},
		},
		{
			label:
				"a step sharing a frame with a step that is not its neighbour fails",
			steps: [open, confirm, select],
			expected: { status: "error", reason: "stepSharingFrame" },
		},
	])("$label", ({ steps, expected }) => {
		expect(mergeAdjacentStepsSharingFrame(steps)).toEqual(expected);
	});
});
