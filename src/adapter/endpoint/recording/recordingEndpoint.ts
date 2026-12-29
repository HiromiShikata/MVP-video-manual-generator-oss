import type { RecordingId } from "../../../domain/shared/ids";
import type {
	Clock,
	IdGenerator,
	RecordingRepository,
	RecordingSegmentRepository,
	RecordingSegmentStorage,
	RecordingWorkOccurrenceRepository,
	UserDirectory,
} from "../../../domain/usecase/ports";
import { recordingGet } from "../../../domain/usecase/recording-get";
import { recordingList } from "../../../domain/usecase/recording-list";
import { recordingSegmentAppend } from "../../../domain/usecase/recording-segment-append";
import { recordingStart } from "../../../domain/usecase/recording-start";
import { recordingStop } from "../../../domain/usecase/recording-stop";
import { recordingVideoGet } from "../../../domain/usecase/recording-video-get";
import { recordingWorkOccurrenceList } from "../../../domain/usecase/recording-work-occurrence-list";
import type { User } from "../../../domain/user/User";
import type { RecordingCaptureStorage } from "../../../usecase/recordingCapture/recordingCaptureAppend";
import {
	recordingAudioSegmentAppend,
	recordingFrameAppend,
} from "../../../usecase/recordingCapture/recordingCaptureAppend";
import {
	defaultRecordingUploadByteLimits,
	type RecordingUploadByteLimits,
} from "./recordingUploadByteLimits";
import { readRequestBodyWithinLimit } from "./requestBodyWithinLimit";

export interface RecordingEndpointDeps {
	viewerResolver: (request: Request) => Promise<User | null>;
	recordingRepository: RecordingRepository;
	recordingSegmentRepository: RecordingSegmentRepository;
	workOccurrenceRepository?: RecordingWorkOccurrenceRepository;
	recordingSegmentStorage: RecordingSegmentStorage;
	recordingCaptureStorage: RecordingCaptureStorage;
	userDirectory: UserDirectory;
	clock: Clock;
	idGenerator: IdGenerator;
	uploadByteLimits?: RecordingUploadByteLimits;
	featureFlags?: ReadonlySet<string>;
}

const jsonResponse = (body: unknown, status = 200): Response =>
	Response.json(body, { status });
const errorResponse = (reason: string, status: number): Response =>
	jsonResponse({ error: reason }, status);
const recordingIdFrom = (value: string): RecordingId => value as RecordingId;
const recordingApiValue = async (
	recording: Awaited<ReturnType<typeof recordingList>>[number],
	deps: RecordingEndpointDeps,
	options: { lookupRelatedValues?: boolean } = {},
) => {
	const recorder =
		recording.recorderDisplayName === undefined &&
		options.lookupRelatedValues !== false
			? await deps.userDirectory.findUserById(recording.recorderUserId)
			: null;
	const occurrences =
		recording.workOccurrenceCount === undefined &&
		options.lookupRelatedValues !== false &&
		deps.workOccurrenceRepository !== undefined
			? await deps.workOccurrenceRepository.listByRecordingId(
					recording.recordingId,
				)
			: [];
	return {
		...recording,
		recorderDisplayName:
			recording.recorderDisplayName ??
			recorder?.displayName ??
			recording.recorderUserId,
		workOccurrenceCount: recording.workOccurrenceCount ?? occurrences.length,
	};
};

