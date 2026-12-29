import { afterEach, describe, expect, it, vi } from "vitest";
import * as renderEditedVideoModule from "./renderEditedVideo";

type RenderStep =
	| {
			kind: "copy";
			sourceStartSeconds: number;
			sourceEndSeconds: number;
	  }
	| {
			kind: "black";
			sourceStartSeconds: number;
			sourceEndSeconds: number;
			durationSeconds: number;
	  };

type Player = {
	seek(seconds: number): Promise<void>;
	play(): Promise<void>;
	pause(): void;
	currentTime(): number;
	ended(): boolean;
};

type FakeRecorder = {
	ondataavailable: ((event: { data: Blob }) => void) | null;
	onstop: (() => void) | null;
	onerror: ((event: { error: Error }) => void) | null;
	start(): void;
	stop(): void;
};

type RenderModuleContract = {
	buildEditedVideoRenderPlan(
		segments: {
			kind: "keep" | "blackout" | "cut";
			startOffsetSeconds: number;
			endOffsetSeconds: number;
		}[],
	): RenderStep[];
	runEditedVideoRender(
		steps: RenderStep[],
		io: {
			copy(input: Extract<RenderStep, { kind: "copy" }>): Promise<void>;
			black(input: Extract<RenderStep, { kind: "black" }>): Promise<void>;
		},
	): Promise<{ status: "ok" } | { status: "error"; message: string }>;
	playSourceRange(
		player: Player,
		range: { sourceStartSeconds: number; sourceEndSeconds: number },
		drawFrame: () => void,
		nextFrame: () => Promise<void>,
	): Promise<void>;
	createEditedVideoRecorder(input: {
		canvas: { captureStream(frameRate: number): { getTracks(): unknown[] } };
		audioTracks: unknown[];
		RecorderCtor: new (
			stream: unknown,
			options: { mimeType: string },
		) => FakeRecorder;
	}): { start(): void; stop(): Promise<Blob> };
	paintEditedFrame(
		context: {
			drawImage(
				image: unknown,
				x: number,
				y: number,
				w: number,
				h: number,
			): void;
			fillRect(x: number, y: number, w: number, h: number): void;
			fillStyle: string;
		},
		frame:
			| { kind: "source"; source: unknown; width: number; height: number }
			| { kind: "black"; width: number; height: number },
	): void;
	createBrowserRenderIo(
		video: HTMLVideoElement,
		canvas: HTMLCanvasElement,
	): {
		copy(input: Extract<RenderStep, { kind: "copy" }>): Promise<void>;
		black(input: Extract<RenderStep, { kind: "black" }>): Promise<void>;
	};
	createBrowserEditedVideoRecorder(
		video: HTMLVideoElement,
		canvas: HTMLCanvasElement,
		options: { includeAudio: boolean },
	): { start(): void; stop(): Promise<Blob> };
};

const renderModule = renderEditedVideoModule as unknown as RenderModuleContract;

afterEach(() => {
	vi.unstubAllGlobals();
});

const createBrowserFakes = () => {
	let currentTime = 0;
	let currentTimeReads = 0;
	const listeners = new Set<EventListener>();
	const video = {
		get currentTime() {
			currentTimeReads += 1;
			return currentTimeReads > 1 ? 3 : currentTime;
		},
		set currentTime(seconds: number) {
			currentTime = seconds;
			currentTimeReads = 0;
			setTimeout(() => {
				for (const listener of listeners) listener(new Event("seeked"));
			}, 0);
		},
		duration: 10,
		ended: false,
		play: vi.fn(async () => undefined),
		pause: vi.fn(),
		addEventListener: vi.fn((_type: string, listener: EventListener) => {
			listeners.add(listener);
		}),
		removeEventListener: vi.fn((_type: string, listener: EventListener) => {
			listeners.delete(listener);
		}),
	};
	const context = {
		drawImage: vi.fn(),
		fillRect: vi.fn(),
		fillStyle: "initial",
	};
	const canvas = {
		width: 640,
		height: 360,
		getContext: vi.fn(() => context),
	};
	vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
		setTimeout(callback, 0);
		return 0;
	});
	return {
		video: video as unknown as HTMLVideoElement,
		canvas: canvas as unknown as HTMLCanvasElement,
		videoFake: video,
		canvasFake: canvas,
		context,
	};
};

