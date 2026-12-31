import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordingDetailPageContainer } from "./RecordingDetailPageContainer";

const detail = {
	recording: {
		recordingId: "recording-7",
		recorderUserId: "Alice",
		startedAt: "2026-12-23T01:00:00Z",
		stoppedAt: "2026-12-23T02:00:00Z",
		recordingStatus: "saved" as const,
	},
	segments: [{ segmentSequenceNumber: 1, segmentByteSize: 12 }],
};

const localClock = (iso: string) =>
	new Intl.DateTimeFormat("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	}).format(new Date(iso));

describe("RecordingDetailPageContainer", () => {
	afterEach(() => vi.restoreAllMocks());

	it('AC8: "Screen 03 (録画の詳細): given recordingId, the page loads GET /api/recordings/{recordingId} and renders the recording detail with the video source /api/recordings/{recordingId}/video."', async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response(JSON.stringify(detail), { status: 200 }));
		const { container } = render(
			<RecordingDetailPageContainer recordingId="recording-7" />,
		);
		await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
		expect(fetchMock).toHaveBeenCalledWith("/api/recordings/recording-7");
		expect(container.querySelector("video")).toHaveAttribute(
			"src",
			"/api/recordings/recording-7/video",
		);
	});

	it("passes recording-player to the detail page", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify(detail), { status: 200 }),
		);
		render(
			<RecordingDetailPageContainer
				recordingId="recording-7"
				recordingPlayerEnabled
			/>,
		);
		await waitFor(() =>
			expect(
				screen.getByRole("toolbar", { name: "動画操作" }),
			).toBeInTheDocument(),
		);
	});

	it("explains a lost connection in Japanese", async () => {
		vi.spyOn(globalThis, "fetch").mockRejectedValue(
			new TypeError("Failed to fetch"),
		);
		render(<RecordingDetailPageContainer recordingId="recording-8" />);
		expect(
			await screen.findByText(
				"通信に失敗しました。通信環境を確かめて、もう一度操作してください。",
			),
		).toBeInTheDocument();
	});

	it('AC9: "Error path: if GET /api/recordings/{recordingId} fails, the detail page shows an error message."', async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response("", { status: 404 }),
		);
		render(<RecordingDetailPageContainer recordingId="missing-recording" />);
		await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
		expect(screen.getByText("録画が見つかりません")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "録画" })).toHaveAttribute(
			"href",
			"/recordings",
		);
		expect(
			screen.queryByRole("heading", { name: "録画の詳細" }),
		).not.toBeInTheDocument();
	});

	it("returns from a missing recording through SPA history", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response("", { status: 404 }),
		);
		const pushState = vi.spyOn(window.history, "pushState");
		render(<RecordingDetailPageContainer recordingId="missing-recording" />);
		await waitFor(() =>
			expect(screen.getByRole("link", { name: "録画" })).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("link", { name: "録画" }));
		expect(pushState).toHaveBeenCalledWith({}, "", "/recordings");
		expect(window.location.pathname).toBe("/recordings");
	});

	it("passes work occurrences returned by the API to the detail page", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/recordings/recording-7")
					return new Response(JSON.stringify(detail), { status: 200 });
				if (input === "/api/recordings/recording-7/work-occurrences")
					return new Response(
						JSON.stringify([
							{
								workId: "work-1",
								recordingId: "recording-7",
								workerUserId: "Alice",
								workName: "Review invoices",
								startOffsetSeconds: 60,
								endOffsetSeconds: 180,
							},
						]),
						{ status: 200 },
					);
				if (input === "/api/recordings/recording-7/video")
					return new Response(new Uint8Array([0x1a]), {
						status: 200,
						headers: { "content-type": "video/webm" },
					});
				return new Response("", { status: 404 });
			});

		render(<RecordingDetailPageContainer recordingId="recording-7" />);

		await waitFor(() => {
			expect(
				within(screen.getByRole("region", { name: "業務" })).getByText(
					"Review invoices",
				),
			).toBeInTheDocument();
			expect(
				within(screen.getByRole("region", { name: "タイムライン" })).getByText(
					"Review invoices",
				),
			).toBeInTheDocument();
		});
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/recordings/recording-7/work-occurrences",
		);
		expect(
			screen.queryByText(
				`${localClock("2026-12-23T01:01:00Z")}–${localClock("2026-12-23T01:03:00Z")}`,
			),
		).toBeInTheDocument();
	});

	it("encodes a recording id in detail requests", async () => {
		const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(
				JSON.stringify({
					...detail,
					recording: { ...detail.recording, recordingId: "recording/7" },
				}),
				{ status: 200 },
			),
		);
		render(<RecordingDetailPageContainer recordingId="recording/7" />);
		await waitFor(() => expect(fetchMock).toHaveBeenCalled());
		expect(fetchMock).toHaveBeenCalledWith("/api/recordings/recording%2F7");
	});

	it("provides a playable object source for a saved recording", async () => {
		const videoBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
		const createObjectUrl = vi
			.spyOn(URL, "createObjectURL")
			.mockReturnValue("blob:http://localhost/saved-recording");
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				if (input === "/api/recordings/recording-7")
					return new Response(JSON.stringify(detail), { status: 200 });
				if (input === "/api/recordings/recording-7/video")
					return new Response(videoBytes, {
						status: 200,
						headers: { "content-type": "video/webm" },
					});
				return new Response("", { status: 404 });
			});
		const { container } = render(
			<RecordingDetailPageContainer recordingId="recording-7" />,
		);
		await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
		await waitFor(() =>
			expect(container.querySelector("video")).toHaveAttribute(
				"src",
				"blob:http://localhost/saved-recording",
			),
		);
		expect(fetchMock).toHaveBeenCalledWith("/api/recordings/recording-7/video");
		expect(createObjectUrl).toHaveBeenCalled();
	});

	it("shows that a saved recording has no video when its video endpoint returns 404", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			if (input === "/api/recordings/recording-7")
				return new Response(JSON.stringify(detail), { status: 200 });
			if (input === "/api/recordings/recording-7/video")
				return new Response("", { status: 404 });
			return new Response("", { status: 404 });
		});
		render(<RecordingDetailPageContainer recordingId="recording-7" />);
		await waitFor(() =>
			expect(
				screen.getByText("この録画には動画がありません"),
			).toBeInTheDocument(),
		);
		expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
		expect(screen.queryByText(/読み込み中/)).not.toBeInTheDocument();
	});

	it("shows the video loading error when the video endpoint returns 500", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			if (input === "/api/recordings/recording-7")
				return new Response(JSON.stringify(detail), { status: 200 });
			if (input === "/api/recordings/recording-7/video")
				return new Response("", { status: 500 });
			return new Response("", { status: 404 });
		});
		render(<RecordingDetailPageContainer recordingId="recording-7" />);
		await waitFor(() =>
			expect(
				screen.getByText("録画の動画を読み込めませんでした"),
			).toBeInTheDocument(),
		);
		expect(
			screen.queryByText("この録画には動画がありません"),
		).not.toBeInTheDocument();
	});
});
