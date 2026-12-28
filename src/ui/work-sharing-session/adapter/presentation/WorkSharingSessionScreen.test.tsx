import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkSharingSessionScreen } from "./WorkSharingSessionScreen";
import { approvedDesignConversation } from "./WorkSharingSessionScreen.fixtures";

const renderScreen = (
	overrides: Partial<Parameters<typeof WorkSharingSessionScreen>[0]> = {},
) => {
	const handlers = {
		onChangeSharingMethod: vi.fn(),
		onChatDraftChange: vi.fn(),
		onSendChatMessage: vi.fn(),
		onTogglePause: vi.fn(),
		onEndSharing: vi.fn(),
	};
	render(
		<WorkSharingSessionScreen
			breadcrumbTitle="月次の部門別損益の集計"
			sharingMode="voice"
			sharingMethod="replayRecording"
			mediaSlot={null}
			timelineStartLabel="14:00"
			timelineEndLabel="15:00"
			timelineProgressPercent={30}
			messages={approvedDesignConversation}
			elapsedLabel="08:12"
			microphoneActive
			paused={false}
			chatDraft=""
			{...handlers}
			{...overrides}
		/>,
	);
	return handlers;
};

describe("WorkSharingSessionScreen", () => {
	afterEach(() => {
		cleanup();
	});

	it("marks the current explanation method as checked", () => {
		renderScreen({ sharingMethod: "newScreenShare" });
		expect(
			(
				screen.getByRole("radio", {
					name: "画面共有で説明",
				}) as HTMLInputElement
			).checked,
		).toBe(true);
		expect(
			(
				screen.getByRole("radio", {
					name: "録画を再生して説明",
				}) as HTMLInputElement
			).checked,
		).toBe(false);
	});

	it("reports the explanation method the owner picks", () => {
		const handlers = renderScreen();
		fireEvent.click(screen.getByRole("radio", { name: "画面共有で説明" }));
		expect(handlers.onChangeSharingMethod).toHaveBeenCalledWith(
			"newScreenShare",
		);
	});

	it("labels the panel for voice sharing and shows the pause control", () => {
		const handlers = renderScreen();
		expect(screen.getByRole("heading", { name: "話して共有" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "一時停止" }));
		expect(handlers.onTogglePause).toHaveBeenCalledTimes(1);
	});

	it("shows resume instead of pause while paused", () => {
		renderScreen({ paused: true });
		expect(screen.getByRole("button", { name: "再開" })).toBeTruthy();
	});

	it("shows the microphone state for voice sharing", () => {
		renderScreen({ microphoneActive: false });
		expect(screen.getByLabelText("マイク オフ")).toBeTruthy();
	});

	it("renders each conversation message with its speaker", () => {
		renderScreen();
		expect(screen.getByText("サンプルの発言 A です。")).toBeTruthy();
		expect(screen.getAllByText("AI").length).toBeGreaterThan(0);
	});

	it("shows the text composer instead of pause in chat mode", () => {
		const handlers = renderScreen({
			sharingMode: "chat",
			chatDraft: "確認します",
		});
		expect(
			screen.getByRole("heading", { name: "チャットで共有" }),
		).toBeTruthy();
		expect(screen.queryByRole("button", { name: "一時停止" })).toBeNull();
		fireEvent.submit(
			screen
				.getByRole("button", { name: "送信" })
				.closest("form") as HTMLFormElement,
		);
		expect(handlers.onSendChatMessage).toHaveBeenCalledWith("確認します");
	});

	it("ends sharing in both modes", () => {
		const handlers = renderScreen({ sharingMode: "chat" });
		fireEvent.click(screen.getByRole("button", { name: "共有を終える" }));
		expect(handlers.onEndSharing).toHaveBeenCalledTimes(1);
	});

	it("shows the pending line while the AI text reply is being written", () => {
		renderScreen({ sharingMode: "chat", aiReplyPending: true });
		expect(screen.getByText("AI が返信を作成中")).toBeTruthy();
	});

	it("hides the pending line when no AI reply is pending", () => {
		renderScreen({ sharingMode: "chat", aiReplyPending: false });
		expect(screen.queryByText("AI が返信を作成中")).toBeNull();
	});

	it("shows the ended state without voice controls", () => {
		renderScreen({ ended: true, sharingMode: "voice" });

		expect(screen.getByText("サンプルの発言 A です。")).toBeTruthy();
		expect(screen.getByText("共有を終了しました")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "共有を終える" })).toBeNull();
		expect(screen.queryByRole("button", { name: "一時停止" })).toBeNull();
		expect(screen.queryByRole("button", { name: "再開" })).toBeNull();
	});
});
