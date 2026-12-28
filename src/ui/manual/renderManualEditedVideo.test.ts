import { describe, expect, it, vi } from "vitest";
import type { VideoEditInstruction } from "../../domain/manual/VideoEditInstruction";
import { renderManualEditedVideo } from "./renderManualEditedVideo";

const renderers = vi.hoisted(() => ({
	plan: vi.fn(() => [{ kind: "segment" }]),
	recorder: {
		start: vi.fn(),
		stop: vi.fn(async () => new Blob(["edited"], { type: "video/webm" })),
	},
	renderIo: {},
	createRecorder: vi.fn(),
	run: vi.fn(async () => ({ status: "ok" })),
}));
renderers.createRecorder.mockReturnValue(renderers.recorder);
vi.mock("./renderEditedVideo", () => ({
	buildEditedVideoRenderPlan: renderers.plan,
	createBrowserEditedVideoRecorder: renderers.createRecorder,
	createBrowserRenderIo: vi.fn(() => renderers.renderIo),
	runEditedVideoRender: renderers.run,
}));

describe("renderManualEditedVideo", () => {
	it("renders the source recording in the browser and returns a WebM", async () => {
		const video = document.createElement("video");
		Object.defineProperty(video, "duration", { configurable: true, value: 12 });
		Object.defineProperty(video, "videoWidth", {
			configurable: true,
			value: 640,
		});
		Object.defineProperty(video, "videoHeight", {
			configurable: true,
			value: 360,
		});
		const canvas = document.createElement("canvas");
		const instructions = [
			{ editAction: "blackout", startOffsetSeconds: 2, endOffsetSeconds: 4 },
		] as VideoEditInstruction[];
		const promise = renderManualEditedVideo({
			video,
			canvas,
			recordingVideoUrl: "/recordings/source.webm",
			instructions,
			includeAudio: false,
		});
		video.dispatchEvent(new Event("loadedmetadata"));
		const result = await promise;
		expect(video.src).toContain("/recordings/source.webm");
		expect(canvas.width).toBe(640);
		expect(canvas.height).toBe(360);
		expect(renderers.plan).toHaveBeenCalled();
		expect(renderers.createRecorder).toHaveBeenCalledWith(video, canvas, {
			includeAudio: false,
		});
		expect(renderers.recorder.start).toHaveBeenCalledTimes(1);
		expect(result.type).toBe("video/webm");
	});
});
