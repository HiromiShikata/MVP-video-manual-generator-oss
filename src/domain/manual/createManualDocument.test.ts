import { describe, expect, it } from "vitest";
import type { ManualId, RecordingId } from "../shared/ids";
import {
	createManualDocument,
	type ManualDocument,
} from "./createManualDocument";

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

	it("creates a note-based document with a heading and no recording", () => {
		const input = {
			manualId,
			manualVersionNumber: 1,
			prerequisites: [],
			completionCriteria: "Saved.\nReviewed.",
			steps: [
				{
					heading: "Open the settings",
					instruction: "Open the settings page",
					sceneRecordingId: null,
					sceneRecordingOffsetSeconds: null,
				},
			],
		} as never;

		expect(createManualDocument(input)).toEqual({
			status: "ok",
			document: {
				manualId,
				manualVersionNumber: 1,
				prerequisites: [],
				completionCriteria: "Saved.\nReviewed.",
				steps: [
					{
						stepNumber: 1,
						heading: "Open the settings",
						instruction: "Open the settings page",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
				],
			},
		});
	});

	it("keeps a no-recording step nullable in the created document", () => {
		const input = {
			manualId,
			manualVersionNumber: 1,
			prerequisites: [],
			completionCriteria: "Saved.",
			steps: [
				{
					instruction: "Review the saved settings",
					sceneRecordingId: null,
					sceneRecordingOffsetSeconds: null,
				},
			],
		};
		const expectedDocument: ManualDocument = {
			manualId,
			manualVersionNumber: 1,
			prerequisites: [],
			completionCriteria: "Saved.",
			steps: [
				{
					stepNumber: 1,
					instruction: "Review the saved settings",
					sceneRecordingId: null,
					sceneRecordingOffsetSeconds: null,
				},
			],
		};

		expect(createManualDocument(input)).toEqual({
			status: "ok",
			document: expectedDocument,
		});
	});
});
