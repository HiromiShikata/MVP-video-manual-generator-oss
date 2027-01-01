import { Blob as NodeBlob } from "node:buffer";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordingApiClient } from "./recordingApiClient";
import { useRecordingSession } from "./useRecordingSession";

const desktopChromeUserAgent =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
Object.defineProperty(window.navigator, "userAgent", {
	value: desktopChromeUserAgent,
	configurable: true,
});

const realSetImmediate = globalThis.setImmediate;

type FakeLockCallback = (lock: object | null) => unknown;

class FakeLocks {
	held = new Set<string>();
	request = vi.fn(
		async (
			name: string,
			optionsOrCallback: { ifAvailable: true } | FakeLockCallback,
			maybeCallback?: FakeLockCallback,
		) => {
			const ifAvailable = typeof optionsOrCallback !== "function";
			const callback = ifAvailable ? maybeCallback : optionsOrCallback;
			if (callback === undefined) throw new Error("expected a lock callback");
			if (ifAvailable && this.held.has(name)) return callback(null);
			this.held.add(name);
			try {
				return await callback({ name });
			} finally {
				this.held.delete(name);
			}
		},
	);
}

const installLocks = () => {
	const locks = new FakeLocks();
	Object.defineProperty(navigator, "locks", {
		configurable: true,
		value: locks,
	});
	return locks;
};

const removeLocks = () => {
	Reflect.deleteProperty(navigator, "locks");
};

type AnalysisUploadProperties = {
	uploadAudioSegment: (
		recordingId: string,
		segmentSequenceNumber: number,
		bytes: Uint8Array,
	) => Promise<void>;
	uploadFrame: (
		recordingId: string,
		offsetSeconds: number,
		bytes: Uint8Array,
	) => Promise<void>;
};

type MediaRecorderOptions = {
	mimeType?: string;
	audioBitsPerSecond?: number;
};

const mediaStream = (tracks: MediaStreamTrack[]): MediaStream =>
	({
		getTracks: () => tracks,
		getVideoTracks: () => tracks.filter((track) => track.kind === "video"),
		getAudioTracks: () => tracks.filter((track) => track.kind === "audio"),
	}) as unknown as MediaStream;

class FakeMediaStream {
	constructor(private readonly tracks: MediaStreamTrack[]) {}
	getTracks = () => this.tracks;
	getAudioTracks = () => this.tracks.filter((track) => track.kind === "audio");
	getVideoTracks = () => this.tracks.filter((track) => track.kind === "video");
}

beforeEach(() => {
	vi.stubGlobal("Blob", NodeBlob);
	vi.stubGlobal("MediaStream", FakeMediaStream);
});

afterEach(() => {
	vi.unstubAllGlobals();
	removeLocks();
});

const latestVideoRecorder = <T extends { options?: MediaRecorderOptions }>(
	instances: T[],
) =>
	[...instances]
		.reverse()
		.find((recorder) => recorder.options?.mimeType !== "audio/webm");

const useRecordingSessionWithAnalysis = (
	properties: Parameters<typeof useRecordingSession>[0] &
		Partial<AnalysisUploadProperties>,
) =>
	useRecordingSession({
		...properties,
		uploadAudioSegment:
			properties.uploadAudioSegment ?? vi.fn().mockResolvedValue(undefined),
		uploadFrame: properties.uploadFrame ?? vi.fn().mockResolvedValue(undefined),
	});

class FakeMediaRecorder {
	static instances: FakeMediaRecorder[] = [];
	ondataavailable: ((event: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	constructor(
		public stream: MediaStream,
		public options?: MediaRecorderOptions,
	) {
		FakeMediaRecorder.instances.push(this);
	}
	start = vi.fn(() => undefined);
	stop = vi.fn(() => {
		this.ondataavailable?.({ data: new Blob([new Uint8Array([3])]) });
		this.onstop?.();
	});
	emit = (bytes: number[]) =>
		this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) });
}

class OneChunkMediaRecorder {
	static instances: OneChunkMediaRecorder[] = [];
	ondataavailable: ((event: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	state: "inactive" | "recording" = "inactive";
	constructor(
		public stream: MediaStream,
		public options?: MediaRecorderOptions,
	) {
		OneChunkMediaRecorder.instances.push(this);
	}
	start = vi.fn(() => {
		this.state = "recording";
	});
	stop = vi.fn(() => {
		this.state = "inactive";
		this.onstop?.();
	});
	emit = (bytes: number[]) =>
		this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) });
}