export const handleRecordingRequest = async (
	request: Request,
	deps: RecordingEndpointDeps,
): Promise<Response | null> => {
	const path = new URL(request.url).pathname;
	const isCollection = path === "/api/recordings";
	const segmentMatch = path.match(
		/^\/api\/recordings\/([^/]+)\/segments\/([^/]+)$/,
	);
	const audioMatch = path.match(/^\/api\/recordings\/([^/]+)\/audio\/([^/]+)$/);
	const frameMatch = path.match(
		/^\/api\/recordings\/([^/]+)\/frames\/([^/]+)$/,
	);
	const stopMatch = path.match(/^\/api\/recordings\/([^/]+)\/stop$/);
	const videoMatch = path.match(/^\/api\/recordings\/([^/]+)\/video$/);
	const workOccurrenceMatch = path.match(
		/^\/api\/recordings\/([^/]+)\/work-occurrences$/,
	);
	const detailMatch = path.match(/^\/api\/recordings\/([^/]+)$/);
	const recognized =
		isCollection ||
		segmentMatch !== null ||
		audioMatch !== null ||
		frameMatch !== null ||
		stopMatch !== null ||
		videoMatch !== null ||
		workOccurrenceMatch !== null ||
		detailMatch !== null;
	if (!recognized) return null;
	const viewer = await deps.viewerResolver(request);
	if (viewer === null) return errorResponse("unauthenticated", 401);
	const uploadByteLimits =
		deps.uploadByteLimits ?? defaultRecordingUploadByteLimits;

	if (isCollection && request.method === "POST") {
		const outcome = await recordingStart(deps, viewer);
		if (outcome.status === "error")
			return errorResponse(
				outcome.reason,
				outcome.reason === "viewerNotActive" ? 403 : 409,
			);
		return jsonResponse(
			{
				recordingId: outcome.recording.recordingId,
				startedAt: outcome.recording.startedAt,
			},
			201,
		);
	}
	if (isCollection && request.method === "GET") {
		const recordings = await recordingList(deps, viewer, deps.featureFlags);
		return jsonResponse({
			recordings: await Promise.all(
				recordings.map((recording) => recordingApiValue(recording, deps)),
			),
		});
	}
	if (segmentMatch !== null && request.method === "PUT") {
		const sequence = Number(segmentMatch[2]);
		if (!Number.isInteger(sequence) || sequence < 1)
			return errorResponse("invalidSequenceNumber", 400);
		const durationParameter = new URL(request.url).searchParams.get(
			"durationSeconds",
		);
		const durationSeconds =
			durationParameter === null ? undefined : Number(durationParameter);
		if (
			durationSeconds !== undefined &&
			(!Number.isFinite(durationSeconds) || durationSeconds < 0)
		)
			return errorResponse("invalidDurationSeconds", 400);
		const bytes = await readRequestBodyWithinLimit(
			request,
			uploadByteLimits.videoSegment,
		);
		if (bytes === null) return errorResponse("payloadTooLarge", 413);
		const outcome = await recordingSegmentAppend(deps, viewer, {
			recordingId: recordingIdFrom(segmentMatch[1]),
			segmentSequenceNumber: sequence,
			bytes,
			durationSeconds,
		});
		if (outcome.status === "error")
			return errorResponse(
				outcome.reason,
				outcome.reason === "notFound"
					? 404
					: outcome.reason === "notRecorder"
						? 403
						: 409,
			);
		return jsonResponse(outcome.segment, 201);
	}
	if (audioMatch !== null && request.method === "PUT") {
		const sequence = Number(audioMatch[2]);
		if (
			!/^\d+$/.test(audioMatch[2]) ||
			!Number.isSafeInteger(sequence) ||
			sequence < 1
		)
			return errorResponse("invalidSequenceNumber", 400);
		const bytes = await readRequestBodyWithinLimit(
			request,
			uploadByteLimits.audioSegment,
		);
		if (bytes === null) return errorResponse("payloadTooLarge", 413);
		if (bytes.byteLength === 0) return errorResponse("emptyBody", 400);
		const outcome = await recordingAudioSegmentAppend(deps, viewer, {
			recordingId: recordingIdFrom(audioMatch[1]),
			segmentSequenceNumber: sequence,
			bytes,
		});
		if (outcome.status === "error")
			return errorResponse(
				outcome.reason,
				outcome.reason === "notFound"
					? 404
					: outcome.reason === "notRecorder"
						? 403
						: 409,
			);
		return jsonResponse({ segmentSequenceNumber: sequence }, 201);
	}
	if (frameMatch !== null && request.method === "PUT") {
		const offsetSeconds = Number(frameMatch[2]);
		if (
			!/^\d+$/.test(frameMatch[2]) ||
			!Number.isSafeInteger(offsetSeconds) ||
			offsetSeconds < 0
		)
			return errorResponse("invalidOffsetSeconds", 400);
		const bytes = await readRequestBodyWithinLimit(
			request,
			uploadByteLimits.frame,
		);
		if (bytes === null) return errorResponse("payloadTooLarge", 413);
		if (bytes.byteLength === 0) return errorResponse("emptyBody", 400);
		const outcome = await recordingFrameAppend(deps, viewer, {
			recordingId: recordingIdFrom(frameMatch[1]),
			offsetSeconds,
			bytes,
		});
		if (outcome.status === "error")
			return errorResponse(
				outcome.reason,
				outcome.reason === "notFound"
					? 404
					: outcome.reason === "notRecorder"
						? 403
						: 409,
			);
		return jsonResponse({ offsetSeconds }, 201);
	}
	if (stopMatch !== null && request.method === "POST") {
		const body: unknown = await request.json().catch(() => null);
		const expectedSegmentCount =
			typeof body === "object" &&
			body !== null &&
			"segmentCount" in body &&
			typeof body.segmentCount === "number" &&
			Number.isInteger(body.segmentCount) &&
			body.segmentCount >= 0
				? body.segmentCount
				: null;
		if (expectedSegmentCount === null)
			return errorResponse("invalidSegmentCount", 400);
		const outcome = await recordingStop(deps, viewer, {
			recordingId: recordingIdFrom(stopMatch[1]),
			expectedSegmentCount,
			interrupted:
				typeof body === "object" &&
				body !== null &&
				"interrupted" in body &&
				body.interrupted === true,
		});
		if (outcome.status === "error")
			return errorResponse(
				outcome.reason,
				outcome.reason === "notFound"
					? 404
					: outcome.reason === "notRecorder"
						? 403
						: 409,
			);
		return jsonResponse({
			recordingId: outcome.recording.recordingId,
			stoppedAt: outcome.recording.stoppedAt,
			recordingStatus: outcome.recording.recordingStatus,
		});
	}
	if (videoMatch !== null && request.method === "GET") {
		const outcome = await recordingVideoGet(
			deps,
			viewer,
			recordingIdFrom(videoMatch[1]),
			deps.featureFlags,
		);
		if (outcome.status === "error") return errorResponse(outcome.reason, 404);
		return new Response(outcome.bytes.buffer as ArrayBuffer, {
			status: 200,
			headers: { "content-type": "video/webm" },
		});
	}
	if (workOccurrenceMatch !== null && request.method === "GET") {
		if (deps.workOccurrenceRepository === undefined)
			return errorResponse("notFound", 404);
		const outcome = await recordingWorkOccurrenceList(
			{ ...deps, workOccurrenceRepository: deps.workOccurrenceRepository },
			viewer,
			recordingIdFrom(workOccurrenceMatch[1]),
			deps.featureFlags,
		);
		if (outcome.status === "error") return errorResponse(outcome.reason, 404);
		return jsonResponse(outcome.occurrences);
	}
	if (detailMatch !== null && request.method === "GET") {
		const outcome = await recordingGet(
			deps,
			viewer,
			recordingIdFrom(detailMatch[1]),
			deps.featureFlags,
		);
		if (outcome.status === "error") return errorResponse(outcome.reason, 404);
		const enriched = await recordingApiValue(outcome.recording, deps);
		return jsonResponse({
			recording: outcome.segments.some(
				(segment) => segment.durationSeconds !== undefined,
			)
				? {
						...enriched,
						durationSeconds: outcome.segments.reduce(
							(total, segment) => total + (segment.durationSeconds ?? 0),
							0,
						),
					}
				: enriched,
			segments: outcome.segments,
		});
	}
	return null;
};
