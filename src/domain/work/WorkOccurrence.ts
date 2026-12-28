export interface WorkOccurrence {
	workId: string;
	recordingId: string;
	workerUserId: string;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
}

export type WorkOccurrenceCreationResult =
	| { status: "ok"; occurrence: WorkOccurrence }
	| { status: "error"; reason: "invalidRange" };

export const createWorkOccurrence = (
	input: WorkOccurrence,
): WorkOccurrenceCreationResult =>
	!Number.isFinite(input.startOffsetSeconds) ||
	!Number.isFinite(input.endOffsetSeconds) ||
	input.startOffsetSeconds < 0 ||
	input.endOffsetSeconds <= input.startOffsetSeconds
		? { status: "error", reason: "invalidRange" }
		: { status: "ok", occurrence: input };
