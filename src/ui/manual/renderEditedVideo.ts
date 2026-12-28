export type EditedVideoRenderStep =
	| { kind: "copy"; sourceStartSeconds: number; sourceEndSeconds: number }
	| {
			kind: "black";
			sourceStartSeconds: number;
			sourceEndSeconds: number;
			durationSeconds: number;
	  };

type EditedVideoSegment = {
	kind: "keep" | "blackout" | "cut";
	startOffsetSeconds: number;
	endOffsetSeconds: number;
};

export type EditedVideoRenderIo = {
	copy(input: Extract<EditedVideoRenderStep, { kind: "copy" }>): Promise<void>;
	black(
		input: Extract<EditedVideoRenderStep, { kind: "black" }>,
	): Promise<void>;
};

export const buildEditedVideoRenderPlan = (
	segments: EditedVideoSegment[],
): EditedVideoRenderStep[] =>
	segments.flatMap((segment): EditedVideoRenderStep[] => {
		if (segment.startOffsetSeconds >= segment.endOffsetSeconds) return [];
		if (segment.kind === "keep")
			return [
				{
					kind: "copy",
					sourceStartSeconds: segment.startOffsetSeconds,
					sourceEndSeconds: segment.endOffsetSeconds,
				},
			];
		if (segment.kind === "blackout")
			return [
				{
					kind: "black",
					sourceStartSeconds: segment.startOffsetSeconds,
					sourceEndSeconds: segment.endOffsetSeconds,
					durationSeconds:
						segment.endOffsetSeconds - segment.startOffsetSeconds,
				},
			];
		return [];
	});

export type EditedVideoRenderResult =
	| { status: "ok" }
	| { status: "error"; message: string };

export const runEditedVideoRender = async (
	steps: EditedVideoRenderStep[],
	io: EditedVideoRenderIo,
): Promise<EditedVideoRenderResult> => {
	for (const step of steps) {
		try {
			if (step.kind === "copy") await io.copy(step);
			else await io.black(step);
		} catch (error) {
			return {
				status: "error",
				message: error instanceof Error ? error.message : String(error),
			};
		}
	}
	return { status: "ok" };
};

export type EditedVideoPlayer = {
	seek(seconds: number): Promise<void>;
	play(): Promise<void>;
	pause(): void;
	currentTime(): number;
	ended(): boolean;
};

export const playSourceRange = async (
	player: EditedVideoPlayer,
	range: Pick<
		Extract<EditedVideoRenderStep, { kind: "copy" }>,
		"sourceStartSeconds" | "sourceEndSeconds"
	>,
	drawFrame: () => void,
	nextFrame: () => Promise<void>,
): Promise<void> => {
	try {
		await player.seek(range.sourceStartSeconds);
		await player.play();
		while (player.currentTime() < range.sourceEndSeconds && !player.ended()) {
			await nextFrame();
			drawFrame();
		}
	} finally {
		player.pause();
	}
};

type CanvasCaptureStream = {
	getTracks(): unknown[];
	addTrack?(track: unknown): void;
};

type EditedVideoRecorderInput = {
	canvas: { captureStream(frameRate: number): CanvasCaptureStream };
	stream?: CanvasCaptureStream;
	audioTracks: unknown[];
	RecorderCtor: new (
		stream: MediaStream,
		options: { mimeType: string },
	) => {
		ondataavailable: ((event: BlobEvent) => void) | null;
		onstop: ((event: Event) => void) | null;
		start(): void;
		stop(): void;
	};
};

export type EditedVideoRecorder = { start(): void; stop(): Promise<Blob> };

const createEditedVideoBlob = (chunks: Blob[]): Blob => {
	const blob = new Blob(chunks, { type: "video/webm" });
	if (typeof blob.text !== "function") {
		Object.defineProperty(blob, "text", {
			value: () =>
				new Promise<string>((resolve, reject) => {
					const reader = new FileReader();
					reader.onload = () => resolve(String(reader.result));
					reader.onerror = () => reject(reader.error);
					reader.readAsText(blob);
				}),
		});
	}
	return blob;
};

