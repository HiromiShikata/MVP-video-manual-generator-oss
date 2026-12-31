import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkSharingRequestDetail } from "../../domain/WorkSharingRequestInbox";
import { WorkSharingRequestDetailPanel } from "./WorkSharingRequestDetailPanel";
import { approvedDesignRequestDetail } from "./WorkSharingRequestInboxScreen.fixtures";

const detailWithSharingMode = (
	sharedSharingMode: "voice" | "chat" | null,
): WorkSharingRequestDetail =>
	({
		...approvedDesignRequestDetail,
		requestStatus: "shared",
		sharedSharingMode,
	}) as WorkSharingRequestDetail;

describe("WorkSharingRequestDetailPanel", () => {
	afterEach(() => {
		cleanup();
	});

	it.each([
		{
			mode: "voice" as const,
			label: "話して共有する",
			startHandler: "voice" as const,
		},
		{
			mode: "chat" as const,
			label: "チャットで共有する",
			startHandler: "chat" as const,
		},
	])(
		"shows only the $label button for a $mode-shared request and opens its existing session",
		({ mode, label, startHandler }) => {
			const onStartVoiceSharing = vi.fn();
			const onStartChatSharing = vi.fn();
			render(
				<WorkSharingRequestDetailPanel
					detail={detailWithSharingMode(mode)}
					replyText=""
					onReplyTextChange={() => undefined}
					onStartVoiceSharing={onStartVoiceSharing}
					onStartChatSharing={onStartChatSharing}
					onSendReply={() => undefined}
				/>,
			);

			expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
			expect(
				screen
					.getAllByRole("button")
					.filter((button) =>
						["話して共有する", "チャットで共有する"].includes(
							button.textContent ?? "",
						),
					),
			).toHaveLength(1);
			expect(screen.queryByText("共有を開く")).not.toBeInTheDocument();

			fireEvent.click(screen.getByRole("button", { name: label }));
			const expectedHandler =
				startHandler === "voice" ? onStartVoiceSharing : onStartChatSharing;
			expect(expectedHandler).toHaveBeenCalledWith(
				approvedDesignRequestDetail.workSharingRequestId,
			);
		},
	);

	it("shows no sharing button for a shared request without a sharing mode", () => {
		render(
			<WorkSharingRequestDetailPanel
				detail={detailWithSharingMode(null)}
				replyText=""
				onReplyTextChange={() => undefined}
				onStartVoiceSharing={() => undefined}
				onStartChatSharing={() => undefined}
				onSendReply={() => undefined}
			/>,
		);

		expect(screen.queryByRole("button", { name: "話して共有する" })).toBeNull();
		expect(
			screen.queryByRole("button", { name: "チャットで共有する" }),
		).toBeNull();
		expect(screen.queryByRole("button", { name: /共有/ })).toBeNull();
	});

	it("keeps both sharing buttons for an unanswered request", () => {
		render(
			<WorkSharingRequestDetailPanel
				detail={approvedDesignRequestDetail}
				replyText=""
				onReplyTextChange={() => undefined}
				onStartVoiceSharing={() => undefined}
				onStartChatSharing={() => undefined}
				onSendReply={() => undefined}
			/>,
		);

		expect(
			screen.getByRole("button", { name: "話して共有する" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "チャットで共有する" }),
		).toBeInTheDocument();
	});

	it.each([
		{
			dailyMinutes: 20.833333333333332,
			shareOfWorkPercent: 33.33333333333333,
			expectedDailyTime: "21分",
			expectedShareOfWork: "33%",
		},
		{
			dailyMinutes: 66.666666666666671,
			shareOfWorkPercent: 19,
			expectedDailyTime: "1時間7分",
			expectedShareOfWork: "19%",
		},
		{
			dailyMinutes: 30,
			shareOfWorkPercent: 100,
			expectedDailyTime: "30分",
			expectedShareOfWork: "100%",
		},
	])(
		"shows whole-number statistics for $dailyMinutes minutes and $shareOfWorkPercent percent",
		({
			dailyMinutes,
			shareOfWorkPercent,
			expectedDailyTime,
			expectedShareOfWork,
		}) => {
			render(
				<WorkSharingRequestDetailPanel
					detail={{
						...approvedDesignRequestDetail,
						workStatistics: {
							dailyOperationCount: 1,
							dailyMinutes,
							shareOfWorkPercent,
						},
					}}
					replyText=""
					onReplyTextChange={() => undefined}
					onStartVoiceSharing={() => undefined}
					onStartChatSharing={() => undefined}
					onSendReply={() => undefined}
				/>,
			);

			expect(screen.getByText(expectedDailyTime)).toBeTruthy();
			expect(screen.getByText(expectedShareOfWork)).toBeTruthy();
		},
	);
});

describe("WorkSharingRequestDetailPanel delivery time zone", () => {
	const originalTimeZone = process.env.TZ;
	beforeEach(() => {
		process.env.TZ = "Asia/Tokyo";
	});
	afterEach(() => {
		process.env.TZ = originalTimeZone;
		cleanup();
	});

	it.each([
		{
			name: "the default utc zone",
			dateDisplayZone: undefined,
			expected: "2026-12-29 02:00",
		},
		{
			name: "the viewer device zone",
			dateDisplayZone: "device" as const,
			expected: "2026-12-29 11:00",
		},
	])("shows the delivery time in $name", ({ dateDisplayZone, expected }) => {
		render(
			<WorkSharingRequestDetailPanel
				detail={{
					...approvedDesignRequestDetail,
					deliveredAt: "2026-12-29T02:00:00.000Z",
				}}
				replyText=""
				onReplyTextChange={() => undefined}
				onStartVoiceSharing={() => undefined}
				onStartChatSharing={() => undefined}
				onSendReply={() => undefined}
				dateDisplayZone={dateDisplayZone}
			/>,
		);

		expect(screen.getByText(expected)).toBeInTheDocument();
	});
});
