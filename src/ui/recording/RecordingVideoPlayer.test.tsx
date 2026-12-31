import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordingVideoPlayer } from "./RecordingVideoPlayer";

const setMediaState = (
	video: HTMLVideoElement,
	state: { currentTime?: number; paused?: boolean; muted?: boolean },
) => {
	if (state.currentTime !== undefined)
		Object.defineProperty(video, "currentTime", {
			configurable: true,
			value: state.currentTime,
			writable: true,
		});
	if (state.paused !== undefined)
		Object.defineProperty(video, "paused", {
			configurable: true,
			value: state.paused,
		});
	if (state.muted !== undefined)
		Object.defineProperty(video, "muted", {
			configurable: true,
			value: state.muted,
			writable: true,
		});
};

describe("RecordingVideoPlayer", () => {
	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});

	it("renders one accessible custom bar inside the video box", () => {
		const { container } = render(
			<RecordingVideoPlayer
				source="/recording.webm"
				durationSeconds={280692}
			/>,
		);
		const video = container.querySelector("video");
		const toolbar = screen.getByRole("toolbar");

		expect(video).toHaveAttribute("src", "/recording.webm");
		expect(video).toHaveAttribute("preload", "metadata");
		expect(video).not.toHaveAttribute("controls");
		expect(video?.querySelector("track")).toHaveAttribute("kind", "captions");
		expect(toolbar.parentElement).toBe(video?.parentElement);
		expect(container.querySelectorAll('[role="toolbar"]')).toHaveLength(1);
		expect(screen.getByRole("button", { name: "再生" })).toBeInTheDocument();
		expect(screen.getByRole("slider", { name: "再生位置" })).toHaveAttribute(
			"max",
			"280692",
		);
		expect(screen.getByRole("slider", { name: "再生位置" })).toHaveAttribute(
			"aria-valuetext",
			"00:00:00 / 77:58:12",
		);
		expect(screen.getByRole("button", { name: "消音" })).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "全画面表示" }),
		).toBeInTheDocument();
		expect(screen.getByTestId("video-center-play")).toHaveAttribute(
			"aria-hidden",
			"true",
		);
		expect(screen.getByTestId("video-center-play")).toHaveAttribute(
			"tabindex",
			"-1",
		);
	});

	it("puts the seek track on its own first row on narrow screens", () => {
		render(
			<RecordingVideoPlayer
				source="/recording.webm"
				durationSeconds={280692}
			/>,
		);
		const toolbar = screen.getByRole("toolbar", { name: "動画操作" });
		const slider = screen.getByRole("slider", { name: "再生位置" });

		expect(toolbar).toHaveClass("flex-wrap");
		expect(slider).toHaveClass("max-sm:order-first", "max-sm:basis-full");
	});

	it("keeps the center play button clear of the narrow-screen control bar", () => {
		render(
			<RecordingVideoPlayer
				source="/recording.webm"
				durationSeconds={280692}
			/>,
		);
		const centerPlayButton = screen.getByTestId("video-center-play");

		expect(centerPlayButton).toHaveClass(
			"max-sm:size-12",
			"max-sm:self-start",
			"max-sm:mt-6",
		);
	});

	it("formats current time and follows video events", () => {
		const { container } = render(
			<RecordingVideoPlayer
				source="/recording.webm"
				durationSeconds={280692}
			/>,
		);
		const video = container.querySelector("video") as HTMLVideoElement;
		setMediaState(video, { currentTime: 4360, paused: false });
		fireEvent.play(video);
		fireEvent.timeUpdate(video);

		expect(
			screen.getByRole("button", { name: "一時停止" }),
		).toBeInTheDocument();
		expect(screen.getByText("01:12:40 / 77:58:12")).toBeInTheDocument();
		expect(screen.queryByTestId("video-center-play")).not.toBeInTheDocument();

		setMediaState(video, { paused: true });
		fireEvent.pause(video);
		expect(screen.getByRole("button", { name: "再生" })).toBeInTheDocument();
		expect(screen.getByTestId("video-center-play")).toBeInTheDocument();
	});

	it("seeks and starts playback from the selected position", () => {
		const play = vi
			.spyOn(HTMLMediaElement.prototype, "play")
			.mockResolvedValue(undefined);
		const { container } = render(
			<RecordingVideoPlayer source="/recording.webm" durationSeconds={120} />,
		);
		const video = container.querySelector("video") as HTMLVideoElement;
		setMediaState(video, { currentTime: 0 });
		const slider = screen.getByRole("slider", { name: "再生位置" });

		fireEvent.change(slider, { target: { value: "72" } });

		expect(video.currentTime).toBe(72);
		expect(play).toHaveBeenCalledOnce();
	});

	it("supports mute, fullscreen, and rejected media promises", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const play = vi
			.spyOn(HTMLMediaElement.prototype, "play")
			.mockRejectedValue(new Error("blocked"));
		const requestFullscreen = vi.fn().mockRejectedValue(new Error("blocked"));
		Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
			configurable: true,
			value: requestFullscreen,
		});
		const exitFullscreen = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(document, "exitFullscreen", {
			configurable: true,
			value: exitFullscreen,
		});
		const { container } = render(
			<RecordingVideoPlayer source="/recording.webm" durationSeconds={120} />,
		);
		const video = container.querySelector("video") as HTMLVideoElement;
		setMediaState(video, { muted: false });

		fireEvent.click(screen.getByRole("button", { name: "消音" }));
		setMediaState(video, { muted: true });
		fireEvent.volumeChange(video);
		expect(
			screen.getByRole("button", { name: "消音を解除" }),
		).toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: "再生" }));
		await Promise.resolve();
		expect(play).toHaveBeenCalled();

		const player = video.parentElement as HTMLElement;
		fireEvent.click(screen.getByRole("button", { name: "全画面表示" }));
		await Promise.resolve();
		expect(requestFullscreen).toHaveBeenCalledWith();
		expect(error).toHaveBeenCalled();

		Object.defineProperty(document, "fullscreenElement", {
			configurable: true,
			value: player,
		});
		act(() => {
			document.dispatchEvent(new Event("fullscreenchange"));
		});
		expect(
			screen.getByRole("button", { name: "全画面を終了" }),
		).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "全画面を終了" }));
		expect(exitFullscreen).toHaveBeenCalledOnce();
	});

	it("disables seeking and shows an unknown length without a duration", () => {
		render(<RecordingVideoPlayer source="/recording.webm" />);

		expect(screen.getByText("00:00:00 / --:--:--")).toBeInTheDocument();
		expect(screen.getByRole("slider", { name: "再生位置" })).toBeDisabled();
	});
});
