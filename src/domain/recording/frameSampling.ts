export const firstOffsetPerBucket = (
	offsetSeconds: number[],
	bucketSeconds: number,
): number[] => {
	const bucketsSeen = new Set<number>();
	const kept: number[] = [];
	for (const offset of [...offsetSeconds].sort((a, b) => a - b)) {
		const bucket = Math.floor(offset / bucketSeconds);
		if (bucketsSeen.has(bucket)) continue;
		bucketsSeen.add(bucket);
		kept.push(offset);
	}
	return kept;
};
