import { Pause, Play, Volume2, VolumeX } from "lucide-react";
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
	const durationText = formatSeconds(durationSeconds);
	const currentTimeText = formatSeconds(currentTime);
	const progress =
		durationSeconds === undefined || durationSeconds <= 0
			? 0
			: Math.min(100, (currentTime / durationSeconds) * 100);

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
		const player = playerReference.current;
		if (!player) return;
		if (document.fullscreenElement === player) {
			document.exitFullscreen().catch((error: unknown) => console.error(error));
			return;
		}
		player.requestFullscreen().catch((error: unknown) => console.error(error));
	};

	useEffect(() => {
		const isTextEntryTarget = (target: EventTarget | null) => {
			if (!(target instanceof HTMLElement)) return false;
			if (target.isContentEditable || target instanceof HTMLTextAreaElement)
				return true;
			return (
				(target instanceof HTMLInputElement && target.type !== "range") ||
				target instanceof HTMLSelectElement
			);
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (
				(event.key !== "f" && event.key !== "F") ||
				event.ctrlKey ||
				event.metaKey ||
				event.altKey ||
				event.repeat ||
				isTextEntryTarget(event.target)
			)
				return;
			handleFullscreen();
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	});

	return (
		<div
			ref={playerReference}
			className="group grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] aspect-video w-full overflow-hidden rounded-lg bg-neutral-950 [&:fullscreen]:h-screen [&:fullscreen]:w-screen [&:fullscreen]:rounded-none [&:fullscreen>video]:h-full [&:fullscreen>video]:w-full"
		>
			<video
				ref={videoReference}
				preload="metadata"
				src={source}
				className="[grid-area:1/1] h-full w-full object-contain"
				onDoubleClick={handleFullscreen}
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
					onClick={handlePlayToggle}
					className="[grid-area:1/1] place-self-center max-sm:size-12 max-sm:self-start max-sm:mt-6 group-[:fullscreen]:self-center group-[:fullscreen]:mt-0 flex size-16 items-center justify-center rounded-full bg-neutral-700/80 text-white shadow-lg"
				>
					<Play fill="currentColor" size={28} />
				</button>
			) : null}
			<div
				role="toolbar"
				aria-label="動画操作"
				className="[grid-area:1/1] self-end flex min-w-0 flex-wrap items-center gap-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-3 pt-8 text-white"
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
						background: `linear-gradient(to right, white ${progress}%, #737373 ${progress}%) center / 100% 4px no-repeat`,
					}}
					className="max-sm:order-first max-sm:basis-full min-w-0 flex-1 appearance-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-white [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:size-0 [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:size-0 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white hover:[&::-moz-range-thumb]:size-3 focus-visible:[&::-moz-range-thumb]:size-3 hover:[&::-webkit-slider-thumb]:size-3 focus-visible:[&::-webkit-slider-thumb]:size-3 h-4"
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
			</div>
		</div>
	);
}
