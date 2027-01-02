import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecordingDetailPage } from "./RecordingDetailPage";

beforeEach(() => {
	vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
	vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

describe("RecordingDetailPage", () => {
	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});

	it("passes the video source and stored duration to the custom player", () => {
		const { container } = render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-1",
					recorderUserId: "user-1",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: "2026-12-23T01:00:00Z",
					recordingStatus: "saved",
					durationSeconds: 3600,
				}}
				date="2026-12-23"
				person="User 1"
				videoSource="/custom/video.webm"
				recordingPlayerEnabled
			/>,
		);

		expect(container.querySelector("video")).toHaveAttribute(
			"src",
			"/custom/video.webm",
		);
		expect(screen.getByRole("slider", { name: "再生位置" })).toHaveAttribute(
			"max",
			"3600",
		);
	});

	it.each([false, undefined])(
		"renders the native video when recording-player is %s",
		(recordingPlayerEnabled) => {
			render(
				<RecordingDetailPage
					recording={{
						recordingId: "recording-1",
						recorderUserId: "user-1",
						startedAt: "2026-12-23T00:00:00Z",
						stoppedAt: "2026-12-23T01:00:00Z",
						recordingStatus: "saved",
						durationSeconds: 3600,
					}}
					date="2026-12-23"
					person="User 1"
					recordingPlayerEnabled={recordingPlayerEnabled}
				/>,
			);

			const video = document.querySelector("video");
			expect(video).not.toBeNull();
			expect(video).toHaveAttribute("controls");
			expect(
				screen.queryByRole("toolbar", { name: "動画操作" }),
			).not.toBeInTheDocument();
		},
	);

	it("keeps the unavailable message without rendering a player", () => {
		render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-1",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: null,
					recordingStatus: "failed",
				}}
				date="2026-12-23"
				person="User 1"
				videoUnavailable
			/>,
		);

		expect(
			screen.getByText("この録画には動画がありません"),
		).toBeInTheDocument();
		expect(screen.queryByRole("slider", { name: "再生位置" })).toBeNull();
	});

	it("renders breadcrumb, video route and supplied work occurrences", () => {
		const { container } = render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-1",
					recorderUserId: "user-1",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: "2026-12-23T01:00:00Z",
					recordingStatus: "saved",
				}}
				date="2026-12-23"
				person="User 1"
				workOccurrences={[{ workOccurrenceId: "work-1", title: "Review" }]}
			/>,
		);
		expect(screen.getByText("録画")).toBeTruthy();
		expect(screen.getByText(/2026-12-23/)).toBeTruthy();
		expect(screen.getByText("User 1")).toBeTruthy();
		expect(container.querySelector("video")?.getAttribute("src")).toBe(
			"/api/recordings/recording-1/video",
		);
		expect(screen.getByText("Review")).toBeTruthy();
	});

	it("uses the same page padding as the other screens", () => {
		const { container } = render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-1",
					recorderUserId: "user-1",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: "2026-12-23T01:00:00Z",
					recordingStatus: "saved",
				}}
				date="2026-12-23"
				person="User 1"
				workOccurrences={[]}
			/>,
		);
		expect(container.firstElementChild).not.toHaveClass("p-6");
	});

	it("renders an empty work list by default", () => {
		render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-1",
					recorderUserId: "user-1",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: null,
					recordingStatus: "recording",
				}}
				date="2026-12-23"
				person="User 1"
			/>,
		);
		expect(screen.getByText("業務")).toBeTruthy();
	});

	it("links the breadcrumb, uses a 16:9 video box, and shows occurrence times", () => {
		const { container } = render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-1",
					recorderUserId: "user-1",
					startedAt: "2026-12-23T23:30:00Z",
					stoppedAt: "2026-12-24T01:00:00Z",
					recordingStatus: "saved",
				}}
				date="2026-12-24"
				person="Alice"
				workOccurrences={[
					{
						workOccurrenceId: "work-1",
						title: "Review",
						startTime: "08:00",
						endTime: "08:30",
					},
				]}
			/>,
		);
		const breadcrumb = screen.getByRole("navigation", { name: "パンくず" });
		expect(breadcrumb.querySelector("a")).toHaveTextContent("録画");
		expect(breadcrumb.querySelector("a")).toHaveAttribute(
			"href",
			"/recordings",
		);
		expect(container.querySelector("video")?.parentElement).toHaveClass(
			"aspect-video",
		);
		expect(screen.getByText("08:00–08:30")).toBeInTheDocument();
		expect(screen.getByText("09:00")).toBeInTheDocument();
		expect(screen.getByText("17:00")).toBeInTheDocument();
	});

	it("returns to the list through SPA history when the breadcrumb is clicked", () => {
		const pushState = vi.spyOn(window.history, "pushState");
		render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-1",
					recorderUserId: "user-1",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: "2026-12-23T01:00:00Z",
					recordingStatus: "recording",
				}}
				date="2026-12-23"
				person="User 1"
			/>,
		);
		fireEvent.click(screen.getByRole("link", { name: "録画" }));
		expect(pushState).toHaveBeenCalledWith({}, "", "/recordings");
		expect(window.location.pathname).toBe("/recordings");
	});

	it("shows each work name inside its timeline block", () => {
		const { container } = render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-1",
					recorderUserId: "user-1",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: "2026-12-23T01:00:00Z",
					recordingStatus: "saved",
				}}
				date="2026-12-23"
				person="User 1"
				workOccurrences={[
					{
						workOccurrenceId: "work-1",
						title: "Review invoices",
						startMinuteOfDay: 10 * 60,
						endMinuteOfDay: 11 * 60,
					},
				]}
			/>,
		);
		const timeline = screen.getByRole("region", { name: "タイムライン" });
		const timelineBlocks = timeline.querySelectorAll(".absolute");
		expect(timelineBlocks).toHaveLength(1);
		expect(
			within(timelineBlocks[0] as HTMLElement).getByText("Review invoices"),
		).toBeInTheDocument();
		expect(container.querySelector(".absolute")).toBe(timelineBlocks[0]);
	});

	it("shows both the clock range and work name in every work list item", () => {
		render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-1",
					recorderUserId: "user-1",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: "2026-12-23T01:00:00Z",
					recordingStatus: "saved",
				}}
				date="2026-12-23"
				person="User 1"
				workOccurrences={[
					{
						workOccurrenceId: "work-1",
						title: "Review invoices",
						startTime: "10:00",
						endTime: "11:00",
						startMinuteOfDay: 10 * 60,
						endMinuteOfDay: 11 * 60,
					},
				]}
			/>,
		);
		const workItem = within(
			screen.getByRole("region", { name: "業務" }),
		).getByRole("listitem");
		expect(workItem).toHaveTextContent("10:00–11:00");
		expect(workItem).toHaveTextContent("Review invoices");
	});

	it("renders no more than nine unique hour labels for a seventeen-hour recording", () => {
		render(
			<RecordingDetailPage
				recording={{
					recordingId: "recording-long",
					recorderUserId: "user-1",
					startedAt: "2026-12-23T00:00:00Z",
					stoppedAt: "2026-12-23T17:00:00Z",
					recordingStatus: "saved",
				}}
				date="2026-12-23"
				person="User 1"
			/>,
		);
		const labels = screen
			.getByRole("region", { name: "タイムライン" })
			.querySelectorAll("span");
		const labelTexts = [...labels].map((label) => label.textContent ?? "");
		expect(labelTexts.length).toBeLessThanOrEqual(9);
		expect(new Set(labelTexts).size).toBe(labelTexts.length);
	});
});
