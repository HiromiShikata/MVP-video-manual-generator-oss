import type {
	ManualRecordingSegment,
	ManualSourceOccurrence,
} from "./manualPorts";

export type ManualTranscriptSegment = {
	segmentSequenceNumber: number;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
};

export const selectManualTranscriptSegments = (input: {
	segments: ManualRecordingSegment[];
	occurrences: ManualSourceOccurrence[];
}): ManualTranscriptSegment[] => {
	const selectedSegments: ManualTranscriptSegment[] = [];
	let recordingOffsetSeconds = 0;

	for (const segment of [...input.segments].sort(
		(left, right) => left.segmentSequenceNumber - right.segmentSequenceNumber,
	)) {
		if (segment.durationSeconds === undefined) break;
		const endOffsetSeconds = recordingOffsetSeconds + segment.durationSeconds;
		if (
			input.occurrences.some(
				(occurrence) =>
					recordingOffsetSeconds < occurrence.endOffsetSeconds &&
					endOffsetSeconds > occurrence.startOffsetSeconds,
			)
		) {
			selectedSegments.push({
				segmentSequenceNumber: segment.segmentSequenceNumber,
				startOffsetSeconds: recordingOffsetSeconds,
				endOffsetSeconds,
			});
		}
		recordingOffsetSeconds = endOffsetSeconds;
	}

	return selectedSegments;
};
