import {
	Maximize,
	Minimize,
	Pause,
	Play,
	Volume2,
	VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

type RecordingVideoPlayerProperties = {
	source: string;
	durationSeconds?: number;
};

const formatSeconds = (seconds: number | undefined) => {
	if (seconds === undefined || !Number.isFinite(seconds)) return "--:--:--";
	const wholeSeconds = Math.max(0, Math.floor(seconds));
	const hours = Math.floor(wholeSeconds / 3600);
	const minutes = Math.floor((wholeSeconds % 3600) / 60);
	const remainingSeconds = wholeSeconds % 60;
	return [hours, minutes, remainingSeconds]
		.map((part) => part.toString().padStart(2, "0"))
		.join(":");
};

export function RecordingVideoPlayer({
	source,
	durationSeconds,
}: RecordingVideoPlayerProperties) {
	const videoReference = useRef<HTMLVideoElement>(null);
	const playerReference = useRef<HTMLDivElement>(null);
	const [isPlaying, setIsPlaying] = useState(false);
	const [currentTime, setCurrentTime] = useState(0);
	const [isMuted, setIsMuted] = useState(false);
	const [isFullscreen, setIsFullscreen] = useState(false);
	const durationText = formatSeconds(durationSeconds);
	const currentTimeText = formatSeconds(currentTime);
	const progress =
		durationSeconds === undefined || durationSeconds <= 0
			? 0
			: Math.min(100, (currentTime / durationSeconds) * 100);

	useEffect(() => {
		const handleFullscreenChange = () =>
			setIsFullscreen(document.fullscreenElement === playerReference.current);
		document.addEventListener("fullscreenchange", handleFullscreenChange);
		return () =>
			document.removeEventListener("fullscreenchange", handleFullscreenChange);
	}, []);

	const playVideo = () => {
		const playPromise = videoReference.current?.play();
		playPromise?.catch((error: unknown) => console.error(error));
	};

	const handlePlayToggle = () => {
		const video = videoReference.current;
		if (!video) return;
		if (video.paused) {
			playVideo();
		} else {
			video.pause();
		}
	};

	const handleSeek = (value: string) => {
		const video = videoReference.current;
		if (!video || durationSeconds === undefined) return;
		const nextTime = Number(value);
		video.currentTime = nextTime;
		setCurrentTime(nextTime);
		playVideo();
	};

	const handleFullscreen = () => {
		if (isFullscreen) {
			document.exitFullscreen().catch((error: unknown) => console.error(error));
			return;
		}
		playerReference.current
			?.requestFullscreen()
			.catch((error: unknown) => console.error(error));
	};

	return (
		<div
			ref={playerReference}
			className="relative aspect-video w-full overflow-hidden rounded-lg bg-neutral-950 [&:fullscreen]:h-screen [&:fullscreen]:w-screen [&:fullscreen]:rounded-none [&:fullscreen>video]:h-full [&:fullscreen>video]:w-full"
		>
			<video
				key={source}
				ref={videoReference}
				preload="metadata"
				src={source}
				className="h-full w-full object-contain"
				onPlay={() => setIsPlaying(true)}
				onPause={() => setIsPlaying(false)}
				onTimeUpdate={(event) =>
					setCurrentTime(event.currentTarget.currentTime)
				}
				onVolumeChange={(event) => setIsMuted(event.currentTarget.muted)}
			>
				<track kind="captions" label="日本語" />
			</video>
			{!isPlaying ? (
				<button
					type="button"
					data-testid="video-center-play"
					aria-hidden="true"
					tabIndex={-1}
					aria-label="再生"
					onClick={handlePlayToggle}
					className="absolute left-1/2 top-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-950 shadow-lg"
				>
					<Play fill="currentColor" size={28} />
				</button>
			) : null}
			<div
				role="toolbar"
				aria-label="動画操作"
				className="absolute inset-x-0 bottom-0 flex min-w-0 items-center gap-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-3 pt-8 text-white"
			>
				<button
					type="button"
					aria-label={isPlaying ? "一時停止" : "再生"}
					onClick={handlePlayToggle}
					className="shrink-0 rounded p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
				>
					{isPlaying ? (
						<Pause fill="currentColor" size={18} />
					) : (
						<Play fill="currentColor" size={18} />
					)}
				</button>
				<input
					type="range"
					aria-label="再生位置"
					aria-valuetext={`${currentTimeText} / ${durationText}`}
					min="0"
					max={durationSeconds ?? 0}
					step="1"
					value={
						durationSeconds === undefined
							? 0
							: Math.min(currentTime, durationSeconds)
					}
					disabled={durationSeconds === undefined}
					onChange={(event) => handleSeek(event.target.value)}
					style={{
						background: `linear-gradient(to right, white ${progress}%, #737373 ${progress}%)`,
					}}
					className="min-w-0 flex-1 accent-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
				/>
				<span className="shrink-0 whitespace-nowrap text-xs tabular-nums">{`${currentTimeText} / ${durationText}`}</span>
				<button
					type="button"
					aria-label={isMuted ? "消音を解除" : "消音"}
					onClick={() => {
						const video = videoReference.current;
						if (video) video.muted = !video.muted;
					}}
					className="shrink-0 rounded p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
				>
					{isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
				</button>
				<button
					type="button"
					aria-label={isFullscreen ? "全画面を終了" : "全画面表示"}
					onClick={handleFullscreen}
					className="shrink-0 rounded p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
				>
					{isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
				</button>
			</div>
		</div>
	);
}