describe("buildEditedVideoRenderPlan", () => {
	it("maps keep and blackout segments and omits cut and zero-length segments", () => {
		const steps = renderModule.buildEditedVideoRenderPlan([
			{ kind: "keep", startOffsetSeconds: 0, endOffsetSeconds: 4 },
			{ kind: "blackout", startOffsetSeconds: 4, endOffsetSeconds: 6.5 },
			{ kind: "cut", startOffsetSeconds: 6.5, endOffsetSeconds: 8 },
			{ kind: "keep", startOffsetSeconds: 8, endOffsetSeconds: 8 },
		]);

		expect(steps).toEqual([
			{ kind: "copy", sourceStartSeconds: 0, sourceEndSeconds: 4 },
			{
				kind: "black",
				sourceStartSeconds: 4,
				sourceEndSeconds: 6.5,
				durationSeconds: 2.5,
			},
		]);
	});

	it("preserves order and total duration for non-cut segments", () => {
		const segments = [
			{ kind: "blackout" as const, startOffsetSeconds: 2, endOffsetSeconds: 3 },
			{ kind: "keep" as const, startOffsetSeconds: 3, endOffsetSeconds: 7 },
			{ kind: "cut" as const, startOffsetSeconds: 7, endOffsetSeconds: 11 },
			{
				kind: "blackout" as const,
				startOffsetSeconds: 11,
				endOffsetSeconds: 11,
			},
		];
		const steps = renderModule.buildEditedVideoRenderPlan(segments);
		const stepDuration = (step: RenderStep) =>
			step.sourceEndSeconds - step.sourceStartSeconds;

		expect(steps.map((step) => step.kind)).toEqual(["black", "copy"]);
		expect(steps.reduce((sum, step) => sum + stepDuration(step), 0)).toBe(
			segments.reduce(
				(sum, segment) =>
					sum +
					(segment.kind === "cut"
						? 0
						: segment.endOffsetSeconds - segment.startOffsetSeconds),
				0,
			),
		);
	});
});

describe("runEditedVideoRender", () => {
	it("awaits and runs every render step in order", async () => {
		const events: string[] = [];
		const io = {
			copy: vi.fn(async (step: Extract<RenderStep, { kind: "copy" }>) => {
				events.push(`copy-start-${step.sourceStartSeconds}`);
				await Promise.resolve();
				events.push("copy-end");
			}),
			black: vi.fn(async (step: Extract<RenderStep, { kind: "black" }>) => {
				events.push(`black-${step.durationSeconds}`);
			}),
		};
		const steps: RenderStep[] = [
			{ kind: "copy", sourceStartSeconds: 1, sourceEndSeconds: 2 },
			{
				kind: "black",
				sourceStartSeconds: 2,
				sourceEndSeconds: 5,
				durationSeconds: 3,
			},
		];

		const result = await renderModule.runEditedVideoRender(steps, io);

		expect(result).toEqual({ status: "ok" });
		expect(io.copy).toHaveBeenCalledWith(steps[0]);
		expect(io.black).toHaveBeenCalledWith(steps[1]);
		expect(events).toEqual(["copy-start-1", "copy-end", "black-3"]);
	});

	it.each([
		["copy", { kind: "copy", sourceStartSeconds: 1, sourceEndSeconds: 2 }],
		[
			"black",
			{
				kind: "black",
				sourceStartSeconds: 2,
				sourceEndSeconds: 5,
				durationSeconds: 3,
			},
		],
	] as const)(
		"stops after a rejected %s step",
		async (failedKind, failedStep) => {
			const laterStep: RenderStep =
				failedKind === "copy"
					? {
							kind: "black",
							sourceStartSeconds: 4,
							sourceEndSeconds: 8,
							durationSeconds: 4,
						}
					: { kind: "copy", sourceStartSeconds: 4, sourceEndSeconds: 5 };
			const io = {
				copy: vi.fn(async () => {
					if (failedKind === "copy") throw new Error("copy failed");
				}),
				black: vi.fn(async () => {
					if (failedKind === "black") throw new Error("black failed");
				}),
			};

			const result = await renderModule.runEditedVideoRender(
				[failedStep, laterStep],
				io,
			);

			expect(result).toEqual({
				status: "error",
				message: `${failedKind} failed`,
			});
			expect(io.copy).toHaveBeenCalledTimes(failedKind === "copy" ? 1 : 0);
			expect(io.black).toHaveBeenCalledTimes(failedKind === "black" ? 1 : 0);
		},
	);
});

