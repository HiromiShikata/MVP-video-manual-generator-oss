import { ApiRequestError, apiFetch } from "../app/apiFetch";
export type RecordingApiValue = {
	recordingId: string;
	startedAt: string;
	recorderUserId?: string;
	stoppedAt: string | null;
	recordingStatus: "recording" | "saved" | "failed";
	durationSeconds?: number;
	interrupted?: boolean;
	recorderDisplayName?: string;
	workOccurrenceCount?: number;
};
export type RecordingApiSegment = {
	segmentSequenceNumber: number;
	segmentByteSize: number;
	durationSeconds?: number;
};
export type RecordingApiWorkOccurrence = {
	workId: string;
	recordingId: string;
	workerUserId: string;
	workName: string;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
};

export class RecordingUploadRejectedError extends Error {
	readonly status: number;

	constructor(status: number) {
		super(`Recording upload rejected with status ${status}`);
		this.name = "RecordingUploadRejectedError";
		this.status = status;
	}
}

const requestJson = async <T>(
	input: RequestInfo | URL,
	init?: RequestInit,
	mapUploadRejection = false,
): Promise<T> => {
	const response =
		init === undefined ? await apiFetch(input) : await apiFetch(input, init);
	if (!response.ok) {
		if (
			mapUploadRejection &&
			response.status >= 400 &&
			response.status < 500 &&
			response.status !== 408 &&
			response.status !== 429
		)
			throw new RecordingUploadRejectedError(response.status);
		throw new ApiRequestError(response.status);
	}
	return response.json() as Promise<T>;
};

export const recordingApiClient = {
	start: () =>
		requestJson<{ recordingId: string; startedAt: string }>("/api/recordings", {
			method: "POST",
		}),
	uploadSegment: (
		recordingId: string,
		sequence: number,
		bytes: Uint8Array,
		durationSeconds?: number,
	) =>
		requestJson<RecordingApiSegment>(
			`/api/recordings/${encodeURIComponent(recordingId)}/segments/${sequence}${durationSeconds === undefined ? "" : `?durationSeconds=${durationSeconds}`}`,
			{
				method: "PUT",
				headers: { "content-type": "application/octet-stream" },
				body: bytes.buffer as ArrayBuffer,
			},
			true,
		),
	uploadAudioSegment: (
		recordingId: string,
		sequence: number,
		bytes: Uint8Array,
	) =>
		requestJson<RecordingApiSegment>(
			`/api/recordings/${encodeURIComponent(recordingId)}/audio/${sequence}`,
			{
				method: "PUT",
				headers: { "content-type": "audio/webm" },
				body: bytes.buffer as ArrayBuffer,
			},
			true,
		),
	uploadFrame: (
		recordingId: string,
		offsetSeconds: number,
		bytes: Uint8Array,
	) =>
		requestJson<RecordingApiSegment>(
			`/api/recordings/${encodeURIComponent(recordingId)}/frames/${offsetSeconds}`,
			{
				method: "PUT",
				headers: { "content-type": "image/jpeg" },
				body: bytes.buffer as ArrayBuffer,
			},
			true,
		),
	stop: (
		recordingId: string,
		segmentCount: number,
		durationSeconds?: number,
		options?: { interrupted?: boolean; hasCapturedChunk?: boolean },
	) =>
		requestJson<{
			recordingId: string;
			stoppedAt: string;
			recordingStatus: string;
		}>(`/api/recordings/${encodeURIComponent(recordingId)}/stop`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				segmentCount,
				...(durationSeconds === undefined ? {} : { durationSeconds }),
				...options,
			}),
		}),
	list: () =>
		requestJson<{ recordings: RecordingApiValue[] }>("/api/recordings"),
	detail: (recordingId: string) =>
		requestJson<{
			recording: RecordingApiValue;
			segments: RecordingApiSegment[];
		}>(`/api/recordings/${encodeURIComponent(recordingId)}`),
	workOccurrences: (recordingId: string) =>
		requestJson<RecordingApiWorkOccurrence[]>(
			`/api/recordings/${encodeURIComponent(recordingId)}/work-occurrences`,
		),
};
