export const selectStepFrameOffset = (input: {
	stepOffsetSeconds: number;
	frameOffsetsSeconds: readonly number[];
	hiddenRanges: readonly {
		startOffsetSeconds: number;
		endOffsetSeconds: number;
	}[];
}): number | null => {
	const hidden = (offset: number) =>
		input.hiddenRanges.some(
			(range) =>
				offset >= range.startOffsetSeconds && offset <= range.endOffsetSeconds,
		);
	if (hidden(input.stepOffsetSeconds)) return null;
	const candidates = input.frameOffsetsSeconds.filter(
		(offset) => offset <= input.stepOffsetSeconds && !hidden(offset),
	);
	return candidates.length === 0 ? null : Math.max(...candidates);
};
