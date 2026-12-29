import { describe, expect, it } from "vitest";
import { planVideoEdit } from "./planVideoEdit";
import type { VideoEditAction } from "./VideoEditInstruction";

const keep = (startOffsetSeconds: number, endOffsetSeconds: number) => ({
	kind: "keep",
	startOffsetSeconds,
	endOffsetSeconds,
});

const blackout = (startOffsetSeconds: number, endOffsetSeconds: number) => ({
	kind: "blackout",
	startOffsetSeconds,
	endOffsetSeconds,
});

const cut = (startOffsetSeconds: number, endOffsetSeconds: number) => ({
	kind: "cut",
	startOffsetSeconds,
	endOffsetSeconds,
});

describe("planVideoEdit", () => {
	it.each([
		{
			name: "no instructions",
			input: { videoDurationSeconds: 60, instructions: [] },
			expected: { status: "ok", segments: [keep(0, 60)] },
		},
		{
			name: "one blackout",
			input: {
				videoDurationSeconds: 60,
				instructions: [
					{
						editAction: "blackout" as VideoEditAction,
						startOffsetSeconds: 10,
						endOffsetSeconds: 20,
					},
				],
			},
			expected: {
				status: "ok",
				segments: [keep(0, 10), blackout(10, 20), keep(20, 60)],
			},
		},
		{
			name: "one cut",
			input: {
				videoDurationSeconds: 60,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 10,
						endOffsetSeconds: 20,
					},
				],
			},
			expected: {
				status: "ok",
				segments: [keep(0, 10), cut(10, 20), keep(20, 60)],
			},
		},
		{
			name: "cut takes precedence over blackout",
			input: {
				videoDurationSeconds: 60,
				instructions: [
					{
						editAction: "blackout" as VideoEditAction,
						startOffsetSeconds: 10,
						endOffsetSeconds: 30,
					},
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 20,
						endOffsetSeconds: 40,
					},
				],
			},
			expected: {
				status: "ok",
				segments: [keep(0, 10), blackout(10, 20), cut(20, 40), keep(40, 60)],
			},
		},
		{
			name: "adjacent blackouts merge",
			input: {
				videoDurationSeconds: 60,
				instructions: [
					{
						editAction: "blackout" as VideoEditAction,
						startOffsetSeconds: 10,
						endOffsetSeconds: 20,
					},
					{
						editAction: "blackout" as VideoEditAction,
						startOffsetSeconds: 20,
						endOffsetSeconds: 30,
					},
				],
			},
			expected: {
				status: "ok",
				segments: [keep(0, 10), blackout(10, 30), keep(30, 60)],
			},
		},
		{
			name: "full video cut",
			input: {
				videoDurationSeconds: 60,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 0,
						endOffsetSeconds: 60,
					},
				],
			},
			expected: { status: "ok", segments: [cut(0, 60)] },
		},
		{
			name: "separate cuts",
			input: {
				videoDurationSeconds: 60,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 5,
						endOffsetSeconds: 10,
					},
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 30,
						endOffsetSeconds: 35,
					},
				],
			},
			expected: {
				status: "ok",
				segments: [
					keep(0, 5),
					cut(5, 10),
					keep(10, 30),
					cut(30, 35),
					keep(35, 60),
				],
			},
		},
		{
			name: "zero duration",
			input: { videoDurationSeconds: 0, instructions: [] },
			expected: { status: "error", reason: "videoLengthNotPositive" },
		},
		{
			name: "negative duration",
			input: { videoDurationSeconds: -1, instructions: [] },
			expected: { status: "error", reason: "videoLengthNotPositive" },
		},
		{
			name: "not-a-number duration",
			input: { videoDurationSeconds: Number.NaN, instructions: [] },
			expected: { status: "error", reason: "videoLengthNotPositive" },
		},
		{
			name: "infinite duration",
			input: {
				videoDurationSeconds: Number.POSITIVE_INFINITY,
				instructions: [],
			},
			expected: { status: "error", reason: "videoLengthNotPositive" },
		},
		{
			name: "negative start offset",
			input: {
				videoDurationSeconds: 10,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: -5,
						endOffsetSeconds: 2,
					},
				],
			},
			expected: { status: "error", reason: "negativeOffset" },
		},
		{
			name: "negative start and end offsets",
			input: {
				videoDurationSeconds: 10,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: -5,
						endOffsetSeconds: -1,
					},
				],
			},
			expected: { status: "error", reason: "negativeOffset" },
		},
		{
			name: "blackout with negative start offset",
			input: {
				videoDurationSeconds: 10,
				instructions: [
					{
						editAction: "blackout" as VideoEditAction,
						startOffsetSeconds: -5,
						endOffsetSeconds: 2,
					},
				],
			},
			expected: { status: "error", reason: "negativeOffset" },
		},
		{
			name: "cut with inverted range",
			input: {
				videoDurationSeconds: 10,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 12,
						endOffsetSeconds: 5,
					},
				],
			},
			expected: { status: "error", reason: "invalidRange" },
		},
		{
			name: "blackout with inverted range",
			input: {
				videoDurationSeconds: 10,
				instructions: [
					{
						editAction: "blackout" as VideoEditAction,
						startOffsetSeconds: 4,
						endOffsetSeconds: 2,
					},
				],
			},
			expected: { status: "error", reason: "invalidRange" },
		},
		{
			name: "cut with equal range offsets",
			input: {
				videoDurationSeconds: 10,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 5,
						endOffsetSeconds: 5,
					},
				],
			},
			expected: { status: "error", reason: "invalidRange" },
		},
		{
			name: "invalid range takes precedence over instruction beyond video length",
			input: {
				videoDurationSeconds: 10,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 12,
						endOffsetSeconds: 15,
					},
				],
			},
			expected: { status: "error", reason: "invalidRange" },
		},
		{
			name: "zero start offset",
			input: {
				videoDurationSeconds: 10,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 0,
						endOffsetSeconds: 5,
					},
				],
			},
			expected: { status: "ok", segments: [cut(0, 5), keep(5, 10)] },
		},
		{
			name: "instruction beyond video length",
			input: {
				videoDurationSeconds: 60,
				instructions: [
					{
						editAction: "cut" as VideoEditAction,
						startOffsetSeconds: 10,
						endOffsetSeconds: 61,
					},
				],
			},
			expected: { status: "error", reason: "instructionBeyondVideoLength" },
		},
	])("returns the expected result for $name", ({ input, expected }) => {
		expect(planVideoEdit(input)).toEqual(expected);
	});
});
