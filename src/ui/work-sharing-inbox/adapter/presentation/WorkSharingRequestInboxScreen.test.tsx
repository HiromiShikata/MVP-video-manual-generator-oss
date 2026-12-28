import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WorkSharingRequestRecordingClip } from "../../domain/WorkSharingRequestInbox";
import { WorkSharingRequestInboxScreen } from "./WorkSharingRequestInboxScreen";
import {
	approvedDesignInboxItems,
	approvedDesignRequestDetail,
} from "./WorkSharingRequestInboxScreen.fixtures";

const renderScreen = (
	overrides: Partial<Parameters<typeof WorkSharingRequestInboxScreen>[0]> = {},
) => {
	const handlers = {
		onSelectWorkSharingRequest: vi.fn(),
		onReplyTextChange: vi.fn(),
		onStartVoiceSharing: vi.fn(),
		onStartChatSharing: vi.fn(),
		onSendReply: vi.fn(),
	};
	render(
		<WorkSharingRequestInboxScreen
			items={approvedDesignInboxItems}
			selectedDetail={approvedDesignRequestDetail}
			unreadWorkSharingRequestIds={[]}
			replyText=""
			{...handlers}
			{...overrides}
		/>,
	);
	return handlers;
};

describe("WorkSharingRequestInboxScreen", () => {
	afterEach(() => {
		cleanup();
	});

	it("shows each request's status label and estimated minutes", () => {
		renderScreen();
		expect(screen.getByText("未対応")).toBeTruthy();
		expect(screen.getByText("共有済み")).toBeTruthy();
		expect(screen.getByText("マニュアル確認")).toBeTruthy();
		expect(screen.getAllByText("見込み 25分").length).toBeGreaterThan(0);
	});

	it("shows the detail statistics with daily count and time", () => {
		renderScreen();
		expect(screen.getByText("1.0回")).toBeTruthy();
		expect(screen.getByText("1時間32分")).toBeTruthy();
		expect(screen.getByText("19%")).toBeTruthy();
		expect(screen.getAllByText("見込み 25分").length).toBeGreaterThan(0);
	});

	it("renders playable recording clips with their offset range and playback bounds", () => {
		const recordingClip: WorkSharingRequestRecordingClip = {
			recordingId: "recording-clip",
			startOffsetSeconds: 60,
			endOffsetSeconds: 1860,
			hasRecordingVideo: true,
		};
		renderScreen({
			selectedDetail: {
				...approvedDesignRequestDetail,
				recordingClips: [recordingClip],
			},
		});
		const video = document.querySelector("video") as HTMLVideoElement;
		expect(video).toHaveAttribute(
			"src",
			"/api/recordings/recording-clip/video",
		);
		expect(screen.getByText("1:00–31:00")).toBeTruthy();
		video.dispatchEvent(new Event("loadedmetadata"));
		expect(video.currentTime).toBe(60);
		Object.defineProperty(video, "currentTime", {
			configurable: true,
			value: 1860,
		});
		const pause = vi.spyOn(video, "pause");
		video.dispatchEvent(new Event("timeupdate"));
		expect(pause).toHaveBeenCalledTimes(1);
	});

	it("shows a dash for statistics the server has not provided", () => {
		renderScreen({
			selectedDetail: {
				...approvedDesignRequestDetail,
				workStatistics: null,
			},
		});
		expect(screen.getAllByText("—")).toHaveLength(3);
	});

	it("selects the request whose list item is clicked", () => {
		const handlers = renderScreen();
		fireEvent.click(
			screen.getByRole("button", {
				name: /売掛金の消込」の手順を共有してください/,
			}),
		);
		expect(handlers.onSelectWorkSharingRequest).toHaveBeenCalledWith(
			"request-receivable-collection",
		);
	});

	it("starts voice sharing for the shown request", () => {
		const handlers = renderScreen();
		fireEvent.click(screen.getByRole("button", { name: "話して共有する" }));
		expect(handlers.onStartVoiceSharing).toHaveBeenCalledWith(
			"request-monthly-profit",
		);
	});

	it("starts chat sharing for the shown request", () => {
		const handlers = renderScreen();
		fireEvent.click(screen.getByRole("button", { name: "チャットで共有する" }));
		expect(handlers.onStartChatSharing).toHaveBeenCalledWith(
			"request-monthly-profit",
		);
	});

	it("sends the typed reply with the request id on submit", () => {
		const handlers = renderScreen({ replyText: "確認します" });
		fireEvent.submit(
			screen
				.getByRole("button", { name: "送信" })
				.closest("form") as HTMLFormElement,
		);
		expect(handlers.onSendReply).toHaveBeenCalledWith(
			"request-monthly-profit",
			"確認します",
		);
	});

	it("shows no detail panel when nothing is selected", () => {
		renderScreen({ selectedDetail: null });
		expect(screen.queryByRole("button", { name: "話して共有する" })).toBeNull();
	});
});
