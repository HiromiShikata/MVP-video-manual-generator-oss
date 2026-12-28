import {
	type RecordingSegment,
	appendRecordingSegment,
} from "../recording/RecordingSegment";
import { canControlRecording } from "../recording/canControlRecording";
import type { RecordingId } from "../shared/ids";
import type { User } from "../user/User";
import type {
	Clock,
	RecordingRepository,
	RecordingSegmentRepository,
	RecordingSegmentStorage,
} from "./ports";

export type RecordingSegmentAppendOutcome =
	| { status: "ok"; segment: RecordingSegment }
	| {
			status: "error";
			reason:
				| "notFound"
				| "notRecorder"
				| "recordingNotOpen"
				| "sequenceGap"
				| "negativeByteSize";
	  };

export const recordingSegmentAppend = async (
	deps: {
		recordingRepository: Omit<RecordingRepository, "findRecordingById"> & {
			findRecordingById(recordingId: RecordingId): Promise<unknown>;
		};
		recordingSegmentRepository: RecordingSegmentRepository;
		recordingSegmentStorage: RecordingSegmentStorage;
		clock: Clock;
	},
	viewer: User,
	input: {
		recordingId: RecordingId;
		segmentSequenceNumber: number;
		bytes: Uint8Array;
		durationSeconds?: number;
	},
): Promise<RecordingSegmentAppendOutcome> => {
	const recording = (await deps.recordingRepository.findRecordingById(
		input.recordingId,
	)) as Awaited<ReturnType<RecordingRepository["findRecordingById"]>>;
	if (recording == null) return { status: "error", reason: "notFound" };
	if (!canControlRecording({ viewer, recording }))
		return { status: "error", reason: "notRecorder" };
	if (recording.recordingStatus !== "recording")
		return { status: "error", reason: "recordingNotOpen" };
	const segment = {
		segmentSequenceNumber: input.segmentSequenceNumber,
		segmentByteSize: input.bytes.byteLength,
		receivedAt: deps.clock().toISOString(),
		...(input.durationSeconds === undefined
			? {}
			: { durationSeconds: input.durationSeconds }),
	};
	const existingSegments = await deps.recordingSegmentRepository.listSegments(
		input.recordingId,
	);
	const alreadyStored = existingSegments.find(
		(existing) =>
			existing.segmentSequenceNumber === input.segmentSequenceNumber,
	);
	if (alreadyStored !== undefined)
		return { status: "ok", segment: alreadyStored };
	const appended = appendRecordingSegment(existingSegments, segment);
	if (appended.status === "error")
		return { status: "error", reason: appended.reason };
	await deps.recordingSegmentStorage.putSegmentBytes(
		input.recordingId,
		input.segmentSequenceNumber,
		input.bytes,
	);
	await deps.recordingSegmentRepository.saveSegment(input.recordingId, segment);
	return { status: "ok", segment };
};