describe("createBrowserEditedVideoRecorder audio policy", () => {
	it("does not add source audio tracks when audio is excluded", () => {
		const sourceAudioTrack = { kind: "audio" };
		const canvasVideoTrack = { kind: "video" };
		let recorderStream: { getTracks(): unknown[] } = { getTracks: () => [] };
		vi.stubGlobal("MediaStream", undefined);
		vi.stubGlobal(
			"MediaRecorder",
			class {
				ondataavailable = null;
				onstop = null;
				onerror = null;
				constructor(stream: { getTracks(): unknown[] }) {
					recorderStream = stream;
				}
				start() {}
				stop() {}
			},
		);
		const video = {
			captureStream: () => ({ getAudioTracks: () => [sourceAudioTrack] }),
		} as HTMLVideoElement & { captureStream(): MediaStream };
		const canvas = {
			captureStream: () => ({
				getVideoTracks: () => [canvasVideoTrack],
				getTracks: () => [canvasVideoTrack],
			}),
		} as HTMLCanvasElement;

		const recorder = renderModule.createBrowserEditedVideoRecorder(
			video,
			canvas,
			{ includeAudio: false },
		);
		recorder.start();
		expect(recorderStream.getTracks()).toEqual([canvasVideoTrack]);
	});
});

describe("playSourceRange", () => {
	it("draws once per advanced frame and pauses at the end of the range", async () => {
		let currentTime = 0;
		const player: Player = {
			seek: vi.fn(async (seconds) => {
				currentTime = seconds;
			}),
			play: vi.fn(async () => undefined),
			pause: vi.fn(),
			currentTime: () => currentTime,
			ended: () => false,
		};
		const drawFrame = vi.fn();
		const nextFrame = vi.fn(async () => {
			currentTime += 1;
		});

		await renderModule.playSourceRange(
			player,
			{ sourceStartSeconds: 2, sourceEndSeconds: 5 },
			drawFrame,
			nextFrame,
		);

		expect(player.seek).toHaveBeenCalledWith(2);
		expect(player.play).toHaveBeenCalledOnce();
		expect(nextFrame).toHaveBeenCalledTimes(3);
		expect(drawFrame).toHaveBeenCalledTimes(3);
		expect(player.pause).toHaveBeenCalledOnce();
	});

	it("resolves when the player ends before reaching the range end", async () => {
		let currentTime = 0;
		const player: Player = {
			seek: vi.fn(async () => undefined),
			play: vi.fn(async () => undefined),
			pause: vi.fn(),
			currentTime: () => currentTime,
			ended: () => currentTime >= 1,
		};
		const nextFrame = vi.fn(async () => {
			currentTime += 1;
		});

		await renderModule.playSourceRange(
			player,
			{ sourceStartSeconds: 0, sourceEndSeconds: 10 },
			vi.fn(),
			nextFrame,
		);

		expect(nextFrame).toHaveBeenCalledOnce();
		expect(player.pause).toHaveBeenCalledOnce();
	});

	it.each([
		["seek", "seek failed"],
		["play", "play failed"],
	] as const)("rejects a %s error and still pauses", async (_name, message) => {
		const error = new Error(message);
		const player: Player = {
			seek: vi.fn(async () => {
				if (_name === "seek") throw error;
			}),
			play: vi.fn(async () => {
				if (_name === "play") throw error;
			}),
			pause: vi.fn(),
			currentTime: () => 0,
			ended: () => false,
		};

		await expect(
			renderModule.playSourceRange(
				player,
				{ sourceStartSeconds: 1, sourceEndSeconds: 2 },
				vi.fn(),
				vi.fn(async () => undefined),
			),
		).rejects.toBe(error);
		expect(player.pause).toHaveBeenCalledOnce();
	});
});