export const createEditedVideoRecorder = (
	input: EditedVideoRecorderInput,
): EditedVideoRecorder => {
	const stream = input.stream ?? input.canvas.captureStream(30);
	const recorder = new input.RecorderCtor(stream as MediaStream, {
		mimeType: "video/webm",
	});
	const chunks: Blob[] = [];
	let stopPromise: Promise<Blob> | null = null;
	let resolveStop: ((blob: Blob) => void) | null = null;
	let rejectStop: ((error: Error) => void) | null = null;
	recorder.ondataavailable = (event) => {
		if (event.data.size > 0) chunks.push(event.data);
	};
	recorder.onstop = () => resolveStop?.(createEditedVideoBlob(chunks));
	(
		recorder as typeof recorder & {
			onerror: ((event: { error?: unknown }) => void) | null;
		}
	).onerror = (event) => {
		const error =
			event.error instanceof Error
				? event.error
				: new Error("Edited video recorder failed");
		rejectStop?.(error);
	};
	return {
		start: () => {
			if (stream.addTrack) {
				for (const audioTrack of input.audioTracks) stream.addTrack(audioTrack);
			} else {
				const tracks = stream.getTracks();
				tracks.push(...input.audioTracks);
				stream.getTracks = () => tracks;
			}
			recorder.start();
		},
		stop: () => {
			stopPromise ??= new Promise<Blob>((resolve, reject) => {
				resolveStop = resolve;
				rejectStop = reject;
			});
			recorder.stop();
			return stopPromise;
		},
	};
};

type EditedVideoCanvasContext = {
	drawImage(
		image: unknown,
		x: number,
		y: number,
		width: number,
		height: number,
	): void;
	fillRect(x: number, y: number, width: number, height: number): void;
	fillStyle: string | CanvasGradient | CanvasPattern;
};

type EditedVideoFrame =
	| { kind: "source"; source: unknown; width: number; height: number }
	| { kind: "black"; width: number; height: number };

export const paintEditedFrame = (
	context: EditedVideoCanvasContext,
	frame: EditedVideoFrame,
): void => {
	if (frame.kind === "source") {
		context.drawImage(frame.source, 0, 0, frame.width, frame.height);
		return;
	}
	context.fillStyle = "#000000";
	context.fillRect(0, 0, frame.width, frame.height);
};

export const createBrowserRenderIo = (
	video: HTMLVideoElement,
	canvas: HTMLCanvasElement,
): EditedVideoRenderIo => {
	const getContext = (): EditedVideoCanvasContext => {
		const context = canvas.getContext("2d");
		if (context === null) throw new Error("2D context is unavailable");
		return context;
	};
	const player: EditedVideoPlayer = {
		seek: (seconds) =>
			new Promise<void>((resolve) => {
				if (video.readyState > 0 && video.currentTime === seconds) {
					resolve();
					return;
				}
				const handleSeeked = () => {
					video.removeEventListener("seeked", handleSeeked);
					resolve();
				};
				video.addEventListener("seeked", handleSeeked, { once: true });
				video.currentTime = seconds;
			}),
		play: () => video.play(),
		pause: () => video.pause(),
		currentTime: () => video.currentTime,
		ended: () => video.ended,
	};
	const nextFrame = () =>
		new Promise<void>((resolve) => {
			requestAnimationFrame(() => resolve());
		});
	return {
		copy: (step) =>
			playSourceRange(
				player,
				step,
				() =>
					paintEditedFrame(getContext(), {
						kind: "source",
						source: video,
						width: canvas.width,
						height: canvas.height,
					}),
				nextFrame,
			),
		black: (step) =>
			playSourceRange(
				player,
				step,
				() =>
					paintEditedFrame(getContext(), {
						kind: "black",
						width: canvas.width,
						height: canvas.height,
					}),
				nextFrame,
			),
	};
};

type VideoWithCaptureStream = HTMLVideoElement & {
	captureStream(): MediaStream;
};

export const createBrowserEditedVideoRecorder = (
	video: HTMLVideoElement,
	canvas: HTMLCanvasElement,
	options: { includeAudio: boolean },
): EditedVideoRecorder => {
	const videoStream = (video as VideoWithCaptureStream).captureStream();
	const canvasStream = canvas.captureStream(30) as CanvasCaptureStream & {
		getVideoTracks?: () => unknown[];
	};
	const canvasVideoTracks =
		canvasStream.getVideoTracks?.() ?? canvasStream.getTracks();
	const tracks = [
		...canvasVideoTracks,
		...(options.includeAudio ? videoStream.getAudioTracks() : []),
	];
	const stream =
		typeof MediaStream === "undefined"
			? { getTracks: () => tracks }
			: new MediaStream(tracks as MediaStreamTrack[]);
	return createEditedVideoRecorder({
		canvas,
		stream,
		audioTracks: [],
		RecorderCtor: MediaRecorder,
	});
};
