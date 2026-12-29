import type { RecordingId } from "../../domain/shared/ids";
import type { ManualSourceOccurrence } from "./manualPorts";

export const maxManualStepFrames = 60;

export type ManualFrame = {
	recordingId: RecordingId;
	offsetSeconds: number;
	imageDataUrl: string;
};

type FrameKey = { recordingId: string; offsetSeconds: number };

const compareText = (a: string, b: string): number => {
	if (a < b) return -1;
	if (a > b) return 1;
	return 0;
};

const isInsideOccurrence = (
	frame: FrameKey,
	occurrences: ManualSourceOccurrence[],
): boolean =>
	occurrences.some(
		(occurrence) =>
			occurrence.recordingId === frame.recordingId &&
			frame.offsetSeconds >= occurrence.startOffsetSeconds &&
			frame.offsetSeconds <= occurrence.endOffsetSeconds,
	);

const thinEvenly = <T>(items: T[], count: number): T[] => {
	if (count <= 0) return [];
	if (count === 1) return items.slice(0, 1);
	const lastIndex = items.length - 1;
	return Array.from({ length: count }, (_, position) => {
		const index = Math.round((position * lastIndex) / (count - 1));
		return items[index] as T;
	});
};

export const selectManualStepFrames = <T extends FrameKey>(input: {
	frames: T[];
	occurrences: ManualSourceOccurrence[];
	maxFrames: number;
}): T[] => {
	const sorted = input.frames
		.filter((frame) => isInsideOccurrence(frame, input.occurrences))
		.sort(
			(a, b) =>
				compareText(a.recordingId, b.recordingId) ||
				a.offsetSeconds - b.offsetSeconds,
		);
	const unique = sorted.filter(
		(frame, index) =>
			index === 0 ||
			sorted[index - 1]?.recordingId !== frame.recordingId ||
			sorted[index - 1]?.offsetSeconds !== frame.offsetSeconds,
	);
	return unique.length <= input.maxFrames
		? unique
		: thinEvenly(unique, input.maxFrames);
};
