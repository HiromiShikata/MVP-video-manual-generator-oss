import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkSharingSessionPage } from "./index";

const messages = (messageText: string, speaker: "user" | "ai" = "ai") => [
	{
		sharingMessageId: `message-${messageText}`,
		speaker,
		messageText,
		spokenAt: "2026-12-24T00:00:00Z",
	},
];
const jsonResponse = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});
const renderSession = (sharingMode: "voice" | "chat" = "chat") =>
	render(
		<WorkSharingSessionPage
			workSharingSessionId="session-1"
			sharingMode={sharingMode}
			breadcrumbTitle="月次決算"
		/>,
	);

afterEach(() => vi.restoreAllMocks());

describe("WorkSharingSessionPage", () => {
	it("loads the session messages once and renders each message", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(jsonResponse(messages("最初のAIメッセージ")));
		renderSession("voice");
		await screen.findByText("最初のAIメッセージ");
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/work-sharing-sessions/session-1/messages",
		);
		expect(
			fetchMock.mock.calls.filter(([input]) =>
				String(input).endsWith("/messages"),
			),
		).toHaveLength(1);
	});

	it("posts a chat message and immediately shows the pending reply", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (String(input).endsWith("/messages") && !init)
					return jsonResponse([]);
				return jsonResponse(
					{ speaker: "user", messageText: "確認しました" },
					201,
				);
			});
		renderSession();
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/work-sharing-sessions/session-1/messages",
			),
		);
		fireEvent.change(screen.getByRole("textbox", { name: "メッセージ" }), {
			target: { value: "確認しました" },
		});
		fireEvent.submit(
			screen
				.getByRole("textbox", { name: "メッセージ" })
				.closest("form") as HTMLFormElement,
		);
		await waitFor(() =>
			expect(screen.getByText("AI が返信を作成中")).toBeInTheDocument(),
		);
		const postCall = fetchMock.mock.calls.find(
			([, init]) => init?.method === "POST",
		);
		expect(postCall?.[0]).toBe("/api/work-sharing-sessions/session-1/messages");
		expect(postCall?.[1]).toEqual(
			expect.objectContaining({
				method: "POST",
				body: JSON.stringify({ messageText: "確認しました" }),
			}),
		);
	});

	it("clears the pending reply after the next messages fetch returns AI text", async () => {
		let messageFetchCount = 0;
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			if (String(input).endsWith("/messages") && !init) {
				messageFetchCount += 1;
				return jsonResponse(
					messageFetchCount === 1 ? [] : messages("返信が届きました"),
				);
			}
			return jsonResponse(
				{ speaker: "user", messageText: "確認しました" },
				201,
			);
		});
		renderSession();
		await waitFor(() => expect(messageFetchCount).toBe(1));
		fireEvent.change(screen.getByRole("textbox", { name: "メッセージ" }), {
			target: { value: "確認しました" },
		});
		fireEvent.submit(
			screen
				.getByRole("textbox", { name: "メッセージ" })
				.closest("form") as HTMLFormElement,
		);
		await waitFor(() =>
			expect(screen.getByText("AI が返信を作成中")).toBeInTheDocument(),
		);
		await waitFor(() =>
			expect(screen.getByText("返信が届きました")).toBeInTheDocument(),
		);
		expect(screen.queryByText("AI が返信を作成中")).not.toBeInTheDocument();
	});

	it("posts the end sharing request", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (_input, init) =>
				init?.method === "POST" ? jsonResponse({}) : jsonResponse([]),
			);
		renderSession("voice");
		await screen.findByRole("heading", { name: "話して共有" });
		fireEvent.click(screen.getByRole("button", { name: "共有を終える" }));
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/work-sharing-sessions/session-1/end",
				{ method: "POST" },
			),
		);
	});

	it("shows an alert when loading messages fails", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			jsonResponse({ error: "failed" }, 500),
		);
		renderSession();
		expect(await screen.findByRole("alert")).toBeInTheDocument();
	});

	it("shows an alert and keeps the typed text when sending fails", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) =>
			init?.method === "POST"
				? jsonResponse({ error: "failed" }, 500)
				: jsonResponse([]),
		);
		renderSession();
		await waitFor(() =>
			expect(
				screen.getByRole("textbox", { name: "メッセージ" }),
			).toBeInTheDocument(),
		);
		const input = screen.getByRole("textbox", { name: "メッセージ" });
		fireEvent.change(input, { target: { value: "送信に失敗する本文" } });
		fireEvent.submit(input.closest("form") as HTMLFormElement);
		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(input).toHaveValue("送信に失敗する本文");
	});
});
