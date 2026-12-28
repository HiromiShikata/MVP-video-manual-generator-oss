import type { Recording } from "../recording/Recording";
import { toJstCalendarDate } from "../shared/toJstCalendarDate";

export interface PreviousDayRecorderInput {
	recordings: readonly Recording[];
	targetJstCalendarDate: string;
}

export type PreviousDayRecorderResult =
	| { status: "found"; recorderUserIds: string[] }
	| { status: "notFound" }
	| { status: "error"; reason: "invalidRecordingTime" };

export const findPreviousDayRecorderUserIds = (
	input: PreviousDayRecorderInput,
): PreviousDayRecorderResult => {
	const recorderUserIds = new Set<string>();

	for (const recording of input.recordings) {
		if (recording.recordingStatus !== "saved" || recording.stoppedAt === null)
			continue;

		const startedAt = toJstCalendarDate(recording.startedAt);
		const stoppedAt = toJstCalendarDate(recording.stoppedAt);
		if (startedAt.status === "error" || stoppedAt.status === "error")
			return { status: "error", reason: "invalidRecordingTime" };
		if (startedAt.jstCalendarDate !== input.targetJstCalendarDate) continue;

		recorderUserIds.add(recording.recorderUserId);
	}

	return recorderUserIds.size === 0
		? { status: "notFound" }
		: {
				status: "found",
				recorderUserIds: [...recorderUserIds].sort(),
			};
};