describe("createEditedVideoRecorder", () => {
	it("combines the canvas track and audio tracks and records chunks in order", async () => {
		const canvasTrack = { kind: "video" };
		const audioTracks = [{ kind: "audio-1" }, { kind: "audio-2" }];
		const stream = { getTracks: vi.fn(() => [canvasTrack]) };
		const canvas = { captureStream: vi.fn(() => stream) };
		let recorder: FakeRecorder | undefined;
		const recorderConstructed = vi.fn();
		const recorderStart = vi.fn();
		const recorderStop = vi.fn();
		class MediaStreamCtor {
			constructor(private readonly tracks: unknown[]) {}
			getTracks() {
				return this.tracks;
			}
		}
		vi.stubGlobal("MediaStream", MediaStreamCtor);
		class RecorderCtor implements FakeRecorder {
			ondataavailable: ((event: { data: Blob }) => void) | null = null;
			onstop: (() => void) | null = null;
			onerror: ((event: { error: Error }) => void) | null = null;
			constructor(
				public readonly receivedStream: unknown,
				public readonly options: { mimeType: string },
			) {
				recorderConstructed(stream, options);
				recorder = this;
			}
			start() {
				recorderStart();
			}
			stop() {
				recorderStop();
				this.ondataavailable?.({ data: new Blob(["first"]) });
				this.ondataavailable?.({ data: new Blob(["second"]) });
				this.onstop?.();
			}
		}
		const result = renderModule.createEditedVideoRecorder({
			canvas,
			audioTracks,
			RecorderCtor,
		});

		expect(canvas.captureStream).toHaveBeenCalledWith(30);
		expect(stream.getTracks()).toEqual([canvasTrack]);
		result.start();
		const blob = await result.stop();

		expect(recorder).toBeDefined();
		expect(recorderConstructed).toHaveBeenCalledOnce();
		const constructedStream = recorderConstructed.mock
			.calls[0]?.[0] as MediaStreamCtor;
		expect(constructedStream.getTracks()).toEqual([
			canvasTrack,
			...audioTracks,
		]);
		expect((recorder as RecorderCtor).receivedStream).toEqual(stream);
		expect((recorder as RecorderCtor).options).toEqual({
			mimeType: "video/webm",
		});
		expect(recorderStart).toHaveBeenCalledOnce();
		expect(recorderStop).toHaveBeenCalledOnce();
		expect(await blob.text()).toBe("firstsecond");
	});

	it("rejects stop when the recorder reports an error", async () => {
		const error = new Error("recorder failed");
		const stream = { getTracks: vi.fn(() => []) };
		const canvas = { captureStream: vi.fn(() => stream) };
		class RecorderCtor implements FakeRecorder {
			ondataavailable: ((event: { data: Blob }) => void) | null = null;
			onstop: (() => void) | null = null;
			onerror: ((event: { error: Error }) => void) | null = null;
			start() {}
			stop() {
				this.onerror?.({ error });
			}
		}

		const result = renderModule.createEditedVideoRecorder({
			canvas,
			audioTracks: [],
			RecorderCtor,
		});

		await expect(result.stop()).rejects.toBe(error);
	});
});

