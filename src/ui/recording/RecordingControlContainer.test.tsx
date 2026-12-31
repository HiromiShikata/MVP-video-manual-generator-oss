import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../app/apiFetch";
import { RecordingControlContainer } from "./RecordingControlContainer";
import {
	RecordingUploadRejectedError,
	recordingApiClient,
} from "./recordingApiClient";
import { recordingChunkStore } from "./recordingChunkStore";

const desktopChromeUserAgent =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
Object.defineProperty(window.navigator, "userAgent", {
	value: desktopChromeUserAgent,
	configurable: true,
});

type FakeTrack = {
	stop: ReturnType<typeof vi.fn>;
	addEventListener: ReturnType<typeof vi.fn>;
};

const makeStream = (tracks: FakeTrack[]) => ({
	getTracks: () => tracks,
	getAudioTracks: () => tracks,
});

const blobWithBytes = (content: string | number[]) => {
	const bytes =
		typeof content === "string"
			? new TextEncoder().encode(content)
			: new Uint8Array(content);
	const blob = new Blob([bytes.buffer]);
	Object.defineProperty(blob, "arrayBuffer", {
		value: async () => bytes.slice().buffer,
	});
	return blob;
};

class FakeMediaRecorder {
	static instances: FakeMediaRecorder[] = [];
	state = "inactive";
	ondataavailable: ((event: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;

	constructor(_stream: unknown) {
		FakeMediaRecorder.instances.push(this);
	}

	start() {
		this.state = "recording";
	}

	stop() {
		this.state = "inactive";
		this.ondataavailable?.({ data: blobWithBytes("segment") });
		this.onstop?.();
	}
}

const installMediaFakes = () => {
	const displayTrack = { stop: vi.fn(), addEventListener: vi.fn() };
	const microphoneTrack = { stop: vi.fn(), addEventListener: vi.fn() };
	Object.defineProperty(navigator, "mediaDevices", {
		configurable: true,
		value: {
			getDisplayMedia: vi.fn().mockResolvedValue(makeStream([displayTrack])),
			getUserMedia: vi.fn().mockResolvedValue(makeStream([microphoneTrack])),
		},
	});
	vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
	const mixedAudioTrack = { stop: vi.fn(), addEventListener: vi.fn() };
	class FakeAudioContext {
		createMediaStreamSource = vi.fn(() => ({ connect: vi.fn() }));
		createMediaStreamDestination = vi.fn(() => ({
			stream: makeStream([mixedAudioTrack]),
		}));
		close = vi.fn().mockResolvedValue(undefined);
	}
	vi.stubGlobal("AudioContext", FakeAudioContext);
	class FakeMediaStream {
		constructor(private readonly tracks: MediaStreamTrack[]) {}
		getTracks = () => this.tracks;
		getAudioTracks = () =>
			this.tracks.filter((track) => track.kind === "audio");
		getVideoTracks = () =>
			this.tracks.filter((track) => track.kind === "video");
	}
	vi.stubGlobal("MediaStream", FakeMediaStream);
	return { displayTrack, microphoneTrack };
};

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

const flushMicrotasks = async () => {
	for (let index = 0; index < 10; index += 1) await Promise.resolve();
};

describe("RecordingControlContainer", () => {
	beforeAll(() => {
		render(<button type="button">warm</button>);
		screen.getByRole("button", { name: "warm" });
		cleanup();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		removeLocks();
	});

	it('AC1: "While recording, the header shows a red mark, the elapsed time, a microphone indicator and a 停止 (stop) button, on every screen (list and detail and other sidebar screens)."', async () => {
		installMediaFakes();
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			if (init?.method === "POST" && input === "/api/recordings")
				return new Response(JSON.stringify({ recordingId: "recording-1" }), {
					status: 201,
				});
			return new Response(JSON.stringify({}), { status: 200 });
		});
		render(<RecordingControlContainer />);
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
			await flushMicrotasks();
		});
		expect(screen.getByRole("button", { name: "停止" })).toBeInTheDocument();
		expect(screen.getByText("録画中")).toBeInTheDocument();
		expect(screen.getByLabelText("マイク")).toBeInTheDocument();
		expect(screen.getByText(/\d{2}:\d{2}:\d{2}/)).toBeInTheDocument();
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "停止" }));
			await flushMicrotasks();
		});
		await waitFor(() => {
			expect(
				screen.getByRole("button", { name: "録画を開始" }),
			).toBeInTheDocument();
		});
	});

	it.each([
		{
			name: "missing MediaRecorder",
			recorder: undefined,
			displayMedia: vi.fn(),
		},
		{
			name: "missing getDisplayMedia",
			recorder: FakeMediaRecorder,
			displayMedia: undefined,
		},
	])(
		'AC2: "When not recording, the header shows a 録画を開始 button. When the browser has no MediaRecorder or no getDisplayMedia, the header shows パソコンの Chrome か Edge で録画できます and no start button." ($name)',
		({ recorder, displayMedia }) => {
			Object.defineProperty(navigator, "mediaDevices", {
				configurable: true,
				value: displayMedia ? { getDisplayMedia: displayMedia } : {},
			});
			if (recorder) vi.stubGlobal("MediaRecorder", recorder);
			else vi.unstubAllGlobals();
			render(<RecordingControlContainer />);
			expect(
				screen.getByText("パソコンの Chrome か Edge で録画できます"),
			).toBeInTheDocument();
			expect(
				screen.queryByRole("button", { name: "録画を開始" }),
			).not.toBeInTheDocument();
		},
	);

	it('AC3: "Clicking 停止 stops the recorder, uploads remaining segments, calls POST /api/recordings/{id}/stop with the segment count, and the header returns to the 録画を開始 state."', async () => {
		installMediaFakes();
		let markStopRequested: () => void = () => undefined;
		const stopRequested = new Promise<void>((resolve) => {
			markStopRequested = resolve;
		});
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (input === "/api/recordings" && init?.method === "POST")
					return new Response(JSON.stringify({ recordingId: "recording-1" }), {
						status: 201,
					});
				if (String(input).includes("/segments/"))
					return new Response(JSON.stringify({}), { status: 201 });
				if (
					String(input).endsWith("/recording-1/stop") &&
					init?.method === "POST"
				)
					markStopRequested();
				return new Response(JSON.stringify({}), { status: 200 });
			});
		render(<RecordingControlContainer />);
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
			await flushMicrotasks();
		});
		expect(screen.getByRole("button", { name: "停止" })).toBeInTheDocument();
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "停止" }));
			await flushMicrotasks();
		});
		await act(async () => {
			await stopRequested;
			await flushMicrotasks();
		});
		expect(
			screen.getByRole("button", { name: "録画を開始" }),
		).toBeInTheDocument();
		expect(
			fetchMock.mock.calls.some(
				([input, init]) =>
					String(input).includes("/segments/1") && init?.method === "PUT",
			),
		).toBe(true);
		const stopCall = fetchMock.mock.calls.find(
			([input, init]) =>
				String(input).endsWith("/recording-1/stop") && init?.method === "POST",
		);
		expect(stopCall?.[1]?.body).toBe(JSON.stringify({ segmentCount: 1 }));
	});

	it("stops showing 録画中 at once when 停止 is clicked, while the last segment upload is still pending", async () => {
		installMediaFakes();
		let releaseSegmentUpload: () => void = () => undefined;
		const segmentUploadReleased = new Promise<void>((resolve) => {
			releaseSegmentUpload = resolve;
		});
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			if (input === "/api/recordings" && init?.method === "POST")
				return new Response(JSON.stringify({ recordingId: "recording-1" }), {
					status: 201,
				});
			if (String(input).includes("/segments/")) {
				await segmentUploadReleased;
				return new Response(JSON.stringify({}), { status: 201 });
			}
			return new Response(JSON.stringify({}), { status: 200 });
		});
		render(<RecordingControlContainer />);
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
			await flushMicrotasks();
		});
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "停止" }));
			await flushMicrotasks();
		});
		expect(screen.queryByText("録画中")).toBeNull();
		expect(screen.getByRole("button", { name: "録画を開始" })).toBeDisabled();
		await act(async () => {
			releaseSegmentUpload();
			await flushMicrotasks();
		});
		await waitFor(() => {
			expect(screen.getByRole("button", { name: "録画を開始" })).toBeEnabled();
		});
	});

	it("dispatches recording-updated when the browser ends screen sharing", async () => {
		const { displayTrack } = installMediaFakes();
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (init?.method === "POST" && input === "/api/recordings")
					return new Response(JSON.stringify({ recordingId: "recording-1" }), {
						status: 201,
					});
				return new Response(JSON.stringify({}), { status: 200 });
			});
		const updated = vi.fn();
		window.addEventListener("recording-updated", updated);
		render(<RecordingControlContainer />);
		fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
		await screen.findByRole("button", { name: "停止" });
		await waitFor(() => expect(updated).toHaveBeenCalled());
		updated.mockClear();
		const ended = displayTrack.addEventListener.mock.calls.find(
			([eventName]) => eventName === "ended",
		)?.[1] as (() => void) | undefined;
		ended?.();
		await waitFor(() => expect(updated).toHaveBeenCalled());
		await waitFor(() =>
			expect(
				fetchMock.mock.calls.some(
					([input, init]) =>
						String(input).endsWith("/recording-1/stop") &&
						init?.method === "POST",
				),
			).toBe(true),
		);
		window.removeEventListener("recording-updated", updated);
	});

	it("dispatches recording-updated after a successful stop even when refresh fails", async () => {
		installMediaFakes();
		installLocks();
		vi.spyOn(recordingChunkStore, "listRecordingIds").mockResolvedValue([]);
		const openRecording = {
			recordingId: "rec-open",
			recorderUserId: "user-1",
			startedAt: "2026-12-24T01:00:00.000Z",
			stoppedAt: null,
			recordingStatus: "recording" as const,
		};
		vi.spyOn(recordingApiClient, "list")
			.mockResolvedValueOnce({
				recordings: [openRecording],
			})
			.mockRejectedValueOnce(new Error("refresh failed"));
		vi.spyOn(recordingApiClient, "detail").mockResolvedValue({
			recording: openRecording,
			segments: [],
		});
		vi.spyOn(recordingApiClient, "stop").mockResolvedValue({
			recordingId: "rec-open",
			stoppedAt: "2026-12-24T01:00:01.000Z",
			recordingStatus: "saved",
		});
		const updated = vi.fn();
		window.addEventListener("recording-updated", updated);
		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() => expect(updated).toHaveBeenCalledOnce());
		updated.mockClear();
		fireEvent.click(await screen.findByRole("button", { name: "停止" }));
		await waitFor(() => expect(updated).toHaveBeenCalledOnce());
		window.removeEventListener("recording-updated", updated);
	});

	it('AC4: "Error path: if the screen share is refused (getDisplayMedia rejects), no recording starts, the header stays in the idle state, and an error message is shown in the header area."', async () => {
		vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
		Object.defineProperty(navigator, "mediaDevices", {
			configurable: true,
			value: {
				getDisplayMedia: vi.fn().mockRejectedValue(new Error("refused")),
			},
		});
		vi.spyOn(globalThis, "fetch");
		render(<RecordingControlContainer />);
		fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
		await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
		expect(
			screen.getByRole("button", { name: "録画を開始" }),
		).toBeInTheDocument();
		expect(globalThis.fetch).not.toHaveBeenCalled();
	});

	it('AC5: "Error path: if POST /api/recordings (start) returns a non-OK response, the recording does not start and an error message is shown."', async () => {
		installMediaFakes();
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ message: "start failed" }), {
				status: 500,
			}),
		);
		render(<RecordingControlContainer />);
		fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
		await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
		expect(
			screen.getByRole("button", { name: "録画を開始" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "停止" }),
		).not.toBeInTheDocument();
	});
});

