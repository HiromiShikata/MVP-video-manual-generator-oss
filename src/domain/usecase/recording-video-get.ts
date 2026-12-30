import { joinWebmRecordingSegments } from "../recording/joinWebmRecordingSegments";
import { segmentsAreContiguousFromOne } from "../recording/RecordingSegment";
import type { RecordingId } from "../shared/ids";
import type { User } from "../user/User";
import type {
	RecordingRepository,
	RecordingSegmentRepository,
	RecordingSegmentStorage,
	UserDirectory,
} from "./ports";
import { recordingGet } from "./recording-get";

export type RecordingVideoGetOutcome =
	| { status: "ok"; bytes: Uint8Array }
	| {
			status: "error";
			reason:
				| "notFound"
				| "noSegments"
				| "recordingFailed"
				| "sequenceGap"
				| "segmentBytesMissing";
	  }
	| {
			status: "error";
			reason: "segmentUnreadable";
			segmentSequenceNumber: number;
			byteOffset: number;
	  };

export const recordingVideoGet = async (
	deps: {
		recordingRepository: RecordingRepository;
		recordingSegmentRepository: RecordingSegmentRepository;
		recordingSegmentStorage: RecordingSegmentStorage;
		userDirectory: UserDirectory;
	},
	viewer: User,
	recordingId: RecordingId,
	featureFlags: ReadonlySet<string> = new Set(),
): Promise<RecordingVideoGetOutcome> => {
	const detail = await recordingGet(deps, viewer, recordingId, featureFlags);
	if (detail.status === "error") return detail;
	if (detail.recording.recordingStatus === "failed")
		return { status: "error", reason: "recordingFailed" };
	if (detail.segments.length === 0)
		return { status: "error", reason: "noSegments" };
	if (!segmentsAreContiguousFromOne(detail.segments))
		return { status: "error", reason: "sequenceGap" };
	const segmentBytes: Uint8Array[] = [];
	for (const segment of detail.segments) {
		const bytes = await deps.recordingSegmentStorage.getSegmentBytes(
			recordingId,
			segment.segmentSequenceNumber,
		);
		if (bytes === null)
			return { status: "error", reason: "segmentBytesMissing" };
		segmentBytes.push(bytes);
	}
	const result = joinWebmRecordingSegments(segmentBytes);
	if (result.status === "error") {
		return {
			status: "error",
			reason: "segmentUnreadable",
			segmentSequenceNumber:
				detail.segments[result.segmentPosition - 1].segmentSequenceNumber,
			byteOffset: result.byteOffset,
		};
	}
	return result;
};
