const NUMBER_PATTERN = /\d+(?:\.\d+)?/g;

const normalizeDigits = (text: string): string => text.normalize("NFKC");

const numbersIn = (text: string): string[] =>
	normalizeDigits(text).match(NUMBER_PATTERN) ?? [];

// Every number the draft writes must appear in a work note that was given to the writer.
export const findNumbersNotInWorkNotes = (input: {
	draftTexts: string[];
	workNoteTexts: string[];
}): string[] => {
	const allowed = new Set(input.workNoteTexts.flatMap(numbersIn));
	return [...new Set(input.draftTexts.flatMap(numbersIn))].filter(
		(number) => !allowed.has(number),
	);
};
