import type {
	VideoEditAction,
	VideoEditInstruction,
} from "./VideoEditInstruction";

const cutAction: VideoEditAction = "cut";
const blackoutAction: VideoEditAction = "blackout";

type VideoEditSegment = {
	kind: "keep" | "blackout" | "cut";
	startOffsetSeconds: number;
	endOffsetSeconds: number;
};

type VideoEditPlanResult =
	| { status: "ok"; segments: VideoEditSegment[] }
	| {
			status: "error";
			reason:
				| "videoLengthNotPositive"
				| "negativeOffset"
				| "invalidRange"
				| "instructionBeyondVideoLength";
	  };

export const planVideoEdit = (input: {
	videoDurationSeconds: number;
	instructions: Pick<
		VideoEditInstruction,
		"editAction" | "startOffsetSeconds" | "endOffsetSeconds"
	>[];
}): VideoEditPlanResult => {
	if (
		!Number.isFinite(input.videoDurationSeconds) ||
		input.videoDurationSeconds <= 0
	) {
		return { status: "error", reason: "videoLengthNotPositive" };
	}

	if (
		input.instructions.some(
			(instruction) =>
				instruction.startOffsetSeconds < 0 || instruction.endOffsetSeconds < 0,
		)
	) {
		return { status: "error", reason: "negativeOffset" };
	}

	if (
		input.instructions.some(
			(instruction) =>
				instruction.endOffsetSeconds <= instruction.startOffsetSeconds ||
				instruction.startOffsetSeconds > input.videoDurationSeconds,
		)
	) {
		return { status: "error", reason: "invalidRange" };
	}

	if (
		input.instructions.some(
			(instruction) =>
				instruction.endOffsetSeconds > input.videoDurationSeconds,
		)
	) {
		return { status: "error", reason: "instructionBeyondVideoLength" };
	}

	const boundaries = [
		0,
		input.videoDurationSeconds,
		...input.instructions.flatMap((instruction) => [
			instruction.startOffsetSeconds,
			instruction.endOffsetSeconds,
		]),
	].sort((firstBoundary, secondBoundary) => firstBoundary - secondBoundary);

	const uniqueBoundaries = boundaries.filter(
		(boundary, index) => index === 0 || boundary !== boundaries[index - 1],
	);
	const segments: VideoEditSegment[] = [];

	for (let index = 0; index < uniqueBoundaries.length - 1; index += 1) {
		const startOffsetSeconds = uniqueBoundaries[index];
		const endOffsetSeconds = uniqueBoundaries[index + 1];
		if (startOffsetSeconds >= endOffsetSeconds) {
			continue;
		}

		const middleOffsetSeconds = (startOffsetSeconds + endOffsetSeconds) / 2;
		const activeInstructions = input.instructions.filter(
			(instruction) =>
				instruction.startOffsetSeconds <= middleOffsetSeconds &&
				middleOffsetSeconds < instruction.endOffsetSeconds,
		);
		const kind = activeInstructions.some(
			(instruction) => instruction.editAction === cutAction,
		)
			? "cut"
			: activeInstructions.some(
						(instruction) => instruction.editAction === blackoutAction,
					)
				? "blackout"
				: "keep";
		const previousSegment = segments[segments.length - 1];

		if (
			previousSegment?.kind === kind &&
			previousSegment.endOffsetSeconds === startOffsetSeconds
		) {
			previousSegment.endOffsetSeconds = endOffsetSeconds;
		} else {
			segments.push({ kind, startOffsetSeconds, endOffsetSeconds });
		}
	}

	return { status: "ok", segments };
};
