import { recordingEncoding } from "../../../domain/recording/recordingEncoding";

export type RecordingUploadByteLimits = {
	videoSegment: number;
	audioSegment: number;
	frame: number;
};

const timerDelayAllowanceSeconds = 60;
const frameMaximumHeightPixels = 2560;
const frameBytesPerPixel = 3;
const maximumSegmentSeconds =
	recordingEncoding.segmentRotationMilliseconds / 1000 +
	timerDelayAllowanceSeconds;

export const defaultRecordingUploadByteLimits: RecordingUploadByteLimits = {
	videoSegment:
		((recordingEncoding.videoBitsPerSecond +
			recordingEncoding.mixedAudioBitsPerSecond) *
			maximumSegmentSeconds) /
		8,
	audioSegment:
		(recordingEncoding.analysisAudioBitsPerSecond * maximumSegmentSeconds) / 8,
	frame:
		recordingEncoding.frameMaximumWidthPixels *
		frameMaximumHeightPixels *
		frameBytesPerPixel,
};