describe("RecordingControlContainer open recording of this user", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		removeLocks();
	});

	const openRecordingOf = (recorderUserId: string, startedAt: string) => ({
		recordingId: "rec-open",
		startedAt,
		recorderUserId,
		stoppedAt: null,
		recordingStatus: "recording" as const,
	});

	const prepareRecovery = () => {
		installMediaFakes();
		const listRecordingIds = vi
			.spyOn(recordingChunkStore, "listRecordingIds")
			.mockResolvedValue(["rec-open"]);
		const listChunks = vi
			.spyOn(recordingChunkStore, "listChunks")
			.mockImplementation(async () => {
				const data = blobWithBytes("chunk");
				return [{ sequence: 1, data }];
			});
		const deleteRecording = vi.spyOn(recordingChunkStore, "deleteRecording");
		const list = vi.spyOn(recordingApiClient, "list").mockResolvedValue({
			recordings: [openRecordingOf("user-1", "2026-12-24T01:00:00.000Z")],
		});
		const uploadSegment = vi
			.spyOn(recordingApiClient, "uploadSegment")
			.mockResolvedValue({
				segmentSequenceNumber: 1,
				segmentByteSize: 5,
			});
		const uploadAudioSegment = vi
			.spyOn(recordingApiClient, "uploadAudioSegment")
			.mockResolvedValue({
				segmentSequenceNumber: 1,
				segmentByteSize: 5,
			});
		const stop = vi.spyOn(recordingApiClient, "stop").mockResolvedValue({
			recordingId: "rec-open",
			stoppedAt: "2026-12-24T01:00:01.000Z",
			recordingStatus: "saved",
		});
		return {
			listRecordingIds,
			listChunks,
			deleteRecording,
			list,
			uploadSegment,
			uploadAudioSegment,
			stop,
		};
	};

	it("does not recover a recording whose lock another tab holds", async () => {
		const locks = installLocks();
		locks.held.add("recording-rec-open");
		const recovery = prepareRecovery();
		const recoveryCompleted = vi.fn();
		window.addEventListener("recording-updated", recoveryCompleted);

		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() => expect(recoveryCompleted).toHaveBeenCalled());
		window.removeEventListener("recording-updated", recoveryCompleted);

		expect(recovery.uploadSegment).not.toHaveBeenCalled();
		expect(recovery.stop).not.toHaveBeenCalled();
		expect(recovery.deleteRecording).not.toHaveBeenCalled();
	});

	it("stops capturing the screen when the screen is unmounted during a recording", async () => {
		installMediaFakes();
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (input === "/api/recordings" && init?.method === "POST")
					return new Response(JSON.stringify({ recordingId: "recording-1" }), {
						status: 201,
					});
				return new Response(JSON.stringify({}), { status: 200 });
			});
		const view = render(<RecordingControlContainer />);
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
			await flushMicrotasks();
		});
		const displayStream = await vi.mocked(
			navigator.mediaDevices.getDisplayMedia,
		).mock.results[0]?.value;
		const [displayTrack] = displayStream?.getTracks() ?? [];
		expect(displayTrack).toBeDefined();
		expect(displayTrack?.stop).not.toHaveBeenCalled();

		view.unmount();

		expect(displayTrack?.stop).toHaveBeenCalled();
		expect(
			fetchMock.mock.calls.some(([input]) =>
				String(input).endsWith("/recording-1/stop"),
			),
		).toBe(false);
	});

	it("shows the short-recording reason and returns to idle when the server rejects a stop with 409", async () => {
		installMediaFakes();
		const openRecording = {
			recordingId: "rec-open",
			recorderUserId: "user-1",
			startedAt: new Date().toISOString(),
			stoppedAt: null,
			recordingStatus: "recording" as const,
		};
		vi.spyOn(recordingApiClient, "list").mockResolvedValue({
			recordings: [openRecording],
		});
		vi.spyOn(recordingApiClient, "detail").mockResolvedValue({
			recording: openRecording,
			segments: [],
		});
		vi.spyOn(recordingApiClient, "stop").mockRejectedValue(
			new ApiRequestError(409),
		);
		render(<RecordingControlContainer currentUserId="user-1" />);
		fireEvent.click(await screen.findByRole("button", { name: "停止" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"録画が短すぎたため保存できませんでした",
		);
		expect(
			screen.getByRole("button", { name: "録画を開始" }),
		).toBeInTheDocument();
		expect(screen.queryByText(/status 409/)).not.toBeInTheDocument();
	});

	it("explains in Japanese when the screen share is refused by the user", async () => {
		vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
		Object.defineProperty(navigator, "mediaDevices", {
			configurable: true,
			value: {
				getDisplayMedia: vi
					.fn()
					.mockRejectedValue(
						new DOMException("Permission denied", "NotAllowedError"),
					),
			},
		});
		render(<RecordingControlContainer />);
		fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"画面共有が許可されなかったため、録画を始められませんでした。",
		);
		expect(screen.queryByText(/Permission denied/)).not.toBeInTheDocument();
	});

	it("discards recovery data after a 409 and does not retry it", async () => {
		installLocks();
		const recovery = prepareRecovery();
		const listRecordingIds = recovery.listRecordingIds;
		const deleteRecording = recovery.deleteRecording;
		const stop = recovery.stop;
		stop.mockRejectedValue(new RecordingUploadRejectedError(409));
		const updated = vi.fn();
		window.addEventListener("recording-updated", updated);
		const view = render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() =>
			expect(deleteRecording).toHaveBeenCalledWith("rec-open"),
		);
		expect(stop).toHaveBeenCalledOnce();
		expect(
			screen.getByRole("button", { name: "録画を開始" }),
		).toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		listRecordingIds.mockResolvedValue([]);
		view.unmount();
		render(<RecordingControlContainer currentUserId="user-1" />);
		await Promise.resolve();
		expect(stop).toHaveBeenCalledOnce();
	});

	it("does not stop a recovery recording after unmount while upload is pending", async () => {
		installLocks();
		const recovery = prepareRecovery();
		let resolveUpload: (() => void) | undefined;
		recovery.uploadSegment.mockImplementation(
			() =>
				new Promise<void>((resolve) => {
					resolveUpload = () => resolve();
				}) as never,
		);

		const view = render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() => expect(recovery.uploadSegment).toHaveBeenCalled());
		view.unmount();
		await act(async () => {
			resolveUpload?.();
			await flushMicrotasks();
		});

		expect(recovery.stop).not.toHaveBeenCalled();
	});

	it("does not delete recovery data after unmount while upload is pending", async () => {
		installLocks();
		const recovery = prepareRecovery();
		let resolveUpload: (() => void) | undefined;
		recovery.uploadSegment.mockImplementation(
			() =>
				new Promise<void>((resolve) => {
					resolveUpload = () => resolve();
				}) as never,
		);

		const view = render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() => expect(recovery.uploadSegment).toHaveBeenCalled());
		view.unmount();
		await act(async () => {
			resolveUpload?.();
			await flushMicrotasks();
		});

		expect(recovery.deleteRecording).not.toHaveBeenCalled();
	});

	it("keeps another user's recovery data after a 403 and recovers it for its owner", async () => {
		installLocks();
		const recovery = prepareRecovery();
		recovery.uploadSegment.mockRejectedValue(
			new RecordingUploadRejectedError(403),
		);
		const otherUserView = render(
			<RecordingControlContainer currentUserId="user-2" />,
		);
		await waitFor(() => expect(recovery.uploadSegment).toHaveBeenCalled());
		expect(recovery.stop).not.toHaveBeenCalled();
		expect(recovery.deleteRecording).not.toHaveBeenCalled();
		otherUserView.unmount();
		recovery.uploadSegment.mockResolvedValue({
			segmentSequenceNumber: 1,
			segmentByteSize: 5,
		});
		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() =>
			expect(recovery.stop).toHaveBeenCalledWith("rec-open", 1, undefined, {
				interrupted: true,
				hasCapturedChunk: true,
			}),
		);
	});

	it("returns the header to idle after recovery finishes", async () => {
		installLocks();
		const recovery = prepareRecovery();
		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() => expect(recovery.deleteRecording).toHaveBeenCalled());
		expect(
			screen.getByRole("button", { name: "録画を開始" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "停止" }),
		).not.toBeInTheDocument();
		expect(screen.queryByText("録画中")).not.toBeInTheDocument();
	});

	it("uploads recovery segments with their recorded duration", async () => {
		installLocks();
		const recovery = prepareRecovery();
		const data = blobWithBytes("chunk");
		recovery.listChunks.mockResolvedValue([
			{ sequence: 1, data, durationSeconds: 25 } as never,
		]);
		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() => expect(recovery.uploadSegment).toHaveBeenCalled());
		expect(recovery.uploadSegment).toHaveBeenCalledWith(
			"rec-open",
			1,
			expect.any(Uint8Array),
			25,
		);
	});

	it("recovers persisted audio chunks in sequence order per period", async () => {
		installLocks();
		const recovery = prepareRecovery();
		const firstChunk = blobWithBytes([3, 4]);
		const secondChunk = blobWithBytes([1, 2]);
		recovery.listChunks.mockResolvedValue([
			{
				sequence: 8,
				data: firstChunk,
				kind: "audio",
				segmentSequenceNumber: 2,
			} as never,
			{
				sequence: 3,
				data: secondChunk,
				kind: "audio",
				segmentSequenceNumber: 2,
			} as never,
		]);

		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() =>
			expect(
				recovery.uploadAudioSegment.mock.calls.some(
					([recordingId, periodSequenceNumber]) =>
						recordingId === "rec-open" && periodSequenceNumber === 2,
				),
			).toBe(true),
		);

		const audioUploadCalls = recovery.uploadAudioSegment.mock.calls.filter(
			([recordingId]) => recordingId === "rec-open",
		);
		expect(audioUploadCalls).toHaveLength(1);
		expect(audioUploadCalls[0]).toEqual([
			"rec-open",
			2,
			expect.any(Uint8Array),
		]);
		expect([...audioUploadCalls[0][2]]).toEqual([1, 2, 3, 4]);
	});

	it("recovers a recording whose lock is free", async () => {
		installLocks();
		const recovery = prepareRecovery();
		const recoveryCompleted = vi.fn();
		window.addEventListener("recording-updated", recoveryCompleted);

		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() => expect(recoveryCompleted).toHaveBeenCalled());
		window.removeEventListener("recording-updated", recoveryCompleted);
		expect(recovery.deleteRecording).toHaveBeenCalledWith("rec-open");

		expect(recovery.uploadSegment).toHaveBeenCalledWith(
			"rec-open",
			1,
			expect.any(Uint8Array),
		);
		expect(recovery.stop).toHaveBeenCalledWith("rec-open", 1, undefined, {
			interrupted: true,
			hasCapturedChunk: true,
		});
	});

	it("stops a reloaded recording with no saved segments as failed", async () => {
		installLocks();
		const listRecordingIds = vi
			.spyOn(recordingChunkStore, "listRecordingIds")
			.mockResolvedValue(["rec-open"]);
		vi.spyOn(recordingChunkStore, "listChunks").mockResolvedValue([]);
		vi.spyOn(recordingApiClient, "list").mockResolvedValue({
			recordings: [],
		});
		const stop = vi.spyOn(recordingApiClient, "stop").mockResolvedValue({
			recordingId: "rec-open",
			stoppedAt: "2026-12-24T01:00:01.000Z",
			recordingStatus: "failed",
		});
		const recoveryCompleted = vi.fn();
		window.addEventListener("recording-updated", recoveryCompleted);

		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() => expect(recoveryCompleted).toHaveBeenCalled());
		window.removeEventListener("recording-updated", recoveryCompleted);

		expect(listRecordingIds).toHaveBeenCalled();
		expect(stop).toHaveBeenCalledWith("rec-open", 0, undefined, {
			interrupted: true,
			hasCapturedChunk: false,
		});
	});

	it("does not stop an open recording on the server that this browser never recorded", async () => {
		installLocks();
		vi.spyOn(recordingChunkStore, "listRecordingIds").mockResolvedValue([]);
		vi.spyOn(recordingChunkStore, "listChunks").mockResolvedValue([]);
		vi.spyOn(recordingApiClient, "list").mockResolvedValue({
			recordings: [openRecordingOf("user-1", "2026-12-24T01:00:00.000Z")],
		});
		const stop = vi.spyOn(recordingApiClient, "stop").mockResolvedValue({
			recordingId: "rec-open",
			stoppedAt: "2026-12-24T01:00:01.000Z",
			recordingStatus: "failed",
		});
		const recoveryCompleted = vi.fn();
		window.addEventListener("recording-updated", recoveryCompleted);

		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() => expect(recoveryCompleted).toHaveBeenCalled());
		window.removeEventListener("recording-updated", recoveryCompleted);

		expect(stop).not.toHaveBeenCalled();
	});

	it("stops a reloaded recording with its segment duration so the saved length is greater than zero", async () => {
		installMediaFakes();
		const startedAt = "2026-12-24T01:00:00.000Z";
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (input === "/api/recordings" && init === undefined)
					return new Response(
						JSON.stringify({
							recordings: [openRecordingOf("user-1", startedAt)],
						}),
						{ status: 200 },
					);
				if (input === "/api/recordings/rec-open" && init === undefined)
					return new Response(
						JSON.stringify({
							recording: openRecordingOf("user-1", startedAt),
							segments: [
								{
									segmentSequenceNumber: 1,
									segmentByteSize: 10,
									durationSeconds: 12,
								},
							],
						}),
						{ status: 200 },
					);
				return new Response(JSON.stringify({ recordingStatus: "saved" }), {
					status: 200,
				});
			});
		render(<RecordingControlContainer currentUserId="user-1" />);
		fireEvent.click(await screen.findByRole("button", { name: "停止" }));
		await screen.findByRole("button", { name: "録画を開始" });
		const stopCall = fetchMock.mock.calls.find(
			([input, init]) =>
				input === "/api/recordings/rec-open/stop" && init?.method === "POST",
		);
		expect(JSON.parse(String(stopCall?.[1]?.body))).toEqual({
			segmentCount: 1,
			durationSeconds: 12,
		});
	});

	it("leaves no same-user recording in 録画中 after stopping the reloaded header recording", async () => {
		installMediaFakes();
		let open = true;
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (input === "/api/recordings" && init === undefined)
					return new Response(
						JSON.stringify({
							recordings: [
								open
									? openRecordingOf("user-1", "2026-12-24T01:00:00.000Z")
									: {
											...openRecordingOf("user-1", "2026-12-24T01:00:00.000Z"),
											stoppedAt: "2026-12-24T01:00:12.000Z",
											recordingStatus: "saved",
										},
							],
						}),
						{ status: 200 },
					);
				if (input === "/api/recordings/rec-open" && init === undefined)
					return new Response(
						JSON.stringify({
							recording: openRecordingOf("user-1", "2026-12-24T01:00:00.000Z"),
							segments: [{ segmentSequenceNumber: 1, segmentByteSize: 10 }],
						}),
						{ status: 200 },
					);
				if (String(input).endsWith("/rec-open/stop")) {
					open = false;
					return new Response(JSON.stringify({ recordingStatus: "saved" }), {
						status: 200,
					});
				}
				return new Response(JSON.stringify({}), { status: 200 });
			});
		render(<RecordingControlContainer currentUserId="user-1" />);
		fireEvent.click(await screen.findByRole("button", { name: "停止" }));
		await screen.findByRole("button", { name: "録画を開始" });
		const listCallsAfterStop = fetchMock.mock.calls.filter(
			([input, init]) => input === "/api/recordings" && init === undefined,
		);
		expect(listCallsAfterStop.length).toBeGreaterThan(1);
		expect(open).toBe(false);
	});

	it("shows the recording state with 停止 when this user has an open recording on the server, without starting capture again", async () => {
		const { displayTrack } = installMediaFakes();
		const startedAt = new Date(Date.now() - 65_000).toISOString();
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (input === "/api/recordings" && init === undefined)
					return new Response(
						JSON.stringify({
							recordings: [openRecordingOf("user-1", startedAt)],
						}),
						{ status: 200 },
					);
				return new Response(JSON.stringify({}), { status: 200 });
			});
		render(<RecordingControlContainer currentUserId="user-1" />);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "停止" })).toBeInTheDocument(),
		);
		expect(screen.getByText("録画中")).toBeInTheDocument();
		await waitFor(() =>
			expect(screen.getByText(/00:01:0/)).toBeInTheDocument(),
		);
		expect(
			screen.queryByRole("button", { name: "録画を開始" }),
		).not.toBeInTheDocument();
		expect(
			fetchMock.mock.calls
				.filter(([, init]) => init?.method === "POST")
				.map(([input, init]) => `${init?.method} ${String(input)}`),
		).toEqual([]);
		expect(navigator.mediaDevices.getDisplayMedia).not.toHaveBeenCalled();
		expect(displayTrack.stop).not.toHaveBeenCalled();
	});

	it("stops the open recording with the segments the server holds, then shows 録画を開始 again", async () => {
		installMediaFakes();
		const startedAt = new Date(Date.now() - 30_000).toISOString();
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (input === "/api/recordings" && init === undefined)
					return new Response(
						JSON.stringify({
							recordings: [openRecordingOf("user-1", startedAt)],
						}),
						{ status: 200 },
					);
				if (input === "/api/recordings/rec-open" && init === undefined)
					return new Response(
						JSON.stringify({
							recording: openRecordingOf("user-1", startedAt),
							segments: [
								{ segmentSequenceNumber: 1, segmentByteSize: 10 },
								{ segmentSequenceNumber: 2, segmentByteSize: 12 },
							],
						}),
						{ status: 200 },
					);
				return new Response(
					JSON.stringify({
						recordingId: "rec-open",
						stoppedAt: new Date().toISOString(),
						recordingStatus: "saved",
					}),
					{ status: 200 },
				);
			});
		render(<RecordingControlContainer currentUserId="user-1" />);
		fireEvent.click(await screen.findByRole("button", { name: "停止" }));
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "録画を開始" }),
			).toBeInTheDocument(),
		);
		const stopCall = fetchMock.mock.calls.find(
			([input]) => input === "/api/recordings/rec-open/stop",
		);
		expect(stopCall?.[1]?.method).toBe("POST");
		expect(JSON.parse(String(stopCall?.[1]?.body))).toEqual({
			segmentCount: 2,
		});
	});

	it.each([
		{
			name: "the server has no recording",
			recordings: [],
		},
		{
			name: "the only open recording belongs to another user",
			recordings: [openRecordingOf("user-2", new Date().toISOString())],
		},
		{
			name: "this user's only recording is saved",
			recordings: [
				{
					recordingId: "rec-saved",
					startedAt: new Date().toISOString(),
					recorderUserId: "user-1",
					stoppedAt: new Date().toISOString(),
					recordingStatus: "saved",
				},
			],
		},
	])("shows 録画を開始 when $name", async ({ recordings }) => {
		installMediaFakes();
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			if (input === "/api/recordings" && init === undefined)
				return new Response(JSON.stringify({ recordings }), { status: 200 });
			return new Response(JSON.stringify({}), { status: 200 });
		});
		render(<RecordingControlContainer currentUserId="user-1" />);
		expect(
			await screen.findByRole("button", { name: "録画を開始" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "停止" }),
		).not.toBeInTheDocument();
	});
});

