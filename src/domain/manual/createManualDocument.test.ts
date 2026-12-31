import { describe, expect, it } from "vitest";
import type { ManualId, RecordingId } from "../shared/ids";
import { createManualDocument } from "./createManualDocument";

const manualId = "manual-1" as ManualId;
const firstRecordingId = "recording-1" as RecordingId;
const secondRecordingId = "recording-2" as RecordingId;

const validInput = {
	manualId,
	manualVersionNumber: 2,
	prerequisites: ["Open the application", "Sign in"],
	completionCriteria: "The task is complete",
	steps: [
		{
			instruction: "Open the settings page",
			sceneRecordingId: firstRecordingId,
			sceneRecordingOffsetSeconds: 0,
		},
		{
			instruction: "Save the settings",
			sceneRecordingId: secondRecordingId,
			sceneRecordingOffsetSeconds: 12.5,
		},
	],
};

describe("createManualDocument", () => {
	it.each([
		{
			name: "valid input",
			input: validInput,
			expected: {
				status: "ok",
				document: {
					manualId,
					manualVersionNumber: 2,
					prerequisites: ["Open the application", "Sign in"],
					completionCriteria: "The task is complete",
					steps: [
						{
							stepNumber: 1,
							instruction: "Open the settings page",
							sceneRecordingId: firstRecordingId,
							sceneRecordingOffsetSeconds: 0,
						},
						{
							stepNumber: 2,
							instruction: "Save the settings",
							sceneRecordingId: secondRecordingId,
							sceneRecordingOffsetSeconds: 12.5,
						},
					],
				},
			},
		},
		{
			name: "no steps",
			input: { ...validInput, steps: [] },
			expected: { status: "error", reason: "noSteps" },
		},
		{
			name: "empty instruction",
			input: {
				...validInput,
				steps: [{ ...validInput.steps[0], instruction: " \t" }],
			},
			expected: { status: "error", reason: "emptyInstruction" },
		},
		{
			name: "negative scene offset",
			input: {
				...validInput,
				steps: [{ ...validInput.steps[0], sceneRecordingOffsetSeconds: -1 }],
			},
			expected: { status: "error", reason: "negativeSceneOffset" },
		},
		{
			name: "non-finite scene offset",
			input: {
				...validInput,
				steps: [
					{ ...validInput.steps[0], sceneRecordingOffsetSeconds: Number.NaN },
				],
			},
			expected: { status: "error", reason: "negativeSceneOffset" },
		},
		{
			name: "infinite scene offset",
			input: {
				...validInput,
				steps: [
					{
						...validInput.steps[0],
						sceneRecordingOffsetSeconds: Number.POSITIVE_INFINITY,
					},
				],
			},
			expected: { status: "error", reason: "negativeSceneOffset" },
		},
		{
			name: "empty completion criteria",
			input: { ...validInput, completionCriteria: "  " },
			expected: { status: "error", reason: "emptyCompletionCriteria" },
		},
		{
			name: "empty prerequisites",
			input: { ...validInput, prerequisites: [] },
			expected: {
				status: "ok",
				document: {
					manualId,
					manualVersionNumber: 2,
					prerequisites: [],
					completionCriteria: "The task is complete",
					steps: [
						{
							stepNumber: 1,
							instruction: "Open the settings page",
							sceneRecordingId: firstRecordingId,
							sceneRecordingOffsetSeconds: 0,
						},
						{
							stepNumber: 2,
							instruction: "Save the settings",
							sceneRecordingId: secondRecordingId,
							sceneRecordingOffsetSeconds: 12.5,
						},
					],
				},
			},
		},
		{
			name: "empty prerequisite entry",
			input: { ...validInput, prerequisites: ["Sign in", "\n"] },
			expected: { status: "error", reason: "emptyPrerequisite" },
		},
	])("returns the expected result for $name", ({ input, expected }) => {
		expect(createManualDocument(input)).toEqual(expected);
	});
});

describe("createManualDocument step headings", () => {
	it("round-trips an image-less step while keeping its heading and instruction", () => {
		const result = createManualDocument({
			...validInput,
			stepScenesEnabled: true,
			steps: [
				{
					heading: "Save the file",
					instruction: "Click save",
					sceneRecordingId: null,
					sceneRecordingOffsetSeconds: null,
				} as never,
			],
		});

		expect(result).toEqual({
			status: "ok",
			document: {
				manualId,
				manualVersionNumber: 2,
				prerequisites: ["Open the application", "Sign in"],
				completionCriteria: "The task is complete",
				steps: [
					{
						stepNumber: 1,
						heading: "Save the file",
						instruction: "Click save",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
				],
			},
		});
	});

	it("keeps numbered instructions and omits headings when step scenes are disabled", () => {
		const result = createManualDocument({
			...validInput,
			stepScenesEnabled: false,
			steps: [
				{
					...validInput.steps[0],
					instruction: "1. Open the settings page",
					heading: "Save the file",
				},
			],
		} as Parameters<typeof createManualDocument>[0] & {
			stepScenesEnabled: boolean;
		});

		expect(result).toEqual({
			status: "ok",
			document: {
				manualId,
				manualVersionNumber: 2,
				prerequisites: ["Open the application", "Sign in"],
				completionCriteria: "The task is complete",
				steps: [
					{
						stepNumber: 1,
						instruction: "1. Open the settings page",
						sceneRecordingId: firstRecordingId,
						sceneRecordingOffsetSeconds: 0,
					},
				],
			},
		});
	});

	it.each([
		{
			name: "a heading is given",
			input: {
				...validInput,
				stepScenesEnabled: true,
				steps: [
					{ ...validInput.steps[0], heading: "Save the file" },
					{ ...validInput.steps[1], heading: "Close the dialog" },
				],
			},
			expected: {
				status: "ok",
				document: {
					manualId,
					manualVersionNumber: 2,
					prerequisites: ["Open the application", "Sign in"],
					completionCriteria: "The task is complete",
					steps: [
						{
							stepNumber: 1,
							heading: "Save the file",
							instruction: "Open the settings page",
							sceneRecordingId: firstRecordingId,
							sceneRecordingOffsetSeconds: 0,
						},
						{
							stepNumber: 2,
							heading: "Close the dialog",
							instruction: "Save the settings",
							sceneRecordingId: secondRecordingId,
							sceneRecordingOffsetSeconds: 12.5,
						},
					],
				},
			},
		},
		{
			name: "an empty heading is stored as no heading",
			input: {
				...validInput,
				stepScenesEnabled: true,
				steps: [{ ...validInput.steps[0], heading: "" }],
			},
			expected: {
				status: "ok",
				document: expect.objectContaining({
					steps: [expect.objectContaining({ heading: null })],
				}),
			},
		},
		{
			name: "a whitespace-only heading is stored as no heading",
			input: {
				...validInput,
				stepScenesEnabled: true,
				steps: [{ ...validInput.steps[0], heading: " \t" }],
			},
			expected: {
				status: "ok",
				document: expect.objectContaining({
					steps: [expect.objectContaining({ heading: null })],
				}),
			},
		},
	])("returns the expected result when $name", ({ input, expected }) => {
		expect(createManualDocument(input)).toEqual(expected);
	});
});
