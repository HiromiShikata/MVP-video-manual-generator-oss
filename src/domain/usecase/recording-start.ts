import type { Recording } from "../recording/Recording";
import { startRecording } from "../recording/Recording";
import type { RecordingSegment } from "../recording/RecordingSegment";
import type { RecordingId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import {
	type Clock,
	type IdGenerator,
	RecordingAlreadyActiveError,
	type RecordingRepository,
	type RecordingSegmentRepository,
} from "./ports";

export type RecordingStartResult =
	| { status: "ok"; recording: Recording }
	| { status: "error"; reason: "viewerNotActive" | "alreadyRecording" };

const abandonedAfterMilliseconds = 10 * 60 * 1000;

const latestSegmentOf = (
	segments: RecordingSegment[],
): RecordingSegment | null =>
	segments.reduce<RecordingSegment | null>(
		(latest, segment) =>
			latest === null ||
			segment.segmentSequenceNumber > latest.segmentSequenceNumber
				? segment
				: latest,
		null,
	);

const isAbandoned = (
	recording: Recording,
	segments: RecordingSegment[],
	now: Date,
): boolean => {
	const latestSegment = latestSegmentOf(segments);
	const lastActivityAt =
		latestSegment === null ? recording.startedAt : latestSegment.receivedAt;
	return (
		now.getTime() - Date.parse(lastActivityAt) > abandonedAfterMilliseconds
	);
};

const startsInProgressByUserId = new Map<UserId, Promise<unknown>>();

const runStartSerializedForUser = <Result>(
	userId: UserId,
	operation: () => Promise<Result>,
): Promise<Result> => {
	const previous = startsInProgressByUserId.get(userId) ?? Promise.resolve();
	const current = previous.then(operation);
	const settled = current.then(
		() => undefined,
		() => undefined,
	);
	startsInProgressByUserId.set(userId, settled);
	void settled.then(() => {
		if (startsInProgressByUserId.get(userId) === settled)
			startsInProgressByUserId.delete(userId);
	});
	return current;
};

export const recordingStart = (
	deps: {
		recordingRepository: RecordingRepository;
		recordingSegmentRepository: RecordingSegmentRepository;
		clock: Clock;
		idGenerator: IdGenerator;
	},
	viewer: User,
): Promise<RecordingStartResult> => {
	if (viewer.accountStatus !== "active")
		return Promise.resolve({ status: "error", reason: "viewerNotActive" });
	return runStartSerializedForUser(viewer.userId, async () => {
		const recordings =
			await deps.recordingRepository.listRecordingsByRecorderUserIds([
				viewer.userId,
			]);
		const now = deps.clock();
		const openRecordings = recordings.filter(
			(recording) => recording.recordingStatus === "recording",
		);
		const openRecordingsWithSegments = await Promise.all(
			openRecordings.map(async (recording) => ({
				recording,
				segments: await deps.recordingSegmentRepository.listSegments(
					recording.recordingId,
				),
			})),
		);
		if (
			openRecordingsWithSegments.some(
				({ recording, segments }) => !isAbandoned(recording, segments, now),
			)
		)
			return { status: "error", reason: "alreadyRecording" };
		for (const { recording } of openRecordingsWithSegments)
			await deps.recordingRepository.save({
				...recording,
				recordingStatus: "failed",
			});
		const recording = startRecording({
			recordingId: deps.idGenerator() as RecordingId,
			recorderUserId: viewer.userId,
			startedAt: now.toISOString(),
		});
		try {
			await deps.recordingRepository.save(recording);
		} catch (error) {
			if (error instanceof RecordingAlreadyActiveError)
				return { status: "error", reason: "alreadyRecording" };
			throw error;
		}
		return { status: "ok", recording };
	});
};