describe("RecordingControlContainer recovery after unmount", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		removeLocks();
	});

	it("sends no upload or stop for a reloaded recording once the container unmounts during recovery", async () => {
		installLocks();
		let releaseChunkData: () => void = () => {};
		const chunkDataReleased = new Promise<void>((resolve) => {
			releaseChunkData = resolve;
		});
		vi.spyOn(recordingChunkStore, "listRecordingIds").mockResolvedValue([
			"rec-open",
		]);
		vi.spyOn(recordingChunkStore, "listChunks").mockImplementation(async () => {
			const data = new Blob(["chunk"]);
			Object.defineProperty(data, "arrayBuffer", {
				configurable: true,
				value: () => chunkDataReleased.then(() => new Uint8Array([1]).buffer),
			});
			return [{ sequence: 1, data }];
		});
		vi.spyOn(recordingApiClient, "list").mockResolvedValue({
			recordings: [
				{
					recordingId: "rec-open",
					startedAt: "2026-12-24T01:00:00.000Z",
					recorderUserId: "user-1",
					stoppedAt: null,
					recordingStatus: "recording",
				},
			],
		});
		const uploadSegment = vi
			.spyOn(recordingApiClient, "uploadSegment")
			.mockResolvedValue({ segmentSequenceNumber: 1, segmentByteSize: 5 });
		const stop = vi.spyOn(recordingApiClient, "stop").mockResolvedValue({
			recordingId: "rec-open",
			stoppedAt: "2026-12-24T01:00:01.000Z",
			recordingStatus: "saved",
		});
		const { unmount } = render(
			<RecordingControlContainer currentUserId="user-1" />,
		);
		await waitFor(() =>
			expect(recordingChunkStore.listChunks).toHaveBeenCalled(),
		);
		unmount();
		releaseChunkData();
		await new Promise((resolve) => setTimeout(resolve, 100));

		expect(uploadSegment).not.toHaveBeenCalled();
		expect(stop).not.toHaveBeenCalled();
	});
});
