export const recordingEncoding = {
	segmentRotationMilliseconds: 300_000,
	videoBitsPerSecond: 2_000_000,
	mixedAudioBitsPerSecond: 128_000,
	analysisAudioBitsPerSecond: 24_000,
	frameIntervalMilliseconds: 5_000,
	legacyFrameIntervalMilliseconds: 60_000,
	analysisFrameBucketSeconds: 60,
	frameMaximumWidthPixels: 1280,
	frameMaximumHeightPixels: 2560,
	frameJpegQuality: 0.7,
} as const;

export function frameIntervalMillisecondsFor(
	stepScenesEnabled: boolean,
): number {
	return stepScenesEnabled
		? recordingEncoding.frameIntervalMilliseconds
		: recordingEncoding.legacyFrameIntervalMilliseconds;
}
