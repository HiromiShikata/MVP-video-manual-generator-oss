import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordingListPageContainer } from "./RecordingListPageContainer";

const recordings = [
	{
		recordingId: "recording-1",
		recorderUserId: "Alice",
		startedAt: "2026-12-23T01:00:00Z",
		stoppedAt: "2026-12-23T02:30:00Z",
		recordingStatus: "saved" as const,
	},
	{
		recordingId: "recording-2",
		recorderUserId: "Bob",
		startedAt: "2026-12-24T03:00:00Z",
		stoppedAt: null,
		recordingStatus: "recording" as const,
	},
];

const localTime = (iso: string) =>
	new Intl.DateTimeFormat("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	}).format(new Date(iso));

describe("RecordingListPageContainer", () => {
	afterEach(() => vi.restoreAllMocks());

	it("shows loading instead of an empty table while the first list request is pending", () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(
			() => new Promise(() => {}),
		);
		render(<RecordingListPageContainer />);
		expect(screen.getByText("読み込み中")).toBeInTheDocument();
		expect(screen.queryByRole("table")).not.toBeInTheDocument();
	});

	it("keeps existing rows visible while a refresh request is pending", async () => {
		let resolveRefresh: ((response: Response) => void) | undefined;
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementationOnce(
				async () =>
					new Response(JSON.stringify({ recordings }), { status: 200 }),
			);
		fetchMock.mockImplementationOnce(
			() =>
				new Promise<Response>((resolve) => {
					resolveRefresh = resolve;
				}),
		);
		render(<RecordingListPageContainer />);
		await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
		window.dispatchEvent(new Event("recording-updated"));
		expect(screen.getByText("Alice")).toBeInTheDocument();
		expect(screen.getByText("読み込み中")).toBeInTheDocument();
		resolveRefresh?.(
			new Response(JSON.stringify({ recordings }), { status: 200 }),
		);
	});

	it('AC6: "Screen 02 (録画): the page loads the recordings from GET /api/recordings and shows one table row per recording with date, recorder, start, end, length and status. While loading, nothing crashes."', async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(
				new Response(JSON.stringify({ recordings }), { status: 200 }),
			);
		render(<RecordingListPageContainer />);
		expect(screen.getByRole("heading", { name: "録画" })).toBeInTheDocument();
		await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(3));
		expect(fetchMock).toHaveBeenCalledWith("/api/recordings");
		for (const value of [
			localTime("2026-12-23T01:00:00Z"),
			"Alice",
			localTime("2026-12-23T02:30:00Z"),
			"01:30",
			"保存済み",
			"Bob",
			localTime("2026-12-24T03:00:00Z"),
			"—",
			"録画中",
		])
			expect(screen.getAllByText(value).length).toBeGreaterThan(0);
	});

	it('AC7: "Error path: if GET /api/recordings fails (non-OK), the list page shows an error message instead of an empty table."', async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response("", { status: 503 }),
		);
		render(<RecordingListPageContainer />);
		await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
		expect(screen.queryByRole("table")).not.toBeInTheDocument();
	});

	it("reloads the list immediately after a recording-updated event", async () => {
		let currentRecordings = recordings;
		const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
			async () =>
				new Response(JSON.stringify({ recordings: currentRecordings }), {
					status: 200,
				}),
		);
		render(<RecordingListPageContainer />);
		await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(3));
		currentRecordings = [
			...recordings,
			{
				recordingId: "recording-3",
				recorderUserId: "Carol",
				startedAt: "2026-12-25T03:00:00Z",
				stoppedAt: null,
				recordingStatus: "recording" as const,
			},
		];
		window.dispatchEvent(new Event("recording-updated"));
		await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(4));
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("shows the loading state with the same page padding and heading size as the other screens", () => {
		vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
		const { container } = render(<RecordingListPageContainer />);
		expect(container.firstElementChild).not.toHaveClass("p-6");
		expect(screen.getByRole("heading", { level: 1, name: "録画" })).toHaveClass(
			"text-2xl",
		);
	});
});
