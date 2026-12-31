import { useEffect, useRef, useState } from "react";
import { recordingEncoding } from "../../domain/recording/recordingEncoding";
import { isRecordingBrowser } from "./recordingBrowserSupport";
import {
	type RecordingChunkStore,
	recordingChunkStore,
} from "./recordingChunkStore";
import { createRecordingFrameCapture } from "./recordingFrameCapture";
import {
	createRecordingUploadQueue,
	enqueueRecordingUpload,
	flushRecordingUploadQueue,
	type RecordingUploadQueue,
} from "./recordingUploadQueue";

type RecordingStartResponse = { recordingId: string };
type RecordingSessionProperties = {
	frameIntervalMilliseconds: number;
	startRecording: () => Promise<RecordingStartResponse>;
	uploadSegment: (
		recordingId: string,
		segmentSequenceNumber: number,
		bytes: Uint8Array,
		durationSeconds?: number,
	) => Promise<void>;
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
	stopRecording: (
		recordingId: string,
		segmentCount: number,
		options?: { hasCapturedChunk?: boolean },
	) => Promise<void>;
	chunkStore?: RecordingChunkStore;
};

type RecordingSegmentUploadQueue = RecordingUploadQueue & {
	recordingId: string;
	nextSequenceNumber: number;
};

type RecordingSession = {
	status: "idle" | "recording" | "unsupported";
	start: () => Promise<void>;
	stop: () => Promise<void>;
};

