import type { WorkOccurrence } from "../work/WorkOccurrence";

export const filterWorkOccurrencesForViewer = (input: {
	occurrences: readonly WorkOccurrence[];
	visibleRecordingIds: readonly string[];
}): WorkOccurrence[] => {
	const visibleRecordingIdSet = new Set(input.visibleRecordingIds);
	return input.occurrences.filter((occurrence) =>
		visibleRecordingIdSet.has(occurrence.recordingId),
	);
};
