import { recordingEncoding } from "../../domain/recording/recordingEncoding";

export const recordingFrameSize = (
	videoWidth: number,
	videoHeight: number,
): { width: number; height: number } => {
	const scale = Math.min(
		1,
		recordingEncoding.frameMaximumWidthPixels / videoWidth,
		recordingEncoding.frameMaximumHeightPixels / videoHeight,
	);
	return {
		width: Math.round(videoWidth * scale),
		height: Math.round(videoHeight * scale),
	};
};

type RecordingFrameCapture = {
	capture: (offsetSeconds: number) => Promise<Blob | null>;
	dispose: () => void;
};

export const createRecordingFrameCapture = (
	displayVideoTrack: MediaStreamTrack | undefined,
): RecordingFrameCapture | null => {
	if (displayVideoTrack === undefined || typeof MediaStream === "undefined")
		return null;
	const displayVideoStream = new MediaStream([displayVideoTrack]);
	const video = document.createElement("video");
	video.muted = true;
	video.srcObject = displayVideoStream;
	const playPromise = video.play();
	const capture = async (): Promise<Blob | null> => {
		await playPromise;
		if (video.videoWidth === 0 || video.videoHeight === 0) return null;
		const canvas = document.createElement("canvas");
		const size = recordingFrameSize(video.videoWidth, video.videoHeight);
		canvas.width = size.width;
		canvas.height = size.height;
		const context = canvas.getContext("2d");
		if (context === null) return null;
		context.drawImage(video, 0, 0, canvas.width, canvas.height);
		return new Promise<Blob | null>((resolve) => {
			canvas.toBlob(resolve, "image/jpeg", recordingEncoding.frameJpegQuality);
		});
	};
	return {
		capture,
		dispose: () => {
			video.pause?.();
			video.srcObject = null;
		},
	};
};
