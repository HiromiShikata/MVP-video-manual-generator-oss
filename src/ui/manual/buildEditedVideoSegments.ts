import type { VideoEditAction } from "../../domain/manual/VideoEditInstruction";

export type EditedVideoTimelineSegment = {
	kind: "keep" | VideoEditAction;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
};

export type EditedVideoInstructionRange = {
	editAction: VideoEditAction;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
};

export const buildEditedVideoSegments = (
	durationSeconds: number,
	instructions: EditedVideoInstructionRange[],
): EditedVideoTimelineSegment[] => {
	const sortedInstructions = [...instructions]
		.map((instruction) => ({
			editAction: instruction.editAction,
			startOffsetSeconds: Math.max(0, instruction.startOffsetSeconds),
			endOffsetSeconds: Math.min(durationSeconds, instruction.endOffsetSeconds),
		}))
		.filter(
			(instruction) =>
				instruction.startOffsetSeconds < instruction.endOffsetSeconds,
		)
		.sort(
			(first, second) => first.startOffsetSeconds - second.startOffsetSeconds,
		);
	const segments: EditedVideoTimelineSegment[] = [];
	let cursorSeconds = 0;
	for (const instruction of sortedInstructions) {
		const startOffsetSeconds = Math.max(
			instruction.startOffsetSeconds,
			cursorSeconds,
		);
		if (instruction.endOffsetSeconds <= startOffsetSeconds) continue;
		if (startOffsetSeconds > cursorSeconds)
			segments.push({
				kind: "keep",
				startOffsetSeconds: cursorSeconds,
				endOffsetSeconds: startOffsetSeconds,
			});
		segments.push({
			kind: instruction.editAction,
			startOffsetSeconds,
			endOffsetSeconds: instruction.endOffsetSeconds,
		});
		cursorSeconds = instruction.endOffsetSeconds;
	}
	if (cursorSeconds < durationSeconds)
		segments.push({
			kind: "keep",
			startOffsetSeconds: cursorSeconds,
			endOffsetSeconds: durationSeconds,
		});
	return segments;
};
