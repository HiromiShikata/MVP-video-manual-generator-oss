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
	if (unique.length <= input.maxFrames) return unique;

	const framesByRecording = unique.reduce((groups, frame) => {
		const recordingFrames = groups.get(frame.recordingId) ?? [];
		recordingFrames.push(frame);
		groups.set(frame.recordingId, recordingFrames);
		return groups;
	}, new Map<string, T[]>());
	const recordings = [...framesByRecording.keys()];
	if (input.maxFrames < recordings.length)
		return thinEvenly(unique, input.maxFrames);

	const selectedCountByRecording = new Map(
		recordings.map((recordingId) => [recordingId, 1]),
	);
	let remainingFrames = input.maxFrames - recordings.length;
	while (remainingFrames > 0) {
		let allocatedFrame = false;
		for (const recordingId of recordings) {
			const recordingFrames = framesByRecording.get(recordingId) ?? [];
			const selectedCount = selectedCountByRecording.get(recordingId) ?? 0;
			if (selectedCount >= recordingFrames.length) continue;
			selectedCountByRecording.set(recordingId, selectedCount + 1);
			remainingFrames -= 1;
			allocatedFrame = true;
			if (remainingFrames === 0) break;
		}
		if (!allocatedFrame) break;
	}

	return recordings.flatMap((recordingId) => {
		const recordingFrames = framesByRecording.get(recordingId) ?? [];
		return thinEvenly(
			recordingFrames,
			selectedCountByRecording.get(recordingId) ?? 0,
		);
	});
};

export type StepFrameReference = {
	heading?: string;
	instruction: string;
	sceneRecordingId: RecordingId | null;
	sceneRecordingOffsetSeconds: number | null;
};

const isSameFrame = (
	left: StepFrameReference,
	right: StepFrameReference,
): boolean =>
	left.sceneRecordingId !== null &&
	left.sceneRecordingId === right.sceneRecordingId &&
	left.sceneRecordingOffsetSeconds === right.sceneRecordingOffsetSeconds;

const joinHeadings = (
	left: string | undefined,
	right: string | undefined,
): string | undefined =>
	left === undefined ? right : right === undefined ? left : `${left}・${right}`;

export const mergeAdjacentStepsSharingFrame = <T extends StepFrameReference>(
	steps: T[],
):
	| { status: "ok"; steps: T[] }
	| { status: "error"; reason: "stepSharingFrame" } => {
	const merged: T[] = [];
	const frameless = [] as T[];
	const mergeInto = (target: T, source: T): T => ({
		...target,
		heading: joinHeadings(target.heading, source.heading),
		instruction: `${target.instruction}\n${source.instruction}`,
	});

	for (const step of steps) {
		if (step.sceneRecordingId === null) {
			const last = merged[merged.length - 1];
			if (last === undefined) {
				frameless.push(step);
			} else {
				merged[merged.length - 1] = mergeInto(last, step);
			}
			continue;
		}
		let currentStep = step;
		if (frameless.length > 0) {
			for (let index = frameless.length - 1; index >= 0; index -= 1) {
				const precedingStep = frameless[index] as T;
				currentStep = {
					...currentStep,
					heading: joinHeadings(precedingStep.heading, currentStep.heading),
					instruction: `${precedingStep.instruction}\n${currentStep.instruction}`,
				};
			}
			frameless.length = 0;
		}
		const last = merged[merged.length - 1];
		if (last !== undefined && isSameFrame(last, currentStep)) {
			merged[merged.length - 1] = mergeInto(last, currentStep);
			continue;
		}
		if (merged.some((earlier) => isSameFrame(earlier, currentStep)))
			return { status: "error", reason: "stepSharingFrame" };
		merged.push(currentStep);
	}
	return { status: "ok", steps: merged };
};