describe("useRecordingSession", () => {
	it("holds the recording lock while recording and releases it after stop", async () => {
		const locks = installLocks();
		stubCaptureDevices(mediaStream([]));
		const chunkStore = {
			appendChunk: vi.fn().mockResolvedValue(undefined),
			listChunks: vi.fn().mockResolvedValue([]),
			deleteRecording: vi.fn().mockResolvedValue(undefined),
		};
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				stopRecording: vi.fn().mockResolvedValue(undefined),
				startRecording: vi
					.fn()
					.mockResolvedValue({ recordingId: "recording-1" }),
				chunkStore,
			}),
		);

		await act(async () => {
			await result.current.start();
		});

		expect(locks.request).toHaveBeenCalledWith(
			"recording-recording-1",
			expect.any(Function),
		);
		let grantedBeforeStop = false;
		await locks.request(
			"recording-recording-1",
			{ ifAvailable: true },
			(lock) => {
				grantedBeforeStop = lock !== null;
			},
		);
		expect(grantedBeforeStop).toBe(false);

		await act(async () => {
			await result.current.stop();
		});

		let grantedAfterStop = false;
		await locks.request(
			"recording-recording-1",
			{ ifAvailable: true },
			(lock) => {
				grantedAfterStop = lock !== null;
			},
		);
		expect(grantedAfterStop).toBe(true);
	});

	it("keeps the local chunks and start marker when stopping the recording fails", async () => {
		const stopError = new Error("stop failed");
		const stopRecording = vi.fn().mockRejectedValue(stopError);
		const chunkStore = {
			appendChunk: vi.fn().mockResolvedValue(undefined),
			listChunks: vi.fn().mockResolvedValue([]),
			deleteRecording: vi.fn().mockResolvedValue(undefined),
		};
		stubCaptureDevices(mediaStream([]));
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				stopRecording,
				startRecording: vi
					.fn()
					.mockResolvedValue({ recordingId: "recording-1" }),
				chunkStore,
			}),
		);

		await act(async () => {
			await result.current.start();
		});
		const outcome = await act(async () =>
			result.current.stop().then(
				() => undefined,
				(error: unknown) => error,
			),
		);

		expect(chunkStore.deleteRecording).not.toHaveBeenCalledWith("recording-1");
		expect(outcome).toBe(stopError);
	});

	it("uploads the emitted chunk before marking the recording stopped", async () => {
		OneChunkMediaRecorder.instances = [];
		const events: string[] = [];
		const uploadSegment = vi.fn(
			async (
				_recordingId: string,
				segmentSequenceNumber: number,
				bytes: Uint8Array,
			) => {
				await Promise.resolve();
				events.push(`upload:${segmentSequenceNumber}:${[...bytes].join(",")}`);
			},
		);
		const stopRecording = vi.fn(async () => {
			events.push("stop");
		});
		const savedChunks: Array<{
			recordingId: string;
			sequence: number;
			bytes: number[];
		}> = [];
		const chunkStore = {
			save: (recordingId: string, sequence: number, bytes: Uint8Array) =>
				savedChunks.push({ recordingId, sequence, bytes: [...bytes] }),
		};
		const uploadSegmentAndSaveChunk = vi.fn(
			async (
				recordingId: string,
				segmentSequenceNumber: number,
				bytes: Uint8Array,
			) => {
				chunkStore.save(recordingId, segmentSequenceNumber, bytes);
				await uploadSegment(recordingId, segmentSequenceNumber, bytes);
			},
		);
		stubCaptureDevices(mediaStream([]));
		vi.stubGlobal("MediaRecorder", OneChunkMediaRecorder);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: uploadSegmentAndSaveChunk,
				stopRecording,
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await result.current.start();
		});
		const recorder = OneChunkMediaRecorder.instances.find(
			(candidate) => candidate.options?.mimeType !== "audio/webm",
		);
		if (recorder === undefined) throw new Error("expected a video recorder");
		await act(async () => {
			recorder.emit([7, 8]);
			await result.current.stop();
		});

		expect(uploadSegment).toHaveBeenCalledWith(
			"recording",
			1,
			new Uint8Array([7, 8]),
		);
		expect(savedChunks).toEqual([
			{ recordingId: "recording", sequence: 1, bytes: [7, 8] },
		]);
		expect(events.indexOf("upload:1:7,8")).toBeLessThan(events.indexOf("stop"));
	});

	it("uploads one grouped segment before server stop", async () => {
		FakeMediaRecorder.instances = [];
		const uploadSegment = vi.fn().mockResolvedValue(undefined);
		const stopRecording = vi.fn().mockResolvedValue(undefined);
		const displayStream = mediaStream([]);
		const microphoneStream = mediaStream([]);
		Object.defineProperty(globalThis.navigator, "mediaDevices", {
			configurable: true,
			value: {
				getDisplayMedia: vi.fn().mockResolvedValue(displayStream),
				getUserMedia: vi.fn().mockResolvedValue(microphoneStream),
			},
		});
		vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment,
				stopRecording,
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await result.current.start();
		});
		const recorder = FakeMediaRecorder.instances.find(
			(candidate) => candidate.options?.mimeType !== "audio/webm",
		);
		if (recorder === undefined) throw new Error("expected a video recorder");
		await act(async () => {
			recorder.emit([1]);
			recorder.emit([2]);
		});
		await act(async () => {
			await result.current.stop();
		});
		expect(recorder.start).toHaveBeenCalledWith(5000);
		expect(uploadSegment.mock.calls.map((call) => call[1])).toEqual([1]);
		const lastUploadOrder = uploadSegment.mock.invocationCallOrder.at(-1);
		expect(lastUploadOrder).not.toBeUndefined();
		if (lastUploadOrder === undefined)
			throw new Error("expected an upload invocation");
		expect(stopRecording.mock.invocationCallOrder[0]).toBeGreaterThan(
			lastUploadOrder,
		);
	});

	it("records the video and analysis audio at the pinned bitrates the upload limits are derived from", async () => {
		FakeMediaRecorder.instances = [];
		const displayStream = mediaStream([]);
		const microphoneStream = mediaStream([]);
		Object.defineProperty(globalThis.navigator, "mediaDevices", {
			configurable: true,
			value: {
				getDisplayMedia: vi.fn().mockResolvedValue(displayStream),
				getUserMedia: vi.fn().mockResolvedValue(microphoneStream),
			},
		});
		vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				stopRecording: vi.fn().mockResolvedValue(undefined),
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await result.current.start();
		});
		expect(
			FakeMediaRecorder.instances.map((candidate) => candidate.options),
		).toEqual([
			{ videoBitsPerSecond: 2_000_000, audioBitsPerSecond: 128_000 },
			{ mimeType: "audio/webm", audioBitsPerSecond: 24_000 },
		]);
	});

	it("reports unsupported when browser capture APIs are absent", () => {
		Object.defineProperty(globalThis.navigator, "mediaDevices", {
			configurable: true,
			value: {},
		});
		vi.stubGlobal("MediaRecorder", undefined);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: vi.fn(),
				stopRecording: vi.fn(),
				startRecording: vi.fn(),
			}),
		);
		expect(result.current.status).toBe("unsupported");
	});

	it("still calls the server stop after the user ends screen sharing and the recorder has stopped", async () => {
		const stopRecording = vi.fn().mockResolvedValue(undefined);
		const screenTrack = screenShareTrack();
		stubCaptureDevices(mediaStream([screenTrack]));
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				stopRecording,
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await result.current.start();
		});
		const recorder = latestVideoRecorder(
			BrowserStoppableMediaRecorder.instances,
		);
		if (recorder === undefined) throw new Error("expected a MediaRecorder");
		await act(async () => {
			screenTrack.end();
			recorder.stopByBrowser();
		});
		let outcome = "";
		await act(async () => {
			outcome = await settleWithin(result.current.stop(), 1000);
		});
		expect(outcome).toBe("resolved");
		expect(stopRecording).toHaveBeenCalledWith("recording", 1);
	});

	it("keeps microphone audio in both recorders when screen sharing has no audio", async () => {
		const displayVideoTrack = {
			kind: "video",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		const microphoneAudioTrack = {
			kind: "audio",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		const displayStream = mediaStream([displayVideoTrack]);
		const microphoneStream = mediaStream([microphoneAudioTrack]);
		stubCaptureDevices(displayStream);
		Object.defineProperty(globalThis.navigator.mediaDevices, "getUserMedia", {
			configurable: true,
			value: vi.fn().mockResolvedValue(microphoneStream),
		});
		vi.stubGlobal("MediaRecorder", AnalysisMediaRecorder);
		vi.stubGlobal("MediaStream", AnalysisMediaStream);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				stopRecording: vi.fn().mockResolvedValue(undefined),
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await result.current.start();
		});
		const videoRecorder = latestVideoRecorder(AnalysisMediaRecorder.instances);
		const audioRecorder = AnalysisMediaRecorder.instances.find(
			(recorder) => recorder.options?.mimeType === "audio/webm",
		);
		if (videoRecorder === undefined || audioRecorder === undefined)
			throw new Error("expected video and audio recorders");
		expect(videoRecorder.stream.getAudioTracks()).toEqual([
			microphoneAudioTrack,
		]);
		expect(audioRecorder.stream.getAudioTracks()).toEqual([
			microphoneAudioTrack,
		]);
		expect(audioRecorder.stream.getVideoTracks()).toEqual([]);
		AnalysisMediaRecorder.instances = [];
		AnalysisAudioContext.instances = [];
	});

	it("rejects stop with a frame capture error after uploads and server stop complete", async () => {
		const frameError = new Error("frame capture failed");
		const rejectedPlay = Promise.reject(frameError);
		void rejectedPlay.catch(() => undefined);
		const displayVideoTrack = {
			kind: "video",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		stubCaptureDevices(mediaStream([displayVideoTrack]));
		vi.stubGlobal("MediaRecorder", BrowserStoppableMediaRecorder);
		vi.stubGlobal("MediaStream", AnalysisMediaStream);
		const video = {
			muted: false,
			videoWidth: 1920,
			videoHeight: 1080,
			play: vi.fn().mockReturnValue(rejectedPlay),
			srcObject: null,
		};
		vi.spyOn(document, "createElement").mockImplementation(((
			tagName: string,
		) => {
			if (tagName === "video") return video as unknown as HTMLVideoElement;
			return document.createElementNS("http://www.w3.org/1999/xhtml", tagName);
		}) as typeof document.createElement);
		const uploadSegment = vi.fn().mockResolvedValue(undefined);
		const { result, recorder, stopRecording } = await startFakeRecording(
			uploadSegment,
			mediaStream([displayVideoTrack]),
		);
		await yieldToEventLoop();
		await act(async () => {
			recorder.emit([1]);
		});
		const outcome = await act(async () =>
			result.current.stop().then(
				() => undefined,
				(error: unknown) => error,
			),
		);
		expect(outcome).toBe(frameError);
		expect(uploadSegment).toHaveBeenCalled();
		expect(stopRecording).toHaveBeenCalledWith("recording", 1);
		expect(lastInvocationOrder(stopRecording)).toBeGreaterThan(
			lastInvocationOrder(uploadSegment),
		);
		vi.restoreAllMocks();
		AnalysisMediaRecorder.instances = [];
		AnalysisAudioContext.instances = [];
	});

	describe("segment upload retry", () => {
		beforeEach(() => {
			vi.useFakeTimers();
			vi.setSystemTime(new Date(0));
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		it("retries a failed grouped segment, then still calls the server stop", async () => {
			const uploads: Array<{ sequence: number; elapsedMilliseconds: number }> =
				[];
			let failuresLeft = 2;
			const uploadSegment = vi.fn(
				async (_recordingId: string, segmentSequenceNumber: number) => {
					uploads.push({
						sequence: segmentSequenceNumber,
						elapsedMilliseconds: Date.now(),
					});
					if (failuresLeft > 0) {
						failuresLeft -= 1;
						throw new Error("segment upload failed");
					}
				},
			);
			const { stopRecording, outcome } = await stopAfterSegments({
				uploadSegment,
				segmentBytes: [[1], [2]],
			});
			expect(uploads.map((upload) => upload.sequence)).toEqual([1, 1, 1]);
			expect(uploads.map((upload) => upload.elapsedMilliseconds)).toEqual([
				0, 1000, 3000,
			]);
			expect(stopRecording).toHaveBeenCalledWith("recording", 1);
			expect(outcome).toBe("resolved");
		});

		it("skips a rejected grouped upload and rejects stop after server stop", async () => {
			const response = { ok: false, status: 400 };
			vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
			const rejectedUpload = await recordingApiClient
				.uploadSegment("recording", 1, new Uint8Array([1]))
				.catch((error: unknown) => error);
			const uploads: number[] = [];
			const uploadSegment = vi.fn(
				async (_recordingId: string, segmentSequenceNumber: number) => {
					uploads.push(segmentSequenceNumber);
					if (uploads.length === 1) throw rejectedUpload;
				},
			);
			const { result, recorder, stopRecording } =
				await startFakeRecording(uploadSegment);
			await act(async () => {
				recorder.emit([1]);
				recorder.emit([2]);
			});
			let stopOutcome: unknown;
			await act(async () => {
				const stopping = result.current.stop().then(
					() => undefined,
					(error: unknown) => error,
				);
				await vi.advanceTimersByTimeAsync(60000);
				stopOutcome = await stopping;
			});
			expect(uploads).toEqual([1]);
			expect(stopRecording).toHaveBeenCalledWith("recording", 1);
			expect(stopOutcome).toBe(rejectedUpload);
		});

		it("retries a failing segment past three attempts without giving up and, at the 60 s flush deadline, leaves the server recording open and rejects as not completely saved", async () => {
			const attemptTimes: number[] = [];
			const uploadSegment = vi.fn(async () => {
				attemptTimes.push(Date.now());
				throw new Error("segment upload failed");
			});
			const { result, recorder, stopRecording } =
				await startFakeRecording(uploadSegment);
			await act(async () => {
				recorder.emit([1]);
			});
			let stopSettled = false;
			let stopOutcome: Promise<unknown> = Promise.resolve("resolved");
			await act(async () => {
				stopOutcome = result.current.stop().then(
					() => "resolved",
					(error: unknown) => error,
				);
				void stopOutcome.then(() => {
					stopSettled = true;
				});
				await vi.advanceTimersByTimeAsync(59000);
			});
			expect(stopSettled).toBe(false);
			await act(async () => {
				await vi.advanceTimersByTimeAsync(1000);
			});
			const outcome = await stopOutcome;
			expect(attemptTimes).toEqual([0, 1000, 3000, 7000, 15000, 31000]);
			expect(stopRecording).not.toHaveBeenCalled();
			expectNotCompletelySaved(outcome);
		});

		it("keeps retrying a grouped segment until the flush deadline and rejects as not completely saved", async () => {
			const uploads: number[] = [];
			const uploadSegment = vi.fn(
				async (_recordingId: string, segmentSequenceNumber: number) => {
					uploads.push(segmentSequenceNumber);
					if (segmentSequenceNumber === 1)
						throw new Error("segment upload failed");
				},
			);
			const { result, recorder, stopRecording } =
				await startFakeRecording(uploadSegment);
			await act(async () => {
				recorder.emit([1]);
				recorder.emit([2]);
				recorder.emit([3]);
			});
			let stopOutcome: Promise<unknown> = Promise.resolve("resolved");
			await act(async () => {
				stopOutcome = result.current.stop().then(
					() => "resolved",
					(error: unknown) => error,
				);
				await vi.advanceTimersByTimeAsync(60000);
			});
			const outcome = await stopOutcome;
			expect(uploads).toEqual([1, 1, 1, 1, 1, 1]);
			expect(stopRecording).not.toHaveBeenCalled();
			expectNotCompletelySaved(outcome);
		});

		it("retries the grouped segment with the same sequence number without a limit and calls the server stop after it uploads", async () => {
			const uploads: number[] = [];
			const uploaded: number[] = [];
			let failuresLeft = 5;
			const uploadSegment = vi.fn(
				async (_recordingId: string, segmentSequenceNumber: number) => {
					uploads.push(segmentSequenceNumber);
					if (segmentSequenceNumber === 1 && failuresLeft > 0) {
						failuresLeft -= 1;
						throw new Error("segment upload failed");
					}
					uploaded.push(segmentSequenceNumber);
				},
			);
			const { result, recorder, stopRecording } =
				await startFakeRecording(uploadSegment);
			await act(async () => {
				recorder.emit([1]);
				recorder.emit([2]);
				recorder.emit([3]);
			});
			await act(async () => {
				await vi.advanceTimersByTimeAsync(31000);
			});
			expect(uploads).toEqual([]);
			let stopOutcome: Promise<unknown> = Promise.resolve("resolved");
			await act(async () => {
				stopOutcome = result.current.stop().then(
					() => "resolved",
					(error: unknown) => error,
				);
				await vi.advanceTimersByTimeAsync(31000);
			});
			expect(await stopOutcome).toBe("resolved");
			expect(uploads).toEqual([1, 1, 1, 1, 1, 1]);
			expect(uploaded).toEqual([1]);
			expect(stopRecording).toHaveBeenCalledWith("recording", 1);
			expect(lastInvocationOrder(stopRecording)).toBeGreaterThan(
				lastInvocationOrder(uploadSegment),
			);
		});

		it("waits 1 s, 2 s, 4 s and so on between retries of a failing segment, capped at 30 s, with no limit on attempts", async () => {
			const attemptTimes: number[] = [];
			let failuresLeft = 7;
			const uploadSegment = vi.fn(async () => {
				attemptTimes.push(Date.now());
				if (failuresLeft > 0) {
					failuresLeft -= 1;
					throw new Error("segment upload failed");
				}
			});
			const { result, recorder, stopRecording } =
				await startFakeRecording(uploadSegment);
			await act(async () => {
				recorder.emit([1]);
			});
			let stopOutcome: Promise<unknown> = Promise.resolve("resolved");
			await act(async () => {
				stopOutcome = result.current.stop().then(
					() => "resolved",
					(error: unknown) => error,
				);
				await vi.advanceTimersByTimeAsync(91000);
			});
			const waits = attemptTimes
				.slice(1)
				.map((time, index) => time - (attemptTimes[index] ?? time));
			expect(attemptTimes).toHaveLength(6);
			expect(waits).toEqual([1000, 2000, 4000, 8000, 16000]);
			await stopOutcome;
			expect(stopRecording).not.toHaveBeenCalled();
		});

		it("resolves stop and calls the server stop when the queued segments upload before the 60 s flush deadline", async () => {
			let failuresLeft = 5;
			const uploadSegment = vi.fn(async () => {
				if (failuresLeft > 0) {
					failuresLeft -= 1;
					throw new Error("segment upload failed");
				}
			});
			const { result, recorder, stopRecording } =
				await startFakeRecording(uploadSegment);
			await act(async () => {
				recorder.emit([1]);
			});
			let stoppedAt = Number.POSITIVE_INFINITY;
			let stopOutcome: Promise<unknown> = Promise.resolve("resolved");
			await act(async () => {
				stopOutcome = result.current.stop().then(
					() => {
						stoppedAt = Date.now();
						return "resolved";
					},
					(error: unknown) => error,
				);
				await vi.runAllTimersAsync();
			});
			expect(await stopOutcome).toBe("resolved");
			expect(stoppedAt).toBeLessThanOrEqual(60000);
			expect(stopRecording).toHaveBeenCalledWith("recording", 1);
		});

		it("never leaves a segment upload error unhandled, while recording and at the flush deadline", async () => {
			const unhandled: unknown[] = [];
			const onUnhandled = (reason: unknown) => {
				unhandled.push(reason);
			};
			process.on("unhandledRejection", onUnhandled);
			try {
				const attempts: number[] = [];
				const uploadSegment = vi.fn(
					async (_recordingId: string, segmentSequenceNumber: number) => {
						attempts.push(segmentSequenceNumber);
						throw new Error("segment upload failed");
					},
				);
				const { result, recorder } = await startFakeRecording(uploadSegment);
				await act(async () => {
					recorder.emit([1]);
				});
				let stopOutcome: Promise<unknown> = Promise.resolve("resolved");
				await act(async () => {
					stopOutcome = result.current.stop().then(
						() => "resolved",
						(error: unknown) => error,
					);
					await vi.advanceTimersByTimeAsync(91000);
				});
				await yieldToEventLoop();
				expect(attempts.length).toBeGreaterThan(3);
				expect(unhandled).toEqual([]);
				expectNotCompletelySaved(await stopOutcome);
				await yieldToEventLoop();
				expect(unhandled).toEqual([]);
			} finally {
				process.off("unhandledRejection", onUnhandled);
			}
		});

		it("keeps local data and leaves the server recording open when the flush deadline expires", async () => {
			const locks = installLocks();
			const chunkStore = {
				appendChunk: vi.fn().mockResolvedValue(undefined),
				listChunks: vi.fn().mockResolvedValue([]),
				deleteRecording: vi.fn().mockResolvedValue(undefined),
			};
			const uploadSegment = vi.fn(() => new Promise<void>(() => {}));
			const stopRecording = vi.fn().mockResolvedValue(undefined);
			stubCaptureDevices(mediaStream([]));
			const { result } = renderHook(() =>
				useRecordingSessionWithAnalysis({
					frameIntervalMilliseconds: 60_000,
					uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
					uploadFrame: vi.fn().mockResolvedValue(undefined),
					uploadSegment,
					stopRecording,
					chunkStore,
					startRecording: vi
						.fn()
						.mockResolvedValue({ recordingId: "recording" }),
				}),
			);
			await act(async () => {
				await result.current.start();
			});
			const recorder = latestVideoRecorder(
				BrowserStoppableMediaRecorder.instances,
			);
			if (recorder === undefined) throw new Error("expected a MediaRecorder");
			await act(async () => {
				recorder.emit([1]);
			});
			let outcome: unknown;
			await act(async () => {
				const stopping = result.current.stop().catch((error: unknown) => error);
				await vi.advanceTimersByTimeAsync(60000);
				outcome = await stopping;
			});
			expect(outcome).toBeInstanceOf(Error);
			expect(stopRecording).not.toHaveBeenCalled();
			expect(chunkStore.deleteRecording).not.toHaveBeenCalled();
			let lockAvailable = false;
			await locks.request(
				"recording-recording",
				{ ifAvailable: true },
				(lock) => {
					lockAvailable = lock !== null;
				},
			);
			expect(lockAvailable).toBe(true);
		});
	});
	describe("five-minute segment rotation", () => {
		beforeEach(() => {
			vi.useFakeTimers();
			SegmentRecorder.instances = [];
			SegmentRecorder.pendingStops = [];
			stubCaptureDevices(mediaStream([]));
			vi.stubGlobal("MediaRecorder", SegmentRecorder);
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		it("starts one recorder per five-minute segment and uploads each recorder in order", async () => {
			const microphoneAudioTrack = {
				kind: "audio",
				stop: vi.fn(),
			} as unknown as MediaStreamTrack;
			Object.defineProperty(globalThis.navigator.mediaDevices, "getUserMedia", {
				configurable: true,
				value: vi.fn().mockResolvedValue(mediaStream([microphoneAudioTrack])),
			});
			const uploadSegment = vi.fn().mockResolvedValue(undefined);
			const { result } = renderHook(() =>
				useRecordingSessionWithAnalysis({
					frameIntervalMilliseconds: 60_000,
					uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
					uploadFrame: vi.fn().mockResolvedValue(undefined),
					uploadSegment,
					stopRecording: vi.fn().mockResolvedValue(undefined),
					startRecording: vi
						.fn()
						.mockResolvedValue({ recordingId: "recording" }),
				}),
			);
			await act(async () => {
				await result.current.start();
			});
			await act(async () => {
				await vi.advanceTimersByTimeAsync(300000);
			});
			const firstVideoRecorder = SegmentRecorder.instances.find(
				(recorder) => recorder.options?.mimeType !== "audio/webm",
			);
			if (firstVideoRecorder === undefined)
				throw new Error("expected a video recorder");
			firstVideoRecorder.dataBytes = [];
			await act(async () => {
				SegmentRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
			});
			await act(async () => {
				await vi.advanceTimersByTimeAsync(300000);
			});
			await act(async () => {
				SegmentRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
			});
			await act(async () => {
				const stopping = result.current.stop();
				SegmentRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
				await stopping;
			});
			expect(SegmentRecorder.instances).toHaveLength(6);
			const videoRecorders = SegmentRecorder.instances.filter(
				(recorder) => recorder.options?.mimeType !== "audio/webm",
			);
			expect(videoRecorders.map((recorder) => recorder.start)).toEqual([
				expect.any(Function),
				expect.any(Function),
				expect.any(Function),
			]);
			for (const recorder of videoRecorders)
				expect(recorder.start).toHaveBeenCalledWith(5000);
			expect(
				SegmentRecorder.instances.filter(
					(recorder) => recorder.options?.mimeType === "audio/webm",
				),
			).toHaveLength(3);
			const audioRecorders = SegmentRecorder.instances.filter(
				(recorder) => recorder.options?.mimeType === "audio/webm",
			);
			for (const recorder of audioRecorders) {
				expect(recorder.stream.getAudioTracks()).toEqual([
					microphoneAudioTrack,
				]);
				expect(recorder.stream.getVideoTracks()).toEqual([]);
				expect(recorder.stream).not.toBe(videoRecorders[0]?.stream);
			}
			expect(
				uploadSegment.mock.calls.map((call) => [call[1], call[2][0]]),
			).toEqual([
				[1, 91],
				[2, 91],
			]);
		});

		it("numbers audio by its five-minute period when audio stops before video", async () => {
			const uploadAudioSegment = vi.fn().mockResolvedValue(undefined);
			const { result } = renderHook(() =>
				useRecordingSessionWithAnalysis({
					frameIntervalMilliseconds: 60_000,
					uploadAudioSegment,
					uploadFrame: vi.fn().mockResolvedValue(undefined),
					uploadSegment: vi.fn().mockResolvedValue(undefined),
					stopRecording: vi.fn().mockResolvedValue(undefined),
					startRecording: vi
						.fn()
						.mockResolvedValue({ recordingId: "recording" }),
				}),
			);
			await act(async () => {
				await result.current.start();
				await vi.advanceTimersByTimeAsync(300000);
			});
			const firstAudioRecorder = SegmentRecorder.instances.find(
				(recorder) => recorder.options?.mimeType === "audio/webm",
			);
			const firstVideoRecorder = SegmentRecorder.instances.find(
				(recorder) => recorder.options?.mimeType !== "audio/webm",
			);
			if (firstAudioRecorder === undefined || firstVideoRecorder === undefined)
				throw new Error("expected first-period recorders");
			SegmentRecorder.flushStop(firstAudioRecorder);
			await act(async () => {
				await vi.advanceTimersByTimeAsync(0);
			});
			expect(uploadAudioSegment.mock.calls.map((call) => call[1])).toEqual([1]);
			SegmentRecorder.flushStop(firstVideoRecorder);
			await act(async () => {
				const stopping = result.current.stop();
				SegmentRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
				await stopping;
			});
		});

		it("waits for rotated recorder data before uploading and stopping the recording", async () => {
			const uploadSegment = vi.fn().mockResolvedValue(undefined);
			const stopRecording = vi.fn().mockResolvedValue(undefined);
			const { result } = renderHook(() =>
				useRecordingSessionWithAnalysis({
					frameIntervalMilliseconds: 60_000,
					uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
					uploadFrame: vi.fn().mockResolvedValue(undefined),
					uploadSegment,
					stopRecording,
					startRecording: vi
						.fn()
						.mockResolvedValue({ recordingId: "recording" }),
				}),
			);
			await act(async () => {
				await result.current.start();
				await vi.advanceTimersByTimeAsync(300000);
			});
			const stopping = result.current.stop();
			await act(async () => {
				await Promise.resolve();
			});
			expect(uploadSegment).not.toHaveBeenCalled();
			expect(stopRecording).not.toHaveBeenCalled();
			await act(async () => {
				SegmentRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
				await stopping;
			});
			expect(uploadSegment.mock.calls.map((call) => call[1])).toEqual([1, 2]);
			expect(stopRecording).toHaveBeenCalledWith("recording", 2);
		});

		it("does not rotate after stopping", async () => {
			const { result } = renderHook(() =>
				useRecordingSessionWithAnalysis({
					frameIntervalMilliseconds: 60_000,
					uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
					uploadFrame: vi.fn().mockResolvedValue(undefined),
					uploadSegment: vi.fn().mockResolvedValue(undefined),
					stopRecording: vi.fn().mockResolvedValue(undefined),
					startRecording: vi
						.fn()
						.mockResolvedValue({ recordingId: "recording" }),
				}),
			);
			await act(async () => {
				await result.current.start();
				await vi.advanceTimersByTimeAsync(300000);
				SegmentRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
			});
			const stopping = result.current.stop();
			await act(async () => {
				SegmentRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
				await stopping;
				await vi.advanceTimersByTimeAsync(900000);
			});
			expect(SegmentRecorder.instances).toHaveLength(4);
			expect(
				SegmentRecorder.instances.filter(
					(recorder) => recorder.options?.mimeType !== "audio/webm",
				),
			).toHaveLength(2);
		});

		it("stops and saves all segments when screen sharing ends after rotation", async () => {
			const stopRecording = vi.fn().mockResolvedValue(undefined);
			const screenTrack = screenShareTrack();
			stubCaptureDevices(mediaStream([screenTrack]));
			const { result } = renderHook(() =>
				useRecordingSessionWithAnalysis({
					frameIntervalMilliseconds: 60_000,
					uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
					uploadFrame: vi.fn().mockResolvedValue(undefined),
					uploadSegment: vi.fn().mockResolvedValue(undefined),
					stopRecording,
					startRecording: vi
						.fn()
						.mockResolvedValue({ recordingId: "recording" }),
				}),
			);
			await act(async () => {
				await result.current.start();
				await vi.advanceTimersByTimeAsync(300000);
				SegmentRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
			});
			await act(async () => {
				screenTrack.end();
				await Promise.resolve();
				SegmentRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
			});
			expect(stopRecording).toHaveBeenCalledWith("recording", 2);
			expect(screenTrack.stop).toHaveBeenCalledOnce();
		});
	});

	it("starts video capture with a timeslice no longer than five seconds", async () => {
		const uploadSegment = vi.fn().mockResolvedValue(undefined);
		const { recorder } = await startFakeRecording(uploadSegment);
		const timeslice = recorder.start.mock.calls[0]?.[0];
		expect(timeslice).toEqual(expect.any(Number));
		expect(timeslice).toBeLessThanOrEqual(5000);
	});

	it("combines all timeslice chunks in one rotation segment upload", async () => {
		const uploadSegment = vi.fn().mockResolvedValue(undefined);
		const { result, recorder } = await startFakeRecording(uploadSegment);
		await act(async () => {
			recorder.emit([1, 2]);
			recorder.emit([3, 4]);
			await Promise.resolve();
		});
		await act(async () => {
			await result.current.stop();
		});
		const uploadedBytes = uploadSegment.mock.calls.map((call) => call[2]);
		expect(uploadedBytes).toHaveLength(1);
		expect([...uploadedBytes[0]]).toEqual([1, 2, 3, 4, 3]);
	});
});

class SegmentRecorder {
	static instances: SegmentRecorder[] = [];
	static pendingStops: SegmentRecorder[] = [];
	ondataavailable: ((event: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	state: "inactive" | "recording" = "inactive";
	dataBytes: number[] | null = null;
	readonly periodNumber: number;
	constructor(
		public stream: MediaStream,
		public options?: MediaRecorderOptions,
	) {
		SegmentRecorder.instances.push(this);
		this.periodNumber = SegmentRecorder.instances.filter(
			(recorder) =>
				(recorder.options?.mimeType === "audio/webm") ===
				(this.options?.mimeType === "audio/webm"),
		).length;
	}
	start = vi.fn(() => {
		this.state = "recording";
	});
	stop = vi.fn(() => {
		if (this.state === "inactive") return;
		this.state = "inactive";
		SegmentRecorder.pendingStops.push(this);
	});
	static flushStops() {
		const pendingStops = [...SegmentRecorder.pendingStops];
		SegmentRecorder.pendingStops = [];
		for (const recorder of pendingStops) SegmentRecorder.flushStop(recorder);
	}
	static flushStop(recorder: SegmentRecorder) {
		SegmentRecorder.pendingStops = SegmentRecorder.pendingStops.filter(
			(pendingRecorder) => pendingRecorder !== recorder,
		);
		const dataBytes = recorder.dataBytes ?? [91];
		recorder.ondataavailable?.({
			data: new NodeBlob([new Uint8Array(dataBytes)]) as unknown as Blob,
		});
		recorder.onstop?.();
	}
}

class PeriodWebmRecorder {
	static instances: PeriodWebmRecorder[] = [];
	static pendingStops: PeriodWebmRecorder[] = [];
	ondataavailable: ((event: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	state: "inactive" | "recording" = "inactive";
	private readonly completeAudioBytes: number[];
	private readonly firstTimesliceFragment: number[];
	private readonly lastTimesliceFragment: number[];
	private timeslice: number | undefined;
	readonly periodNumber: number;
	constructor(
		public stream: MediaStream,
		public options?: MediaRecorderOptions,
	) {
		PeriodWebmRecorder.instances.push(this);
		this.periodNumber = PeriodWebmRecorder.instances.filter(
			(recorder) =>
				(recorder.options?.mimeType === "audio/webm") ===
				(this.options?.mimeType === "audio/webm"),
		).length;
		const marker = this.periodNumber * 16;
		this.completeAudioBytes = [0x1a, 0x45, 0xdf, 0xa3, marker, marker + 1];
		this.firstTimesliceFragment = [0x1a, 0x45, 0xdf, 0xa3, marker];
		this.lastTimesliceFragment = [marker + 1];
	}
	start = vi.fn((timeslice?: number) => {
		this.state = "recording";
		this.timeslice = timeslice;
		if (timeslice !== undefined)
			this.ondataavailable?.({
				data: new NodeBlob([
					new Uint8Array(this.firstTimesliceFragment),
				]) as unknown as Blob,
			});
	});
	stop = vi.fn(() => {
		if (this.state === "inactive") return;
		this.state = "inactive";
		PeriodWebmRecorder.pendingStops.push(this);
	});
	static flushStops() {
		const pendingStops = [...PeriodWebmRecorder.pendingStops];
		PeriodWebmRecorder.pendingStops = [];
		for (const recorder of pendingStops) PeriodWebmRecorder.flushStop(recorder);
	}
	static flushStop(recorder: PeriodWebmRecorder) {
		PeriodWebmRecorder.pendingStops = PeriodWebmRecorder.pendingStops.filter(
			(pendingRecorder) => pendingRecorder !== recorder,
		);
		const bytes =
			recorder.timeslice === undefined
				? recorder.completeAudioBytes
				: recorder.lastTimesliceFragment;
		recorder.ondataavailable?.({
			data: new NodeBlob([new Uint8Array(bytes)]) as unknown as Blob,
		});
		recorder.onstop?.();
	}
}

describe("complete WebM audio period uploads", () => {
	const webmHeader = [0x1a, 0x45, 0xdf, 0xa3];
	afterEach(() => {
		vi.useRealTimers();
	});

	it.each([
		{
			scenario: "a full period and a partial next period",
			recordingMilliseconds: 300000,
			expectedAudioBytes: [
				[...webmHeader, 16, 17],
				[...webmHeader, 32, 33],
			],
		},
		{
			scenario: "stopping during the first period",
			recordingMilliseconds: 125000,
			expectedAudioBytes: [[...webmHeader, 16, 17]],
		},
	])(
		"uploads $scenario as complete WebM objects",
		async ({ recordingMilliseconds, expectedAudioBytes }) => {
			vi.useFakeTimers();
			PeriodWebmRecorder.instances = [];
			PeriodWebmRecorder.pendingStops = [];
			stubCaptureDevices(mediaStream([]));
			vi.stubGlobal("MediaRecorder", PeriodWebmRecorder);
			const uploadAudioSegment = vi.fn().mockResolvedValue(undefined);
			const { result } = renderHook(() =>
				useRecordingSessionWithAnalysis({
					frameIntervalMilliseconds: 60_000,
					uploadAudioSegment,
					uploadFrame: vi.fn().mockResolvedValue(undefined),
					uploadSegment: vi.fn().mockResolvedValue(undefined),
					stopRecording: vi.fn().mockResolvedValue(undefined),
					startRecording: vi
						.fn()
						.mockResolvedValue({ recordingId: "recording" }),
				}),
			);

			await act(async () => {
				await result.current.start();
				await vi.advanceTimersByTimeAsync(recordingMilliseconds);
			});
			if (recordingMilliseconds >= 300000) {
				PeriodWebmRecorder.flushStops();
				await act(async () => {
					await vi.advanceTimersByTimeAsync(0);
				});
			}
			await act(async () => {
				const stopping = result.current.stop();
				PeriodWebmRecorder.flushStops();
				await vi.advanceTimersByTimeAsync(0);
				await stopping;
			});

			expect(
				uploadAudioSegment.mock.calls.map(([, period, bytes]) => [
					period,
					[...bytes],
				]),
			).toEqual(expectedAudioBytes.map((bytes, index) => [index + 1, bytes]));
			for (const [, , bytes] of uploadAudioSegment.mock.calls)
				expect([...bytes].slice(0, 4)).toEqual(webmHeader);
		},
	);
});

const stopAfterSegments = async ({
	uploadSegment,
	segmentBytes,
}: {
	uploadSegment: (
		recordingId: string,
		segmentSequenceNumber: number,
		bytes: Uint8Array,
	) => Promise<void>;
	segmentBytes: number[][];
}) => {
	const stopRecording = vi.fn().mockResolvedValue(undefined);
	stubCaptureDevices(mediaStream([]));
	const { result } = renderHook(() =>
		useRecordingSessionWithAnalysis({
			frameIntervalMilliseconds: 60_000,
			uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
			uploadFrame: vi.fn().mockResolvedValue(undefined),
			uploadSegment,
			stopRecording,
			startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
		}),
	);
	await act(async () => {
		await result.current.start();
	});
	const recorder = latestVideoRecorder(BrowserStoppableMediaRecorder.instances);
	if (recorder === undefined) throw new Error("expected a MediaRecorder");
	await act(async () => {
		for (const bytes of segmentBytes) recorder.emit(bytes);
	});
	let outcome: unknown = "resolved";
	await act(async () => {
		const settled = result.current.stop().then(
			() => "resolved",
			(error: unknown) => error,
		);
		await vi.runAllTimersAsync();
		outcome = await settled;
	});
	return { stopRecording, outcome };
};

class BrowserStoppableMediaRecorder {
	static instances: BrowserStoppableMediaRecorder[] = [];
	ondataavailable: ((event: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	state: "inactive" | "recording" = "inactive";
	constructor(
		public stream: MediaStream,
		public options?: MediaRecorderOptions,
	) {
		BrowserStoppableMediaRecorder.instances.push(this);
	}
	start = vi.fn((_timeslice: number) => {
		this.state = "recording";
	});
	stop = vi.fn(() => {
		if (this.state === "inactive") return;
		this.stopAndFlush();
	});
	stopByBrowser = () => {
		if (this.state === "inactive") return;
		this.stopAndFlush();
	};
	emit = (bytes: number[]) =>
		this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) });
	private stopAndFlush() {
		this.state = "inactive";
		this.ondataavailable?.({ data: new Blob([new Uint8Array([3])]) });
		this.onstop?.();
	}
}

const screenShareTrack = () => {
	const listeners: Array<() => void> = [];
	return {
		kind: "video",
		addEventListener: (_type: string, listener: () => void) => {
			listeners.push(listener);
		},
		removeEventListener: vi.fn(),
		stop: vi.fn(),
		end: () => {
			for (const listener of listeners) listener();
		},
	} as unknown as MediaStreamTrack & { end: () => void };
};

const stubCaptureDevices = (displayStream: MediaStream) => {
	Object.defineProperty(globalThis.navigator, "mediaDevices", {
		configurable: true,
		value: {
			getDisplayMedia: vi.fn().mockResolvedValue(displayStream),
			getUserMedia: vi.fn().mockResolvedValue(mediaStream([])),
		},
	});
	vi.stubGlobal("MediaRecorder", BrowserStoppableMediaRecorder);
};

const settleWithin = async (
	promise: Promise<void>,
	milliseconds: number,
): Promise<string> => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<string>((resolve) => {
		timer = setTimeout(() => resolve("timed out"), milliseconds);
	});
	try {
		return await Promise.race([promise.then(() => "resolved"), timeout]);
	} finally {
		clearTimeout(timer);
	}
};

type UploadSegment = (
	recordingId: string,
	segmentSequenceNumber: number,
	bytes: Uint8Array,
) => Promise<void>;

const startFakeRecording = async (
	uploadSegment: UploadSegment,
	displayStream: MediaStream = mediaStream([]),
) => {
	const stopRecording = vi.fn().mockResolvedValue(undefined);
	stubCaptureDevices(displayStream);
	const { result } = renderHook(() =>
		useRecordingSessionWithAnalysis({
			frameIntervalMilliseconds: 60_000,
			uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
			uploadFrame: vi.fn().mockResolvedValue(undefined),
			uploadSegment,
			stopRecording,
			startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
		}),
	);
	await act(async () => {
		await result.current.start();
	});
	const recorder = latestVideoRecorder(BrowserStoppableMediaRecorder.instances);
	if (recorder === undefined) throw new Error("expected a MediaRecorder");
	return { result, recorder, stopRecording };
};

const lastInvocationOrder = (mock: {
	mock: { invocationCallOrder: number[] };
}): number => {
	const order = mock.mock.invocationCallOrder.at(-1);
	if (order === undefined) throw new Error("expected an invocation");
	return order;
};

const yieldToEventLoop = () =>
	new Promise<void>((resolve) => realSetImmediate(() => resolve()));

const expectNotCompletelySaved = (outcome: unknown) => {
	expect(outcome).toBeInstanceOf(Error);
	expect(String(outcome)).toMatch(/could not be saved completely/);
};

describe("useRecordingSession capture lifecycle", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("ends the recording when a shared screen track ends, without a second user action", async () => {
		const stopRecording = vi.fn().mockResolvedValue(undefined);
		const screenTrack = screenShareTrack();
		stubCaptureDevices(mediaStream([screenTrack]));
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				stopRecording,
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await result.current.start();
		});
		const recorder = latestVideoRecorder(
			BrowserStoppableMediaRecorder.instances,
		);
		if (recorder === undefined) throw new Error("expected a MediaRecorder");
		await act(async () => {
			screenTrack.end();
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
		expect(recorder.state).toBe("inactive");
		expect(stopRecording).toHaveBeenCalledWith("recording", 1);
	});

	it("releases the screen and microphone captures when the start request is refused", async () => {
		const screenTrack = {
			kind: "video",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		const microphoneTrack = {
			kind: "audio",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		Object.defineProperty(globalThis.navigator, "mediaDevices", {
			configurable: true,
			value: {
				getDisplayMedia: vi.fn().mockResolvedValue(mediaStream([screenTrack])),
				getUserMedia: vi.fn().mockResolvedValue(mediaStream([microphoneTrack])),
			},
		});
		vi.stubGlobal("MediaRecorder", BrowserStoppableMediaRecorder);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				stopRecording: vi.fn().mockResolvedValue(undefined),
				startRecording: vi
					.fn()
					.mockRejectedValue(new Error("recording already active")),
			}),
		);
		await act(async () => {
			await expect(result.current.start()).rejects.toThrow(
				"recording already active",
			);
		});
		expect(screenTrack.stop).toHaveBeenCalledOnce();
		expect(microphoneTrack.stop).toHaveBeenCalledOnce();
	});

	it("releases the screen and microphone captures once the recording is saved", async () => {
		const screenTrack = screenShareTrack();
		const microphoneTrack = {
			kind: "audio",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		Object.defineProperty(globalThis.navigator, "mediaDevices", {
			configurable: true,
			value: {
				getDisplayMedia: vi.fn().mockResolvedValue(mediaStream([screenTrack])),
				getUserMedia: vi.fn().mockResolvedValue(mediaStream([microphoneTrack])),
			},
		});
		vi.stubGlobal("MediaRecorder", BrowserStoppableMediaRecorder);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				stopRecording: vi.fn().mockResolvedValue(undefined),
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await result.current.start();
		});
		await act(async () => {
			await result.current.stop();
		});
		expect(screenTrack.stop).toHaveBeenCalledOnce();
		expect(microphoneTrack.stop).toHaveBeenCalledOnce();
	});

	it("stops the server recording and releases resources when recorder creation fails", async () => {
		AnalysisMediaRecorder.instances = [];
		AnalysisAudioContext.instances = [];
		const startError = new Error("recorder creation failed");
		const screenVideoTrack = screenShareTrack();
		const screenAudioTrack = {
			kind: "audio",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		const microphoneTrack = {
			kind: "audio",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		stubCaptureDevices(mediaStream([screenVideoTrack, screenAudioTrack]));
		Object.defineProperty(globalThis.navigator.mediaDevices, "getUserMedia", {
			configurable: true,
			value: vi.fn().mockResolvedValue(mediaStream([microphoneTrack])),
		});
		vi.stubGlobal("AudioContext", AnalysisAudioContext);
		vi.stubGlobal("MediaStream", AnalysisMediaStream);
		vi.stubGlobal(
			"MediaRecorder",
			class {
				constructor() {
					throw startError;
				}
			},
		);
		const stopRecording = vi.fn().mockResolvedValue(undefined);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				stopRecording,
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await expect(result.current.start()).rejects.toBe(startError);
		});
		expect(stopRecording).toHaveBeenCalledWith("recording", 0);
		expect(screenVideoTrack.stop).toHaveBeenCalledOnce();
		expect(screenAudioTrack.stop).toHaveBeenCalledOnce();
		expect(microphoneTrack.stop).toHaveBeenCalledOnce();
		expect(AnalysisAudioContext.instances[0]?.close).toHaveBeenCalledOnce();
	});
});

class AnalysisMediaRecorder {
	static instances: AnalysisMediaRecorder[] = [];
	static emitOnStop = true;
	ondataavailable: ((event: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	state: "inactive" | "recording" = "inactive";
	constructor(
		public stream: MediaStream,
		public options?: { mimeType?: string; audioBitsPerSecond?: number },
	) {
		AnalysisMediaRecorder.instances.push(this);
	}
	start = vi.fn(() => {
		this.state = "recording";
	});
	stop = vi.fn(() => {
		if (this.state === "inactive") return;
		this.state = "inactive";
		const sequence = AnalysisMediaRecorder.instances.indexOf(this) + 1;
		if (AnalysisMediaRecorder.emitOnStop)
			this.ondataavailable?.({
				data: new NodeBlob([new Uint8Array([sequence])]) as unknown as Blob,
			});
		this.onstop?.();
	});
	emit = (bytes: number[]) =>
		this.ondataavailable?.({
			data: new NodeBlob([new Uint8Array(bytes)]) as unknown as Blob,
		});
}

class BlobReadPathMediaRecorder {
	static audioBlob: Blob;
	ondataavailable: ((event: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	state: "inactive" | "recording" = "inactive";
	constructor(
		public stream: MediaStream,
		public options?: { mimeType?: string; audioBitsPerSecond?: number },
	) {}
	start = vi.fn(() => {
		this.state = "recording";
	});
	stop = vi.fn(() => {
		if (this.state === "inactive") return;
		this.state = "inactive";
		const data =
			this.options?.mimeType === "audio/webm"
				? BlobReadPathMediaRecorder.audioBlob
				: new NodeBlob([]);
		this.ondataavailable?.({ data: data as unknown as Blob });
		this.onstop?.();
	});
}

class AnalysisMediaStream {
	constructor(private readonly tracks: MediaStreamTrack[]) {}
	getTracks = () => this.tracks;
	getAudioTracks = () => this.tracks.filter((track) => track.kind === "audio");
	getVideoTracks = () => this.tracks.filter((track) => track.kind === "video");
}

class AnalysisAudioContext {
	static instances: AnalysisAudioContext[] = [];
	createMediaStreamSource = vi.fn((stream: MediaStream) => ({
		stream,
		connect: vi.fn(),
	}));
	createMediaStreamDestination = vi.fn(() => ({
		stream: new AnalysisMediaStream([
			analysisMixedAudioTrack,
		]) as unknown as MediaStream,
	}));
	close = vi.fn().mockResolvedValue(undefined);
	constructor() {
		AnalysisAudioContext.instances.push(this);
	}
}

const analysisMixedAudioTrack = {
	kind: "audio",
	stop: vi.fn(),
} as unknown as MediaStreamTrack;

describe("useRecordingSession analysis capture", () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		AnalysisMediaRecorder.instances = [];
		AnalysisMediaRecorder.emitOnStop = true;
		AnalysisAudioContext.instances = [];
	});

	it("persists each non-empty analysis audio chunk for its period", async () => {
		const chunkStore = {
			appendChunk: vi.fn().mockResolvedValue(undefined),
			listChunks: vi.fn().mockResolvedValue([]),
			deleteRecording: vi.fn().mockResolvedValue(undefined),
		};
		stubCaptureDevices(mediaStream([]));
		vi.stubGlobal("MediaStream", AnalysisMediaStream);
		vi.stubGlobal("AudioContext", AnalysisAudioContext);
		vi.stubGlobal("MediaRecorder", AnalysisMediaRecorder);
		AnalysisMediaRecorder.emitOnStop = false;
		const uploadAudioSegment = vi.fn().mockResolvedValue(undefined);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				chunkStore,
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				uploadAudioSegment,
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				stopRecording: vi.fn().mockResolvedValue(undefined),
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);

		await act(async () => {
			await result.current.start();
		});
		const audioRecorder = AnalysisMediaRecorder.instances.find(
			(recorder) => recorder.options?.mimeType === "audio/webm",
		);
		if (audioRecorder === undefined) throw new Error("expected audio recorder");
		audioRecorder.emit([1, 2]);
		audioRecorder.emit([3, 4]);
		await act(async () => {
			await result.current.stop();
		});

		const audioChunkCalls = chunkStore.appendChunk.mock.calls.filter(
			(call) => call[5] === "audio",
		);
		expect(audioChunkCalls).toHaveLength(2);
		expect(audioChunkCalls.map((call) => call.slice(0, 3))).toEqual([
			["recording", expect.any(Number), expect.any(Blob)],
			["recording", expect.any(Number), expect.any(Blob)],
		]);
		expect(audioChunkCalls.map((call) => call[3])).toEqual([1, 1]);
		expect(audioChunkCalls[0]?.[1]).not.toBe(audioChunkCalls[1]?.[1]);
		expect(uploadAudioSegment).toHaveBeenCalledOnce();
		expect([...uploadAudioSegment.mock.calls[0][2]]).toEqual([1, 2, 3, 4]);
	});

	it("does not persist an empty analysis audio chunk", async () => {
		const chunkStore = {
			appendChunk: vi.fn().mockResolvedValue(undefined),
			listChunks: vi.fn().mockResolvedValue([]),
			deleteRecording: vi.fn().mockResolvedValue(undefined),
		};
		stubCaptureDevices(mediaStream([]));
		vi.stubGlobal("MediaStream", AnalysisMediaStream);
		vi.stubGlobal("AudioContext", AnalysisAudioContext);
		vi.stubGlobal("MediaRecorder", AnalysisMediaRecorder);
		AnalysisMediaRecorder.emitOnStop = false;
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				chunkStore,
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				stopRecording: vi.fn().mockResolvedValue(undefined),
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);

		await act(async () => {
			await result.current.start();
		});
		const audioRecorder = AnalysisMediaRecorder.instances.find(
			(recorder) => recorder.options?.mimeType === "audio/webm",
		);
		if (audioRecorder === undefined) throw new Error("expected audio recorder");
		audioRecorder.emit([]);
		await act(async () => {
			await result.current.stop();
		});

		expect(
			chunkStore.appendChunk.mock.calls.filter((call) => call[5] === "audio"),
		).toHaveLength(0);
	});

	it("mixes display and microphone audio into video and uploads each audio segment", async () => {
		const displayVideoTrack = {
			kind: "video",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		const displayAudioTrack = {
			kind: "audio",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		const microphoneAudioTrack = {
			kind: "audio",
			stop: vi.fn(),
		} as unknown as MediaStreamTrack;
		const displayStream = mediaStream([displayVideoTrack, displayAudioTrack]);
		const microphoneStream = mediaStream([microphoneAudioTrack]);
		stubCaptureDevices(displayStream);
		Object.defineProperty(globalThis.navigator.mediaDevices, "getUserMedia", {
			configurable: true,
			value: vi.fn().mockResolvedValue(microphoneStream),
		});
		vi.stubGlobal("MediaStream", AnalysisMediaStream);
		vi.stubGlobal("AudioContext", AnalysisAudioContext);
		vi.stubGlobal("MediaRecorder", AnalysisMediaRecorder);
		const uploadAudioSegment = vi.fn().mockResolvedValue(undefined);
		const stopRecording = vi.fn().mockResolvedValue(undefined);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				uploadAudioSegment,
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				stopRecording,
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await result.current.start();
		});
		await act(async () => {
			await result.current.stop();
		});
		const videoRecorder = latestVideoRecorder(AnalysisMediaRecorder.instances);
		const audioRecorder = AnalysisMediaRecorder.instances.find(
			(recorder) => recorder.options?.mimeType === "audio/webm",
		);
		if (videoRecorder === undefined || audioRecorder === undefined)
			throw new Error("expected video and audio recorders");
		expect(videoRecorder.stream.getAudioTracks()).toEqual([
			analysisMixedAudioTrack,
		]);
		expect(
			AnalysisAudioContext.instances[0].createMediaStreamSource,
		).toHaveBeenCalledTimes(2);
		expect(audioRecorder.options).toEqual({
			mimeType: "audio/webm",
			audioBitsPerSecond: 24000,
		});
		expect(
			uploadAudioSegment.mock.calls.map((call) => [call[1], call[2][0]]),
		).toEqual([[1, 2]]);
		expect(AnalysisAudioContext.instances[0].close).toHaveBeenCalledOnce();
		expect(stopRecording).toHaveBeenCalledWith("recording", 1);
	});

	it("rejects stop with an audio chunk read error after server stop", async () => {
		const chunkError = new Error("audio chunk read failed");
		BlobReadPathMediaRecorder.audioBlob = {
			size: 1,
			arrayBuffer: vi.fn().mockRejectedValue(chunkError),
		} as unknown as Blob;
		stubCaptureDevices(mediaStream([]));
		vi.stubGlobal("MediaRecorder", BlobReadPathMediaRecorder);
		const stopRecording = vi.fn().mockResolvedValue(undefined);
		const { result } = renderHook(() =>
			useRecordingSessionWithAnalysis({
				frameIntervalMilliseconds: 60_000,
				uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
				uploadFrame: vi.fn().mockResolvedValue(undefined),
				uploadSegment: vi.fn().mockResolvedValue(undefined),
				stopRecording,
				startRecording: vi.fn().mockResolvedValue({ recordingId: "recording" }),
			}),
		);
		await act(async () => {
			await result.current.start();
		});

		const outcome = await act(async () =>
			result.current.stop().then(
				() => undefined,
				(error: unknown) => error,
			),
		);

		expect(outcome).toBe(chunkError);
		expect(stopRecording).toHaveBeenCalledWith("recording", 0);
	});

	it.each([60_000, 5_000])(
		"captures a frame at start and every configured interval, then stops capturing",
		async (frameIntervalMilliseconds) => {
			vi.useFakeTimers();
			const displayVideoTrack = {
				kind: "video",
				stop: vi.fn(),
			} as unknown as MediaStreamTrack;
			const displayStream = mediaStream([displayVideoTrack]);
			stubCaptureDevices(displayStream);
			vi.stubGlobal("MediaRecorder", AnalysisMediaRecorder);
			vi.stubGlobal("MediaStream", AnalysisMediaStream);
			const video = {
				muted: false,
				videoWidth: 1920,
				videoHeight: 1080,
				play: vi.fn().mockResolvedValue(undefined),
				srcObject: null,
			};
			const canvas = {
				width: 0,
				height: 0,
				getContext: vi.fn().mockReturnValue({ drawImage: vi.fn() }),
				toBlob: vi.fn((callback: BlobCallback) =>
					callback(new NodeBlob([new Uint8Array([9])]) as unknown as Blob),
				),
			};
			const createElement = vi
				.spyOn(document, "createElement")
				.mockImplementation(((tagName: string) => {
					if (tagName === "video") return video as unknown as HTMLVideoElement;
					if (tagName === "canvas")
						return canvas as unknown as HTMLCanvasElement;
					return document.createElementNS(
						"http://www.w3.org/1999/xhtml",
						tagName,
					);
				}) as typeof document.createElement);
			const uploadFrame = vi.fn().mockResolvedValue(undefined);
			const { result } = renderHook(() =>
				useRecordingSessionWithAnalysis({
					frameIntervalMilliseconds,
					uploadSegment: vi.fn().mockResolvedValue(undefined),
					uploadAudioSegment: vi.fn().mockResolvedValue(undefined),
					uploadFrame,
					stopRecording: vi.fn().mockResolvedValue(undefined),
					startRecording: vi
						.fn()
						.mockResolvedValue({ recordingId: "recording" }),
				}),
			);
			await act(async () => {
				await result.current.start();
			});
			await act(async () => {
				await vi.advanceTimersByTimeAsync(120000);
			});
			await act(async () => {
				await result.current.stop();
			});
			expect(
				createElement.mock.calls.some(([tagName]) => tagName === "video"),
			).toBe(true);
			expect(video.muted).toBe(true);
			expect(video.play).toHaveBeenCalledOnce();
			expect(canvas.width).toBe(1280);
			expect(canvas.height).toBe(720);
			expect(
				uploadFrame.mock.calls.map((call) => [call[1], call[2][0]]),
			).toEqual(
				Array.from(
					{ length: 120000 / frameIntervalMilliseconds + 1 },
					(_, index) => [index * (frameIntervalMilliseconds / 1000), 9],
				),
			);
		},
	);
});