describe("createBrowserRenderIo", () => {
	it.each([
		["already at the requested time", 1, 3, false],
		["at a different time", 1, 2, true],
	] as const)(
		"%s resolves according to the seeked event",
		async (_name, readyState, initialTime, waitsForSeeked) => {
			const listeners = new Set<EventListener>();
			let currentTime: number = initialTime;
			const video = {
				readyState,
				get currentTime() {
					return currentTime;
				},
				set currentTime(seconds: number) {
					currentTime = seconds;
				},
				duration: 10,
				ended: false,
				play: vi.fn(async () => undefined),
				pause: vi.fn(),
				addEventListener: vi.fn((_type: string, listener: EventListener) => {
					listeners.add(listener);
				}),
				removeEventListener: vi.fn((_type: string, listener: EventListener) => {
					listeners.delete(listener);
				}),
			};
			const canvas = {
				getContext: vi.fn(() => ({
					drawImage: vi.fn(),
					fillRect: vi.fn(),
					fillStyle: "initial",
				})),
			};
			const io = renderModule.createBrowserRenderIo(
				video as unknown as HTMLVideoElement,
				canvas as unknown as HTMLCanvasElement,
			);
			const copyPromise = io.copy({
				kind: "copy",
				sourceStartSeconds: 3,
				sourceEndSeconds: 3,
			});
			let settled = false;
			void copyPromise.then(() => {
				settled = true;
			});
			await Promise.resolve();

			expect(video.addEventListener).toHaveBeenCalledTimes(
				waitsForSeeked ? 1 : 0,
			);
			if (waitsForSeeked) expect(settled).toBe(false);
			if (!waitsForSeeked) await copyPromise;
			if (waitsForSeeked) {
				for (const listener of listeners) listener(new Event("seeked"));
			}
			await copyPromise;
		},
	);

	it("copies frames through the end of the source range", async () => {
		const { video, canvas, videoFake, context } = createBrowserFakes();
		const io = renderModule.createBrowserRenderIo(video, canvas);

		await io.copy({ kind: "copy", sourceStartSeconds: 1, sourceEndSeconds: 3 });

		expect(context.drawImage).toHaveBeenCalledWith(video, 0, 0, 640, 360);
		expect(videoFake.play).toHaveBeenCalledOnce();
		expect(videoFake.pause).toHaveBeenCalledOnce();
	});

	it("paints black frames without drawing the video", async () => {
		const { video, canvas, videoFake, context } = createBrowserFakes();
		const io = renderModule.createBrowserRenderIo(video, canvas);

		await io.black({
			kind: "black",
			sourceStartSeconds: 1,
			sourceEndSeconds: 3,
			durationSeconds: 2,
		});

		expect(context.fillStyle).toBe("#000000");
		expect(context.fillRect).toHaveBeenCalledWith(0, 0, 640, 360);
		expect(context.drawImage).not.toHaveBeenCalled();
		expect(videoFake.play).toHaveBeenCalledOnce();
		expect(videoFake.pause).toHaveBeenCalledOnce();
	});

	it("rejects both operations when the 2D context is unavailable", async () => {
		const { video, canvasFake } = createBrowserFakes();
		(
			canvasFake.getContext as unknown as {
				mockReturnValue(value: null): void;
			}
		).mockReturnValue(null);
		const io = renderModule.createBrowserRenderIo(
			video,
			canvasFake as unknown as HTMLCanvasElement,
		);

		await expect(
			io.copy({ kind: "copy", sourceStartSeconds: 0, sourceEndSeconds: 1 }),
		).rejects.toThrow(/2D context/);
		await expect(
			io.black({
				kind: "black",
				sourceStartSeconds: 0,
				sourceEndSeconds: 1,
				durationSeconds: 1,
			}),
		).rejects.toThrow(/2D context/);
	});
});

