import type { VideoEditInstruction } from "../../domain/manual/VideoEditInstruction";
import {
	type EditedVideoInstructionRange,
	buildEditedVideoSegments,
} from "./buildEditedVideoSegments";
import {
	buildEditedVideoRenderPlan,
	createBrowserEditedVideoRecorder,
	createBrowserRenderIo,
	runEditedVideoRender,
} from "./renderEditedVideo";

const waitForMediaEvent = (
	media: HTMLMediaElement,
	eventName: string,
): Promise<void> =>
	new Promise<void>((resolve, reject) => {
		const cleanup = () => {
			media.removeEventListener(eventName, handleEvent);
			media.removeEventListener("error", handleError);
		};
		const handleEvent = () => {
			cleanup();
			resolve();
		};
		const handleError = () => {
			cleanup();
			reject(new Error("録画の動画を読み込めませんでした"));
		};
		media.addEventListener(eventName, handleEvent);
		media.addEventListener("error", handleError);
	});

const resolveDurationSeconds = async (
	video: HTMLVideoElement,
): Promise<number> => {
	if (Number.isFinite(video.duration)) return video.duration;
	video.currentTime = Number.MAX_SAFE_INTEGER;
	while (!Number.isFinite(video.duration))
		await waitForMediaEvent(video, "durationchange");
	const durationSeconds = video.duration;
	video.currentTime = 0;
	await waitForMediaEvent(video, "seeked");
	return durationSeconds;
};

export const readRecordingDurationSeconds = async (
	recordingVideoUrl: string,
): Promise<number> => {
	const video = document.createElement("video");
	video.preload = "metadata";
	video.src = recordingVideoUrl;
	await waitForMediaEvent(video, "loadedmetadata");
	const durationSeconds = await resolveDurationSeconds(video);
	video.removeAttribute("src");
	return durationSeconds;
};

export const renderManualEditedVideo = async (input: {
	video: HTMLVideoElement;
	canvas: HTMLCanvasElement;
	recordingVideoUrl: string;
	instructions: VideoEditInstruction[];
	includeAudio: boolean;
}): Promise<Blob> => {
	input.video.src = input.recordingVideoUrl;
	await waitForMediaEvent(input.video, "loadedmetadata");
	input.canvas.width = input.video.videoWidth;
	input.canvas.height = input.video.videoHeight;
	const durationSeconds = await resolveDurationSeconds(input.video);
	const instructionRanges: EditedVideoInstructionRange[] =
		input.instructions.map((instruction) => ({
			editAction: instruction.editAction,
			startOffsetSeconds: instruction.startOffsetSeconds,
			endOffsetSeconds: instruction.endOffsetSeconds,
		}));
	const steps = buildEditedVideoRenderPlan(
		buildEditedVideoSegments(durationSeconds, instructionRanges),
	);
	const recorder = createBrowserEditedVideoRecorder(input.video, input.canvas, {
		includeAudio: input.includeAudio,
	});
	recorder.start();
	const result = await runEditedVideoRender(
		steps,
		createBrowserRenderIo(input.video, input.canvas),
	);
	const webm = await recorder.stop();
	if (result.status === "error") throw new Error(result.message);
	return webm;
};
