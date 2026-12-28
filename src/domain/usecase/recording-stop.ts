import { stopRecording } from "../recording/Recording";
import type { Recording } from "../recording/Recording";
import { segmentsAreContiguousFromOne } from "../recording/RecordingSegment";
import { canControlRecording } from "../recording/canControlRecording";
import type { RecordingId } from "../shared/ids";
import type { User } from "../user/User";
import type {
	Clock,
	RecordingRepository,
	RecordingSegmentRepository,
} from "./ports";

export type RecordingStopOutcome =
	| { status: "ok"; recording: Recording }
	| {
			status: "error";
			reason:
				| "notFound"
				| "notRecorder"
				| "notRecording"
				| "stoppedBeforeStarted"
				| "noSegments"
				| "sequenceGap";
	  };

export const recordingStop = async (
	deps: {
		recordingRepository: RecordingRepository;
		recordingSegmentRepository: RecordingSegmentRepository;
		clock: Clock;
	},
	viewer: User,
	input: {
		recordingId: RecordingId;
		expectedSegmentCount: number;
		interrupted?: boolean;
	},
): Promise<RecordingStopOutcome> => {
	const recording = await deps.recordingRepository.findRecordingById(
		input.recordingId,
	);
	if (recording == null) return { status: "error", reason: "notFound" };
	if (!canControlRecording({ viewer, recording }))
		return { status: "error", reason: "notRecorder" };
	const stopped = stopRecording(recording, deps.clock().toISOString());
	if (stopped.status === "error") return stopped;
	const segments = await deps.recordingSegmentRepository.listSegments(
		input.recordingId,
	);
	if (segments.length === 0) {
		await deps.recordingRepository.save({
			...stopped.recording,
			recordingStatus: "failed",
			interrupted: input.interrupted,
		});
		return { status: "error", reason: "noSegments" };
	}
	if (
		segments.length !== input.expectedSegmentCount ||
		!segmentsAreContiguousFromOne(segments)
	) {
		await deps.recordingRepository.save({
			...stopped.recording,
			recordingStatus: "failed",
		});
		return { status: "error", reason: "sequenceGap" };
	}
	const segmentsCarryDurations = segments.some(
		(segment) => segment.durationSeconds !== undefined,
	);
	const savedRecording = segmentsCarryDurations
		? {
				...stopped.recording,
				interrupted: input.interrupted,
				durationSeconds: segments.reduce(
					(total, segment) => total + (segment.durationSeconds ?? 0),
					0,
				),
			}
		: { ...stopped.recording, interrupted: input.interrupted };
	await deps.recordingRepository.save(savedRecording);
	return { status: "ok", recording: savedRecording };
};
