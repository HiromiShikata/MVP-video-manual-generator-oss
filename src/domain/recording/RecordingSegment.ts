export interface RecordingSegment {
	segmentSequenceNumber: number;
	segmentByteSize: number;
	receivedAt: string;
	durationSeconds?: number;
}

export type RecordingSegmentAppendResult =
	| { status: "ok"; segments: RecordingSegment[] }
	| { status: "error"; reason: "negativeByteSize" | "sequenceGap" };

export const segmentsAreContiguousFromOne = (
	segments: RecordingSegment[],
): boolean =>
	[...segments]
		.sort((a, b) => a.segmentSequenceNumber - b.segmentSequenceNumber)
		.every((segment, index) => segment.segmentSequenceNumber === index + 1);

export const appendRecordingSegment = (
	existingSegments: RecordingSegment[],
	nextSegment: RecordingSegment,
): RecordingSegmentAppendResult => {
	if (nextSegment.segmentByteSize < 0)
		return { status: "error", reason: "negativeByteSize" };
	const expectedSequenceNumber =
		existingSegments.length === 0
			? 1
			: existingSegments[existingSegments.length - 1].segmentSequenceNumber + 1;
	if (nextSegment.segmentSequenceNumber !== expectedSequenceNumber)
		return { status: "error", reason: "sequenceGap" };
	return { status: "ok", segments: [...existingSegments, nextSegment] };
};
