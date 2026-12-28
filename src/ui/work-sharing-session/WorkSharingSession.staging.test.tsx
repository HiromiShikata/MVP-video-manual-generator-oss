import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkSharingSessionPage } from "./index";

const jsonResponse = (body: unknown, status = 200) =>
	Response.json(body, { status });

describe("work sharing session staging deviations", () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("does not show the AI reply pending indicator for an opener-only chat", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			jsonResponse([
				{
					sharingMessageId: "opener",
					speaker: "ai",
					messageText: "最初の案内",
					spokenAt: "2026-12-25T00:00:00Z",
				},
			]),
		);
		render(
			<WorkSharingSessionPage
				workSharingSessionId="session-1"
				sharingMode="chat"
				breadcrumbTitle="月次決算"
			/>,
		);

		await screen.findByText("最初の案内");
		expect(screen.queryByText("AI が返信を作成中")).not.toBeInTheDocument();
	});

	it("shows the delayed AI reply without reload when an opener AI message already exists", async () => {
		vi.useFakeTimers();
		let getCount = 0;
		vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
			if (init?.method === "POST") return jsonResponse({}, 201);
			getCount += 1;
			if (getCount === 1)
				return jsonResponse([
					{
						sharingMessageId: "opener",
						speaker: "ai",
						messageText: "最初の案内",
						spokenAt: "2026-12-25T00:00:00Z",
					},
				]);
			if (getCount < 3)
				return jsonResponse([
					{
						sharingMessageId: "opener",
						speaker: "ai",
						messageText: "最初の案内",
						spokenAt: "2026-12-25T00:00:00Z",
					},
					{
						sharingMessageId: "user",
						speaker: "user",
						messageText: "確認します",
						spokenAt: "2026-12-25T00:00:01Z",
					},
				]);
			return jsonResponse([
				{
					sharingMessageId: "opener",
					speaker: "ai",
					messageText: "最初の案内",
					spokenAt: "2026-12-25T00:00:00Z",
				},
				{
					sharingMessageId: "user",
					speaker: "user",
					messageText: "確認します",
					spokenAt: "2026-12-25T00:00:01Z",
				},
				{
					sharingMessageId: "reply",
					speaker: "ai",
					messageText: "確認しました",
					spokenAt: "2026-12-25T00:00:03Z",
				},
			]);
		});
		render(
			<WorkSharingSessionPage
				workSharingSessionId="session-1"
				sharingMode="chat"
				breadcrumbTitle="月次決算"
			/>,
		);
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(screen.getByText("最初の案内")).toBeInTheDocument();
		fireEvent.change(screen.getByRole("textbox", { name: "メッセージ" }), {
			target: { value: "確認します" },
		});
		fireEvent.submit(
			screen
				.getByRole("textbox", { name: "メッセージ" })
				.closest("form") as HTMLFormElement,
		);
		await act(async () => {
			await vi.advanceTimersByTimeAsync(4_000);
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(screen.getByText("確認しました")).toBeInTheDocument();
	});

	it("removes chat sending controls after sharing ends successfully", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) =>
			init?.method === "POST" ? jsonResponse({}, 200) : jsonResponse([]),
		);
		render(
			<WorkSharingSessionPage
				workSharingSessionId="session-1"
				sharingMode="chat"
				breadcrumbTitle="月次決算"
			/>,
		);
		await screen.findByRole("button", { name: "共有を終える" });
		fireEvent.click(screen.getByRole("button", { name: "共有を終える" }));
		await waitFor(() =>
			expect(
				screen.queryByRole("button", { name: "共有を終える" }),
			).not.toBeInTheDocument(),
		);
		expect(
			screen.queryByRole("textbox", { name: "メッセージ" }),
		).not.toBeInTheDocument();
	});
});
