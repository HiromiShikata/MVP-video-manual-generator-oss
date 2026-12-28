import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkSharingRecordingClip } from "./adapter/presentation/WorkSharingRecordingClip";
import { WorkSharingRequestDetailPanel } from "./adapter/presentation/WorkSharingRequestDetailPanel";

const detail = {
	workSharingRequestId: "request-1",
	title: "月次決算",
	deliveredAt: "2026-12-25T00:00:00Z",
	requestStatus: "shared" as const,
	sharedSharingMode: "voice" as const,
	estimatedRequiredMinutes: 25,
	requestText: "手順を共有してください",
	recordingClips: [],
	workStatistics: null,
};

describe("work sharing inbox staging deviations", () => {
	it("offers only the shared method for an already shared request", () => {
		render(
			<WorkSharingRequestDetailPanel
				detail={detail}
				replyText=""
				onReplyTextChange={vi.fn()}
				onStartVoiceSharing={vi.fn()}
				onStartChatSharing={vi.fn()}
				onSendReply={vi.fn()}
			/>,
		);
		expect(
			screen.getByRole("button", { name: "話して共有する" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "チャットで共有する" }),
		).not.toBeInTheDocument();
		expect(screen.queryByText("共有を開く")).not.toBeInTheDocument();
	});

	it("shows the no-video message without creating a video", () => {
		const fetchMock = vi.spyOn(globalThis, "fetch");
		render(
			<WorkSharingRecordingClip
				{...({
					recordingId: "recording-1",
					startOffsetSeconds: 0,
					endOffsetSeconds: 5,
					hasRecordingVideo: false,
				} as Parameters<typeof WorkSharingRecordingClip>[0])}
			/>,
		);
		expect(
			screen.getByText("この録画には動画がありません"),
		).toBeInTheDocument();
		expect(document.querySelector("video")).not.toBeInTheDocument();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("shows the video when a recording clip has video", () => {
		render(
			<WorkSharingRecordingClip
				{...({
					recordingId: "recording-1",
					startOffsetSeconds: 0,
					endOffsetSeconds: 5,
					hasRecordingVideo: true,
				} as Parameters<typeof WorkSharingRecordingClip>[0])}
			/>,
		);
		expect(document.querySelector("video")).toBeInTheDocument();
		expect(
			screen.queryByText("この録画には動画がありません"),
		).not.toBeInTheDocument();
	});
});
