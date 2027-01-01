import { describe, expect, it } from "vitest";
import { findNumbersNotInWorkNotes } from "./manualDraftGrounding";

describe("findNumbersNotInWorkNotes", () => {
	it.each([
		{
			name: "no numbers in the draft",
			draftTexts: ["Open the sheet."],
			workNoteTexts: ["Open the sheet."],
			expected: [],
		},
		{
			name: "a number that a work note states",
			draftTexts: ["Enter 12 rows."],
			workNoteTexts: ["Enter 12 rows for the sample."],
			expected: [],
		},
		{
			name: "a full-width number that a work note states in half-width",
			draftTexts: ["Enter ３ rows."],
			workNoteTexts: ["Enter 3 rows."],
			expected: [],
		},
		{
			name: "a number that no work note states",
			draftTexts: ["Enter 12 rows and wait 5 minutes."],
			workNoteTexts: ["Enter 12 rows."],
			expected: ["5"],
		},
		{
			name: "a number repeated in the draft is reported once",
			draftTexts: ["Wait 5 minutes.", "Wait 5 minutes again."],
			workNoteTexts: ["Wait for a while."],
			expected: ["5"],
		},
		{
			name: "a decimal number is compared as one token",
			draftTexts: ["Set 1.5 seconds."],
			workNoteTexts: ["Set 1 seconds."],
			expected: ["1.5"],
		},
	])("$name", ({ draftTexts, workNoteTexts, expected }) => {
		expect(findNumbersNotInWorkNotes({ draftTexts, workNoteTexts })).toEqual(
			expected,
		);
	});
});
