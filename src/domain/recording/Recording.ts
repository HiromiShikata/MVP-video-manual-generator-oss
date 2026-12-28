import type { RecordingId, UserId } from "../shared/ids";

export interface Recording {
	recordingId: RecordingId;
	recorderUserId: UserId;
	startedAt: string;
	recordingStatus: "recording" | "saved" | "failed";
	stoppedAt: string | null;
	durationSeconds?: number;
	interrupted?: boolean;
	recorderDisplayName?: string;
	workOccurrenceCount?: number;
}

export interface RecordingStartInput {
	recordingId: RecordingId;
	recorderUserId: UserId;
	startedAt: string;
}

export type RecordingStopResult =
	| { status: "ok"; recording: Recording }
	| { status: "error"; reason: "stoppedBeforeStarted" | "notRecording" };

export const startRecording = (input: RecordingStartInput): Recording => ({
	...input,
	recordingStatus: "recording",
	stoppedAt: null,
});

export const stopRecording = (
	recording: Recording,
	stoppedAt: string,
): RecordingStopResult => {
	if (recording.recordingStatus !== "recording")
		return { status: "error", reason: "notRecording" };
	if (Date.parse(stoppedAt) < Date.parse(recording.startedAt))
		return { status: "error", reason: "stoppedBeforeStarted" };
	return {
		status: "ok",
		recording: { ...recording, recordingStatus: "saved", stoppedAt },
	};
};