export function useRecordingSession(
	properties: RecordingSessionProperties,
): RecordingSession {
	const {
		frameIntervalMilliseconds,
		startRecording,
		uploadSegment,
		uploadAudioSegment,
		uploadFrame,
		stopRecording,
		chunkStore = recordingChunkStore,
	} = properties;
	const supported =
		typeof MediaRecorder !== "undefined" &&
		typeof navigator.mediaDevices?.getDisplayMedia === "function" &&
		isRecordingBrowser(navigator.userAgent);
	const [status, setStatus] = useState<RecordingSession["status"]>(
		supported ? "idle" : "unsupported",
	);
	const mediaRecorderReference = useRef<MediaRecorder | null>(null);
	const recorderStopPromisesReference = useRef<Promise<void>[]>([]);
	const uploadQueueReference = useRef<RecordingSegmentUploadQueue | null>(null);
	const captureTracksReference = useRef<MediaStreamTrack[]>([]);
	const audioContextReference = useRef<AudioContext | null>(null);
	const frameCaptureReference = useRef<ReturnType<
		typeof createRecordingFrameCapture
	> | null>(null);
	const frameTimerReference = useRef<ReturnType<typeof setInterval> | null>(
		null,
	);
	const frameCapturePromisesReference = useRef<Promise<void>[]>([]);
	const recordingStartedAtReference = useRef<number | null>(null);
	const rotationTimerReference = useRef<ReturnType<typeof setTimeout> | null>(
		null,
	);
	const analysisRecorderReference = useRef<MediaRecorder | null>(null);
	const recordingActiveReference = useRef(false);
	const stoppingReference = useRef<Promise<void> | null>(null);
	const chunkWritePromisesReference = useRef<Promise<void>[]>([]);
	const releaseRecordingLockReference = useRef<(() => void) | null>(null);
	useEffect(() => {
		if (!recordingActiveReference.current) return;
		const beforeUnload = (event: BeforeUnloadEvent) => {
			event.preventDefault();
			event.returnValue = "";
		};
		window.addEventListener("beforeunload", beforeUnload);
		return () => window.removeEventListener("beforeunload", beforeUnload);
	});
	const clearRecordingTimers = () => {
		if (rotationTimerReference.current !== null) {
			clearTimeout(rotationTimerReference.current);
			rotationTimerReference.current = null;
		}
		if (frameTimerReference.current !== null) {
			clearInterval(frameTimerReference.current);
			frameTimerReference.current = null;
		}
	};
	const stopCaptureTracks = (tracks: MediaStreamTrack[]) => {
		for (const track of tracks) track.stop();
	};
	const disposeFrameCapture = () => {
		frameCaptureReference.current?.dispose();
		frameCaptureReference.current = null;
	};
	const closeAudioContext = async () => {
		if (audioContextReference.current !== null) {
			await audioContextReference.current.close();
			audioContextReference.current = null;
		}
	};
	const readRecordingBlobBytes = async (blob: Blob): Promise<Uint8Array> => {
		return new Uint8Array(await blob.arrayBuffer());
	};

	useEffect(
		() => () => {
			if (mediaRecorderReference.current === null) return;
			recordingActiveReference.current = false;
			if (rotationTimerReference.current !== null) {
				clearTimeout(rotationTimerReference.current);
				rotationTimerReference.current = null;
			}
			if (frameTimerReference.current !== null) {
				clearInterval(frameTimerReference.current);
				frameTimerReference.current = null;
			}
			for (const recorder of [
				mediaRecorderReference.current,
				analysisRecorderReference.current,
			])
				if (recorder !== null && recorder.state !== "inactive") recorder.stop();
			for (const track of captureTracksReference.current) track.stop();
			captureTracksReference.current = [];
			frameCaptureReference.current?.dispose();
			frameCaptureReference.current = null;
			recordingStartedAtReference.current = null;
			const audioContext = audioContextReference.current;
			audioContextReference.current = null;
			audioContext?.close().catch((error: unknown) => console.error(error));
			mediaRecorderReference.current = null;
			analysisRecorderReference.current = null;
			uploadQueueReference.current = null;
			releaseRecordingLockReference.current?.();
			releaseRecordingLockReference.current = null;
		},
		[],
	);
	const start = async () => {
		if (!supported) return;
		let displayTracks: MediaStreamTrack[] = [];
		let microphoneTracks: MediaStreamTrack[] = [];
		let startedRecordingId: string | null = null;
		try {
			const displayStream = await navigator.mediaDevices.getDisplayMedia({
				video: true,
				audio: true,
			});
			displayTracks = displayStream.getTracks();
			const microphoneStream = await navigator.mediaDevices.getUserMedia({
				audio: true,
			});
			microphoneTracks = microphoneStream.getAudioTracks();
			const displayAudioTracks = displayStream.getAudioTracks();
			const displayVideoTrack = displayTracks.find(
				(track) => track.kind === "video",
			);
			let audioTrack = microphoneTracks[0];
			if (displayAudioTracks.length > 0) {
				const audioContext = new AudioContext();
				audioContextReference.current = audioContext;
				const destination = audioContext.createMediaStreamDestination();
				for (const stream of [displayStream, microphoneStream])
					audioContext.createMediaStreamSource(stream).connect(destination);
				audioTrack = destination.stream.getAudioTracks()[0];
			}
			const mixedStream = new MediaStream([
				...displayTracks.filter((track) => track.kind === "video"),
				audioTrack,
			]);
			const analysisAudioStream = new MediaStream([audioTrack]);
			const started = await startRecording();
			startedRecordingId = started.recordingId;
			await chunkStore.markRecordingStarted?.(started.recordingId);
			if (typeof navigator.locks !== "undefined")
				void navigator.locks
					.request(
						`recording-${started.recordingId}`,
						() =>
							new Promise<void>((resolve) => {
								releaseRecordingLockReference.current = resolve;
							}),
					)
					.catch(() => {
						releaseRecordingLockReference.current = null;
					});
			const queue: RecordingSegmentUploadQueue = {
				...createRecordingUploadQueue(),
				recordingId: started.recordingId,
				nextSequenceNumber: 1,
			};
			uploadQueueReference.current = queue;
			stoppingReference.current = null;
			captureTracksReference.current = [
				...displayTracks,
				...microphoneTracks,
				...(displayAudioTracks.length > 0 &&
				audioTrack !== undefined &&
				!displayTracks.includes(audioTrack)
					? [audioTrack]
					: []),
			];
			recordingActiveReference.current = true;
			recorderStopPromisesReference.current = [];
			chunkWritePromisesReference.current = [];
			const frameCapture = createRecordingFrameCapture(displayVideoTrack);
			frameCaptureReference.current = frameCapture;
			recordingStartedAtReference.current = Date.now();
			const enqueueFrame = async () => {
				if (!recordingActiveReference.current || frameCapture === null) return;
				const startedAt = recordingStartedAtReference.current;
				if (startedAt === null) return;
				const offsetSeconds = Math.floor((Date.now() - startedAt) / 1000);
				const frame = await frameCapture.capture(offsetSeconds);
				if (frame === null || !recordingActiveReference.current) return;
				enqueueRecordingUpload(queue, frame, (bytes) =>
					uploadFrame(queue.recordingId, offsetSeconds, bytes),
				);
			};
			const captureFrame = () =>
				enqueueFrame().catch((error: unknown) => {
					queue.captureError ??= error;
				});
			frameCapturePromisesReference.current = [captureFrame()];
			frameTimerReference.current = setInterval(() => {
				frameCapturePromisesReference.current.push(captureFrame());
			}, frameIntervalMilliseconds);
			for (const track of displayTracks)
				if (typeof track.addEventListener === "function")
					track.addEventListener("ended", () => {
						void stop();
					});
			let periodNumber = 0;
			let nextChunkSequenceNumber = 1;
			const createRecorder = () => {
				periodNumber += 1;
				const audioSequenceNumber = periodNumber;
				const recorder = new MediaRecorder(mixedStream, {
					videoBitsPerSecond: recordingEncoding.videoBitsPerSecond,
					audioBitsPerSecond: recordingEncoding.mixedAudioBitsPerSecond,
				});
				const analysisRecorder = new MediaRecorder(analysisAudioStream, {
					mimeType: "audio/webm",
					audioBitsPerSecond: recordingEncoding.analysisAudioBitsPerSecond,
				});
				const stopped = new Promise<void>((resolve) => {
					recorder.onstop = () => resolve();
				});
				let resolveAnalysisStopped: () => void = () => {};
				const analysisStopped = new Promise<void>((resolve) => {
					resolveAnalysisStopped = resolve;
				});
				recorderStopPromisesReference.current.push(stopped);
				recorderStopPromisesReference.current.push(analysisStopped);
				let segmentSequenceNumber: number | null = null;
				const segmentChunks: Blob[] = [];
				const audioChunkBytes: Promise<Uint8Array>[] = [];
				const recorderStartedAt = Date.now();
				recorder.ondataavailable = (event) => {
					if (event.data.size === 0) return;
					segmentSequenceNumber ??= queue.nextSequenceNumber++;
					segmentChunks.push(event.data);
					const chunkSequenceNumber = nextChunkSequenceNumber++;
					const write = chunkStore.appendChunk(
						queue.recordingId,
						chunkSequenceNumber,
						event.data,
						segmentSequenceNumber,
						Math.max(0, (Date.now() - recorderStartedAt) / 1000),
					);
					chunkWritePromisesReference.current.push(write);
				};
				const uploadVideoSegment = () => {
					if (segmentSequenceNumber === null || segmentChunks.length === 0)
						return;
					enqueueRecordingUpload(
						queue,
						new Blob(segmentChunks, { type: "video/webm" }),
						(bytes) =>
							uploadSegment(
								queue.recordingId,
								segmentSequenceNumber as number,
								bytes,
								Math.max(0, (Date.now() - recorderStartedAt) / 1000),
							),
					);
				};
				const originalOnStop = recorder.onstop;
				recorder.onstop = () => {
					uploadVideoSegment();
					originalOnStop?.call(recorder, new Event("stop"));
				};
				analysisRecorder.ondataavailable = (event) => {
					if (event.data.size === 0) return;
					const chunkSequenceNumber = nextChunkSequenceNumber++;
					const write = chunkStore.appendChunk(
						queue.recordingId,
						chunkSequenceNumber,
						event.data,
						audioSequenceNumber,
						Math.max(0, (Date.now() - recorderStartedAt) / 1000),
						"audio",
					);
					chunkWritePromisesReference.current.push(write);
					audioChunkBytes.push(readRecordingBlobBytes(event.data));
				};
				analysisRecorder.onstop = () => {
					void Promise.all(audioChunkBytes)
						.then((chunks) => {
							if (chunks.length === 0) return;
							const audioBytes = new Uint8Array(
								chunks.reduce((length, chunk) => length + chunk.length, 0),
							);
							let offset = 0;
							for (const chunk of chunks) {
								audioBytes.set(chunk, offset);
								offset += chunk.length;
							}
							enqueueRecordingUpload(
								queue,
								new Blob([audioBytes], { type: "audio/webm" }),
								(bytes) =>
									uploadAudioSegment(
										queue.recordingId,
										audioSequenceNumber,
										bytes,
									),
							);
						})
						.catch((error: unknown) => {
							queue.captureError ??= error;
						})
						.finally(() => {
							resolveAnalysisStopped();
						});
				};
				recorder.start(5000);
				analysisRecorder.start(5000);
				return { recorder, analysisRecorder };
			};
			const rotateRecorder = () => {
				if (!recordingActiveReference.current) return;
				const previous = mediaRecorderReference.current;
				const previousAnalysisRecorder = analysisRecorderReference.current;
				if (previous === null) return;
				const next = createRecorder();
				mediaRecorderReference.current = next.recorder;
				analysisRecorderReference.current = next.analysisRecorder;
				rotationTimerReference.current = setTimeout(
					rotateRecorder,
					recordingEncoding.segmentRotationMilliseconds,
				);
				if (previous.state !== "inactive") previous.stop();
				if (previousAnalysisRecorder?.state !== "inactive")
					previousAnalysisRecorder?.stop();
			};
			const first = createRecorder();
			mediaRecorderReference.current = first.recorder;
			analysisRecorderReference.current = first.analysisRecorder;
			rotationTimerReference.current = setTimeout(
				rotateRecorder,
				recordingEncoding.segmentRotationMilliseconds,
			);
			setStatus("recording");
		} catch (error) {
			recordingActiveReference.current = false;
			clearRecordingTimers();
			stopCaptureTracks([...displayTracks, ...microphoneTracks]);
			disposeFrameCapture();
			await closeAudioContext();
			if (startedRecordingId !== null) {
				try {
					await stopRecording(startedRecordingId, 0);
				} catch (stopError) {
					throw new AggregateError(
						[error, stopError],
						error instanceof Error ? error.message : String(error),
					);
				} finally {
					releaseRecordingLockReference.current?.();
					releaseRecordingLockReference.current = null;
				}
			}
			throw error;
		}
	};

	const stop = async () => {
		if (stoppingReference.current !== null) return stoppingReference.current;
		stoppingReference.current = (async () => {
			const stoppedRecorder = mediaRecorderReference.current;
			const stoppedAnalysisRecorder = analysisRecorderReference.current;
			const queue = uploadQueueReference.current;
			if (stoppedRecorder === null || queue === null) return;
			recordingActiveReference.current = false;
			clearRecordingTimers();
			if (stoppedRecorder.state !== "inactive") stoppedRecorder.stop();
			if (
				stoppedAnalysisRecorder !== null &&
				stoppedAnalysisRecorder.state !== "inactive"
			)
				stoppedAnalysisRecorder.stop();
			await Promise.all(recorderStopPromisesReference.current);
			await Promise.all(chunkWritePromisesReference.current);
			stopCaptureTracks(captureTracksReference.current);
			captureTracksReference.current = [];
			await Promise.all(frameCapturePromisesReference.current);
			frameCapturePromisesReference.current = [];
			const flushed = await flushRecordingUploadQueue(queue);
			disposeFrameCapture();
			recordingStartedAtReference.current = null;
			await closeAudioContext();
			mediaRecorderReference.current = null;
			analysisRecorderReference.current = null;
			uploadQueueReference.current = null;
			setStatus("idle");
			if (!flushed) {
				releaseRecordingLockReference.current?.();
				releaseRecordingLockReference.current = null;
				throw new Error("recording could not be saved completely", {
					cause: queue.lastUploadError,
				});
			}
			const capturedChunkCount = queue.nextSequenceNumber - 1;
			try {
				await stopRecording(queue.recordingId, capturedChunkCount);
				window.dispatchEvent(new Event("recording-updated"));
			} finally {
				releaseRecordingLockReference.current?.();
				releaseRecordingLockReference.current = null;
			}
			await chunkStore.deleteRecording(queue.recordingId);
			if (queue.captureError !== undefined) throw queue.captureError;
			if (queue.rejectedUploadError !== undefined)
				throw queue.rejectedUploadError;
		})();
		return stoppingReference.current;
	};

	return { status, start, stop };
}