describe("createBrowserEditedVideoRecorder", () => {
	it("records the canvas video track and both source audio tracks", async () => {
		const videoTracks = [{ kind: "video" }];
		const audioTracks = [{ kind: "audio-1" }, { kind: "audio-2" }];
		const stream = { getVideoTracks: vi.fn(() => videoTracks) };
		const video = {
			captureStream: vi.fn(() => ({
				getAudioTracks: vi.fn(() => audioTracks),
			})),
		};
		const canvas = { captureStream: vi.fn(() => stream) };
		let receivedTracks: unknown[] = [];
		let receivedOptions: { mimeType: string } | undefined;
		let recorderInstance: FakeMediaRecorder | undefined;
		const streamWithTracks = {
			...stream,
			getTracks: vi.fn(() => [...videoTracks]),
		};
		canvas.captureStream.mockReturnValue(streamWithTracks);
		class FakeMediaStream {
			constructor(tracks: unknown[]) {
				receivedTracks = tracks;
			}
			getTracks() {
				return receivedTracks;
			}
		}
		class FakeMediaRecorder {
			ondataavailable: ((event: { data: Blob }) => void) | null = null;
			onstop: (() => void) | null = null;
			onerror: ((event: { error: Error }) => void) | null = null;
			constructor(
				public readonly receivedStream: unknown,
				options: { mimeType: string },
			) {
				receivedOptions = options;
				recorderInstance = this;
			}
			start = vi.fn();
			stop = vi.fn(() => {
				this.ondataavailable?.({ data: new Blob(["first"]) });
				this.ondataavailable?.({ data: new Blob(["second"]) });
				this.onstop?.();
			});
		}
		vi.stubGlobal("MediaStream", FakeMediaStream);
		vi.stubGlobal("MediaRecorder", FakeMediaRecorder);

		const recorder = renderModule.createBrowserEditedVideoRecorder(
			video as unknown as HTMLVideoElement,
			canvas as unknown as HTMLCanvasElement,
			{ includeAudio: true },
		);
		recorder.start();
		const blob = await recorder.stop();

		expect(canvas.captureStream).toHaveBeenCalledWith(30);
		const receivedStream = recorderInstance?.receivedStream as {
			getTracks(): unknown[];
		};
		expect(receivedStream.getTracks()).toEqual([
			...videoTracks,
			...audioTracks,
		]);
		expect(receivedOptions).toEqual({ mimeType: "video/webm" });
		expect(recorderInstance?.start).toHaveBeenCalledOnce();
		expect(await blob.text()).toBe("firstsecond");
	});

	it("rejects stop when MediaRecorder reports an error", async () => {
		const error = new Error("recorder failed");
		let recorderInstance: FakeMediaRecorder | undefined;
		class FakeMediaRecorder {
			ondataavailable: ((event: { data: Blob }) => void) | null = null;
			onstop: (() => void) | null = null;
			onerror: ((event: { error: Error }) => void) | null = null;
			constructor() {
				recorderInstance = this;
			}
			start = vi.fn();
			stop = vi.fn(() => this.onerror?.({ error }));
		}
		vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
		const video = {
			captureStream: () => ({ getAudioTracks: () => [] }),
		};
		const canvas = { captureStream: () => ({ getVideoTracks: () => [{}] }) };
		const recorder = renderModule.createBrowserEditedVideoRecorder(
			video as unknown as HTMLVideoElement,
			canvas as unknown as HTMLCanvasElement,
			{ includeAudio: true },
		);

		await expect(recorder.stop()).rejects.toBe(error);
		expect(recorderInstance).toBeDefined();
	});
});

describe("paintEditedFrame", () => {
	it("draws a source frame without filling black", () => {
		const context = {
			drawImage: vi.fn(),
			fillRect: vi.fn(),
			fillStyle: "initial",
		};
		const source = {};

		renderModule.paintEditedFrame(context, {
			kind: "source",
			source,
			width: 640,
			height: 360,
		});

		expect(context.drawImage).toHaveBeenCalledWith(source, 0, 0, 640, 360);
		expect(context.fillRect).not.toHaveBeenCalled();
	});

	it("fills a black frame without drawing a source", () => {
		const context = {
			drawImage: vi.fn(),
			fillRect: vi.fn(),
			fillStyle: "initial",
		};

		renderModule.paintEditedFrame(context, {
			kind: "black",
			width: 640,
			height: 360,
		});

		expect(context.fillStyle).toBe("#000000");
		expect(context.fillRect).toHaveBeenCalledWith(0, 0, 640, 360);
		expect(context.drawImage).not.toHaveBeenCalled();
	});
});
