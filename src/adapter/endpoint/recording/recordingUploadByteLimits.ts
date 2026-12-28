export type RecordingUploadByteLimits = {
	videoSegment: number;
	audioSegment: number;
	frame: number;
};

const maximumSegmentSeconds = 360;
const maximumVideoSegmentBitsPerSecond = 4_000_000;
const clientAudioSegmentBitsPerSecond = 24_000;
const audioSegmentMargin = 2;
const frameMaximumWidthPixels = 1280;
const frameMaximumHeightPixels = 2560;
const frameBytesPerPixel = 3;

export const defaultRecordingUploadByteLimits: RecordingUploadByteLimits = {
	videoSegment: (maximumVideoSegmentBitsPerSecond * maximumSegmentSeconds) / 8,
	audioSegment:
		(audioSegmentMargin *
			clientAudioSegmentBitsPerSecond *
			maximumSegmentSeconds) /
		8,
	frame:
		frameMaximumWidthPixels * frameMaximumHeightPixels * frameBytesPerPixel,
};
