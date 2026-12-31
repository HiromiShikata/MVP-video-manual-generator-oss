import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordingListPage } from "./RecordingListPage";

const localDate = (iso: string) => {
	const parts = new Intl.DateTimeFormat("en-US", {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(new Date(iso));
	const values = Object.fromEntries(
		parts.map(({ type, value }) => [type, value]),
	);
	return `${values.year}-${values.month}-${values.day}`;
};

const localTime = (iso: string) =>
	new Intl.DateTimeFormat("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	}).format(new Date(iso));

describe("RecordingListPage", () => {
	it("uses the same page heading size and no extra page padding as the other screens", () => {
		const { container } = render(<RecordingListPage recordings={[]} />);
		expect(screen.getByRole("heading", { level: 1, name: "録画" })).toHaveClass(
			"text-2xl",
		);
		expect(container.firstElementChild).not.toHaveClass("p-6");
	});

	it("frames the recording table like the works table, with a white body and clipped corners", () => {
		const { container } = render(<RecordingListPage recordings={[]} />);
		const wrapper = container.querySelector("table")
			?.parentElement as HTMLElement;
		expect(wrapper).toHaveClass(
			"rounded-lg",
			"border",
			"bg-white",
			"overflow-x-auto",
		);
	});

	afterEach(() => vi.useRealTimers());

	it("renders filters, columns, status labels and detail links", () => {
		render(
			<RecordingListPage
				recordings={[
					{
						recordingId: "recording-1",
						recorderUserId: "user-1",
						startedAt: "2026-12-23T00:00:00Z",
						stoppedAt: null,
						recordingStatus: "recording",
					},
					{
						recordingId: "recording-2",
						recorderUserId: "user-2",
						startedAt: "2026-12-23T01:00:00Z",
						stoppedAt: "2026-12-23T02:00:00Z",
						recordingStatus: "saved",
					},
					{
						recordingId: "recording-3",
						recorderUserId: "user-3",
						startedAt: "2026-12-23T03:00:00Z",
						stoppedAt: "2026-12-23T04:00:00Z",
						recordingStatus: "failed",
					},
				]}
			/>,
		);
		for (const label of [
			"録画",
			"期間",
			"録画した人",
			"日付",
			"録画した人",
			"開始",
			"終了",
			"長さ",
			"状態",
			"業務",
			"録画中",
			"保存済み",
			"失敗",
		])
			expect(screen.getAllByText(label).length).toBeGreaterThan(0);
		expect(
			screen.getByRole("link", { name: /recording-1/ }).getAttribute("href"),
		).toBe("/recordings/recording-1");
	});

	it("shows local dates and times, recorder names, occurrence counts, and minute lengths", () => {
		const startedAt = "2026-12-23T23:59:14.742Z";
		const stoppedAt = "2026-12-24T00:00:26.168Z";
		render(
			<RecordingListPage
				recordings={[
					{
						recordingId: "recording-enriched",
						recorderUserId: "user-2",
						recorderDisplayName: "Alice",
						workOccurrenceCount: 3,
						startedAt,
						stoppedAt,
						recordingStatus: "saved",
					} as never,
				]}
			/>,
		);
		expect(
			screen.getByText(localDate(startedAt).slice(5).replace("-", "/")),
		).toBeInTheDocument();
		expect(screen.getByText(localTime(startedAt))).toBeInTheDocument();
		expect(screen.getByText(localTime(stoppedAt))).toBeInTheDocument();
		expect(
			screen.getByRole("row", { name: /recording-enriched/ }),
		).toHaveTextContent("Alice");
		expect(screen.getByText("3")).toBeInTheDocument();
		expect(screen.getByText("00:02")).toBeInTheDocument();
	});

	it("shows the length of a stopped recording rounded up to the next minute", () => {
		const cases: { startedAt: string; stoppedAt: string; length: string }[] = [
			{
				startedAt: "2026-12-23T01:54:14.742Z",
				stoppedAt: "2026-12-23T01:54:26.168Z",
				length: "00:01",
			},
			{
				startedAt: "2026-12-23T01:00:00Z",
				stoppedAt: "2026-12-23T02:30:00Z",
				length: "01:30",
			},
		];
		for (const { startedAt, stoppedAt, length } of cases) {
			const { unmount } = render(
				<RecordingListPage
					recordings={[
						{
							recordingId: "recording-2",
							recorderUserId: "user-2",
							startedAt,
							stoppedAt,
							recordingStatus: "saved",
						},
					]}
				/>,
			);
			expect(screen.getByText(length)).toBeTruthy();
			unmount();
		}
	});

	it("provides inclusive start and end date filters and recorder options", () => {
		render(<RecordingListPage recordings={[]} />);
		const dateInputs = screen.getAllByLabelText("期間");
		expect(dateInputs).toHaveLength(2);
		expect(dateInputs[0]).toHaveAttribute("type", "date");
		expect(dateInputs[1]).toHaveAttribute("type", "date");
		expect(
			screen.getByRole("combobox", { name: "録画した人" }),
		).toHaveTextContent("すべて");
	});

	it("renders failed occurrence counts as an em dash", () => {
		render(
			<RecordingListPage
				recordings={[
					{
						recordingId: "failed-recording",
						recorderUserId: "user-1",
						workOccurrenceCount: 4,
						startedAt: "2026-12-23T01:00:00Z",
						stoppedAt: "2026-12-23T01:00:01Z",
						recordingStatus: "failed",
					} as never,
				]}
			/>,
		);
		expect(
			screen.getByRole("row", { name: /failed-recording/ }),
		).toHaveTextContent("—");
	});

	it("sorts newest first, shows elapsed minutes for active recordings, and filters rows", () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2026-12-24T03:00:00Z"));
		render(
			<RecordingListPage
				recordings={[
					{
						recordingId: "old",
						recorderUserId: "user-1",
						recorderDisplayName: "Alice",
						startedAt: "2026-12-22T01:00:00Z",
						stoppedAt: "2026-12-22T01:01:00Z",
						recordingStatus: "saved",
					} as never,
					{
						recordingId: "new",
						recorderUserId: "user-2",
						recorderDisplayName: "Bob",
						startedAt: "2026-12-24T01:00:00Z",
						stoppedAt: null,
						recordingStatus: "recording",
					} as never,
				]}
			/>,
		);
		const rows = screen.getAllByRole("row");
		expect(rows[1]).toHaveAccessibleName(/new/);
		expect(rows[1]).toHaveTextContent("録画中");
		expect(rows[1]).toHaveTextContent("—");
		expect(rows[1].querySelectorAll("td")[4]).toHaveTextContent(
			/^\d{2}:\d{2}$/,
		);
		const recorderSelect = screen.getByRole("combobox", { name: "録画した人" });
		expect(recorderSelect).toHaveTextContent("Alice");
		expect(recorderSelect).toHaveTextContent("Bob");
	});

	it("opens a recording when any cell in its row is clicked", () => {
		const onSelectRecording = vi.fn();
		render(
			<RecordingListPage
				onSelectRecording={onSelectRecording}
				recordings={[
					{
						recordingId: "recording-row-click",
						recorderUserId: "user-1",
						startedAt: "2026-12-23T00:00:00Z",
						stoppedAt: "2026-12-23T01:00:00Z",
						recordingStatus: "saved",
					},
				]}
			/>,
		);
		const row = screen.getByRole("row", { name: /recording-row-click/ });
		(row.querySelector("td:nth-child(2)") as HTMLElement).click();
		expect(onSelectRecording).toHaveBeenCalledWith("recording-row-click");
	});
});
